package com.girorapido.api.admin;

import com.girorapido.api.admin.dto.AdminUserSort;
import com.girorapido.api.admin.repository.AdminRepository;
import com.girorapido.api.admin.service.AdminService;
import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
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
@DisplayName("AdminService – unitário")
class AdminServiceTest {

    @Mock AdminRepository adminRepository;
    @Mock UserRepository userRepository;
    @Mock SubscriptionRepository subscriptionRepository;
    @Mock PasswordEncoder passwordEncoder;

    private AdminService service() {
        return new AdminService(adminRepository, userRepository, subscriptionRepository, passwordEncoder);
    }

    @Test
    @DisplayName("createUser: cria USER com hash e assinatura ADMIN ativa no plano pedido")
    void createUser_grantsActiveSubscription() {
        when(userRepository.findByEmail("novo@loja.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("senha1234")).thenReturn("hash");
        when(userRepository.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(i -> i.getArgument(0));

        var row = service().createUser(new RegisterRequest(" Novo@Loja.com ", "senha1234", Plan.ULTIMATE));

        var user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        assertThat(user.getValue().getRole()).isEqualTo(UserRole.USER);
        assertThat(user.getValue().getPasswordHash()).isEqualTo("hash");
        assertThat(row.email()).isEqualTo("novo@loja.com");
        assertThat(row.plan()).isEqualTo("ULTIMATE");
        assertThat(row.source()).isEqualTo("ADMIN");
        assertThat(row.active()).isTrue();
    }

    @Test
    @DisplayName("createUser: e-mail existente é recusado sem criar nada")
    void createUser_duplicate() {
        when(userRepository.findByEmail("a@b.com")).thenReturn(Optional.of(new User("a@b.com", "h", UserRole.USER)));
        assertThatThrownBy(() -> service().createUser(new RegisterRequest("a@b.com", "senha1234", Plan.STANDARD)))
                .isInstanceOf(IllegalArgumentException.class);
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("setActive/setPlan: mexem em conta do admin; conta do Stripe é recusada")
    void adminOnlyAccounts() {
        UUID id = UUID.randomUUID();
        var granted = Subscription.byAdmin(id, Plan.STANDARD);
        when(subscriptionRepository.findByUserId(id)).thenReturn(Optional.of(granted));

        service().setPlan(id, Plan.ULTIMATE);
        assertThat(granted.getPlan()).isEqualTo(Plan.ULTIMATE);
        service().setActive(id, false);
        assertThat(granted.isActive()).isFalse();
        service().setActive(id, true);
        assertThat(granted.isActive()).isTrue();

        when(subscriptionRepository.findByUserId(id))
                .thenReturn(Optional.of(new Subscription(id, "cus", "sub", "active", Plan.STANDARD, null)));
        assertThatThrownBy(() -> service().setActive(id, false)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("users: tamanho de página inválido é recusado")
    void users_validatesPaging() {
        assertThatThrownBy(() -> service().users(null, 0, 1000, AdminUserSort.CREATED)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service().users(null, -1, 20, AdminUserSort.CREATED)).isInstanceOf(IllegalArgumentException.class);
    }
}
