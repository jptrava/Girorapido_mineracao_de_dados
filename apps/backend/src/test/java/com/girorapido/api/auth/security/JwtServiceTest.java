package com.girorapido.api.auth.security;

import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes unitários de {@link JwtService} — sem Spring, sem mocks.
 *
 * <p>A chave usada precisa ter mínimo de 256 bits (32 bytes) para HMAC-SHA256.
 */
@DisplayName("JwtService – unitário")
class JwtServiceTest {

    // 32 bytes exatos = 256 bits — mínimo exigido pelo JJWT 0.12+ para HS256
    private static final String SECRET  = "test-secret-key-with-32-bytes!!!";
    private static final long EXPIRATION = 3_600_000L; // 1 hora

    private JwtService jwtService;
    private User user;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService(SECRET, EXPIRATION);
        user = new User("joao@example.com", "hashed", UserRole.USER);
    }

    // ------------------------------------------------------------------ //
    //  generateToken                                                       //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("generateToken(): retorna uma string não-nula e não-vazia")
    void generateToken_returnsNonEmptyString() {
        String token = jwtService.generateToken(user);

        assertThat(token).isNotBlank();
    }

    @Test
    @DisplayName("generateToken(): token contém o email do usuário como subject")
    void generateToken_tokenContainsEmail() {
        String token = jwtService.generateToken(user);

        assertThat(jwtService.extractUsername(token)).isEqualTo("joao@example.com");
    }

    // ------------------------------------------------------------------ //
    //  extractUsername                                                     //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("extractUsername(): retorna o subject correto de um token válido")
    void extractUsername_returnsCorrectSubject() {
        String token = jwtService.generateToken(user);

        assertThat(jwtService.extractUsername(token)).isEqualTo(user.getEmail());
    }

    @Test
    @DisplayName("extractUsername(): lança exceção para token mal-formado")
    void extractUsername_throwsForMalformedToken() {
        assertThatThrownBy(() -> jwtService.extractUsername("not.a.jwt"))
                .isInstanceOf(JwtException.class);
    }

    @Test
    @DisplayName("extractUsername(): lança exceção para token assinado com chave diferente")
    void extractUsername_throwsForWrongSignature() {
        JwtService otherService = new JwtService("other-secret-key-with-32-bytes!!", EXPIRATION);
        String tokenFromOther = otherService.generateToken(user);

        assertThatThrownBy(() -> jwtService.extractUsername(tokenFromOther))
                .isInstanceOf(JwtException.class);
    }

    // ------------------------------------------------------------------ //
    //  isTokenValid                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("isTokenValid(): retorna true para token válido e usuário correspondente")
    void isTokenValid_returnsTrue_forValidTokenAndMatchingUser() {
        String token = jwtService.generateToken(user);

        assertThat(jwtService.isTokenValid(token, user)).isTrue();
    }

    @Test
    @DisplayName("isTokenValid(): retorna false para token de outro usuário")
    void isTokenValid_returnsFalse_forDifferentUser() {
        String token = jwtService.generateToken(user);
        User otherUser = new User("outro@example.com", "hashed", UserRole.USER);

        assertThat(jwtService.isTokenValid(token, otherUser)).isFalse();
    }

    @Test
    @DisplayName("isTokenValid(): token expirado não é aceito (retorna false ou lança exceção)")
    void isTokenValid_returnsFalse_forExpiredToken() {
        // expiration = -1ms → token nasce já expirado
        JwtService shortLivedService = new JwtService(SECRET, -1L);
        String expiredToken = shortLivedService.generateToken(user);

        // JJWT 0.12+ lança ExpiredJwtException ao fazer o parse do token expirado.
        // isTokenValid() não é o lugar certo para capturar isso — o filtro de
        // autenticação (JwtAuthenticationFilter) usa try/catch para ignorar a exceção.
        // Aqui verificamos que um token expirado NÃO resulta em validação bem-sucedida.
        boolean valid;
        try {
            valid = jwtService.isTokenValid(expiredToken, user);
        } catch (io.jsonwebtoken.ExpiredJwtException e) {
            // comportamento correto: expirado = não aceito
            valid = false;
        }
        assertThat(valid).isFalse();
    }

    @Test
    @DisplayName("isTokenValid(): usuários ADMIN também geram token válido")
    void isTokenValid_worksForAdminRole() {
        User admin = new User("admin@example.com", "hashed", UserRole.ADMIN);
        String token = jwtService.generateToken(admin);

        assertThat(jwtService.isTokenValid(token, admin)).isTrue();
        assertThat(jwtService.extractUsername(token)).isEqualTo("admin@example.com");
    }
}
