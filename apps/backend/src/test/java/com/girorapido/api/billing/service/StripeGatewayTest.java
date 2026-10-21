package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.net.Webhook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("StripeGateway – assinatura do webhook")
class StripeGatewayTest {

    private static final String SECRET = "whsec_teste";
    private final StripeGateway gateway =
            new StripeGateway(new ObjectMapper(), "sk_test_x", SECRET, "", "http://localhost:5173");

    private static String sign(String payload, long timestamp) throws Exception {
        String sig = Webhook.Util.computeHmacSha256(SECRET, timestamp + "." + payload);
        return "t=" + timestamp + ",v1=" + sig;
    }

    @Test
    @DisplayName("assinatura correta devolve o evento")
    void validSignature() throws Exception {
        String payload = "{\"id\":\"evt_1\",\"type\":\"customer.subscription.updated\",\"object\":\"event\"}";

        var event = gateway.verifyEvent(payload, sign(payload, System.currentTimeMillis() / 1000));

        assertThat(event.path("id").asText()).isEqualTo("evt_1");
    }

    @Test
    @DisplayName("corpo adulterado é recusado")
    void tamperedPayload() throws Exception {
        String payload = "{\"id\":\"evt_1\",\"object\":\"event\"}";
        String header = sign(payload, System.currentTimeMillis() / 1000);

        assertThatThrownBy(() -> gateway.verifyEvent(payload.replace("evt_1", "evt_2"), header))
                .isInstanceOf(SignatureVerificationException.class);
    }

    @Test
    @DisplayName("sem secret configurado → indisponível (nunca aceita sem verificar)")
    void noSecret() {
        var unconfigured = new StripeGateway(new ObjectMapper(), "", "", "", "http://localhost:5173");

        assertThatThrownBy(() -> unconfigured.verifyEvent("{}", "t=1,v1=x"))
                .isInstanceOf(BillingUnavailableException.class);
    }
}
