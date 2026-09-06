package com.girorapido.api;

import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Teste de smoke do contexto completo.
 * Desabilitado em CI unitário — requer datasource e variáveis de ambiente.
 * Use os testes de fatia (@WebMvcTest, @DataJpaTest) para cobertura sem infra.
 */
@Disabled("Requires full datasource — run manually with env vars or via integration profile")
@SpringBootTest
public class ApiApplicationTests {

    @Test
    void contextLoads() {
    }
}
