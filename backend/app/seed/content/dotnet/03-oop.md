# Week 3: Object-Oriented Programming in C#

## Learning outcomes

- Define classes with fields, properties, constructors and methods.
- Apply the four pillars of OOP: encapsulation, abstraction, inheritance and polymorphism.
- Choose between a `class`, a `struct`, a `record` and an `interface`.
- Use access modifiers correctly.
- Use primary constructors and `init`-only properties to write concise immutable types.

## 1. Classes and objects

A **class** is a blueprint; an **object** is an instance created from it with `new`.

```
public class Student
{
    private readonly List<int> _scores = new();   // field: internal state

    public Student(string name, string studentId)  // constructor
    {
        Name = name;
        StudentId = studentId;
    }

    public string Name { get; }                    // read-only property
    public string StudentId { get; }
    public int Level { get; set; } = 100;          // auto-property with default

    public double Average => _scores.Count == 0 ? 0 : _scores.Average();  // computed property

    public void AddScore(int score)
    {
        if (score is < 0 or > 100)
            throw new ArgumentOutOfRangeException(nameof(score), "Score must be 0-100");
        _scores.Add(score);
    }
}

var ama = new Student("Ama Mensah", "10912345");
ama.AddScore(78);
Console.WriteLine($"{ama.Name}: {ama.Average}");
```

**Properties** look like fields to callers but are really pairs of `get` and `set` methods. They let a class validate input and change its internal representation later without breaking callers. By convention, fields are private and named `_camelCase`; public members use `PascalCase`.

## 2. Encapsulation and access modifiers

**Encapsulation** means hiding internal state and exposing only a safe interface. In the example above, callers cannot reach `_scores` directly, so they cannot add an invalid score.

| Modifier | Visible to |
|---|---|
| `public` | Any code |
| `private` | Only the containing type (the default for members) |
| `protected` | The containing type and types derived from it |
| `internal` | Any code in the same assembly (the default for top-level types) |
| `protected internal` | Same assembly, or derived types in other assemblies |
| `private protected` | Derived types in the same assembly |
| `file` | Only the source file (C# 11) |

Start with the most restrictive modifier and widen it only when needed.

## 3. Inheritance

A class can **inherit** from one base class, reusing its members and adding or overriding behaviour.

```
public abstract class Material
{
    protected Material(string title) => Title = title;
    public string Title { get; }
    public abstract int EstimatedMinutes();             // must be overridden
    public virtual string Describe() => $"{Title} ({EstimatedMinutes()} min)";
}

public class Slides : Material
{
    public Slides(string title, int count) : base(title) => Count = count;
    public int Count { get; }
    public override int EstimatedMinutes() => Count * 2;
}

public sealed class Video : Material
{
    public Video(string title, TimeSpan length) : base(title) => Length = length;
    public TimeSpan Length { get; }
    public override int EstimatedMinutes() => (int)Length.TotalMinutes;
    public override string Describe() => "Video: " + base.Describe();
}
```

- `abstract` classes cannot be instantiated and may contain `abstract` members with no body.
- `virtual` members **may** be overridden; `override` replaces them in a derived class.
- `sealed` prevents further inheritance.
- `base` calls the base class constructor or member.
- Every type ultimately derives from `System.Object`, which provides `ToString()`, `Equals()` and `GetHashCode()`.

C# does **not** support multiple inheritance of classes. A class has exactly one base class but can implement any number of interfaces.

## 4. Polymorphism

**Polymorphism** lets code work with a base type while the actual behaviour comes from the derived type at run time:

```
List<Material> week1 = [new Slides("Intro", 30), new Video("Setup", TimeSpan.FromMinutes(12))];
foreach (var m in week1)
    Console.WriteLine(m.Describe());     // calls the right override for each object
```

The call to `EstimatedMinutes()` is resolved at run time based on the object's real type. This is called **dynamic dispatch**.

## 5. Interfaces and abstraction

An **interface** is a contract: a set of members a type promises to provide, with no state.

```
public interface IGradable
{
    double Score { get; }
    bool HasPassed(double passMark = 50) => Score >= passMark;   // default implementation
}

public class Quiz : IGradable
{
    public double Score { get; init; }
}
```

**Abstraction** means depending on what something does rather than how. If a service accepts an `INotificationSender` instead of a concrete `EmailSender`, you can swap in an `SmsSender` or a fake for testing without changing the service. This idea is the foundation of **dependency injection** in ASP.NET Core (Week 6). By convention interface names start with `I`.

Abstract class or interface? Use an **abstract class** to share implementation and state among closely related types. Use an **interface** to describe a capability that unrelated types can have (for example `IComparable<T>`, `IDisposable`, `IEnumerable<T>`).

## 6. Structs

A **struct** is a value type. Use it for small, immutable values that are copied by value, such as a coordinate or a money amount. Prefer `readonly struct` so every field is immutable:

```
public readonly struct Money(decimal amount, string currency)
{
    public decimal Amount { get; } = amount;
    public string Currency { get; } = currency;
    public override string ToString() => $"{Amount:N2} {Currency}";
}
```

## 7. Records

A **record** is a type designed for holding data. The compiler generates **value-based equality**, a readable `ToString()`, and support for non-destructive mutation with `with`:

```
public record Course(string Code, string Title, int Level);

var a = new Course("DNET 101", "Fundamentals of .NET", 200);
var b = new Course("DNET 101", "Fundamentals of .NET", 200);
Console.WriteLine(a == b);                 // True: compares values, not references
var renamed = a with { Title = ".NET Fundamentals" };
Console.WriteLine(renamed);                // Course { Code = DNET 101, Title = .NET Fundamentals, Level = 200 }
```

`record` (or `record class`) is a reference type; `record struct` is a value type. Records with positional parameters are immutable by default, which makes them ideal for data transfer objects (DTOs), events and API request and response models.

## 8. Primary constructors and init-only setters

C# 12 added **primary constructors** for all classes and structs. The parameters are in scope throughout the type:

```
public class EnrollmentService(IStudentRepository students, ILogger<EnrollmentService> logger)
{
    public async Task EnrollAsync(string studentId, string courseCode)
    {
        logger.LogInformation("Enrolling {Student} in {Course}", studentId, courseCode);
        await students.AddEnrollmentAsync(studentId, courseCode);
    }
}
```

An `init` accessor allows a property to be set only during object initialisation, and `required` forces callers to set it:

```
public class Lecturer
{
    public required string Name { get; init; }
    public string? Office { get; init; }
}
var l = new Lecturer { Name = "Dr Boateng" };   // Office optional, Name required
```

## 9. Static members and extension methods

`static` members belong to the type, not to an instance: `Math.Max(3, 7)`. A `static class` cannot be instantiated and holds only static members. **Extension methods** add methods to an existing type without modifying it; LINQ (Week 4) is built entirely from them:

```
public static class StringExtensions
{
    public static string Initials(this string fullName) =>
        string.Concat(fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries).Select(p => p[0]));
}
Console.WriteLine("Ama Serwaa Mensah".Initials());   // ASM
```

## Summary

- Classes combine state (fields, properties) and behaviour (methods). Keep fields private.
- Inheritance is single; use `abstract`, `virtual`, `override` and `sealed` to control it.
- Interfaces describe capabilities and enable dependency injection and testing.
- Use `record` for data with value equality, `struct` for small values, `class` for objects with identity and behaviour.

## Further reading

- Microsoft Learn: "Object-oriented programming (C#)", "Records", and "Primary constructors".
