using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace GiroRapido.Api.Attributes;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class ApiKeyAttribute : Attribute, IAsyncActionFilter
{
    public const string HeaderName = "X-Api-Key";

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var configuration = context.HttpContext.RequestServices.GetRequiredService<IConfiguration>();
        var configuredKey = configuration["ApiKeySettings:SecretKey"] ?? "giro_secret_key_n8n_2026";

        if (!context.HttpContext.Request.Headers.TryGetValue(HeaderName, out var extractedApiKey))
        {
            context.Result = new UnauthorizedObjectResult(new { message = "Cabeçalho X-Api-Key é obrigatório." });
            return;
        }

        if (!string.Equals(configuredKey, extractedApiKey.ToString(), StringComparison.Ordinal))
        {
            context.Result = new UnauthorizedObjectResult(new { message = "API Key inválida." });
            return;
        }

        await next();
    }
}
