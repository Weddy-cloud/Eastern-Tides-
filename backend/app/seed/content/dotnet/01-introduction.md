# Week 1: Introduction to .NET and the Toolchain

## Learning outcomes

By the end of this week you should be able to:

- Explain what .NET is and name its main parts: the runtime, the SDK and the base class libraries.
- Describe how C# source code becomes running machine code (compilation to IL, then JIT or AOT compilation).
- Tell the difference between Long Term Support (LTS) and Standard Term Support (STS) releases and choose one for a project.
- Create, build and run a console application with the `dotnet` command-line interface.
- Read the structure of a `.csproj` project file.

## 1. What is .NET?

.NET is a free, open-source, cross-platform developer platform maintained by Microsoft and the .NET Foundation. You can use it to build web applications and APIs, desktop applications, mobile apps (with .NET MAUI), cloud services, games (Unity uses C#), command-line tools and background workers. Programs written for .NET run on Windows, Linux and macOS.

Historically there were two separate products. The **.NET Framework** (first released in 2002) runs only on Windows and is now in maintenance mode: it still receives security fixes but no new features. **.NET Core** was a cross-platform rewrite started in 2016. From version 5 onwards, Microsoft dropped the word "Core" and the platform is simply called **.NET** (.NET 5, 6, 7, 8 and so on). When people say ".NET" today they almost always mean this modern, cross-platform platform, and that is what this course teaches.

.NET supports several languages. **C#** is by far the most widely used and is the language of this course. **F#** is a functional-first language and **Visual Basic** is still supported for older code. All of them compile to the same intermediate language, so libraries written in one can be used from the others.

## 2. The main parts of the platform

### The runtime (CLR)

The **Common Language Runtime (CLR)** is the virtual machine that executes .NET programs. It is responsible for:

- **Just-in-time (JIT) compilation**: turning intermediate language into native machine code for the processor you are running on.
- **Automatic memory management**: allocating objects on the managed heap and reclaiming memory with the **garbage collector (GC)**, so you do not call `free` or `delete` yourself.
- **Type safety**: checking that code only uses objects in ways their types allow.
- **Exception handling**, threading and security boundaries.

Code that runs under the CLR is called **managed code**.

### The base class library (BCL)

The **base class library** is the large set of ready-made types that ships with .NET: strings, collections (`List<T>`, `Dictionary<TKey, TValue>`), file and network I/O, dates and times, JSON serialization (`System.Text.Json`), regular expressions, threading, cryptography and much more. Learning .NET is largely learning C# plus learning which BCL types to reach for.

### The SDK

The **.NET SDK** is what developers install. It contains the runtime, the compilers, the `dotnet` command-line interface, project templates and the MSBuild build engine. A server that only needs to run a finished application can install just the **runtime**, which is smaller.

### NuGet

**NuGet** is the package manager for .NET. Packages are published to nuget.org and added to a project with `dotnet add package <Name>`. For example, `dotnet add package Microsoft.EntityFrameworkCore.Sqlite` adds the Entity Framework Core provider for SQLite.

## 3. From source code to running program

1. You write C# in `.cs` files.
2. The C# compiler (called **Roslyn**) compiles your source into an **assembly**: a `.dll` file containing **Intermediate Language (IL)** plus **metadata** that describes every type and member.
3. When the program starts, the CLR loads the assembly. The **JIT compiler** translates each method's IL into native code the first time that method is called. Modern .NET uses **tiered compilation**: it first produces quick, lightly optimised code, then recompiles frequently used ("hot") methods with full optimisation.
4. Alternatively, **Native AOT** (ahead-of-time) compilation produces a self-contained native executable at publish time. AOT apps start faster and use less memory, which suits command-line tools, containers and serverless functions, but some dynamic features such as unrestricted reflection are limited.

> Key idea: IL is processor-independent. The same `.dll` can run on an Intel laptop running Windows or an ARM server running Linux, because the final translation to machine code happens on the target machine.

## 4. Releases and support: LTS and STS

A new major version of .NET is released every **November**.

- **Even-numbered** releases (.NET 8, .NET 10) are **Long Term Support (LTS)** and are supported for **three years**.
- **Odd-numbered** releases (.NET 9, .NET 11) are **Standard Term Support (STS)**. Since September 2025, STS releases are supported for **two years** (previously 18 months).

Both kinds receive the same quality of monthly servicing (bug and security fixes); only the length of support differs. Using an out-of-support version means you stop receiving security patches.

As of December 2026 the picture is:

- **.NET 10** (released November 2025) is the current LTS release, supported until November 2028. **This course uses .NET 10.**
- **.NET 11** (released November 2026) is the current STS release and ships with C# 15.
- **.NET 8** and **.NET 9** both reached end of support on 10 November 2026. Applications still on them should be upgraded.

Rule of thumb: production systems that will not be upgraded often should target the latest LTS release. Teams that upgrade every year can adopt STS releases to get new features sooner.

## 5. Installing and checking the SDK

Download the SDK from the official .NET website or use your operating system's package manager. Then check the installation:

```
dotnet --version        # prints the SDK version in use
dotnet --list-sdks      # every SDK installed on the machine
dotnet --list-runtimes  # every runtime installed on the machine
```

A `global.json` file in a repository can pin the SDK version, so every developer and the CI server build with the same SDK.

## 6. Your first application

```
dotnet new console -o HelloTides
cd HelloTides
dotnet run
```

`dotnet new console` creates a project from the console template. The generated `Program.cs` contains a single line:

```
Console.WriteLine("Hello, World!");
```

There is no `class Program` and no `static void Main`. This is a **top-level statements** program: the compiler generates the `Main` method for you. Everything in `Program.cs` runs from top to bottom. You can still use the `args` variable to read command-line arguments:

```
var name = args.Length > 0 ? args[0] : "student";
Console.WriteLine($"Hello, {name}! Today is {DateTime.Now:dddd}.");
```

Run it with an argument: `dotnet run -- Ama`. The `--` separates arguments for `dotnet run` from arguments for your program.

## 7. The project file

The `HelloTides.csproj` file describes how to build the project:

```
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
```

- **Sdk** selects a set of build rules. Web projects use `Microsoft.NET.Sdk.Web`.
- **OutputType** `Exe` produces a runnable program; a class library omits it (the default is a library).
- **TargetFramework** is the **target framework moniker (TFM)**. `net10.0` means .NET 10.
- **ImplicitUsings** automatically imports common namespaces such as `System`, `System.IO` and `System.Linq`.
- **Nullable** turns on nullable reference type analysis (covered in Week 2).

## 8. Essential CLI commands

| Command | What it does |
|---|---|
| `dotnet new <template>` | Create a project (`console`, `classlib`, `webapi`, `xunit`, `sln`) |
| `dotnet build` | Compile the project and its dependencies |
| `dotnet run` | Build and run |
| `dotnet test` | Run the tests in a test project |
| `dotnet add package <Name>` | Add a NuGet package reference |
| `dotnet add reference <path>` | Reference another project |
| `dotnet publish -c Release` | Produce a deployable build |
| `dotnet watch` | Rebuild and restart automatically when files change |

A **solution** (`.sln` or the newer XML-based `.slnx` file) groups several projects, for example an API, a class library and a test project: `dotnet new sln`, then `dotnet sln add <project>`.

## 9. Tools

You can write .NET code in any editor. Common choices are **Visual Studio** (Windows), **Visual Studio Code** with the C# Dev Kit extension (all platforms) and **JetBrains Rider** (all platforms). All of them use the same SDK and CLI underneath, so a project created in one opens in the others.

## Summary

- .NET is a cross-platform runtime (the CLR), a large standard library (the BCL) and an SDK with the `dotnet` CLI.
- C# compiles to IL in assemblies; the CLR JIT-compiles IL to native code at run time, or Native AOT compiles it at publish time.
- Even-numbered releases are LTS (3 years); odd-numbered releases are STS (2 years). .NET 10 is the current LTS.
- `dotnet new`, `build`, `run`, `test` and `publish` cover the everyday workflow.

## Further reading

- Microsoft Learn: "Introduction to .NET" and ".NET support policy" (dotnet.microsoft.com/platform/support/policy).
- Microsoft Learn: ".NET CLI overview".
