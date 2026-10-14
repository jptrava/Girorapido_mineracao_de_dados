package com.girorapido.api.config;

import com.girorapido.api.billing.service.BillingUnavailableException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;
import java.util.NoSuchElementException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleIllegalArgumentException(IllegalArgumentException ex) {
        return badRequest(ex.getMessage() != null ? ex.getMessage() : "Invalid parameter");
    }

    /**
     * Parâmetro com tipo/valor inválido (ex: {@code period=CURRENT}, {@code minPrice=abc}) é erro do cliente.
     * A mensagem cita só o nome do parâmetro — a do Spring expõe tipos Java internos.
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<Map<String, Object>> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return badRequest("Invalid value for parameter '" + ex.getName() + "'");
    }

    /** Filtro com valor inválido no objeto de filtros (ex: {@code period=CURRENT} em {@code GET /ranking}). */
    @ExceptionHandler(BindException.class)
    public ResponseEntity<Map<String, Object>> handleBind(BindException ex) {
        String field = ex.getFieldError() != null ? ex.getFieldError().getField() : "?";
        return badRequest("Invalid value for parameter '" + field + "'");
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<Map<String, Object>> handleMissingParameter(MissingServletRequestParameterException ex) {
        return badRequest("Missing required parameter '" + ex.getParameterName() + "'");
    }

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(NoSuchElementException ex) {
        log.warn("Not found: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of(
                        "error", "Not Found",
                        "message", ex.getMessage() != null ? ex.getMessage() : "Resource not found"
                ));
    }

    /** Stripe sem configuração ou fora do ar. */
    @ExceptionHandler(BillingUnavailableException.class)
    public ResponseEntity<Map<String, Object>> handleBillingUnavailable(BillingUnavailableException ex) {
        log.error("Billing indisponível: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("error", "Service Unavailable", "message", "Payment unavailable"));
    }

    private ResponseEntity<Map<String, Object>> badRequest(String message) {
        log.warn("Bad request: {}", message);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", "Bad Request", "message", message));
    }

    /** Erro inesperado: detalhe só no log; a resposta não expõe SQL, classes ou stack. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleGenericException(Exception ex) {
        log.error("Internal server error: ", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of(
                        "error", "Internal Server Error",
                        "message", "Unexpected error"
                ));
    }
}
