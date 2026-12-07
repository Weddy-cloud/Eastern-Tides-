"""Seed courses shipped with the app. Content is original teaching notes in `content/`."""

from dataclasses import dataclass, field
from pathlib import Path

CONTENT_DIR = Path(__file__).parent / "content"


@dataclass(frozen=True)
class SeedMaterial:
    file: str
    title: str
    type: str  # slides | notes | past_question | other
    week: int | None
    description: str = ""


@dataclass(frozen=True)
class SeedCourse:
    slug: str
    code: str
    title: str
    description: str
    department: str
    level: int
    semester: str
    materials: tuple[SeedMaterial, ...] = field(default_factory=tuple)

    def markdown(self, material: SeedMaterial) -> str:
        return (CONTENT_DIR / self.slug / material.file).read_text(encoding="utf-8")

    def seed_key(self, material: SeedMaterial) -> str:
        return f"{self.slug}/{material.file}"


DOTNET = SeedCourse(
    slug="dotnet",
    code="DNET 101",
    title="Fundamentals of .NET",
    description=(
        "An introduction to building software on the .NET platform with C#. Covers the runtime and "
        "toolchain, the C# language, object-oriented design, collections and LINQ, asynchronous "
        "programming, web APIs with ASP.NET Core, data access with Entity Framework Core, and testing "
        "and deployment. Uses .NET 10 (LTS)."
    ),
    department="Computer Science",
    level=200,
    semester="First",
    materials=(
        SeedMaterial(
            "01-introduction.md",
            "Introduction to .NET and the Toolchain",
            "notes",
            1,
            "What .NET is, the CLR, BCL and SDK, LTS vs STS releases, and the dotnet CLI.",
        ),
        SeedMaterial(
            "02-csharp-basics.md",
            "C# Language Fundamentals",
            "notes",
            2,
            "Types, value vs reference semantics, strings, control flow, methods and nullable reference types.",
        ),
        SeedMaterial(
            "03-oop.md",
            "Object-Oriented Programming in C#",
            "notes",
            3,
            "Classes, encapsulation, inheritance, polymorphism, interfaces, structs, records and primary constructors.",
        ),
        SeedMaterial(
            "04-collections-linq.md",
            "Collections, Generics and LINQ",
            "notes",
            4,
            "Generics, choosing collections, lambdas and delegates, LINQ operators and deferred execution.",
        ),
        SeedMaterial(
            "05-exceptions-async.md",
            "Exceptions and Asynchronous Programming",
            "notes",
            5,
            "Exception handling, IDisposable, async/await, Task.WhenAll and cancellation.",
        ),
        SeedMaterial(
            "06-aspnet-core.md",
            "Building Web APIs with ASP.NET Core",
            "notes",
            6,
            "Minimal APIs, middleware, dependency injection, configuration, logging and RBAC.",
        ),
        SeedMaterial(
            "07-ef-core.md",
            "Data Access with Entity Framework Core",
            "notes",
            7,
            "Entities, DbContext, migrations, querying, the N+1 problem and change tracking.",
        ),
        SeedMaterial(
            "08-testing-deployment.md",
            "Testing, Packaging and Deployment",
            "notes",
            8,
            "xUnit, test doubles, WebApplicationFactory, publishing models, containers and CI.",
        ),
        SeedMaterial(
            "09-practice-exam.md",
            "Practice Examination with Suggested Answers",
            "past_question",
            9,
            "A full practice paper covering weeks 1-8, with suggested answers and marking guidance.",
        ),
    ),
)

AWS = SeedCourse(
    slug="aws",
    code="AWS 101",
    title="Fundamentals of AWS",
    description=(
        "Cloud computing on Amazon Web Services, aligned with the AWS Certified Cloud Practitioner "
        "(CLF-C02) exam domains: cloud concepts, global infrastructure, security and IAM, compute, "
        "storage, databases and networking, monitoring, pricing and support."
    ),
    department="Information Technology",
    level=200,
    semester="Second",
    materials=(
        SeedMaterial(
            "01-cloud-concepts.md",
            "Cloud Computing Concepts",
            "notes",
            1,
            "Service and deployment models, the six advantages of cloud, CapEx vs OpEx, Well-Architected pillars.",
        ),
        SeedMaterial(
            "02-global-infrastructure.md",
            "AWS Global Infrastructure and Ways to Use AWS",
            "notes",
            2,
            "Regions, Availability Zones, edge locations, the console, CLI, SDKs and infrastructure as code.",
        ),
        SeedMaterial(
            "03-security-iam.md",
            "Security, Identity and Compliance",
            "notes",
            3,
            "Shared responsibility, the root user, IAM, Organizations, encryption, threat detection and compliance.",
        ),
        SeedMaterial(
            "04-compute.md",
            "Compute Services",
            "notes",
            4,
            "EC2, instance families and pricing, load balancing, Auto Scaling, Lambda and containers.",
        ),
        SeedMaterial(
            "05-storage.md",
            "Storage Services",
            "notes",
            5,
            "S3 and storage classes, EBS, instance store, EFS, FSx, hybrid storage and AWS Backup.",
        ),
        SeedMaterial(
            "06-databases-networking.md",
            "Databases and Networking",
            "notes",
            6,
            "RDS, Aurora, DynamoDB, purpose-built databases, VPC design, security groups vs NACLs, Route 53 and CloudFront.",
        ),
        SeedMaterial(
            "07-monitoring-billing-support.md",
            "Monitoring, Pricing and Support",
            "notes",
            7,
            "CloudWatch, CloudTrail, Config, Trusted Advisor, cost tools, the Free Tier and AWS Support plans.",
        ),
        SeedMaterial(
            "08-practice-exam.md",
            "Practice Examination with Answers",
            "past_question",
            8,
            "26 Cloud Practitioner-style questions with explanations, plus short-answer practice.",
        ),
    ),
)

CATALOG: tuple[SeedCourse, ...] = (DOTNET, AWS)


def find_courses(codes: list[str] | None) -> list[SeedCourse]:
    if not codes:
        return list(CATALOG)
    wanted = {c.replace(" ", "").upper() for c in codes}
    selected = [c for c in CATALOG if c.code.replace(" ", "").upper() in wanted or c.slug.upper() in wanted]
    unknown = wanted - {c.code.replace(" ", "").upper() for c in selected} - {c.slug.upper() for c in selected}
    if unknown:
        raise ValueError(f"Unknown seed course(s): {', '.join(sorted(unknown))}")
    return selected
