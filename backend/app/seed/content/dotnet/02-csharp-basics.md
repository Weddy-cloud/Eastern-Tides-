# Week 2: C# Language Fundamentals

## Learning outcomes

- Declare variables using built-in types and `var`, and explain static typing.
- Explain the difference between **value types** and **reference types**, including what happens on assignment.
- Use operators, string interpolation, conditionals, loops and `switch` expressions.
- Write methods with parameters, return values, optional and named arguments.
- Use **nullable reference types** to avoid `NullReferenceException`.

## 1. Statically typed, type-safe

C# is **statically typed**: every variable has a type that is known at compile time, and the compiler rejects code that uses a value in a way its type does not allow. This catches many mistakes before the program runs.

```
int count = 3;
string course = "DNET 101";
double average = 72.5;
bool passed = average >= 50;
char grade = 'B';
decimal fee = 1250.00m;   // decimal for money: exact base-10 arithmetic
```

The keyword `var` asks the compiler to **infer** the type from the right-hand side. The variable is still statically typed:

```
var students = 120;        // int
var name = "Ama";          // string
// students = "many";      // compile error: cannot convert string to int
```

Use `var` when the type is obvious from the right-hand side; spell the type out when it helps the reader.

### Built-in numeric types

- Integers: `byte` (8-bit unsigned), `short` (16), `int` (32), `long` (64). `int` is the default for whole numbers.
- Floating point: `float` (32-bit), `double` (64-bit, the default for literals like `2.5`).
- `decimal` (128-bit) stores base-10 values exactly. Use it for currency, because `0.1 + 0.2` is not exactly `0.3` in `double`.

Integer division truncates: `7 / 2` is `3`, while `7 / 2.0` is `3.5`. The `%` operator gives the remainder: `7 % 2` is `1`.

## 2. Value types and reference types

This is one of the most important ideas in .NET.

- **Value types** hold their data directly. Assigning one copies the value. All the numeric types, `bool`, `char`, `DateTime`, enums and any `struct` are value types.
- **Reference types** hold a **reference** (an address) to an object stored on the managed heap. Assigning one copies the reference, so both variables point to the **same object**. `string`, arrays, `class` instances, records declared with `record` (or `record class`) and delegates are reference types.

```
int a = 10;
int b = a;      // copy of the value
b = 20;         // a is still 10

int[] first = { 1, 2, 3 };
int[] second = first;   // copy of the reference
second[0] = 99;         // first[0] is now 99 as well
```

`string` is a reference type but it is **immutable**: every operation that seems to change a string, such as `ToUpper()` or `+`, returns a new string. Building a long string inside a loop with `+` creates many temporary strings; use `StringBuilder` instead.

Value types usually live inline (on the stack for local variables, or inside the containing object). Reference-type objects live on the heap and are cleaned up by the garbage collector when nothing references them any more.

## 3. Strings

```
var first = "Kofi";
var level = 200;
var line = $"{first} is in level {level}";          // interpolation
var path = @"C:\courses\dotnet";                     // verbatim: backslashes are literal
var padded = $"{level,6}|{3.14159:F2}";              // alignment and format: "   200|3.14"
var json = """
    { "course": "DNET 101" }
    """;                                             // raw string literal (C# 11)
```

Compare strings with `==` (compares contents, not references) or with `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` for case-insensitive comparison.

## 4. Control flow

```
if (score >= 70) Console.WriteLine("A");
else if (score >= 60) Console.WriteLine("B");
else Console.WriteLine("Keep going");

for (var i = 0; i < 5; i++) { /* ... */ }

foreach (var name in names) { Console.WriteLine(name); }

while (queue.Count > 0) { var item = queue.Dequeue(); }
```

### Switch expressions and pattern matching

The `switch` expression (C# 8 and later) returns a value and supports **patterns**:

```
string Grade(int score) => score switch
{
    >= 70 => "A",
    >= 60 => "B",
    >= 50 => "C",
    >= 0  => "F",
    _     => throw new ArgumentOutOfRangeException(nameof(score)),
};
```

The `_` is the **discard pattern** and matches anything. Other useful patterns include type patterns (`obj is string s`), property patterns (`person is { Age: >= 18 }`) and logical patterns (`c is >= 'a' and <= 'z'`).

## 5. Methods

```
static double Average(int[] scores)
{
    if (scores.Length == 0) return 0;
    var total = 0;
    foreach (var s in scores) total += s;
    return (double)total / scores.Length;
}
```

- **Expression-bodied members** shorten one-line methods: `static int Square(int x) => x * x;`
- **Optional parameters** have defaults: `void Greet(string name, string greeting = "Hello")`.
- **Named arguments** improve readability: `Greet(name: "Esi", greeting: "Akwaaba")`.
- **`out` parameters** return extra values: `int.TryParse(text, out var number)` returns `true` and sets `number` if parsing succeeded.
- **Tuples** return several values without a new type: `(int Min, int Max) Range(int[] xs) => (xs.Min(), xs.Max());`

By default arguments are passed **by value**: the method receives a copy of a value type, or a copy of the reference for a reference type. A method can therefore modify the object a reference points to, but cannot make the caller's variable point to a different object unless the parameter is declared `ref`.

## 6. Nullable value types and nullable reference types

A value type cannot normally be `null`. Adding `?` makes it nullable: `int? age = null;` Use `age.HasValue`, `age.Value` or the null-coalescing operator `age ?? 0`.

Reference types can always hold `null` at run time, and dereferencing `null` throws a `NullReferenceException`, one of the most common bugs in any language with nulls. With **nullable reference types** enabled (`<Nullable>enable</Nullable>`, the default in new projects), the compiler tracks nullability:

```
string name = "Ama";      // must not be null
string? nickname = null;  // may be null

Console.WriteLine(nickname.Length);    // warning: possible null dereference
Console.WriteLine(nickname?.Length);   // null-conditional: null instead of throwing
Console.WriteLine(nickname ?? name);   // null-coalescing: use name if nickname is null
nickname ??= "Ams";                    // assign only if currently null
```

These are compile-time warnings, not run-time checks. Treat them seriously: a project with zero nullable warnings has far fewer null-reference crashes. You can add `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` to make the build fail on them.

## 7. Arrays and enums

```
int[] scores = [72, 64, 88];            // collection expression (C# 12)
int[,] grid = new int[3, 3];            // two-dimensional array
Console.WriteLine(scores.Length);       // 3
Console.WriteLine(scores[^1]);          // index from end: 88
Console.WriteLine(string.Join(",", scores[0..2]));  // range: 72,64

enum Semester { First, Second, Summer }
var s = Semester.Second;
Console.WriteLine((int)s);              // 1
```

## Summary

- C# is statically typed; `var` infers a type but does not make a variable dynamic.
- Value types copy their data; reference types copy a reference to a shared object.
- `string` is an immutable reference type; use `StringBuilder` to build large strings.
- `switch` expressions with patterns replace long `if` chains.
- Turn on nullable reference types and fix the warnings to prevent `NullReferenceException`.

## Further reading

- Microsoft Learn: "A tour of the C# language" and "Value types" / "Reference types" in the C# language reference.
- Microsoft Learn: "Nullable reference types".
