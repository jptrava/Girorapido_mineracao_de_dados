package com.girorapido.api.auth.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.api.auth.config.PasswordConfig;
import com.girorapido.api.auth.dto.AuthResponse;
import com.girorapido.api.auth.dto.LoginRequest;
import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.security.JwtAuthenticationFilter;
import com.girorapido.api.auth.security.JwtService;
import com.girorapido.api.auth.security.SecurityConfig;
import com.girorapido.api.auth.service.AuthService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Testes de controller de {@link AuthController} com {@code @WebMvcTest}.
 *
 * <p>Importa a {@link SecurityConfig} real para que o endpoint {@code /auth/**}
 * seja tratado como {@code permitAll()} e o CSRF esteja desabilitado
 * (conforme configurado na aplicação).
 */
@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, PasswordConfig.class, JwtAuthenticationFilter.class})
@org.springframework.test.context.ActiveProfiles("test")
@DisplayName("AuthController – WebMvcTest")
class AuthControllerTest {

    @Autowired MockMvc      mockMvc;
    @Autowired ObjectMapper mapper;

    @MockBean AuthService    authService;
    @MockBean JwtService     jwtService;
    @MockBean UserRepository userRepository;

    // ------------------------------------------------------------------ //
    //  POST /auth/register                                                 //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("POST /auth/register: 201 com UserResponse para dados válidos")
    void register_returns201WithUserResponse() throws Exception {
        UUID id = UUID.randomUUID();
        User savedUser = mockUserWithId(id, "joao@example.com", UserRole.USER);

        when(authService.register(any(RegisterRequest.class))).thenReturn(savedUser);

        mockMvc.perform(post("/auth/register")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new RegisterRequest("joao@example.com", "senha1234"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("joao@example.com"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.id").value(id.toString()));
    }

    @Test
    @DisplayName("POST /auth/register: 400 quando e-mail é inválido")
    void register_returns400_forInvalidEmail() throws Exception {
        mockMvc.perform(post("/auth/register")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new RegisterRequest("nao-e-email", "senha1234"))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(authService);
    }

    @Test
    @DisplayName("POST /auth/register: 400 quando senha é muito curta (< 8 chars)")
    void register_returns400_forShortPassword() throws Exception {
        mockMvc.perform(post("/auth/register")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new RegisterRequest("joao@example.com", "123"))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(authService);
    }

    @Test
    @DisplayName("POST /auth/register: 400 quando campos estão em branco")
    void register_returns400_forBlankFields() throws Exception {
        mockMvc.perform(post("/auth/register")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /auth/register: service lança exceção quando email já existe")
    void register_returns500_whenEmailAlreadyExists() throws Exception {
        when(authService.register(any())).thenThrow(new IllegalArgumentException("Email already registered"));

        // Sem @ControllerAdvice, MockMvc propaga a NestedServletException.
        // Verificamos que a causa é a IllegalArgumentException do service.
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new RegisterRequest("existe@example.com", "senha1234"))))
                        .andExpect(status().isOk()) // nunca chega aqui
        ).hasRootCauseInstanceOf(IllegalArgumentException.class)
         .hasRootCauseMessage("Email already registered");
    }

    // ------------------------------------------------------------------ //
    //  POST /auth/login                                                    //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("POST /auth/login: 200 com token para credenciais válidas")
    void login_returns200WithToken() throws Exception {
        when(authService.login(any(LoginRequest.class)))
                .thenReturn(new AuthResponse("jwt.token.here"));

        mockMvc.perform(post("/auth/login")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new LoginRequest("joao@example.com", "senha1234"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("jwt.token.here"));
    }

    @Test
    @DisplayName("POST /auth/login: 400 quando e-mail é inválido")
    void login_returns400_forInvalidEmail() throws Exception {
        mockMvc.perform(post("/auth/login")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new LoginRequest("invalido", "senha1234"))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(authService);
    }

    @Test
    @DisplayName("POST /auth/login: 400 quando password está em branco")
    void login_returns400_forBlankPassword() throws Exception {
        mockMvc.perform(post("/auth/login")
                        
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                new LoginRequest("joao@example.com", ""))))
                .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ //
    //  Helper                                                              //
    // ------------------------------------------------------------------ //

    /**
     * Cria um {@link User} via reflexão com UUID pré-definido
     * (o campo {@code id} é gerenciado pelo JPA).
     */
    private static User mockUserWithId(UUID id, String email, UserRole role) {
        try {
            User user = new User(email, "hashed", role);
            var idField = User.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(user, id);
            return user;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
