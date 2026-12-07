# Week 8: Testing, Packaging and Deployment

## Learning outcomes

- Write unit tests with **xUnit** using the Arrange-Act-Assert pattern.
- Replace dependencies with test doubles (fakes, stubs and mocks).
- Write an integration test for an ASP.NET Core API with `WebApplicationFactory`.
- Publish an application as framework-dependent, self-contained or Native AOT, and package it in a container.
- Describe a basic continuous integration pipeline for a .NET project.

## 1. Why test?

Automated tests let you change code with confidence: if you break existing behaviour, a test fails before your users notice. A healthy project has many fast **unit tests**, fewer **integration tests** that exercise several components together (for example the API with a real database), and a handful of slow **end-to-end tests**. This shape is often called the **testing pyramid**.

The three popular .NET test frameworks are **xUnit**, **NUnit** and **MSTest**. They are similar; this course uses xUnit. All of them run with `dotnet test`.

```
dotnet new xunit -o Campus.Tests
dotnet add Campus.Tests reference Campus.Core
dotnet test
```

## 2. Unit tests with xUnit

```
public class GradeCalculatorTests
{
    [Fact]
    public void Average_of_no_scores_is_zero()
    {
        // Arrange
        var calculator = new GradeCalculator();

        // Act
        var result = calculator.Average([]);

        // Assert
        Assert.Equal(0, result);
    }

    [Theory]
    [InlineData(75, "A")]
    [InlineData(65, "B")]
    [InlineData(49, "F")]
    public void Grade_boundaries(int score, string expected)
    {
        Assert.Equal(expected, new GradeCalculator().Grade(score));
    }

    [Fact]
    public void Negative_scores_are_rejected()
    {
        var calculator = new GradeCalculator();
        Assert.Throws<ArgumentOutOfRangeException>(() => calculator.Grade(-1));
    }
}
```

- `[Fact]` marks a test with no parameters. `[Theory]` with `[InlineData]` runs the same test with several inputs.
- **Arrange-Act-Assert** keeps tests readable: set up, perform one action, check the outcome.
- Name tests after the behaviour they check, so a failing test explains itself.
- xUnit creates a **new instance of the test class for every test**, so tests do not share state through fields. Use the constructor for per-test setup and `IDisposable` for clean-up.
- A good unit test is **fast, isolated, repeatable and self-checking**: no network, no shared database, no dependence on the current time or test order.

## 3. Test doubles

Code that depends on interfaces is easy to test, because you can pass a **test double** instead of the real implementation:

- A **stub** returns canned answers.
- A **fake** is a simple working implementation, such as an in-memory repository.
- A **mock** also records calls so the test can verify an interaction happened.

```
public class FakeClock(DateTime now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => new(now, TimeSpan.Zero);
}

[Fact]
public void Enrollment_closes_after_the_deadline()
{
    var clock = new FakeClock(new DateTime(2026, 10, 1));
    var service = new EnrollmentService(clock, deadline: new DateTime(2026, 9, 30));
    Assert.False(service.IsOpen());
}
```

`TimeProvider` (built into .NET 8 and later) abstracts the system clock so that time-dependent code is testable. Mocking libraries such as **NSubstitute** and **Moq** generate doubles automatically; FluentAssertions-style libraries make assertions read like sentences.

## 4. Integration tests for APIs

The `Microsoft.AspNetCore.Mvc.Testing` package starts your real application in memory and gives you an `HttpClient` connected to it, with no network port needed:

```
public class CourseApiTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Unknown_course_returns_404()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/api/courses/NOPE-999");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
```

With top-level statements, add `public partial class Program { }` at the end of `Program.cs` so the test project can reference the `Program` type. Use `WithWebHostBuilder` to swap services, for example replacing the production database with SQLite in-memory or a disposable container started with **Testcontainers**.

## 5. Code coverage

`dotnet test --collect:"XPlat Code Coverage"` produces a coverage report. Coverage shows which lines were **executed**, not whether they were **checked**; high coverage with weak assertions gives false confidence. Use it to find untested areas, not as a target in itself.

## 6. Publishing

`dotnet publish -c Release` produces the files needed to run the app. There are three main deployment models:

| Model | How | Pros | Cons |
|---|---|---|---|
| **Framework-dependent** | default | Small output; runtime patched by the server | The right runtime must be installed on the server |
| **Self-contained** | `--self-contained -r linux-x64` | No runtime needed on the server | Larger output; you ship runtime updates yourself |
| **Native AOT** | `<PublishAot>true</PublishAot>` | Fast start-up, low memory, single native file | Longer build; reflection and dynamic code are limited |

The `-r` option sets the **runtime identifier (RID)**, such as `linux-x64`, `linux-arm64`, `win-x64` or `osx-arm64`.

**Trimming** removes unused code from self-contained apps to reduce their size; AOT apps are always trimmed. Libraries that rely heavily on reflection may need annotations to work after trimming.

## 7. Containers

The .NET SDK can build a container image directly, without a Dockerfile:

```
dotnet publish -c Release /t:PublishContainer
```

Or with a multi-stage Dockerfile, which keeps the SDK out of the final image:

```
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish CampusApi/CampusApi.csproj -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
USER app
ENTRYPOINT ["dotnet", "CampusApi.dll"]
```

Official .NET images run as a non-root user called `app`, and ASP.NET Core images listen on port **8080** by default. Configure the app through environment variables (`ConnectionStrings__Campus=...`) rather than baking settings into the image. Add a health check endpoint with `builder.Services.AddHealthChecks()` and `app.MapHealthChecks("/health")` so orchestrators and load balancers can tell when an instance is ready.

## 8. Continuous integration

A minimal CI pipeline (GitHub Actions, Azure Pipelines or similar) runs on every push and pull request:

1. Check out the code and install the SDK version pinned in `global.json`.
2. `dotnet restore`, then `dotnet build --no-restore -warnaserror` to fail on warnings, including nullable warnings.
3. `dotnet test --no-build` to run unit and integration tests.
4. Optionally run `dotnet format --verify-no-changes` to enforce code style.
5. On the main branch, publish and push a container image, then deploy.

Keep the build reproducible: pin package versions (a `Directory.Packages.props` file enables central package management) and enable **NuGet package source mapping** and vulnerability auditing (`dotnet list package --vulnerable`) to reduce supply-chain risk.

## Summary

- Many fast unit tests, fewer integration tests; Arrange-Act-Assert; one behaviour per test.
- Depend on interfaces (and `TimeProvider`) so dependencies can be replaced by test doubles.
- `WebApplicationFactory` tests the whole API in memory.
- Publish as framework-dependent, self-contained or Native AOT depending on the target.
- Containerise with the SDK or a multi-stage Dockerfile; automate build, test and publish in CI.

## Further reading

- Microsoft Learn: "Unit testing C# with xUnit", "Integration tests in ASP.NET Core", ".NET application publishing overview", and "Containerize a .NET app".
