package com.girorapido.api.admin.service;

import com.girorapido.api.admin.dto.AdminMetricsResponse;
import com.girorapido.api.admin.dto.AdminPage;
import com.girorapido.api.admin.dto.AdminUserRow;
import com.girorapido.api.admin.dto.AdminUserSort;
import com.girorapido.api.admin.repository.AdminRepository;
import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.service.AuthService;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;
import java.util.UUID;

@Service
public class AdminService {

    private static final int MAX_PAGE_SIZE = 100;

    private final AdminRepository adminRepository;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminService(AdminRepository adminRepository, UserRepository userRepository,
                        SubscriptionRepository subscriptionRepository, PasswordEncoder passwordEncoder) {
        this.adminRepository = adminRepository;
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public AdminMetricsResponse metrics() {
        return new AdminMetricsResponse(adminRepository.accountMetrics(), adminRepository.usageMetrics(),
                adminRepository.dataHealth());
    }

    public AdminPage<AdminUserRow> users(String search, int page, int size, AdminUserSort sort) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("Invalid page or size");
        }
        long total = adminRepository.countUsers(search);
        var content = adminRepository.findUsers(search, sort, size, (long) page * size);
        return new AdminPage<>(content, page, size, total, (int) Math.ceil(total / (double) size));
    }

    /** Cria conta de lojista já ativa, sem pagamento no Stripe. */
    @Transactional
    public AdminUserRow createUser(RegisterRequest request) {
        String email = AuthService.normalizeEmail(request.email());
        if (userRepository.findByEmail(email).isPresent()) {
            throw new IllegalArgumentException("Email already registered");
        }
        User user = userRepository.save(new User(email, passwordEncoder.encode(request.password()), UserRole.USER));
        Subscription subscription = subscriptionRepository.save(Subscription.byAdmin(user.getId(), request.plan()));
        return new AdminUserRow(user.getId(), user.getEmail(), user.getCreatedAt(), subscription.getPlan().name(),
                subscription.getStatus(), subscription.getSource().name(), null, true, null, 0, 0);
    }

    /** Desativa (sem apagar) ou reativa uma conta criada pelo admin. */
    @Transactional
    public void setActive(UUID userId, boolean active) {
        Subscription subscription = adminSubscription(userId);
        subscription.update(active ? "active" : "canceled", subscription.getPlan(), null);
    }

    @Transactional
    public void setPlan(UUID userId, Plan plan) {
        Subscription subscription = adminSubscription(userId);
        subscription.update(subscription.getStatus(), plan, null);
    }

    /** Conta paga no Stripe é gerida pelo Stripe: o admin não mexe nela por aqui. */
    private Subscription adminSubscription(UUID userId) {
        Subscription subscription = subscriptionRepository.findByUserId(userId)
                .orElseThrow(() -> new NoSuchElementException("Subscription not found"));
        if (subscription.getSource() != Subscription.Source.ADMIN) {
            throw new IllegalArgumentException("Account managed by Stripe");
        }
        return subscription;
    }
}
