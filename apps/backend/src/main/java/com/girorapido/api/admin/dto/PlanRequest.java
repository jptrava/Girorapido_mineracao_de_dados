package com.girorapido.api.admin.dto;

import com.girorapido.api.billing.entity.Plan;
import jakarta.validation.constraints.NotNull;

public record PlanRequest(@NotNull Plan plan) {}
