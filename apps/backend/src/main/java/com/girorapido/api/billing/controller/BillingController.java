package com.girorapido.api.billing.controller;

import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.billing.dto.CheckoutStatusResponse;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.dto.SubscriptionResponse;
import com.girorapido.api.billing.dto.UrlResponse;
import com.girorapido.api.billing.service.BillingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Assinatura", description = "Cadastro com pagamento (Stripe Checkout) e portal de assinatura")
@RestController
@RequestMapping("/billing")
public class BillingController {

    private final BillingService billingService;

    public BillingController(BillingService billingService) {
        this.billingService = billingService;
    }

    @Operation(summary = "Iniciar cadastro com pagamento",
            description = "Valida o cadastro e devolve a URL do Stripe Checkout. A conta só é criada quando o pagamento é confirmado.")
    @PostMapping("/checkout")
    public UrlResponse checkout(@Valid @RequestBody RegisterRequest request) {
        return new UrlResponse(billingService.startCheckout(request));
    }

    @Operation(summary = "Estado do checkout", description = "ready=true quando o pagamento foi confirmado e a conta já existe")
    @GetMapping("/checkout-status")
    public CheckoutStatusResponse checkoutStatus(@RequestParam("session_id") String sessionId) {
        return new CheckoutStatusResponse(billingService.isCheckoutReady(sessionId));
    }

    @Operation(summary = "Portal de assinatura", description = "URL do portal do Stripe para o usuário logado gerenciar a assinatura")
    @PostMapping("/portal")
    public UrlResponse portal(@AuthenticationPrincipal User user) {
        return new UrlResponse(billingService.portalUrl(user));
    }

    @Operation(summary = "Upgrade para o Ultimate",
            description = "URL da página do Stripe que confirma a troca do plano Padrão ativo para o Ultimate (mesma assinatura, com prorata). O plano muda quando o webhook chega.")
    @PostMapping("/upgrade")
    public UrlResponse upgrade(@AuthenticationPrincipal User user) {
        return new UrlResponse(billingService.upgradeUrl(user));
    }

    @Operation(summary = "Situação da assinatura", description = "Status no Stripe e se o usuário precisa assinar de novo")
    @GetMapping("/subscription")
    public SubscriptionResponse subscription(@AuthenticationPrincipal User user) {
        return billingService.subscriptionOf(user);
    }

    @Operation(summary = "Assinar de novo",
            description = "Checkout para quem já tem conta e cuja assinatura acabou. Sem `plan`, repete o plano anterior. A assinatura é renovada pelo webhook.")
    @PostMapping("/resubscribe")
    public UrlResponse resubscribe(@AuthenticationPrincipal User user, @RequestParam(required = false) Plan plan) {
        return new UrlResponse(billingService.startResubscribe(user, plan));
    }
}
