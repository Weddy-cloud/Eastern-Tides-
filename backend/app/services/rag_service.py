import logging
from datetime import datetime, timezone

import httpx
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import settings
from app.services.chunking_service import chunk_pages
from app.services.embedding_service import generate_embeddings
from app.services.pdf_service import extract_pages
from app.services.pinecone_service import query_vectors, upsert_vectors

logger = logging.getLogger(__name__)


async def ingest_material(
    material_id: str,
    course_id: str,
    file_url: str,
    db: AsyncIOMotorDatabase,
):
    from bson import ObjectId

    mat_oid = ObjectId(material_id)
    course_oid = ObjectId(course_id)

    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(file_url, timeout=120)
            resp.raise_for_status()
            pdf_bytes = resp.content

        pages = extract_pages(pdf_bytes)
        if not pages:
            await db.materials.update_one(
                {"_id": mat_oid},
                {"$set": {
                    "is_indexed": False,
                    "index_error": "No text could be extracted from this PDF",
                    "page_count": 0,
                }},
            )
            return

        material = await db.materials.find_one({"_id": mat_oid})
        material_title = material.get("title", "") if material else ""
        file_name = material.get("file_name", "") if material else ""

        chunks = chunk_pages(pages, settings.chunk_size * 4, settings.chunk_overlap * 4)

        batch_size = 32
        all_vectors = []

        for i in range(0, len(chunks), batch_size):
            batch = chunks[i : i + batch_size]
            texts = [c.text for c in batch]
            embeddings = await generate_embeddings(texts)

            for j, (chunk, embedding) in enumerate(zip(batch, embeddings)):
                vector_id = f"chunk_{material_id}_{chunk.page_number}_{chunk.chunk_index}"
                all_vectors.append({
                    "id": vector_id,
                    "values": embedding,
                    "metadata": {
                        "course_id": course_id,
                        "material_id": material_id,
                        "material_title": material_title,
                        "file_name": file_name,
                        "page_number": chunk.page_number,
                        "chunk_index": chunk.chunk_index,
                        "text": chunk.text[:1000],
                    },
                })

        await upsert_vectors(course_id, all_vectors)

        now = datetime.now(timezone.utc)
        chunk_docs = [
            {
                "material_id": mat_oid,
                "course_id": course_oid,
                "page_number": chunk.page_number,
                "chunk_index": chunk.chunk_index,
                "text": chunk.text,
                "token_count": len(chunk.text) // 4,
                "pinecone_vector_id": f"chunk_{material_id}_{chunk.page_number}_{chunk.chunk_index}",
                "created_at": now,
            }
            for chunk in chunks
        ]
        if chunk_docs:
            await db.material_chunks.insert_many(chunk_docs)

        await db.materials.update_one(
            {"_id": mat_oid},
            {"$set": {
                "is_indexed": True,
                "index_error": None,
                "page_count": len(pages),
                "updated_at": now,
            }},
        )
        logger.info(f"Ingested material {material_id}: {len(chunks)} chunks, {len(pages)} pages")

    except Exception as e:
        logger.exception(f"Failed to ingest material {material_id}")
        await db.materials.update_one(
            {"_id": mat_oid},
            {"$set": {
                "is_indexed": False,
                "index_error": str(e)[:500],
            }},
        )


async def answer_question(
    course_id: str,
    question: str,
    db: AsyncIOMotorDatabase,
) -> dict:
    from groq import Groq

    question_embeddings = await generate_embeddings([question])
    question_embedding = question_embeddings[0]

    results = await query_vectors(
        course_id,
        question_embedding,
        top_k=settings.rag_top_k,
    )

    if not results or results[0]["score"] < settings.rag_similarity_threshold:
        return {
            "answer": "I couldn't find information about this in the course materials. You may want to ask your lecturer directly.",
            "sources": [],
            "no_results": True,
        }

    context_parts = []
    source_map: dict[str, dict] = {}

    for r in results:
        meta = r["metadata"]
        material_id = meta.get("material_id", "")
        material_title = meta.get("material_title", "")
        file_name = meta.get("file_name", "")
        page_number = meta.get("page_number", 0)
        text = meta.get("text", "")

        context_parts.append(
            f"[Source: {material_title}, Page {page_number}]\n{text}"
        )

        if material_id not in source_map:
            material = await db.materials.find_one({"_id": __import__("bson").ObjectId(material_id)})
            source_map[material_id] = {
                "material_id": material_id,
                "material_title": material_title,
                "file_name": file_name,
                "file_url": material.get("file_url", "") if material else "",
                "pages": set(),
            }
        source_map[material_id]["pages"].add(page_number)

    context = "\n\n---\n\n".join(context_parts)

    course = await db.courses.find_one({"_id": __import__("bson").ObjectId(course_id)})
    course_title = course.get("title", "this course") if course else "this course"

    system_prompt = f"""You are a course assistant for {course_title}. You answer student questions using ONLY the provided course materials. Follow these rules strictly:

1. ONLY use information from the provided source excerpts below.
2. ALWAYS cite your sources using the format: [Material Title, Page X].
3. If multiple sources are relevant, cite all of them.
4. NEVER invent page numbers or material names.
5. If the provided excerpts do not contain enough information to answer the question, say: "I couldn't find this in the course materials. You may want to ask your lecturer directly."
6. Guide students to the material rather than writing out full solutions.
7. Be concise and helpful."""

    user_message = f"""Course materials context:
---
{context}
---

Student question: {question}"""

    groq_client = Groq(api_key=settings.groq_api_key)
    completion = groq_client.chat.completions.create(
        model=settings.llm_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        temperature=settings.llm_temperature,
        max_tokens=settings.llm_max_tokens,
    )

    answer = completion.choices[0].message.content

    sources = [
        {
            "material_id": s["material_id"],
            "material_title": s["material_title"],
            "file_name": s["file_name"],
            "file_url": s["file_url"],
            "pages": sorted(s["pages"]),
        }
        for s in source_map.values()
    ]

    return {
        "answer": answer,
        "sources": sources,
        "no_results": False,
    }


async def search_materials_for_assignment(
    course_id: str,
    question: str,
    db: AsyncIOMotorDatabase,
) -> dict:
    question_embeddings = await generate_embeddings([question])
    question_embedding = question_embeddings[0]

    results = await query_vectors(
        course_id,
        question_embedding,
        top_k=settings.rag_top_k * 2,
    )

    if not results or results[0]["score"] < settings.rag_similarity_threshold:
        return {
            "query": question,
            "sources": [],
            "no_results": True,
        }

    source_map: dict[str, dict] = {}

    for r in results:
        meta = r["metadata"]
        material_id = meta.get("material_id", "")
        material_title = meta.get("material_title", "")
        file_name = meta.get("file_name", "")
        page_number = meta.get("page_number", 0)
        text = meta.get("text", "")
        score = r["score"]

        if material_id not in source_map:
            material = await db.materials.find_one(
                {"_id": __import__("bson").ObjectId(material_id)}
            )
            source_map[material_id] = {
                "material_id": material_id,
                "material_title": material_title,
                "file_name": file_name,
                "file_url": material.get("file_url", "") if material else "",
                "pages": set(),
                "relevance_score": score,
                "snippet": text[:300],
            }
        else:
            source_map[material_id]["relevance_score"] = max(
                source_map[material_id]["relevance_score"], score
            )
        source_map[material_id]["pages"].add(page_number)

    sources = sorted(
        [
            {
                "material_id": s["material_id"],
                "material_title": s["material_title"],
                "file_name": s["file_name"],
                "file_url": s["file_url"],
                "pages": sorted(s["pages"]),
                "relevance_score": round(s["relevance_score"], 4),
                "snippet": s["snippet"],
            }
            for s in source_map.values()
        ],
        key=lambda x: x["relevance_score"],
        reverse=True,
    )

    return {
        "query": question,
        "sources": sources,
        "no_results": False,
    }
