package com.girorapido.api.auth.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.api.auth.dto.AuthResponse;
import com.girorapido.api.auth.dto.LoginRequest;
import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("AuthController – unitário")
class AuthControllerTest {

    @Mock
    private AuthService authService;

    @InjectMocks
    private AuthController authController;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(authController).build();
    }

    private User createMockUser(UUID id, String email, UserRole role) {
        try {
            User user = new User(email, "hashed_pw", role);
            var idField = User.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(user, id);
            return user;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    @DisplayName("register(): método direto retorna 201 Created com UserResponse")
    void register_directMethodCall_returnsCreated() {
        UUID id = UUID.randomUUID();
        User user = createMockUser(id, "joao@example.com", UserRole.USER);
        RegisterRequest request = new RegisterRequest("joao@example.com", "senha1234");

        when(authService.register(request)).thenReturn(user);

        ResponseEntity<AuthController.UserResponse> response = authController.register(request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().id()).isEqualTo(id);
        assertThat(response.getBody().email()).isEqualTo("joao@example.com");
        assertThat(response.getBody().role()).isEqualTo("USER");
        verify(authService).register(request);
    }

    @Test
    @DisplayName("POST /auth/register: HTTP 201 Created com corpo serializado corretamente")
    void register_viaMockMvc_returns201WithJson() throws Exception {
        UUID id = UUID.randomUUID();
        User user = createMockUser(id, "joao@example.com", UserRole.USER);
        RegisterRequest request = new RegisterRequest("joao@example.com", "senha1234");

        when(authService.register(any(RegisterRequest.class))).thenReturn(user);

        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.email").value("joao@example.com"))
                .andExpect(jsonPath("$.role").value("USER"));
    }

    @Test
    @DisplayName("POST /auth/register: HTTP 400 quando email é inválido")
    void register_viaMockMvc_returns400ForInvalidEmail() throws Exception {
        RegisterRequest request = new RegisterRequest("invalid-email", "senha1234");

        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /auth/register: HTTP 400 quando senha tem menos de 8 caracteres")
    void register_viaMockMvc_returns400ForShortPassword() throws Exception {
        RegisterRequest request = new RegisterRequest("joao@example.com", "short");

        mockMvc.perform(post("/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("login(): método direto retorna 200 OK com AuthResponse")
    void login_directMethodCall_returnsOk() {
        LoginRequest request = new LoginRequest("joao@example.com", "senha1234");
        AuthResponse authResponse = new AuthResponse("jwt.sample.token");

        when(authService.login(request)).thenReturn(authResponse);

        ResponseEntity<AuthResponse> response = authController.login(request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().token()).isEqualTo("jwt.sample.token");
        verify(authService).login(request);
    }

    @Test
    @DisplayName("POST /auth/login: HTTP 200 OK com token serializado")
    void login_viaMockMvc_returns200WithToken() throws Exception {
        LoginRequest request = new LoginRequest("joao@example.com", "senha1234");
        AuthResponse authResponse = new AuthResponse("jwt.sample.token");

        when(authService.login(any(LoginRequest.class))).thenReturn(authResponse);

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("jwt.sample.token"));
    }

    @Test
    @DisplayName("POST /auth/login: HTTP 400 quando campos obrigatórios estão em branco")
    void login_viaMockMvc_returns400ForBlankFields() throws Exception {
        LoginRequest request = new LoginRequest("", "");

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }
}
