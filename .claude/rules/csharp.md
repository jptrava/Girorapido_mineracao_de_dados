# C# Conventions

The project uses C# with .NET 9.

Write idiomatic modern C#.

The developer has strong Java/Spring experience. Do not blindly translate Java/Spring patterns into .NET.

Prefer native .NET approaches.

## Prefer

* constructor dependency injection
* async/await
* CancellationToken
* nullable reference types
* records when appropriate
* Options pattern
* ILogger
* HttpClientFactory
* standard .NET abstractions

## Async

I/O-bound operations should normally be asynchronous.

Propagate `CancellationToken` through long-running and asynchronous operations.

Do not use:

```csharp
.Result
.Wait()
```

Do not use `Task.Run` only to make synchronous code appear asynchronous.

## Dependency Injection

Prefer constructor injection.

Dependencies must be explicit.

Do not use service locators.

Avoid injecting dependencies that are not actually required.

## General

Prefer platform conventions over custom abstractions.

Use framework functionality when it already solves the problem well.

Do not introduce a Java-style abstraction merely because it is familiar from Spring.
