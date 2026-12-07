# Practice Examination: Fundamentals of .NET

Time allowed: 2 hours. Answer **all** questions in Section A and **any three** questions from Section B. This practice paper covers Weeks 1 to 8. Suggested answers follow each section; attempt the questions before reading them.

## Section A: Short answers (40 marks, 4 marks each)

1. Explain the roles of the **CLR**, the **BCL** and the **SDK** in .NET.
2. What is **Intermediate Language (IL)**, and why does it allow the same assembly to run on different processors?
3. A team must choose between .NET 10 and .NET 11 for a hospital records system that will be upgraded only every few years. Which should they choose and why?
4. State the output of the following code and explain it:

```
var a = new[] { 1, 2, 3 };
var b = a;
b[0] = 10;
Console.WriteLine(a[0]);
```

5. Give two differences between a `record` and a `class` in C#.
6. What is **deferred execution** in LINQ? Give one practical consequence.
7. Why should `async void` be avoided outside event handlers?
8. Name the three service lifetimes in ASP.NET Core dependency injection and give one suitable use for each.
9. What is the **N+1 query problem**, and how do you avoid it in EF Core?
10. What does `AsNoTracking()` do, and when should you use it?

### Suggested answers to Section A

1. The CLR (Common Language Runtime) executes managed code: JIT compilation, garbage collection, type safety and exception handling. The BCL (base class library) is the standard library of types such as collections, I/O and JSON. The SDK is the developer kit: runtime, compilers, the `dotnet` CLI, MSBuild and templates.
2. IL is the processor-independent instruction set produced by the C# compiler. Because translation to native machine code happens on the target machine (JIT at run time, or AOT at publish time for a specific runtime identifier), the same IL assembly runs on x64 or ARM, Windows, Linux or macOS.
3. .NET 10, because it is a Long Term Support release supported for three years (until November 2028). .NET 11 is Standard Term Support (two years). A system upgraded rarely needs the longest support window.
4. It prints `10`. Arrays are reference types; `b = a` copies the reference, so both variables refer to the same array object.
5. Records have compiler-generated value-based equality (two records with equal property values are equal), while classes compare references by default. Records support non-destructive mutation with `with` expressions and have a generated `ToString()` that lists their properties. Positional records are immutable by default.
6. A LINQ query does not run when it is defined, but when it is enumerated (`foreach`, `ToList()`, `Count()`). Consequences: enumerating twice runs the query twice; changes to the source between definition and enumeration are visible; with EF Core, SQL is sent only when the query is enumerated.
7. Exceptions thrown from an `async void` method cannot be caught by the caller and can crash the process, and the caller cannot await its completion.
8. Transient: a new instance each time (lightweight stateless helpers). Scoped: one per HTTP request (an EF Core `DbContext`). Singleton: one for the app's lifetime (an in-memory cache or configuration).
9. Loading a list with one query and then running one extra query per item (1 + N queries). Avoid it by projecting the needed related data with `Select` in a single query, or by eager loading with `Include`/`ThenInclude`.
10. It tells EF Core not to track the returned entities for changes, which saves memory and CPU. Use it for read-only queries, such as listing a course catalogue.

## Section B: Long answers (60 marks, 20 marks each)

### Question 1: Object-oriented design

A university system stores materials of different kinds: slides, videos and past questions. Each has a title; each kind estimates study time differently.

(a) Design a class hierarchy using an abstract base class and explain where you used inheritance and polymorphism. (10 marks)

(b) Explain when you would choose an interface instead of an abstract base class, with an example from this system. (5 marks)

(c) Explain encapsulation and show how a private field with a validating method protects an object's state. (5 marks)

### Question 2: Asynchronous programming

(a) Distinguish CPU-bound from I/O-bound work and explain why `async`/`await` improves the scalability of a web server. (8 marks)

(b) The following endpoint takes about 3 seconds. Each call takes about 1 second. Rewrite it so that it takes about 1 second, and explain why your version is faster. (8 marks)

```
var students = await api.GetStudentsAsync(id);
var materials = await api.GetMaterialsAsync(id);
var faqs = await api.GetFaqsAsync(id);
```

(c) Explain why calling `.Result` on a task is discouraged. (4 marks)

### Question 3: Building an API

(a) Write a minimal API endpoint `GET /api/courses/{code}` that returns 200 with the course or 404 if it does not exist. (6 marks)

(b) Explain the middleware pipeline, and why `UseAuthentication` must come before `UseAuthorization`. (6 marks)

(c) Explain the captive dependency problem in dependency injection. (4 marks)

(d) Where should a database password be stored in development and in production? (4 marks)

### Question 4: Data access with EF Core

(a) Define `Course`, `Student` and `Enrollment` entities for a many-to-many relationship with an enrollment date, and the `DbContext`. (8 marks)

(b) Explain migrations and the commands to create and apply them. (6 marks)

(c) Two lecturers edit the same course title at the same time. Explain how optimistic concurrency in EF Core prevents a lost update. (6 marks)

### Question 5: Testing and deployment

(a) Write an xUnit `[Theory]` that tests a `Grade(int score)` method at three boundaries. (6 marks)

(b) Explain why `TimeProvider` makes code easier to test. (4 marks)

(c) Compare framework-dependent, self-contained and Native AOT deployment. (6 marks)

(d) List the steps of a CI pipeline for a .NET API. (4 marks)

### Marking guidance for Section B

- Q2(b): start all three tasks before awaiting, then `await Task.WhenAll(studentsTask, materialsTask, faqsTask)`. The three I/O operations overlap, so the total time is roughly that of the slowest one rather than the sum.
- Q3(b): each middleware can act before and after calling `next`; order defines behaviour. Authorization needs the user identity that authentication establishes, so authentication must run first.
- Q3(d): development: `dotnet user-secrets` or local environment variables, never `appsettings.json` in source control. Production: environment variables injected by the platform, or a managed secret store such as Azure Key Vault or AWS Secrets Manager.
- Q4(c): add a concurrency token (such as a row version). EF Core includes the original value in the `WHERE` clause of the `UPDATE`; if no row matches because someone else changed it, `SaveChanges` throws `DbUpdateConcurrencyException`, and the application can reload and ask the user to resolve the conflict.
- Q5(c): see the publishing table in Week 8: size, need for an installed runtime, start-up time and reflection limits.
