# ============================================================
# STAGE 1: Build
# ============================================================
FROM mcr.microsoft.com/dotnet/sdk:9.0-alpine AS build
WORKDIR /src

# Copiar arquivos de projeto primeiro para cache de layers do Docker
COPY GiroRapido.sln .
COPY GiroRapido.Api/GiroRapido.Api.csproj                         GiroRapido.Api/
COPY GiroRapido.Application/GiroRapido.Application.csproj         GiroRapido.Application/
COPY GiroRapido.Domain/GiroRapido.Domain.csproj                   GiroRapido.Domain/
COPY GiroRapido.Infrastructure/GiroRapido.Infrastructure.csproj   GiroRapido.Infrastructure/
COPY GiroRapido.UnitTests/GiroRapido.UnitTests.csproj             GiroRapido.UnitTests/

# Restaurar dependências (layer cacheada enquanto .csproj não mudar)
RUN dotnet restore GiroRapido.sln

# Copiar o código-fonte completo
COPY . .

# Publicar a API em modo Release
RUN dotnet publish GiroRapido.Api/GiroRapido.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore \
    /p:UseAppHost=false

# ============================================================
# STAGE 2: Runtime (imagem mínima Alpine)
# ============================================================
FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine AS runtime
WORKDIR /app

# Instalar curl para health checks nativos do Docker
RUN apk add --no-cache curl

# Segurança: rodar como usuário não-root
RUN addgroup -S giro && adduser -S giro -G giro
USER giro

# Copiar apenas os artefatos publicados do stage anterior
COPY --from=build --chown=giro:giro /app/publish .

# Configurações padrão
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production

EXPOSE 8080

ENTRYPOINT ["dotnet", "GiroRapido.Api.dll"]
