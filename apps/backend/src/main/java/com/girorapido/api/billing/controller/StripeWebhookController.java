package com.girorapido.api.billing.controller;

import com.girorapido.api.billing.service.StripeWebhookService;
import com.stripe.exception.SignatureVerificationException;
import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@Hidden
@RestController
@RequestMapping("/billing")
public class StripeWebhookController {

    private final StripeWebhookService webhookService;

    public StripeWebhookController(StripeWebhookService webhookService) {
        this.webhookService = webhookService;
    }

    /** Público, mas só aceita corpo com assinatura Stripe válida (corpo cru: a assinatura cobre os bytes). */
    @PostMapping("/webhook")
    public ResponseEntity<Void> webhook(@RequestBody String payload,
                                        @RequestHeader(value = "Stripe-Signature", required = false) String signature) {
        if (signature == null) {
            return ResponseEntity.badRequest().build();
        }
        try {
            webhookService.handle(payload, signature);
            return ResponseEntity.ok().build();
        } catch (SignatureVerificationException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}
