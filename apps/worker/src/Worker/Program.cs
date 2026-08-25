using System;
using System.Text.Json;
using GiroRapido.Application;
using GiroRapido.Infrastructure;
using GiroRapido.Worker.BackgroundServices;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

var builder = Host.CreateApplicationBuilder(args);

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

// Add Application & Infrastructure
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

// Add Hosted Background Services
builder.Services.AddHostedService<ListingsIngestionWorker>();
builder.Services.AddHostedService<GiroEngineWorker>();
builder.Services.AddHostedService<ListingRemovalDetectionWorker>();

var host = builder.Build();
host.Run();
