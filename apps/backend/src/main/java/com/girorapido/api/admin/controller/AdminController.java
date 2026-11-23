package com.girorapido.api.admin.controller;

import com.girorapido.api.admin.dto.*;
import com.girorapido.api.admin.service.AdminService;
import com.girorapido.api.auth.dto.RegisterRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Tag(name = "Admin", description = "Painel do administrador: métricas, contas e criação de contas sem Stripe (exige ROLE_ADMIN)")
@RestController
@RequestMapping("/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @Operation(summary = "Métricas de contas e saúde dos dados")
    @GetMapping("/metrics")
    public AdminMetricsResponse metrics() {
        return adminService.metrics();
    }

    @Operation(summary = "Contas de lojista, paginadas",
            description = "search filtra por trecho do e-mail; sort = CREATED (mais novas primeiro) ou LAST_ACCESS (acesso mais recente primeiro)")
    @GetMapping("/users")
    public AdminPage<AdminUserRow> users(@RequestParam(required = false) String search,
                                         @RequestParam(defaultValue = "0") int page,
                                         @RequestParam(defaultValue = "20") int size,
                                         @RequestParam(defaultValue = "CREATED") AdminUserSort sort) {
        return adminService.users(search, page, size, sort);
    }

    @Operation(summary = "Criar conta sem pagamento", description = "Conta ativa, sem prazo e sem assinatura no Stripe")
    @PostMapping("/users")
    public AdminUserRow createUser(@Valid @RequestBody RegisterRequest request) {
        return adminService.createUser(request);
    }

    @Operation(summary = "Desativar/reativar conta criada pelo admin")
    @PatchMapping("/users/{id}/active")
    public void setActive(@PathVariable UUID id, @Valid @RequestBody ActiveRequest request) {
        adminService.setActive(id, request.active());
    }

    @Operation(summary = "Trocar o plano de uma conta criada pelo admin")
    @PatchMapping("/users/{id}/plan")
    public void setPlan(@PathVariable UUID id, @Valid @RequestBody PlanRequest request) {
        adminService.setPlan(id, request.plan());
    }
}
