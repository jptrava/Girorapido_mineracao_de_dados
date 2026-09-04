package com.girorapido.worker.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record RawListingPayload(
    String externalId,
    String portal,
    String model,
    BigDecimal price,
    String location,
    Instant seenAt
) {}

// EXEMPLO DE DTO CRIADO PARA O PAYLOAD DOS DADOS DO QUE SERÁ CONSUMIDO PELO REDIS STREAM, ALTERAR SE NECESSÁRIO