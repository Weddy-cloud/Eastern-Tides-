import asyncio
import logging

import httpx
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import settings
from app.services.chunking_service import chunk_pages
from app.services.cloudinary_service import signed_download_url
from app.services.embedding_service import generate_embeddings
from app.services.notification_service import notify_course_students
from app.services.pdf_service import PdfError, extract_pages
from app.services.pinecone_service import delete_material_vectors, upsert_vectors
from app.utils.helpers import utcnow

logger = logging.getLogger(__name__)

_semaphore: asyncio.Semaphore | None = None


def _get_semaphore() -> asyncio.Semaphore:
    global _semaphore
    if _semaphore is None:
        _semaphore = asyncio.Semaphore(settings.ingestion_concurrency)
    return _semaphore


def vector_id(material_id: str, page: int, chunk_index: int) -> str:
    return f"chunk_{material_id}_{page}_{chunk_index}"


async def _set_status(db: AsyncIOMotorDatabase, mat_oid: ObjectId, status: str, **fields) -> None:
    await db.materials.update_one(
        {"_id": mat_oid},
        {"$set": {"status": status, "is_indexed": status == "ready", "updated_at": utcnow(), **fields}},
    )


async def remove_material_index(db: AsyncIOMotorDatabase, material: dict) -> None:
    mat_oid = material["_id"]
    ids = [
        c["pinecone_vector_id"]
        async for c in db.material_chunks.find({"material_id": mat_oid}, {"pinecone_vector_id": 1})
        if c.get("pinecone_vector_id")
    ]
    await delete_material_vectors(str(material["course_id"]), str(mat_oid), ids or None)
    await db.material_chunks.delete_many({"material_id": mat_oid})
    await db.material_summaries.delete_many({"material_id": mat_oid})


async def ingest_material(
    material_id: str,
    db: AsyncIOMotorDatabase,
    pdf_bytes: bytes | None = None,
    notify: bool = True,
) -> None:
    """Extract → chunk → embed → upsert. Idempotent: any previous index is removed first."""
    mat_oid = ObjectId(material_id)
    async with _get_semaphore():
        material = await db.materials.find_one({"_id": mat_oid})
        if not material:
            return
        course_id = str(material["course_id"])
        await _set_status(db, mat_oid, "processing", index_error=None)
        try:
            if pdf_bytes is None:
                public_id = material.get("cloudinary_public_id")
                url = signed_download_url(public_id) if public_id else material["file_url"]
                async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
                    resp = await client.get(url)
                    resp.raise_for_status()
                    pdf_bytes = resp.content

            pages, total_pages = await asyncio.to_thread(extract_pages, pdf_bytes, settings.max_pdf_pages)
            if not pages:
                await _set_status(
                    db,
                    mat_oid,
                    "failed",
                    page_count=total_pages,
                    index_error="No selectable text found. Scanned PDFs need OCR before upload.",
                )
                return

            await remove_material_index(db, material)

            chunks = chunk_pages(pages, settings.chunk_size * 4, settings.chunk_overlap * 4)
            vectors = []
            for i in range(0, len(chunks), 32):
                batch = chunks[i : i + 32]
                embeddings = await generate_embeddings([c.text for c in batch])
                for chunk, embedding in zip(batch, embeddings):
                    vectors.append(
                        {
                            "id": vector_id(material_id, chunk.page_number, chunk.chunk_index),
                            "values": embedding,
                            "metadata": {
                                "course_id": course_id,
                                "material_id": material_id,
                                "material_title": material.get("title", ""),
                                "material_type": material.get("type", ""),
                                "file_name": material.get("file_name", ""),
                                "page_number": chunk.page_number,
                                "chunk_index": chunk.chunk_index,
                                "text": chunk.text[:1500],
                            },
                        }
                    )
            await upsert_vectors(course_id, vectors)

            now = utcnow()
            await db.material_chunks.insert_many(
                [
                    {
                        "material_id": mat_oid,
                        "course_id": material["course_id"],
                        "page_number": c.page_number,
                        "chunk_index": c.chunk_index,
                        "text": c.text,
                        "token_count": len(c.text) // 4,
                        "pinecone_vector_id": vector_id(material_id, c.page_number, c.chunk_index),
                        "created_at": now,
                    }
                    for c in chunks
                ]
            )
            await _set_status(
                db,
                mat_oid,
                "ready",
                page_count=total_pages,
                chunk_count=len(chunks),
                index_error=None,
                indexed_at=now,
            )
            logger.info("Ingested material %s: %d chunks, %d pages", material_id, len(chunks), total_pages)

            if notify and not material.get("notified"):
                await db.materials.update_one({"_id": mat_oid}, {"$set": {"notified": True}})
                course = await db.courses.find_one({"_id": material["course_id"]}, {"code": 1})
                await notify_course_students(
                    db,
                    material["course_id"],
                    type="material",
                    title=f"New material in {course.get('code', 'your course') if course else 'your course'}",
                    body=material.get("title", ""),
                    link=f"/courses/{course_id}",
                )
        except PdfError as e:
            await _set_status(db, mat_oid, "failed", index_error=str(e))
        except Exception as e:
            logger.exception("Failed to ingest material %s", material_id)
            await _set_status(db, mat_oid, "failed", index_error=f"Indexing failed: {str(e)[:300]}")


async def resume_pending_ingestions(db: AsyncIOMotorDatabase) -> None:
    """Re-queue materials whose ingestion was interrupted by a restart or deploy."""
    stuck = [m["_id"] async for m in db.materials.find({"status": {"$in": ["queued", "processing"]}}, {"_id": 1})]
    if stuck:
        logger.info("Resuming %d interrupted ingestions", len(stuck))
    await asyncio.gather(*(ingest_material(str(oid), db) for oid in stuck), return_exceptions=True)
