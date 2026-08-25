using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Api.Attributes;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Api;

public class ApiKeyAttributeTests
{
    private readonly IConfiguration _configurationMock;
    private readonly ApiKeyAttribute _attribute;

    public ApiKeyAttributeTests()
    {
        _configurationMock = Substitute.For<IConfiguration>();
        _configurationMock["ApiKeySettings:SecretKey"].Returns("valid_test_secret_key");
        _attribute = new ApiKeyAttribute();
    }

    private ActionExecutingContext CreateActionExecutingContext(HeaderDictionary headers, IServiceProvider serviceProvider)
    {
        var httpContext = new DefaultHttpContext
        {
            RequestServices = serviceProvider
        };

        foreach (var header in headers)
        {
            httpContext.Request.Headers[header.Key] = header.Value;
        }

        var actionContext = new ActionContext(httpContext, new RouteData(), new ActionDescriptor());
        return new ActionExecutingContext(actionContext, new List<IFilterMetadata>(), new Dictionary<string, object?>(), Substitute.For<object>());
    }

    [Fact]
    public async Task OnActionExecutionAsync_WithoutApiKeyHeader_ShouldReturn401Unauthorized()
    {
        // Arrange
        var serviceProviderMock = Substitute.For<IServiceProvider>();
        serviceProviderMock.GetService(typeof(IConfiguration)).Returns(_configurationMock);

        var headers = new HeaderDictionary();
        var context = CreateActionExecutingContext(headers, serviceProviderMock);
        var nextDelegateCalled = false;

        // Act
        await _attribute.OnActionExecutionAsync(context, () =>
        {
            nextDelegateCalled = true;
            return Task.FromResult<ActionExecutedContext>(null!);
        });

        // Assert
        nextDelegateCalled.Should().BeFalse();
        context.Result.Should().BeOfType<UnauthorizedObjectResult>();
        var unauthorizedResult = context.Result as UnauthorizedObjectResult;
        unauthorizedResult!.StatusCode.Should().Be(401);
    }

    [Fact]
    public async Task OnActionExecutionAsync_WithInvalidApiKeyHeader_ShouldReturn403Forbidden()
    {
        // Arrange
        var serviceProviderMock = Substitute.For<IServiceProvider>();
        serviceProviderMock.GetService(typeof(IConfiguration)).Returns(_configurationMock);

        var headers = new HeaderDictionary
        {
            { ApiKeyAttribute.HeaderName, "wrong_invalid_key" }
        };
        var context = CreateActionExecutingContext(headers, serviceProviderMock);
        var nextDelegateCalled = false;

        // Act
        await _attribute.OnActionExecutionAsync(context, () =>
        {
            nextDelegateCalled = true;
            return Task.FromResult<ActionExecutedContext>(null!);
        });

        // Assert
        nextDelegateCalled.Should().BeFalse();
        context.Result.Should().BeOfType<ObjectResult>();
        var objectResult = context.Result as ObjectResult;
        objectResult!.StatusCode.Should().Be(403);
    }

    [Fact]
    public async Task OnActionExecutionAsync_WithValidApiKeyHeader_ShouldCallNextDelegate()
    {
        // Arrange
        var serviceProviderMock = Substitute.For<IServiceProvider>();
        serviceProviderMock.GetService(typeof(IConfiguration)).Returns(_configurationMock);

        var headers = new HeaderDictionary
        {
            { ApiKeyAttribute.HeaderName, "valid_test_secret_key" }
        };
        var context = CreateActionExecutingContext(headers, serviceProviderMock);
        var nextDelegateCalled = false;

        // Act
        await _attribute.OnActionExecutionAsync(context, () =>
        {
            nextDelegateCalled = true;
            return Task.FromResult<ActionExecutedContext>(null!);
        });

        // Assert
        nextDelegateCalled.Should().BeTrue();
        context.Result.Should().BeNull();
    }
}
