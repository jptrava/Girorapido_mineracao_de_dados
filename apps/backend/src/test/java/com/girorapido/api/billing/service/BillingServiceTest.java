package com.girorapido.api.billing.service;

import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.dto.SubscriptionResponse;
import com.girorapido.api.billing.entity.PendingSignup;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.PendingSignupRepository;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("BillingService – unitário")
class BillingServiceTest {

    @Mock UserRepository userRepository;
    @Mock PendingSignupRepository pendingRepository;
    @Mock SubscriptionRepository subscriptionRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock StripeGateway stripe;

    @InjectMocks BillingService service;

    @Test
    @DisplayName("startCheckout: guarda o cadastro pendente com hash e e-mail normalizado, e devolve a URL")
    void startCheckout_savesPendingAndReturnsUrl() {
        UUID pendingId = UUID.randomUUID();
        when(userRepository.findByEmail("novo@example.com")).thenReturn(Optional.empty());
        when(pendingRepository.findByEmail("novo@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("senha1234")).thenReturn("hash");
        when(pendingRepository.save(any(PendingSignup.class))).thenAnswer(inv -> {
            PendingSignup p = inv.getArgument(0);
            var id = PendingSignup.class.getDeclaredField("id");
            id.setAccessible(true);
            id.set(p, pendingId);
            return p;
        });
        when(stripe.createCheckoutSession(pendingId.toString(), "novo@example.com", null, "/create-account", Plan.STANDARD)).thenReturn("https://checkout.stripe.com/x");

        String url = service.startCheckout(new RegisterRequest(" Novo@Example.com ", "senha1234", Plan.STANDARD));

        assertThat(url).isEqualTo("https://checkout.stripe.com/x");
        var saved = ArgumentCaptor.forClass(PendingSignup.class);
        verify(pendingRepository).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("novo@example.com");
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("hash");
    }

    @Test
    @DisplayName("startCheckout: e-mail que já tem conta é recusado antes de ir ao Stripe")
    void startCheckout_rejectsExistingEmail() {
        when(userRepository.findByEmail("existe@example.com"))
                .thenReturn(Optional.of(new User("existe@example.com", "h", UserRole.USER)));

        assertThatThrownBy(() -> service.startCheckout(new RegisterRequest("existe@example.com", "senha1234", Plan.STANDARD)))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Email already registered");

        verifyNoInteractions(stripe);
        verify(pendingRepository, never()).save(any());
    }

    @Test
    @DisplayName("isCheckoutReady: só fica pronto quando pago e o webhook já gravou a assinatura da sessão")
    void isCheckoutReady_requiresPaidAndSubscriptionRow() {
        when(stripe.retrieveSession("cs_1")).thenReturn(new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(
                java.util.Map.of("payment_status", "paid", "subscription", "sub_1")));
        when(subscriptionRepository.findByStripeSubscriptionId("sub_1")).thenReturn(Optional.empty());
        assertThat(service.isCheckoutReady("cs_1")).isFalse();

        when(subscriptionRepository.findByStripeSubscriptionId("sub_1"))
                .thenReturn(Optional.of(new Subscription(UUID.randomUUID(), "cus_1", "sub_1", "active", Plan.STANDARD, null)));
        assertThat(service.isCheckoutReady("cs_1")).isTrue();
    }

    private static User userWithId(UUID id) throws Exception {
        User user = new User("lojista@example.com", "h", UserRole.USER);
        var field = User.class.getDeclaredField("id");
        field.setAccessible(true);
        field.set(user, id);
        return user;
    }

    @Test
    @DisplayName("startResubscribe: assinatura cancelada reaproveita o cliente do Stripe e marca a referência user:")
    void startResubscribe_whenCanceled_createsCheckoutForExistingCustomer() throws Exception {
        UUID id = UUID.randomUUID();
        User user = userWithId(id);
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "cus_1", "sub_old", "canceled", Plan.STANDARD, null)));
        when(stripe.createCheckoutSession("user:" + id, "lojista@example.com", "cus_1", "/assinatura", Plan.STANDARD))
                .thenReturn("https://checkout.stripe.com/re");

        assertThat(service.startResubscribe(user, null)).isEqualTo("https://checkout.stripe.com/re");
    }

    @Test
    @DisplayName("startResubscribe: sem assinatura anterior também pode assinar (cliente novo no Stripe)")
    void startResubscribe_withoutSubscription_usesEmail() throws Exception {
        UUID id = UUID.randomUUID();
        when(subscriptionRepository.findByUserId(id)).thenReturn(Optional.empty());
        when(stripe.createCheckoutSession("user:" + id, "lojista@example.com", null, "/assinatura", Plan.STANDARD)).thenReturn("u");

        assertThat(service.startResubscribe(userWithId(id), null)).isEqualTo("u");
    }

    @Test
    @DisplayName("startResubscribe: assinatura ativa ou em atraso não gera cobrança duplicada")
    void startResubscribe_rejectsNotEnded() throws Exception {
        UUID id = UUID.randomUUID();
        for (String status : new String[] {"active", "trialing", "past_due", "unpaid"}) {
            when(subscriptionRepository.findByUserId(id))
                    .thenReturn(Optional.of(new Subscription(id, "cus_1", "sub_1", status, Plan.STANDARD, null)));

            assertThatThrownBy(() -> service.startResubscribe(userWithId(id), null))
                    .as(status).isInstanceOf(IllegalArgumentException.class);
        }
        verifyNoInteractions(stripe);
    }

    @Test
    @DisplayName("subscriptionOf: sem assinatura ou cancelada → pode reassinar; ativa → não")
    void subscriptionOf_flagsResubscribe() throws Exception {
        UUID id = UUID.randomUUID();
        when(subscriptionRepository.findByUserId(id)).thenReturn(Optional.empty());
        assertThat(service.subscriptionOf(userWithId(id))).isEqualTo(new SubscriptionResponse(null, true, null, null, false));

        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "c", "s", "canceled", Plan.STANDARD, null)));
        assertThat(service.subscriptionOf(userWithId(id)).canResubscribe()).isTrue();

        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "c", "s", "active", Plan.STANDARD, null)));
        assertThat(service.subscriptionOf(userWithId(id)).canResubscribe()).isFalse();
    }

    @Test
    @DisplayName("startResubscribe: sem plano pedido repete o anterior; plano pedido vence")
    void startResubscribe_keepsOrOverridesPlan() throws Exception {
        UUID id = UUID.randomUUID();
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "cus_1", "sub_old", "canceled", Plan.ULTIMATE, null)));
        service.startResubscribe(userWithId(id), null);
        verify(stripe).createCheckoutSession("user:" + id, "lojista@example.com", "cus_1", "/assinatura", Plan.ULTIMATE);
        service.startResubscribe(userWithId(id), Plan.STANDARD);
        verify(stripe).createCheckoutSession("user:" + id, "lojista@example.com", "cus_1", "/assinatura", Plan.STANDARD);
    }

    @Test
    @DisplayName("upgradeUrl: só Padrão ativo troca para o Ultimate, na assinatura existente")
    void upgradeUrl_onlyActiveStandard() throws Exception {
        UUID id = UUID.randomUUID();
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "cus_1", "sub_1", "active", Plan.STANDARD, null)));
        when(stripe.createUpgradeSession("cus_1", "sub_1")).thenReturn("https://billing.stripe.com/up");
        assertThat(service.upgradeUrl(userWithId(id))).isEqualTo("https://billing.stripe.com/up");

        for (var s : new Subscription[] {
                new Subscription(id, "cus_1", "sub_1", "active", Plan.ULTIMATE, null),
                new Subscription(id, "cus_1", "sub_1", "canceled", Plan.STANDARD, null)}) {
            when(subscriptionRepository.findByUserId(id)).thenReturn(Optional.of(s));
            assertThatThrownBy(() -> service.upgradeUrl(userWithId(id))).isInstanceOf(IllegalArgumentException.class);
        }
    }

    @Test
    @DisplayName("subscriptionOf: Oportunidades só para ULTIMATE ativo ou ADMIN")
    void subscriptionOf_opportunitiesFlag() throws Exception {
        UUID id = UUID.randomUUID();
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "c", "s", "active", Plan.ULTIMATE, null)));
        assertThat(service.subscriptionOf(userWithId(id)).opportunities()).isTrue();
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "c", "s", "active", Plan.STANDARD, null)));
        assertThat(service.subscriptionOf(userWithId(id)).opportunities()).isFalse();
        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "c", "s", "canceled", Plan.ULTIMATE, null)));
        assertThat(service.subscriptionOf(userWithId(id)).opportunities()).isFalse();
    }
}
