# ============================================================
# apps/backend — Java 21 + Spring Boot (Temurin)
# Context: apps/backend
# ============================================================

# ── STAGE 1: Build Maven ─────────────────────────────────────
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src

RUN apk add --no-cache maven

# pom.xml primeiro para cache de dependências Maven
COPY pom.xml ./
RUN mvn dependency:go-offline -B

COPY src/ ./src/

# Sem testes — testes rodam na CI
RUN mvn package -DskipTests -Dmaven.test.skip=true -B

# ── STAGE 2: Runtime ────────────────────────────────────────
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

# curl para health checks nativos do Docker
RUN apk add --no-cache curl

# Segurança: usuário não-root e permissão para escrita de logs
RUN addgroup -S giro && adduser -S giro -G giro && \
    mkdir -p /app/logs && chown -R giro:giro /app

COPY --from=build --chown=giro:giro /src/target/*.jar ./backend.jar

USER giro

ENV JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 -Djava.security.egd=file:/dev/./urandom"
ENV SPRING_PROFILES_ACTIVE=production
ENV SERVER_PORT=8080

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
    CMD curl -f http://localhost:8080/auth/health || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar backend.jar"]
