# Week 5: Exceptions, Resource Management and Asynchronous Programming

## Learning outcomes

- Throw, catch and filter exceptions, and know when **not** to catch.
- Release resources reliably with `using` and `IDisposable`.
- Explain the difference between CPU-bound and I/O-bound work.
- Write asynchronous code with `async`, `await` and `Task`, and avoid the common deadlock and "fire-and-forget" mistakes.
- Run independent operations concurrently with `Task.WhenAll` and support cancellation with `CancellationToken`.

## 1. Exceptions

.NET reports errors with **exceptions**, objects derived from `System.Exception`. When an exception is thrown, the runtime unwinds the call stack until it finds a matching `catch` block. If none is found the program terminates.

```
try
{
    var text = File.ReadAllText("scores.csv");
    var first = int.Parse(text.Split(',')[0]);
}
catch (FileNotFoundException ex)
{
    Console.WriteLine($"Missing file: {ex.FileName}");
}
catch (FormatException)
{
    Console.WriteLine("The file does not start with a number.");
}
finally
{
    Console.WriteLine("Runs whether or not an exception occurred.");
}
```

Rules of thumb:

- Catch the **most specific** exception types first. A `catch (Exception)` placed first would hide the others.
- Only catch an exception if you can **handle** it: retry, use a fallback, or add useful context. Otherwise let it propagate to a central handler (in ASP.NET Core, the exception-handling middleware).
- To rethrow, use `throw;` not `throw ex;`. `throw ex;` resets the stack trace and hides where the error really happened.
- **Exception filters** catch conditionally: `catch (HttpRequestException ex) when (ex.StatusCode == HttpStatusCode.NotFound)`.
- Do not use exceptions for normal control flow. Prefer the `TryXxx` pattern (`int.TryParse`, `Dictionary.TryGetValue`) when failure is expected.

Common built-in exceptions: `ArgumentException`, `ArgumentNullException` and `ArgumentOutOfRangeException` (bad input to a method), `InvalidOperationException` (the object is in the wrong state for the call), `NullReferenceException`, `KeyNotFoundException`, `NotSupportedException`, `TimeoutException` and `OperationCanceledException`.

Guard clauses have helpers: `ArgumentNullException.ThrowIfNull(student);` and `ArgumentOutOfRangeException.ThrowIfNegative(score);`.

A custom exception should end in `Exception` and derive from `Exception` or a more specific base:

```
public class EnrollmentClosedException(string courseCode)
    : InvalidOperationException($"Enrollment for {courseCode} is closed.");
```

## 2. Deterministic clean-up with using

The garbage collector frees memory, but not **unmanaged resources** such as file handles, network sockets and database connections. Types that hold such resources implement `IDisposable` (or `IAsyncDisposable`). The `using` statement guarantees `Dispose()` is called, even if an exception is thrown:

```
using var reader = new StreamReader("scores.csv");   // disposed at the end of the scope
var header = reader.ReadLine();

await using var connection = new SqliteConnection(connectionString);  // async disposal
```

`using` compiles to a `try`/`finally` that calls `Dispose`. Forgetting it can exhaust file handles or database connection pools under load.

## 3. Why asynchronous programming?

Work falls into two kinds:

- **CPU-bound**: the processor is busy computing (resizing an image, hashing passwords, parsing a large file).
- **I/O-bound**: the program is waiting for something external (a database query, an HTTP call, a disk read).

During I/O-bound work a thread that blocks simply sits idle. In a web server, each blocked thread is a thread that cannot serve other requests; under load the thread pool runs out and the server slows to a crawl. **Asynchronous** code releases the thread while waiting and resumes when the result arrives, so a small number of threads can serve thousands of concurrent requests.

## 4. async and await

```
public async Task<int> CountLinesAsync(string path, CancellationToken ct = default)
{
    var text = await File.ReadAllTextAsync(path, ct);
    return text.Split('\n').Length;
}

var lines = await CountLinesAsync("notes.txt");
```

- An `async` method returns `Task` (no result), `Task<T>` (a result of type `T`), or `ValueTask<T>` (an optimisation for results that are often available immediately).
- `await` pauses the method **without blocking the thread** until the awaited task completes, then continues with the result. If the task failed, `await` rethrows its exception, so ordinary `try`/`catch` works.
- By convention, asynchronous method names end in `Async`.
- `async void` should be used **only** for event handlers. Exceptions from an `async void` method cannot be caught by the caller and can crash the process.

The compiler rewrites an `async` method into a **state machine**: the code after each `await` becomes a continuation that runs when the awaited operation finishes.

### Avoid blocking on async code

Calling `.Result` or `.Wait()` on a task blocks the current thread. In environments with a synchronisation context (desktop UI apps, and classic ASP.NET on .NET Framework) this can **deadlock**: the continuation needs the very thread that is blocked waiting for it. Even where it does not deadlock (ASP.NET Core has no synchronisation context), it wastes a thread. The rule is **async all the way**: if you call an async method, make the caller async too and `await` it.

## 5. Running work concurrently

Awaiting tasks one after another runs them **sequentially**. Start independent operations first, then await them together:

```
var studentsTask = api.GetStudentsAsync(courseId);
var materialsTask = api.GetMaterialsAsync(courseId);
await Task.WhenAll(studentsTask, materialsTask);   // total time ~ the slower of the two

var students = studentsTask.Result;   // safe: the task has already completed
```

- `Task.WhenAll` completes when all tasks complete; if any fail, awaiting it throws the first exception (the others are in `Exception.InnerExceptions` of the task).
- `Task.WhenAny` completes when the first task completes; useful for timeouts.
- For **CPU-bound** work, `await Task.Run(() => Compute())` moves the work to a thread-pool thread so a UI thread stays responsive. In ASP.NET Core it brings no benefit, because the request is already on a thread-pool thread.
- `Parallel.ForEachAsync` processes a collection with a limited degree of parallelism.

## 6. Cancellation

Long operations should accept a `CancellationToken` and pass it down to every async call. Callers cancel through a `CancellationTokenSource`:

```
using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(5));   // auto-cancel after 5 s
try
{
    var html = await httpClient.GetStringAsync("https://example.com", cts.Token);
}
catch (OperationCanceledException)
{
    Console.WriteLine("Timed out.");
}
```

In ASP.NET Core, an endpoint can take a `CancellationToken` parameter; it is cancelled automatically if the client disconnects, so the server stops doing work nobody will receive.

## 7. Async streams

`IAsyncEnumerable<T>` combines `yield return` with `await`, producing items as they become available. Consume it with `await foreach`:

```
async IAsyncEnumerable<string> ReadLinesAsync(string path)
{
    using var reader = new StreamReader(path);
    while (await reader.ReadLineAsync() is { } line)
        yield return line;
}

await foreach (var line in ReadLinesAsync("log.txt"))
    Console.WriteLine(line);
```

## Summary

- Catch only what you can handle, most specific first; rethrow with `throw;`.
- Use `using` / `await using` for anything `IDisposable`.
- Use `async`/`await` for I/O-bound work; never block with `.Result` or `.Wait()`; avoid `async void`.
- Start independent tasks together and `await Task.WhenAll`.
- Accept and pass along a `CancellationToken` in long-running operations.

## Further reading

- Microsoft Learn: "Exceptions and exception handling", "Asynchronous programming with async and await", and "Task cancellation".
