# Week 4: Collections, Generics and LINQ

## Learning outcomes

- Explain why generics exist and write a simple generic method and class.
- Choose the right collection: array, `List<T>`, `Dictionary<TKey, TValue>`, `HashSet<T>`, `Queue<T>`, `Stack<T>`.
- Use lambda expressions and delegates (`Func`, `Action`, `Predicate`).
- Query data with LINQ using method syntax and query syntax.
- Explain **deferred execution** and when a LINQ query actually runs.

## 1. Generics

Before generics, collections stored `object`, so every read needed a cast and value types had to be **boxed** (wrapped in a heap object). **Generics** let you write code once with a type parameter and get full type safety and no boxing:

```
List<int> scores = [72, 64, 88];
scores.Add(91);
// scores.Add("ninety");   // compile error

static T Largest<T>(IEnumerable<T> items) where T : IComparable<T>
{
    T best = default!;
    var first = true;
    foreach (var item in items)
    {
        if (first || item.CompareTo(best) > 0) { best = item; first = false; }
    }
    return best;
}
```

`where T : IComparable<T>` is a **constraint**: `T` must implement `IComparable<T>`, so `CompareTo` can be called. Other constraints include `class`, `struct`, `new()` (has a parameterless constructor) and `notnull`.

A generic class:

```
public class Result<T>
{
    public bool Ok { get; private init; }
    public T? Value { get; private init; }
    public string? Error { get; private init; }
    public static Result<T> Success(T value) => new() { Ok = true, Value = value };
    public static Result<T> Failure(string error) => new() { Ok = false, Error = error };
}
```

## 2. Choosing a collection

| Collection | Use it when | Typical cost of lookup |
|---|---|---|
| `T[]` (array) | Fixed size known up front | O(1) by index |
| `List<T>` | Ordered, growable list (the default choice) | O(1) by index, O(n) search |
| `Dictionary<TKey, TValue>` | Look up a value by a key | O(1) average |
| `HashSet<T>` | Unique items, fast "contains" checks | O(1) average |
| `Queue<T>` | First in, first out (FIFO) processing | O(1) enqueue and dequeue |
| `Stack<T>` | Last in, first out (LIFO), e.g. undo | O(1) push and pop |
| `SortedDictionary<TKey, TValue>` | Keys kept in sorted order | O(log n) |

```
var capitals = new Dictionary<string, string>
{
    ["Ghana"] = "Accra",
    ["Nigeria"] = "Abuja",
};
if (capitals.TryGetValue("Ghana", out var city))
    Console.WriteLine(city);

var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
if (!seen.Add("ama@uni.edu")) Console.WriteLine("Duplicate email");
```

Indexing a dictionary with a missing key (`capitals["Togo"]`) throws `KeyNotFoundException`; use `TryGetValue` when a key may be absent.

Methods should usually accept the most general interface they need (`IEnumerable<T>`, `IReadOnlyList<T>`, `IReadOnlyDictionary<TKey, TValue>`) and return a concrete or read-only type. Accepting `IEnumerable<T>` means callers can pass an array, a list or a LINQ query.

## 3. Delegates and lambda expressions

A **delegate** is a type-safe reference to a method. The BCL provides generic delegate types so you rarely declare your own:

- `Func<T, TResult>`: takes arguments and returns a value. `Func<int, int> square = x => x * x;`
- `Action<T>`: takes arguments and returns nothing. `Action<string> log = msg => Console.WriteLine(msg);`
- `Predicate<T>`: returns a `bool`. `Predicate<int> isEven = n => n % 2 == 0;`

`x => x * x` is a **lambda expression**: an anonymous function. Lambdas can **capture** variables from the surrounding scope; the captured variable is shared, not copied, so later changes are visible inside the lambda.

## 4. LINQ

**Language Integrated Query (LINQ)** is a set of extension methods on `IEnumerable<T>` (in `System.Linq`) for filtering, projecting, sorting, grouping and aggregating data. The same operators work on in-memory collections, XML, and databases through Entity Framework Core (Week 7).

```
record Result(string Student, string Course, int Score);

List<Result> results =
[
    new("Ama", "DNET 101", 78),
    new("Kofi", "DNET 101", 55),
    new("Esi", "AWS 101", 91),
    new("Ama", "AWS 101", 66),
];

var passedDotnet = results
    .Where(r => r.Course == "DNET 101" && r.Score >= 60)   // filter
    .OrderByDescending(r => r.Score)                       // sort
    .Select(r => r.Student)                                // project
    .ToList();                                             // execute
```

### Common operators

- Filtering: `Where`, `OfType<T>`, `Distinct`, `DistinctBy`
- Projection: `Select`, `SelectMany` (flattens nested sequences)
- Ordering: `OrderBy`, `OrderByDescending`, `ThenBy`
- Element: `First`, `FirstOrDefault`, `Single`, `Last`, `ElementAt`
- Quantifiers: `Any`, `All`, `Contains`
- Aggregation: `Count`, `Sum`, `Average`, `Min`, `Max`, `MinBy`, `MaxBy`, `Aggregate`
- Partitioning: `Take`, `Skip`, `TakeWhile`, `Chunk`
- Grouping and joining: `GroupBy`, `Join`, `GroupJoin`, `Zip`, `ToDictionary`, `ToLookup`

`First()` throws if the sequence is empty; `FirstOrDefault()` returns `default` (null for reference types). `Single()` throws unless there is **exactly one** element, which makes it useful for asserting uniqueness.

### Grouping

```
var averages = results
    .GroupBy(r => r.Course)
    .Select(g => new { Course = g.Key, Average = g.Average(r => r.Score), Count = g.Count() });

foreach (var a in averages)
    Console.WriteLine($"{a.Course}: {a.Average:F1} from {a.Count} students");
```

`new { ... }` creates an **anonymous type**, convenient for intermediate results inside a method.

### Query syntax

The compiler translates query syntax into the same method calls. Use whichever reads better:

```
var top = from r in results
          where r.Score >= 60
          orderby r.Score descending
          select new { r.Student, r.Score };
```

## 5. Deferred execution

Most LINQ operators do **not** run when you write them. They build a query that runs when you **enumerate** it: in a `foreach`, or when you call a materialising method such as `ToList()`, `ToArray()`, `ToDictionary()`, `Count()`, `First()` or `Sum()`.

```
var numbers = new List<int> { 1, 2, 3 };
var bigOnes = numbers.Where(n => n > 1);   // nothing runs yet
numbers.Add(10);
Console.WriteLine(bigOnes.Count());       // 3: the query sees 2, 3 and 10
```

Consequences:

- Enumerating the same query twice runs it twice. If the source is expensive (a database or a file), call `ToList()` once and reuse the list.
- Exceptions inside a lambda appear when the query runs, not where it was written.
- With Entity Framework Core, the query is translated to SQL and sent to the database only when it is enumerated, so building the query step by step is cheap.

## 6. Iterators with yield

You can write your own lazy sequences with `yield return`:

```
static IEnumerable<int> Fibonacci()
{
    var (a, b) = (0, 1);
    while (true)
    {
        yield return a;
        (a, b) = (b, a + b);
    }
}
Console.WriteLine(string.Join(", ", Fibonacci().Take(8)));  // 0, 1, 1, 2, 3, 5, 8, 13
```

The method body runs only as far as needed to produce each requested element, which is why an infinite sequence is safe when combined with `Take`.

## Summary

- Generics give type safety and avoid boxing; constraints restrict what a type parameter can be.
- `List<T>` and `Dictionary<TKey, TValue>` are the everyday collections; `HashSet<T>` for uniqueness.
- Lambdas are anonymous functions; `Func`, `Action` and `Predicate` are the standard delegate types.
- LINQ queries are lazy: they run when enumerated. Materialise with `ToList()` to run once.

## Further reading

- Microsoft Learn: "Generics in .NET", "Collections and data structures", and "Language Integrated Query (LINQ)".
