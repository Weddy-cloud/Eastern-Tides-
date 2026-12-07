# Week 7: Data Access with Entity Framework Core

## Learning outcomes

- Explain what an object-relational mapper (ORM) does and the trade-offs of using one.
- Define entities and a `DbContext`, and configure relationships.
- Create and apply **migrations**.
- Query with LINQ, load related data, and avoid the **N+1 query** problem.
- Explain **change tracking** and when to use `AsNoTracking()`.

## 1. What is EF Core?

**Entity Framework Core (EF Core)** is the official object-relational mapper for .NET. It maps C# classes (**entities**) to database tables and translates LINQ queries into SQL. It supports SQL Server, PostgreSQL, SQLite, MySQL and Azure Cosmos DB, among others, through **database providers** installed as NuGet packages.

Benefits: you write queries in strongly typed C#, the schema is version-controlled through migrations, and switching providers (for example SQLite for tests, PostgreSQL in production) is mostly configuration. Trade-offs: you must understand the SQL it generates to avoid slow queries, and very complex reports are sometimes clearer in raw SQL. Lighter alternatives such as **Dapper** map query results to objects but leave the SQL to you.

```
dotnet add package Microsoft.EntityFrameworkCore.Sqlite
dotnet add package Microsoft.EntityFrameworkCore.Design
dotnet tool install --global dotnet-ef
```

## 2. Entities and the DbContext

```
public class Course
{
    public int Id { get; set; }                         // primary key by convention
    public required string Code { get; set; }
    public required string Title { get; set; }
    public int Level { get; set; }
    public List<Enrollment> Enrollments { get; set; } = [];   // navigation property
}

public class Student
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Email { get; set; }
    public List<Enrollment> Enrollments { get; set; } = [];
}

public class Enrollment
{
    public int Id { get; set; }
    public int CourseId { get; set; }                   // foreign key by convention
    public Course Course { get; set; } = null!;
    public int StudentId { get; set; }
    public Student Student { get; set; } = null!;
    public DateTime EnrolledAt { get; set; }
}

public class CampusDb(DbContextOptions<CampusDb> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Course>().HasIndex(c => c.Code).IsUnique();
        model.Entity<Course>().Property(c => c.Code).HasMaxLength(20);
        model.Entity<Enrollment>().HasIndex(e => new { e.StudentId, e.CourseId }).IsUnique();
    }
}
```

A **DbContext** represents a session with the database: it tracks loaded entities and saves changes as a unit of work. A **DbSet<T>** represents a table you can query.

EF Core uses **conventions**: a property called `Id` or `<Type>Id` becomes the primary key, and `CourseId` next to a `Course` navigation becomes a foreign key. Override conventions with **data annotations** (`[MaxLength(20)]`, `[Required]`) or the **fluent API** in `OnModelCreating`, as above. The fluent API is more powerful and keeps entity classes clean.

Register the context with dependency injection. `AddDbContext` registers it with a **scoped** lifetime, one instance per HTTP request:

```
builder.Services.AddDbContext<CampusDb>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Campus")));
```

A `DbContext` is **not thread-safe**. Never share one instance across concurrent operations or store it in a singleton.

## 3. Migrations

A **migration** is a generated C# class describing a schema change. Migrations let the database schema evolve with the code and be reviewed in source control.

```
dotnet ef migrations add InitialCreate     # generate a migration from model changes
dotnet ef database update                  # apply pending migrations
dotnet ef migrations script --idempotent   # produce a SQL script for production
```

Each migration has an `Up` method (apply) and a `Down` method (revert). EF Core records applied migrations in the `__EFMigrationsHistory` table. In production, prefer generating an idempotent SQL script or a migration bundle (`dotnet ef migrations bundle`) and applying it as a deployment step, rather than migrating automatically at application start-up when several instances might try at once.

## 4. Querying

```
var level200 = await db.Courses
    .Where(c => c.Level == 200)
    .OrderBy(c => c.Code)
    .Select(c => new { c.Code, c.Title, Students = c.Enrollments.Count })
    .ToListAsync(ct);
```

EF Core translates the whole expression into a single SQL statement, including the `COUNT` subquery. Only the selected columns are fetched. Use the async methods (`ToListAsync`, `FirstOrDefaultAsync`, `CountAsync`, `AnyAsync`) in web applications.

Other ways to find data:

- `await db.Courses.FindAsync(id)` looks up by primary key and returns an already-tracked entity without a database query if it is in memory.
- `FirstOrDefaultAsync(c => c.Code == code)` returns `null` when nothing matches.

### Loading related data and the N+1 problem

Navigation properties are not loaded automatically. Consider:

```
var courses = await db.Courses.ToListAsync();
foreach (var c in courses)
{
    var count = await db.Enrollments.CountAsync(e => e.CourseId == c.Id);   // one query per course
}
```

This runs **1 + N** queries: one for the courses and one per course. With 500 courses that is 501 round-trips. Fix it by asking for everything in one query, either by **projecting** (`Select` with `c.Enrollments.Count`, as shown earlier, usually the best option) or by **eager loading**:

```
var withStudents = await db.Courses
    .Include(c => c.Enrollments)
        .ThenInclude(e => e.Student)
    .ToListAsync();
```

Lazy loading (navigation properties loaded on first access) is available but off by default because it makes N+1 problems easy to create by accident.

## 5. Saving data and change tracking

```
var course = new Course { Code = "DNET 101", Title = "Fundamentals of .NET", Level = 200 };
db.Courses.Add(course);
await db.SaveChangesAsync(ct);        // INSERT; course.Id is now set

course.Title = ".NET Fundamentals";   // the change tracker notices this
await db.SaveChangesAsync(ct);        // UPDATE only the changed column

db.Courses.Remove(course);
await db.SaveChangesAsync(ct);        // DELETE
```

Entities returned from a query are **tracked**: EF Core keeps a snapshot and, on `SaveChangesAsync`, compares each entity with its snapshot and generates the needed `INSERT`, `UPDATE` and `DELETE` statements in a **single transaction**.

For read-only queries, tracking is wasted work. Use `AsNoTracking()`:

```
var catalogue = await db.Courses.AsNoTracking().ToListAsync(ct);
```

For bulk changes, `ExecuteUpdateAsync` and `ExecuteDeleteAsync` run a single SQL statement without loading entities:

```
await db.Enrollments.Where(e => e.EnrolledAt < cutoff).ExecuteDeleteAsync(ct);
```

## 6. Concurrency and safety

- **SQL injection**: LINQ queries and `FromSql($"... {value}")` with interpolation are parameterised automatically. Never build SQL by concatenating user input, and never pass user input to `FromSqlRaw` without parameters.
- **Optimistic concurrency**: mark a property as a concurrency token (for example a `[Timestamp] byte[] RowVersion` on SQL Server). If two users edit the same row, the second save throws `DbUpdateConcurrencyException` instead of silently overwriting the first user's change.
- **Unique constraints** enforced by the database (the unique index on `Code` above) are the reliable way to prevent duplicates; checking with `AnyAsync` first is not enough under concurrent requests.

## Summary

- EF Core maps entities to tables and LINQ to SQL; a scoped `DbContext` is a unit of work.
- Configure the model with conventions, annotations or the fluent API; evolve it with migrations.
- Avoid N+1 queries with projection or `Include`.
- Use `AsNoTracking()` for read-only queries and `ExecuteUpdate`/`ExecuteDelete` for bulk changes.
- Let the database enforce uniqueness; use concurrency tokens to prevent lost updates.

## Further reading

- Microsoft Learn: "Entity Framework Core overview", "Migrations overview", "Loading related data", and "Efficient querying".
