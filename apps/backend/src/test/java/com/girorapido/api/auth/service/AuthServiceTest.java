package com.girorapido.api.auth.service;

import com.girorapido.api.auth.dto.AuthResponse;
import com.girorapido.api.auth.dto.LoginRequest;
import com.girorapido.api.auth.dto.RegisterRequest;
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

    @Mock UserRepository    userRepository;
    @Mock PasswordEncoder   passwordEncoder;
    @Mock JwtService        jwtService;

    @InjectMocks
    AuthService authService;

    // ------------------------------------------------------------------ //
    //  register()                                                          //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("register(): cria usuário com role USER quando e-mail não está cadastrado")
    void register_createsUserWithRoleUser() {
        RegisterRequest request = new RegisterRequest("novo@example.com", "senha123");

        when(userRepository.findByEmail("novo@example.com")).thenReturn(Optional.empty());
        when(passwordEncoder.encode("senha123")).thenReturn("hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        User result = authService.register(request);

        assertThat(result.getEmail()).isEqualTo("novo@example.com");
        assertThat(result.getPasswordHash()).isEqualTo("hashed");
        assertThat(result.getRole()).isEqualTo(UserRole.USER);
        verify(userRepository).save(any(User.class));
    }

    @Test
    @DisplayName("register(): lança IllegalArgumentException quando e-mail já está registrado")
    void register_throwsWhenEmailAlreadyExists() {
        RegisterRequest request = new RegisterRequest("existente@example.com", "senha123");
        User existing = new User("existente@example.com", "hashed", UserRole.USER);

        when(userRepository.findByEmail("existente@example.com")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> authService.register(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("already registered");

        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("register(): chama passwordEncoder.encode() com a senha em texto plano")
    void register_encodesPasswordBeforeSaving() {
        RegisterRequest request = new RegisterRequest("user@example.com", "minhasenha");

        when(userRepository.findByEmail(anyString())).thenReturn(Optional.empty());
        when(passwordEncoder.encode("minhasenha")).thenReturn("encoded");
        when(userRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        authService.register(request);

        verify(passwordEncoder).encode("minhasenha");
    }

    // ------------------------------------------------------------------ //
    //  login()                                                             //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("login(): retorna AuthResponse com token para credenciais válidas")
    void login_returnsTokenForValidCredentials() {
        LoginRequest request = new LoginRequest("user@example.com", "senha123");
        User user = new User("user@example.com", "hashed", UserRole.USER);

        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("senha123", "hashed")).thenReturn(true);
        when(jwtService.generateToken(user)).thenReturn("jwt.token.here");

        AuthResponse response = authService.login(request);

        assertThat(response.token()).isEqualTo("jwt.token.here");
    }

    @Test
    @DisplayName("login(): lança IllegalArgumentException quando e-mail não existe")
    void login_throwsWhenEmailNotFound() {
        LoginRequest request = new LoginRequest("naoexiste@example.com", "senha123");

        when(userRepository.findByEmail("naoexiste@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid credentials");
    }

    @Test
    @DisplayName("login(): lança IllegalArgumentException quando senha está incorreta")
    void login_throwsWhenPasswordIsWrong() {
        LoginRequest request = new LoginRequest("user@example.com", "errada");
        User user = new User("user@example.com", "hashed", UserRole.USER);

        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("errada", "hashed")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid credentials");

        // token nunca deve ser gerado em falha de senha
        verify(jwtService, never()).generateToken(any());
    }

    @Test
    @DisplayName("login(): não revela se o e-mail existe ou não (mesma mensagem para ambos os erros)")
    void login_sameErrorMessageForEmailAndPasswordFailure() {
        LoginRequest badEmail    = new LoginRequest("x@x.com", "senha");
        LoginRequest badPassword = new LoginRequest("user@example.com", "errada");
        User user = new User("user@example.com", "hashed", UserRole.USER);

        when(userRepository.findByEmail("x@x.com")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("user@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("errada", "hashed")).thenReturn(false);

        String msgEmail    = catchThrowableOfType(() -> authService.login(badEmail),    IllegalArgumentException.class).getMessage();
        String msgPassword = catchThrowableOfType(() -> authService.login(badPassword), IllegalArgumentException.class).getMessage();

        assertThat(msgEmail).isEqualTo(msgPassword);
    }
}
