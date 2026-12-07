"""Idempotent course seeding through the real upload → index pipeline."""

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.seed.catalog import SeedCourse, SeedMaterial
from app.seed.pdf import render_markdown_pdf
from app.services import cloudinary_service, ingestion_service
from app.services.content_service import replace_sections, sections_from_markdown
from app.services.notification_service import audit
from app.services.pdf_service import PdfError, extract_pages
from app.utils.helpers import utcnow


@dataclass
class SeedReport:
    courses_created: list[str] = field(default_factory=list)
    courses_existing: list[str] = field(default_factory=list)
    materials_created: int = 0
    materials_skipped: int = 0
    materials_reindexed: int = 0
    content_built: int = 0
    failed: list[str] = field(default_factory=list)


def _file_name(material: SeedMaterial) -> str:
    return material.file.replace(".md", ".pdf")


def render_material(course: SeedCourse, material: SeedMaterial) -> bytes:
    return render_markdown_pdf(
        course.markdown(material),
        header_text=f"{course.code}  |  {course.title}",
        subtitle=f"{course.code} {course.title}" + (f"  |  Week {material.week}" if material.week else ""),
    )


def write_pdfs(courses: list[SeedCourse], out_dir: Path) -> list[Path]:
    paths = []
    for course in courses:
        folder = out_dir / course.slug
        folder.mkdir(parents=True, exist_ok=True)
        for material in course.materials:
            path = folder / _file_name(material)
            path.write_bytes(render_material(course, material))
            paths.append(path)
    return paths


async def _ensure_content(
    db: AsyncIOMotorDatabase,
    course: SeedCourse,
    material: SeedMaterial,
    doc: dict,
    pdf: bytes,
    report: SeedReport,
    log,
) -> None:
    """Store the material's structured sections (built from its Markdown, no LLM call) if missing.

    Seeds keep `content_source: pdf`, so the assistant still cites exact PDF pages; the sections
    are what students read in the course's Lessons view.
    """
    if doc.get("section_count"):
        return
    try:
        pages, _ = await asyncio.to_thread(extract_pages, pdf)
    except PdfError:
        pages = []  # sections are still built, just without page numbers
    content = sections_from_markdown(course.markdown(material), pages, material.description)
    if not content["sections"]:
        return
    count = await replace_sections(db, doc, content)
    await db.materials.update_one({"_id": doc["_id"]}, {"$set": {"content_source": doc.get("content_source") or "pdf"}})
    report.content_built += 1
    log(f"    content: {count} sections")


async def _ensure_course(db: AsyncIOMotorDatabase, course: SeedCourse, owner: dict, report: SeedReport) -> dict:
    existing = await db.courses.find_one({"code": course.code})
    if existing:
        report.courses_existing.append(course.code)
        return existing
    now = utcnow()
    doc = {
        "code": course.code,
        "title": course.title,
        "description": course.description,
        "department": course.department,
        "level": course.level,
        "semester": course.semester,
        "lecturer_id": owner["_id"],
        "co_lecturers": [],
        "student_count": 0,
        "material_count": 0,
        "is_archived": False,
        "seed_key": course.slug,
        "created_at": now,
        "updated_at": now,
    }
    try:
        result = await db.courses.insert_one(doc)
    except DuplicateKeyError:
        return await db.courses.find_one({"code": course.code})
    doc["_id"] = result.inserted_id
    report.courses_created.append(course.code)
    await audit(db, owner, "course.create", "course", result.inserted_id, {"code": course.code, "source": "seed"})
    return doc


async def seed_courses(
    db: AsyncIOMotorDatabase,
    owner: dict,
    courses: list[SeedCourse],
    *,
    index: bool = True,
    log: Callable[[str], None] = print,
) -> SeedReport:
    """Create the courses (if missing) and upload + index each material (if missing).

    Re-running is safe: materials are matched by `seed_key`, ready ones are skipped and
    failed ones are re-indexed. With `index=False`, materials are left `queued` and the
    API indexes them on its next start-up.
    """
    report = SeedReport()
    for course in courses:
        course_doc = await _ensure_course(db, course, owner, report)
        course_id = course_doc["_id"]
        log(f"{course.code} {course.title} ({course_id})")

        for material in course.materials:
            key = course.seed_key(material)
            existing = await db.materials.find_one({"course_id": course_id, "seed_key": key})
            if existing:
                if not existing.get("section_count"):
                    await _ensure_content(db, course, material, existing, render_material(course, material), report, log)
                if existing.get("status") == "failed" and index:
                    log(f"  re-indexing  {material.title}")
                    # Index from the rendered PDF rather than downloading it back from storage.
                    pdf = render_material(course, material)
                    await ingestion_service.ingest_material(str(existing["_id"]), db, pdf, False)
                    report.materials_reindexed += 1
                    await _check(db, existing["_id"], material, report, log)
                else:
                    report.materials_skipped += 1
                    log(f"  exists       {material.title} [{existing.get('status')}]")
                continue

            pdf = render_material(course, material)
            oid = ObjectId()
            cloud = await cloudinary_service.upload_file(pdf, str(oid), str(course_id))
            now = utcnow()
            doc = {
                "_id": oid,
                "course_id": course_id,
                "title": material.title,
                "type": material.type,
                "week": material.week,
                "description": material.description,
                "file_url": cloud["secure_url"],
                "cloudinary_public_id": cloud["public_id"],
                "file_name": _file_name(material),
                "file_size": cloud["bytes"],
                "page_count": 0,
                "chunk_count": 0,
                "uploaded_by": owner["_id"],
                "status": "queued",
                "is_indexed": False,
                "index_error": None,
                "seed_key": key,
                # Seeding is not news: don't notify enrolled students.
                "notified": True,
                "content_source": "pdf",
                "created_at": now,
                "updated_at": now,
            }
            await db.materials.insert_one(doc)
            await _ensure_content(db, course, material, doc, pdf, report, log)
            await db.courses.update_one({"_id": course_id}, {"$inc": {"material_count": 1}, "$set": {"updated_at": now}})
            report.materials_created += 1
            if index:
                log(f"  indexing     {material.title}")
                await ingestion_service.ingest_material(str(oid), db, pdf, False)
                await _check(db, oid, material, report, log)
            else:
                log(f"  uploaded     {material.title} (queued for indexing)")
    return report


async def _check(db: AsyncIOMotorDatabase, oid: ObjectId, material: SeedMaterial, report: SeedReport, log) -> None:
    doc = await db.materials.find_one({"_id": oid}, {"status": 1, "chunk_count": 1, "page_count": 1, "index_error": 1})
    if doc and doc.get("status") == "ready":
        log(f"    ready: {doc.get('page_count')} pages, {doc.get('chunk_count')} chunks")
    else:
        error = (doc or {}).get("index_error") or "unknown error"
        report.failed.append(f"{material.title}: {error}")
        log(f"    FAILED: {error}")
