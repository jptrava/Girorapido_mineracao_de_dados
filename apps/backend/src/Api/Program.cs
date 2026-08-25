using System;
using System.Linq;
using System.Text.Json;
using GiroRapido.Application;
using GiroRapido.Infrastructure;
using GiroRapido.Infrastructure.Persistence;
using Mediator;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

// Production validation fail-fast
if (!builder.Environment.IsDevelopment())
{
    var apiKey = builder.Configuration["ApiKeySettings:SecretKey"];
    if (string.IsNullOrWhiteSpace(apiKey) || apiKey == "giro_secret_key_n8n_2026")
    {
        throw new InvalidOperationException(
            "[FATAL] ApiKeySettings:SecretKey não configurada ou ainda com o valor padrão de desenvolvimento. " +
            "Defina a variável de ambiente 'ApiKeySettings__SecretKey' antes de iniciar em produção.");
    }

    var connStr = builder.Configuration.GetConnectionString("DefaultConnection");
    if (string.IsNullOrWhiteSpace(connStr))
    {
        throw new InvalidOperationException(
            "[FATAL] ConnectionStrings:DefaultConnection não configurada. " +
            "Defina 'ConnectionStrings__DefaultConnection' antes de iniciar em produção.");
    }
}

// Production logging: JSON structured format
if (!builder.Environment.IsDevelopment())
{
    builder.Logging.ClearProviders();
    builder.Logging.AddJsonConsole(options =>
    {
        options.IncludeScopes = true;
        options.TimestampFormat = "yyyy-MM-ddTHH:mm:ssZ ";
        options.JsonWriterOptions = new JsonWriterOptions
        {
            Indented = false
        };
    });
}

// Add Controllers & OpenAPI
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi();

// CORS Configuration
builder.Services.AddCors(options =>
{
    options.AddPolicy("GiroRapidoPolicy", policy =>
    {
        var allowedOrigins = builder.Configuration
            .GetSection("Cors:AllowedOrigins")
            .Get<string[]>() ?? [];

        if (allowedOrigins.Length == 0)
        {
            policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
        }
        else
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod();
        }
    });
});

// Health Checks: PostgreSQL + Redis
var defaultDbConn = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(defaultDbConn))
{
    defaultDbConn = "Host=localhost;Database=girorapido_db;Username=postgres;Password=postgres";
}

var defaultRedisConn = builder.Configuration.GetConnectionString("Redis");
if (string.IsNullOrWhiteSpace(defaultRedisConn))
{
    defaultRedisConn = "localhost:6379";
}

builder.Services.AddHealthChecks()
    .AddNpgSql(
        connectionString: defaultDbConn,
        name: "postgresql",
        tags: ["db", "ready"])
    .AddRedis(
        redisConnectionString: defaultRedisConn,
        name: "redis",
        tags: ["cache", "ready"]);

// Add Clean Architecture Application, Infrastructure & Mediator
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

var app = builder.Build();

// Enable Forwarded Headers for reverse proxies (like ngrok/reverse proxy)
app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseHttpsRedirection();
}

app.UseCors("GiroRapidoPolicy");
app.UseAuthorization();
app.MapControllers();

// Health Check Endpoints
app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = async (context, report) =>
    {
        context.Response.ContentType = "application/json";
        var result = JsonSerializer.Serialize(new
        {
            status = report.Status.ToString(),
            checks = report.Entries.Select(e => new
            {
                name = e.Key,
                status = e.Value.Status.ToString(),
                description = e.Value.Description,
                durationMs = e.Value.Duration.TotalMilliseconds
            }),
            totalDurationMs = report.TotalDuration.TotalMilliseconds,
            timestamp = DateTime.UtcNow
        });
        await context.Response.WriteAsync(result);
    }
});

app.MapHealthChecks("/health/live", new HealthCheckOptions
{
    Predicate = _ => false
});

app.MapHealthChecks("/health/ready", new HealthCheckOptions
{
    Predicate = check => check.Tags.Contains("ready")
});

// Auto-apply EF Core Migrations at startup with retry policy
var maxMigrationRetries = 5;
for (int attempt = 1; attempt <= maxMigrationRetries; attempt++)
{
    try
    {
        using var scope = app.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<GiroDbContext>();
        if (dbContext.Database.IsRelational())
        {
            await dbContext.Database.MigrateAsync();
            Console.WriteLine("[Startup] Migrações do EF Core aplicadas com sucesso.");
            break;
        }
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Startup Warning] Tentativa {attempt}/{maxMigrationRetries} de aplicar migrações falhou ({ex.Message}).");
        if (attempt >= maxMigrationRetries)
        {
            if (!app.Environment.IsDevelopment())
            {
                throw;
            }
        }
        else
        {
            await Task.Delay(TimeSpan.FromSeconds(attempt * 2));
        }
    }
}

app.Run();
