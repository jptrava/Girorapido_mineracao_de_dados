package com.girorapido.api.auth.security;

import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes unitários de {@link JwtService} — pura JVM, sem Spring.
 * A chave precisa ter ≥ 256 bits (32 bytes) para HMAC-SHA256 (JJWT 0.12+).
 */
@DisplayName("JwtService – unitário")
class JwtServiceTest {

    private static final String SECRET     = "test-secret-key-with-32-bytes!!!"; // 32 bytes exatos
    private static final long   EXPIRATION = 3_600_000L;                         // 1 hora

    private JwtService jwtService;
    private User       user;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, EXPIRATION);
        user = new User("joao@example.com", "hashed", UserRole.USER);
    }

    // ------------------------------------------------------------------ //
    //  generateToken                                                       //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("generateToken(): retorna string não-nula e não-vazia")
    void generateToken_returnsNonBlankString() {
        assertThat(jwtService.generateToken(user)).isNotBlank();
    }

    @Test
    @DisplayName("generateToken(): subject é o e-mail do usuário")
    void generateToken_subjectIsEmail() {
        String token = jwtService.generateToken(user);
        assertThat(jwtService.extractUsername(token)).isEqualTo("joao@example.com");
    }

    // ------------------------------------------------------------------ //
    //  extractUsername                                                     //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("extractUsername(): retorna subject correto de token válido")
    void extractUsername_returnsCorrectSubject() {
        String token = jwtService.generateToken(user);
        assertThat(jwtService.extractUsername(token)).isEqualTo(user.getEmail());
    }

    @Test
    @DisplayName("extractUsername(): lança JwtException para token mal-formado")
    void extractUsername_throwsForMalformedToken() {
        assertThatThrownBy(() -> jwtService.extractUsername("not.a.jwt"))
                .isInstanceOf(JwtException.class);
    }

    @Test
    @DisplayName("extractUsername(): lança JwtException para token assinado com chave diferente")
    void extractUsername_throwsForWrongSignature() {
        JwtService other = new JwtService("other-secret-key-with-32-bytes!!", EXPIRATION);
        String alienToken = other.generateToken(user);
        assertThatThrownBy(() -> jwtService.extractUsername(alienToken))
                .isInstanceOf(JwtException.class);
    }

    // ------------------------------------------------------------------ //
    //  isTokenValid                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("isTokenValid(): true para token válido do mesmo usuário")
    void isTokenValid_trueForValidTokenAndMatchingUser() {
        String token = jwtService.generateToken(user);
        assertThat(jwtService.isTokenValid(token, user)).isTrue();
    }

    @Test
    @DisplayName("isTokenValid(): false para token de outro usuário")
    void isTokenValid_falseForDifferentUser() {
        String token = jwtService.generateToken(user);
        User other = new User("outro@example.com", "hashed", UserRole.USER);
        assertThat(jwtService.isTokenValid(token, other)).isFalse();
    }

    @Test
    @DisplayName("isTokenValid(): token expirado não é aceito")
    void isTokenValid_falseForExpiredToken() {
        JwtService shortLived = new JwtService(SECRET, -1L); // já nasce expirado
        String expired = shortLived.generateToken(user);

        // JJWT 0.12+ lança ExpiredJwtException ao parsear — comportamento correto
        boolean valid;
        try {
            valid = jwtService.isTokenValid(expired, user);
        } catch (ExpiredJwtException e) {
            valid = false;
        }
        assertThat(valid).isFalse();
    }

    @Test
    @DisplayName("isTokenValid(): funciona para usuário ADMIN")
    void isTokenValid_worksForAdmin() {
        User admin = new User("admin@example.com", "hashed", UserRole.ADMIN);
        String token = jwtService.generateToken(admin);
        assertThat(jwtService.isTokenValid(token, admin)).isTrue();
        assertThat(jwtService.extractUsername(token)).isEqualTo("admin@example.com");
    }
}
