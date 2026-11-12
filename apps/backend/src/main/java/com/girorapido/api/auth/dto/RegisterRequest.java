package com.girorapido.api.auth.dto;

import jakarta.validation.constraints.Email;
import com.girorapido.api.billing.entity.Plan;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RegisterRequest (
    @NotBlank
    @Email
    String email,

    @NotBlank
    @Size(min = 8, max = 100)
    String password,

    @NotNull
    Plan plan
) {}
