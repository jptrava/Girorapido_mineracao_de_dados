package com.girorapido.api.auth.security;

import com.girorapido.api.access.service.AccessTracker;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("JwtAuthenticationFilter – unitário")
class JwtAuthenticationFilterTest {

    @Mock
    private JwtService jwtService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private SubscriptionRepository subscriptionRepository;

    @Mock
    private AccessTracker accessTracker;

    @Mock
    private HttpServletRequest request;

    @Mock
    private HttpServletResponse response;

    @Mock
    private FilterChain filterChain;

    @InjectMocks
    private JwtAuthenticationFilter filter;

    @BeforeEach
    @AfterEach
    void cleanSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("doFilterInternal: sem header Authorization continua o filterChain sem autenticar")
    void shouldContinueChainWhenNoAuthorizationHeader() throws ServletException, IOException {
        when(request.getHeader("Authorization")).thenReturn(null);

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(filterChain).doFilter(request, response);
        verifyNoInteractions(jwtService, userRepository);
    }

    @Test
    @DisplayName("doFilterInternal: header sem prefixo Bearer continua o filterChain sem autenticar")
    void shouldContinueChainWhenHeaderDoesNotStartWithBearer() throws ServletException, IOException {
        when(request.getHeader("Authorization")).thenReturn("Basic dXNlcjpwYXNz");

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(filterChain).doFilter(request, response);
        verifyNoInteractions(jwtService, userRepository);
    }

    @Test
    @DisplayName("doFilterInternal: token Bearer válido autentica o usuário no SecurityContext")
    void shouldAuthenticateWhenTokenIsValid() throws ServletException, IOException {
        String token = "valid.jwt.token";
        String email = "joao@example.com";
        User user = new User(email, "hash", UserRole.USER);

        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        when(jwtService.extractUsername(token)).thenReturn(email);
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(jwtService.isTokenValid(token, user)).thenReturn(true);

        filter.doFilterInternal(request, response, filterChain);

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication).isNotNull();
        assertThat(authentication.getPrincipal()).isEqualTo(user);
        assertThat(authentication.getAuthorities())
                .extracting("authority")
                .containsExactly("ROLE_USER");

        verify(filterChain).doFilter(request, response);
    }

    @Test
    @DisplayName("doFilterInternal: não autentica se usuário não for encontrado no repositório")
    void shouldNotAuthenticateWhenUserNotFound() throws ServletException, IOException {
        String token = "some.jwt.token";
        String email = "notfound@example.com";

        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        when(jwtService.extractUsername(token)).thenReturn(email);
        when(userRepository.findByEmail(email)).thenReturn(Optional.empty());

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(filterChain).doFilter(request, response);
    }

    @Test
    @DisplayName("doFilterInternal: não autentica se token for inválido para o usuário")
    void shouldNotAuthenticateWhenTokenIsInvalid() throws ServletException, IOException {
        String token = "invalid.token";
        String email = "user@example.com";
        User user = new User(email, "hash", UserRole.USER);

        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        when(jwtService.extractUsername(token)).thenReturn(email);
        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(jwtService.isTokenValid(token, user)).thenReturn(false);

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(filterChain).doFilter(request, response);
    }

    @Test
    @DisplayName("doFilterInternal: silencia exceções de JWT e prossegue o filterChain")
    void shouldCatchExceptionAndContinueChain() throws ServletException, IOException {
        String token = "malformed.jwt.token";

        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        when(jwtService.extractUsername(token)).thenThrow(new JwtException("Malformed token"));

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(filterChain).doFilter(request, response);
        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("doFilterInternal: não sobrescreve autenticação se já existir no SecurityContext")
    void shouldNotAuthenticateIfAlreadyAuthenticated() throws ServletException, IOException {
        String token = "token";
        var existingAuth = new UsernamePasswordAuthenticationToken("alreadyAuth", null);
        SecurityContextHolder.getContext().setAuthentication(existingAuth);

        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        when(jwtService.extractUsername(token)).thenReturn("user@example.com");

        filter.doFilterInternal(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isSameAs(existingAuth);
        verify(filterChain).doFilter(request, response);
        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("doFilterInternal: lojista consultando /ranking registra acesso")
    void shouldTrackAccessForUserOnRanking() throws ServletException, IOException {
        User user = authenticate(UserRole.USER, "/ranking/overview");

        filter.doFilterInternal(request, response, filterChain);

        verify(accessTracker).track(user.getId());
        verify(filterChain).doFilter(request, response);
    }

    @Test
    @DisplayName("doFilterInternal: admin e rotas fora do ranking não contam como acesso")
    void shouldNotTrackAdminOrOtherRoutes() throws ServletException, IOException {
        authenticate(UserRole.ADMIN, "/ranking");
        filter.doFilterInternal(request, response, filterChain);

        SecurityContextHolder.clearContext();
        authenticate(UserRole.USER, "/billing/subscription");
        filter.doFilterInternal(request, response, filterChain);

        SecurityContextHolder.clearContext();
        authenticate(UserRole.USER, "/rankingx");
        filter.doFilterInternal(request, response, filterChain);

        verifyNoInteractions(accessTracker);
    }

    private User authenticate(UserRole role, String uri) {
        String token = "valid.jwt.token";
        User user = new User("lojista@example.com", "hash", role);
        when(request.getHeader("Authorization")).thenReturn("Bearer " + token);
        lenient().when(request.getRequestURI()).thenReturn(uri);
        when(jwtService.extractUsername(token)).thenReturn(user.getEmail());
        when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(jwtService.isTokenValid(token, user)).thenReturn(true);
        return user;
    }
}
