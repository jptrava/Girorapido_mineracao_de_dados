package com.girorapido.api.auth.service;

import com.girorapido.api.auth.dto.AuthResponse;
import com.girorapido.api.auth.dto.LoginRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.security.JwtService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Testes unitários de {@link AuthService} com Mockito.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("AuthService – unitário")
class AuthServiceTest {

    @Mock UserRepository  userRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock JwtService      jwtService;

    @InjectMocks AuthService authService;

    // ------------------------------------------------------------------ //
    //  login()                                                             //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("login(): retorna AuthResponse com token para credenciais válidas")
    void login_returnsToken() {
        User user = new User("user@example.com", "hashed", UserRole.USER);
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("senha123", "hashed")).thenReturn(true);
        when(jwtService.generateToken(user)).thenReturn("jwt.token.here");

        AuthResponse response = authService.login(new LoginRequest("user@example.com", "senha123"));

        assertThat(response.token()).isEqualTo("jwt.token.here");
    }

    @Test
    @DisplayName("login(): e-mail é normalizado (espaços e maiúsculas) antes da busca")
    void login_normalizesEmail() {
        User user = new User("user@example.com", "hashed", UserRole.USER);
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("senha123", "hashed")).thenReturn(true);
        when(jwtService.generateToken(user)).thenReturn("jwt");

        assertThat(authService.login(new LoginRequest("  User@Example.COM ", "senha123")).token()).isEqualTo("jwt");
    }

    @Test
    @DisplayName("login(): lança IllegalArgumentException quando e-mail não existe")
    void login_throwsWhenEmailNotFound() {
        when(userRepository.findByEmail("x@x.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(new LoginRequest("x@x.com", "senha")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid credentials");
    }

    @Test
    @DisplayName("login(): lança IllegalArgumentException quando senha está errada")
    void login_throwsWhenPasswordWrong() {
        User user = new User("user@example.com", "hashed", UserRole.USER);
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("errada", "hashed")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(new LoginRequest("user@example.com", "errada")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid credentials");

        verify(jwtService, never()).generateToken(any());
    }

    @Test
    @DisplayName("login(): mesma mensagem de erro para e-mail e senha incorretos (não vaza info)")
    void login_sameErrorMessageForEmailAndPasswordFailure() {
        User user = new User("user@example.com", "hashed", UserRole.USER);
        when(userRepository.findByEmail("x@x.com")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("errada", "hashed")).thenReturn(false);

        String msgEmail    = catchThrowableOfType(
                () -> authService.login(new LoginRequest("x@x.com", "senha")),
                IllegalArgumentException.class).getMessage();
        String msgPassword = catchThrowableOfType(
                () -> authService.login(new LoginRequest("user@example.com", "errada")),
                IllegalArgumentException.class).getMessage();

        assertThat(msgEmail).isEqualTo(msgPassword);
    }
}
