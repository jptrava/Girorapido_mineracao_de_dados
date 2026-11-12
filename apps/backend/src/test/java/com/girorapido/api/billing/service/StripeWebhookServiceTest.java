package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.entity.PendingSignup;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.StripeEvent;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.PendingSignupRepository;
import com.girorapido.api.billing.repository.StripeEventRepository;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("StripeWebhookService – unitário")
class StripeWebhookServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Mock StripeGateway stripe;
    @Mock StripeEventRepository eventRepository;
    @Mock PendingSignupRepository pendingRepository;
    @Mock UserRepository userRepository;
    @Mock SubscriptionRepository subscriptionRepository;

    @InjectMocks StripeWebhookService service;

    private static JsonNode json(String raw) {
        try {
            return JSON.readTree(raw);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static JsonNode checkoutCompleted(String eventId, UUID pendingId, String payment) {
        return json("""
                {"id":"%s","type":"checkout.session.completed","data":{"object":
                 {"id":"cs_1","client_reference_id":"%s","payment_status":"%s","subscription":"sub_1"}}}
                """.formatted(eventId, pendingId, payment));
    }

    @Test
    @DisplayName("checkout pago: cria o usuário com o hash guardado, a assinatura e remove o pendente")
    void checkoutCompleted_createsUserAndSubscription() {
        UUID pendingId = UUID.randomUUID();
        var pending = new PendingSignup("novo@example.com", "hash-bcrypt");
        when(pendingRepository.findById(pendingId)).thenReturn(Optional.of(pending));
        when(userRepository.findByEmail("novo@example.com")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(stripe.retrieveSubscription("sub_1")).thenReturn(json("""
                {"id":"sub_1","customer":"cus_1","status":"active","current_period_end":1900000000}"""));

        service.process(checkoutCompleted("evt_1", pendingId, "paid"));

        var user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        assertThat(user.getValue().getEmail()).isEqualTo("novo@example.com");
        assertThat(user.getValue().getPasswordHash()).isEqualTo("hash-bcrypt");
        assertThat(user.getValue().getRole()).isEqualTo(UserRole.USER);

        var sub = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptionRepository).save(sub.capture());
        assertThat(sub.getValue().getStripeCustomerId()).isEqualTo("cus_1");
        assertThat(sub.getValue().isActive()).isTrue();
        assertThat(sub.getValue().getCurrentPeriodEnd()).isNotNull();
        verify(pendingRepository).delete(pending);
    }

    @Test
    @DisplayName("checkout sem pagamento confirmado: não cria conta")
    void checkoutCompleted_unpaid_doesNothing() {
        service.process(checkoutCompleted("evt_2", UUID.randomUUID(), "unpaid"));

        verify(userRepository, never()).save(any());
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    @DisplayName("checkout de reassinatura: renova a assinatura do usuário existente com o novo id, sem criar usuário")
    void checkoutCompleted_resubscribe_renewsSubscription() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = new User("lojista@example.com", "hash", UserRole.USER);
        var idField = User.class.getDeclaredField("id");
        idField.setAccessible(true);
        idField.set(user, userId);
        var old = new Subscription(userId, "cus_1", "sub_old", "canceled", Plan.STANDARD, null);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(userId)).thenReturn(Optional.of(old));
        when(stripe.retrieveSubscription("sub_1")).thenReturn(json("""
                {"id":"sub_1","customer":"cus_1","status":"active","current_period_end":1900000000}"""));

        service.process(json("""
                {"id":"evt_re","type":"checkout.session.completed","data":{"object":
                 {"id":"cs_2","client_reference_id":"user:%s","payment_status":"paid","subscription":"sub_1"}}}
                """.formatted(userId)));

        assertThat(old.getStripeSubscriptionId()).isEqualTo("sub_1");
        assertThat(old.isActive()).isTrue();
        verify(userRepository, never()).save(any());
        verifyNoInteractions(pendingRepository);
    }

    @Test
    @DisplayName("evento repetido é ignorado (idempotência)")
    void duplicateEvent_isIgnored() {
        when(eventRepository.existsById("evt_1")).thenReturn(true);

        service.process(checkoutCompleted("evt_1", UUID.randomUUID(), "paid"));

        verify(eventRepository, never()).save(any(StripeEvent.class));
        verifyNoInteractions(userRepository, subscriptionRepository, pendingRepository);
    }

    @Test
    @DisplayName("checkout com cadastro pendente inexistente: não quebra nem cria conta")
    void checkoutCompleted_withoutPending_isIgnored() {
        UUID pendingId = UUID.randomUUID();
        when(pendingRepository.findById(pendingId)).thenReturn(Optional.empty());

        service.process(checkoutCompleted("evt_3", pendingId, "paid"));

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("customer.subscription.updated: atualiza status e fim do período (novo formato, no item)")
    void subscriptionUpdated_updatesStatus() {
        var existing = new Subscription(UUID.randomUUID(), "cus_1", "sub_1", "active", Plan.STANDARD, null);
        when(subscriptionRepository.findByStripeSubscriptionId("sub_1")).thenReturn(Optional.of(existing));

        service.process(json("""
                {"id":"evt_4","type":"customer.subscription.updated","data":{"object":
                 {"id":"sub_1","status":"past_due","items":{"data":[{"current_period_end":1900000000}]}}}}"""));

        assertThat(existing.getStatus()).isEqualTo("past_due");
        assertThat(existing.isActive()).isFalse();
        assertThat(existing.getCurrentPeriodEnd()).isNotNull();
    }

    @Test
    @DisplayName("customer.subscription.deleted: assinatura passa a canceled")
    void subscriptionDeleted_cancels() {
        var existing = new Subscription(UUID.randomUUID(), "cus_1", "sub_1", "active", Plan.STANDARD, null);
        when(subscriptionRepository.findByStripeSubscriptionId("sub_1")).thenReturn(Optional.of(existing));

        service.process(json("""
                {"id":"evt_5","type":"customer.subscription.deleted","data":{"object":{"id":"sub_1","status":"canceled"}}}"""));

        assertThat(existing.isActive()).isFalse();
    }
}
