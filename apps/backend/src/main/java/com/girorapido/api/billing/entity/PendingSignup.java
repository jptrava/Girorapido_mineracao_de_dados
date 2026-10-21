package com.girorapido.api.billing.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

/** Cadastro aguardando o pagamento. Vira {@code User} quando o webhook confirma o checkout. */
@Entity
@Table(name = "pending_signups")
public class PendingSignup {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected PendingSignup() {}

    public PendingSignup(String email, String passwordHash) {
        this.email = email;
        this.passwordHash = passwordHash;
    }

    public UUID getId() { return id; }
    public String getEmail() { return email; }
    public String getPasswordHash() { return passwordHash; }

    /** Retentativa com o mesmo e-mail: vale a senha mais recente. */
    public void refresh(String passwordHash) {
        this.passwordHash = passwordHash;
        this.createdAt = Instant.now();
    }
}
