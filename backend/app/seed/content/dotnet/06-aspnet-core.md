# Week 6: Building Web APIs with ASP.NET Core

## Learning outcomes

- Create a web API with **minimal APIs** and explain how `Program.cs` is structured.
- Explain the **request pipeline** and the role of **middleware**, including why order matters.
- Register and consume services with **dependency injection**, choosing the right **lifetime**.
- Read settings with the **configuration** and **options** systems, and keep secrets out of source control.
- Return correct HTTP status codes and validate input.

## 1. What is ASP.NET Core?

ASP.NET Core is the web framework of .NET. It is cross-platform, open source and one of the fastest mainstream web frameworks. It is used for REST APIs, server-rendered web apps (Razor Pages, MVC), interactive web UIs (Blazor), real-time communication (SignalR) and gRPC services. Applications are self-hosted by the built-in **Kestrel** web server, usually behind a reverse proxy or load balancer in production.

Create an API project:

```
dotnet new webapi -o CampusApi
cd CampusApi
dotnet run
```

## 2. A minimal API

```
var builder = WebApplication.CreateBuilder(args);

// 1. Register services (dependency injection container)
builder.Services.AddSingleton<ICourseRepository, InMemoryCourseRepository>();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

// 2. Configure the middleware pipeline
app.UseExceptionHandler();
if (app.Environment.IsDevelopment()) app.MapOpenApi();

// 3. Map endpoints
var courses = app.MapGroup("/api/courses");

courses.MapGet("/", (ICourseRepository repo) => repo.GetAll());

courses.MapGet("/{code}", (string code, ICourseRepository repo) =>
    repo.Find(code) is { } course ? Results.Ok(course) : Results.NotFound());

courses.MapPost("/", (CreateCourse input, ICourseRepository repo) =>
{
    if (string.IsNullOrWhiteSpace(input.Code))
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["code"] = ["Course code is required."],
        });
    var created = repo.Add(input);
    return Results.Created($"/api/courses/{created.Code}", created);
});

app.Run();

public record CreateCourse(string Code, string Title, int Level);
```

`Program.cs` always has the same three phases: **register services** on `builder.Services`, **build** the app, then **configure the pipeline and map endpoints** on `app`.

### Parameter binding

ASP.NET Core fills endpoint parameters automatically:

- Route values: `{code}` binds to the `code` parameter.
- Query string: `?page=2` binds to `int page`.
- Request body: a complex type such as `CreateCourse` is deserialised from JSON.
- Services: interfaces registered in DI (such as `ICourseRepository`) are injected.
- Special types: `HttpContext`, `CancellationToken`, `ClaimsPrincipal`.

You can be explicit with attributes such as `[FromRoute]`, `[FromQuery]`, `[FromBody]`, `[FromHeader]` and `[FromServices]`.

### Status codes

| Situation | Status | Helper |
|---|---|---|
| Success with a body | 200 OK | `Results.Ok(value)` / `TypedResults.Ok(value)` |
| Resource created | 201 Created | `Results.Created(uri, value)` |
| Success, no body (e.g. delete) | 204 No Content | `Results.NoContent()` |
| Invalid input | 400 Bad Request | `Results.ValidationProblem(errors)` / `Results.BadRequest()` |
| Not signed in | 401 Unauthorized | `Results.Unauthorized()` |
| Signed in but not allowed | 403 Forbidden | `Results.Forbid()` |
| Does not exist | 404 Not Found | `Results.NotFound()` |
| Conflict, e.g. duplicate code | 409 Conflict | `Results.Conflict()` |
| Unhandled server error | 500 | produced by the exception handler |

**Problem Details** (RFC 9457, which replaced RFC 7807) is the standard JSON error format; `AddProblemDetails()` makes the framework use it for errors.

**Controllers** (`[ApiController]` classes deriving from `ControllerBase`) are the other way to write APIs. They suit large APIs that benefit from attribute routing and filters. Minimal APIs and controllers can live in the same application.

## 3. Middleware and the request pipeline

Every request passes through a chain of **middleware** components. Each one can inspect or modify the request, pass it to the next component by calling `next`, and then inspect or modify the response on the way back:

```
app.Use(async (context, next) =>
{
    var started = Stopwatch.GetTimestamp();
    await next(context);                      // run the rest of the pipeline
    var ms = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
    app.Logger.LogInformation("{Path} took {Ms} ms", context.Request.Path, ms);
});
```

**Order matters.** A typical order is: exception handling, HTTPS redirection, static files, routing, CORS, **authentication**, **authorization**, rate limiting, then endpoints. Authentication must run before authorization, because authorization needs to know who the user is. A component that does not call `next` **short-circuits** the pipeline (static files does this when it finds a file).

## 4. Dependency injection

ASP.NET Core has a built-in **dependency injection (DI)** container. Classes declare what they need in their constructors, and the container creates and supplies those dependencies. This decouples classes from concrete implementations and makes them easy to test with fakes.

```
builder.Services.AddScoped<IEnrollmentService, EnrollmentService>();
builder.Services.AddHttpClient<IWeatherClient, WeatherClient>();
```

### Service lifetimes

| Lifetime | One instance per | Use for |
|---|---|---|
| **Transient** | Every time it is requested | Lightweight, stateless services |
| **Scoped** | HTTP request | Units of work, such as an EF Core `DbContext` |
| **Singleton** | Application lifetime | Thread-safe shared state, caches, configuration |

A common bug is the **captive dependency**: a singleton that depends on a scoped service keeps one instance of that scoped service alive forever, sharing it across requests and threads. In development, ASP.NET Core validates scopes and throws an exception at startup when it detects this.

## 5. Configuration and options

Configuration is read from several **providers** in order, with later providers overriding earlier ones: `appsettings.json`, then `appsettings.{Environment}.json`, then **user secrets** (development only), then **environment variables**, then command-line arguments.

```
{
  "ConnectionStrings": { "Campus": "Data Source=campus.db" },
  "Uploads": { "MaxSizeMb": 25, "AllowedTypes": [ "application/pdf" ] }
}
```

```
public class UploadOptions
{
    public int MaxSizeMb { get; set; }
    public string[] AllowedTypes { get; set; } = [];
}

builder.Services.Configure<UploadOptions>(builder.Configuration.GetSection("Uploads"));

app.MapGet("/limits", (IOptions<UploadOptions> options) => options.Value);
```

The environment is set by the `ASPNETCORE_ENVIRONMENT` variable (`Development`, `Staging`, `Production`). Environment variables use a double underscore for nesting: `Uploads__MaxSizeMb=50`.

**Never commit secrets** (passwords, API keys, connection strings with credentials) to source control. Use `dotnet user-secrets` during development and environment variables or a secret store, such as Azure Key Vault or AWS Secrets Manager, in production.

## 6. Logging

`ILogger<T>` is injected like any other service. Use **structured logging** with named placeholders rather than string interpolation, so log systems can index the values:

```
logger.LogInformation("Student {StudentId} enrolled in {Course}", studentId, code);   // good
logger.LogInformation($"Student {studentId} enrolled in {code}");                     // avoid
```

Log levels in increasing severity: `Trace`, `Debug`, `Information`, `Warning`, `Error`, `Critical`.

## 7. Authentication and authorization (overview)

**Authentication** establishes who the caller is; **authorization** decides what they may do. APIs commonly accept a **JWT bearer token** issued by an identity provider:

```
builder.Services.AddAuthentication().AddJwtBearer();
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("Lecturer", p => p.RequireRole("lecturer", "admin"));

courses.MapPost("/", CreateCourseHandler).RequireAuthorization("Lecturer");
```

This is **role-based access control (RBAC)**: endpoints declare the roles they require, and the framework returns 401 or 403 automatically.

## Summary

- `Program.cs`: register services, build, configure middleware, map endpoints.
- Middleware forms an ordered pipeline; authentication comes before authorization.
- DI lifetimes: transient, scoped (per request), singleton. Avoid captive dependencies.
- Configuration layers JSON files, secrets and environment variables; bind sections to options classes.
- Return the right status code and use Problem Details for errors.

## Further reading

- Microsoft Learn: "Minimal APIs overview", "ASP.NET Core middleware", "Dependency injection in ASP.NET Core", and "Configuration in ASP.NET Core".
