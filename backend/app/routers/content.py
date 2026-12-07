"""Upload review and structured course content.

Uploading a PDF creates a *draft*. The text is extracted and organised into sections by the LLM
in the background, then the lecturer reviews, edits and approves it. Only approval writes the
material and its sections to MongoDB (where students can see them) and indexes them in Pinecone.
"""

import logging

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.core.rate_limit import upload_limit
from app.dependencies import ensure_can_manage, get_course_or_404, get_current_user, get_db
from app.models.content import (
    DraftResponse,
    DraftSummary,
    DraftUpdate,
    MaterialContentResponse,
    OutlineMaterial,
    StructuredContent,
)
from app.models.material import MaterialResponse
from app.routers.materials import _material_response, get_material_or_404
from app.services.cloudinary_service import delete_file, upload_file
from app.services.content_service import process_draft, replace_sections
from app.services.ingestion_service import ingest_material
from app.services.notification_service import audit
from app.services.pdf_service import looks_like_pdf
from app.utils.helpers import full_name, sanitize_filename, serialize_doc, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["content"])

VALID_TYPES = ("slides", "past_question", "notes", "other")


async def _names(db: AsyncIOMotorDatabase, ids) -> dict[ObjectId, str]:
    ids = list({i for i in ids if i})
    if not ids:
        return {}
    return {u["_id"]: full_name(u) async for u in db.users.find({"_id": {"$in": ids}}, {"first_name": 1, "last_name": 1})}


def _draft_out(doc: dict, names: dict, with_content: bool) -> dict:
    content = doc.get("content")
    out = serialize_doc({k: v for k, v in doc.items() if k != "content"})
    out["section_count"] = len((content or {}).get("sections") or [])
    out["uploaded_by_name"] = names.get(doc.get("uploaded_by"), "")
    if with_content:
        out["content"] = content
    return out


async def _get_draft_for_manage(db: AsyncIOMotorDatabase, draft_id: str, user: dict) -> tuple[dict, dict]:
    draft = await db.material_drafts.find_one({"_id": to_object_id(draft_id)})
    if not draft:
        raise HTTPException(status_code=404, detail="Draft not found. It may already have been approved or discarded.")
    course = await get_course_or_404(db, str(draft["course_id"]))
    ensure_can_manage(user, course)
    return draft, course


def _meta_update(payload: DraftUpdate) -> dict:
    update = payload.model_dump(exclude_unset=True, exclude={"content"})
    for k in ("title", "description"):
        if isinstance(update.get(k), str):
            update[k] = update[k].strip()
    if update.get("title") == "":
        update.pop("title")
    if payload.content is not None:
        update["content"] = payload.content.model_dump()
    return update


# --------------------------------------------------------------------- drafts


@router.post("/courses/{course_id}/drafts", response_model=DraftResponse, status_code=status.HTTP_201_CREATED)
async def upload_for_review(
    course_id: str,
    background_tasks: BackgroundTasks,
    title: str = Form(..., min_length=1, max_length=200),
    type: str = Form(...),
    week: int | None = Form(None, ge=0, le=52),
    description: str = Form("", max_length=1000),
    file: UploadFile = File(...),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(upload_limit),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    if type not in VALID_TYPES:
        raise HTTPException(status_code=400, detail="Invalid material type")

    file_bytes = await file.read(settings.max_upload_bytes + 1)
    if len(file_bytes) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File is larger than {settings.max_upload_mb} MB")
    if not file_bytes:
        raise HTTPException(status_code=400, detail="The file is empty")
    if not looks_like_pdf(file_bytes):
        raise HTTPException(status_code=415, detail="Only PDF files are supported")

    # The draft's ID becomes the material's ID on approval, so the stored file never moves.
    oid = ObjectId()
    cloud = await upload_file(file_bytes, str(oid), course_id)
    now = utcnow()
    doc = {
        "_id": oid,
        "course_id": course["_id"],
        "title": title.strip(),
        "type": type,
        "week": week,
        "description": description.strip(),
        "file_url": cloud["secure_url"],
        "cloudinary_public_id": cloud["public_id"],
        "file_name": sanitize_filename(file.filename or "material.pdf"),
        "file_size": cloud["bytes"],
        "page_count": 0,
        "uploaded_by": user["_id"],
        "status": "processing",
        "progress": {"done": 0, "total": 0},
        "warnings": [],
        "error": None,
        "content": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.material_drafts.insert_one(doc)
    background_tasks.add_task(process_draft, str(oid), db, file_bytes)
    await audit(db, user, "material.draft", "material_draft", oid, {"course_id": course_id, "title": doc["title"]})
    return _draft_out(doc, {user["_id"]: full_name(user)}, True)


@router.get("/courses/{course_id}/drafts", response_model=list[DraftSummary])
async def list_drafts(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    drafts = await db.material_drafts.find({"course_id": course["_id"]}).sort("created_at", -1).to_list(length=200)
    names = await _names(db, [d.get("uploaded_by") for d in drafts])
    return [_draft_out(d, names, False) for d in drafts]


@router.get("/drafts/{draft_id}", response_model=DraftResponse)
async def get_draft(
    draft_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    draft, _ = await _get_draft_for_manage(db, draft_id, user)
    return _draft_out(draft, await _names(db, [draft.get("uploaded_by")]), True)


@router.patch("/drafts/{draft_id}", response_model=DraftResponse)
async def save_draft(
    draft_id: str,
    payload: DraftUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    draft, _ = await _get_draft_for_manage(db, draft_id, user)
    update = _meta_update(payload)
    if "content" in update and draft["status"] != "review":
        raise HTTPException(status_code=409, detail="Content can only be edited once processing has finished")
    if update:
        update["updated_at"] = utcnow()
        draft = await db.material_drafts.find_one_and_update(
            {"_id": draft["_id"]}, {"$set": update}, return_document=ReturnDocument.AFTER
        )
    return _draft_out(draft, await _names(db, [draft.get("uploaded_by")]), True)


@router.post("/drafts/{draft_id}/regenerate", response_model=DraftResponse)
async def regenerate_draft(
    draft_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    draft, _ = await _get_draft_for_manage(db, draft_id, user)
    if draft["status"] in ("processing", "approving"):
        raise HTTPException(status_code=409, detail="This draft is already being processed")
    draft = await db.material_drafts.find_one_and_update(
        {"_id": draft["_id"]},
        {
            "$set": {
                "status": "processing",
                "progress": {"done": 0, "total": 0},
                "warnings": [],
                "error": None,
                "content": None,
                "updated_at": utcnow(),
            }
        },
        return_document=ReturnDocument.AFTER,
    )
    background_tasks.add_task(process_draft, draft_id, db, None)
    return _draft_out(draft, await _names(db, [draft.get("uploaded_by")]), True)


@router.post("/drafts/{draft_id}/approve", response_model=MaterialResponse)
async def approve_draft(
    draft_id: str,
    background_tasks: BackgroundTasks,
    payload: DraftUpdate | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Publish the reviewed content: write the material and its sections, then index them."""
    draft, course = await _get_draft_for_manage(db, draft_id, user)
    update = _meta_update(payload) if payload else {}
    # Claim the draft so a double click can't publish it twice.
    claimed = await db.material_drafts.find_one_and_update(
        {"_id": draft["_id"], "status": "review"},
        {"$set": {**update, "status": "approving", "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="Only drafts that are ready for review can be approved")
    content = claimed.get("content") or {}
    try:
        content = StructuredContent.model_validate(content).model_dump()
    except Exception:
        await db.material_drafts.update_one({"_id": draft["_id"]}, {"$set": {"status": "review"}})
        raise HTTPException(status_code=422, detail="The draft needs at least one section with a title and content")

    now = utcnow()
    material = {
        "_id": claimed["_id"],
        "course_id": claimed["course_id"],
        "title": claimed["title"],
        "type": claimed["type"],
        "week": claimed.get("week"),
        "description": claimed.get("description", ""),
        "file_url": claimed["file_url"],
        "cloudinary_public_id": claimed["cloudinary_public_id"],
        "file_name": claimed["file_name"],
        "file_size": claimed["file_size"],
        "page_count": claimed.get("page_count", 0),
        "chunk_count": 0,
        "uploaded_by": claimed["uploaded_by"],
        "approved_by": user["_id"],
        "approved_at": now,
        "content_source": "structured",
        "status": "queued",
        "is_indexed": False,
        "index_error": None,
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.materials.insert_one(material)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="This draft has already been approved")
    await replace_sections(db, material, content)
    await db.courses.update_one({"_id": course["_id"]}, {"$inc": {"material_count": 1}, "$set": {"updated_at": now}})
    await db.material_drafts.delete_one({"_id": claimed["_id"]})
    background_tasks.add_task(ingest_material, str(material["_id"]), db, None, True)
    await audit(
        db,
        user,
        "material.approve",
        "material",
        material["_id"],
        {"course_id": str(course["_id"]), "title": material["title"], "sections": len(content["sections"])},
    )
    material = await db.materials.find_one({"_id": material["_id"]})
    return _material_response(material)


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
async def discard_draft(
    draft_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    draft, _ = await _get_draft_for_manage(db, draft_id, user)
    if draft["status"] == "approving":
        raise HTTPException(status_code=409, detail="This draft is being approved")
    await delete_file(draft.get("cloudinary_public_id", ""))
    await db.material_drafts.delete_one({"_id": draft["_id"]})
    await audit(db, user, "material.draft.discard", "material_draft", draft["_id"], {"title": draft.get("title")})


# ------------------------------------------------------- approved content


@router.get("/courses/{course_id}/content", response_model=list[OutlineMaterial])
async def course_outline(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    """The course's structured content as an outline (section titles only), in week order."""
    course = await get_course_or_404(db, course_id)
    materials = (
        await db.materials.find(
            {"course_id": course["_id"], "section_count": {"$gt": 0}},
            {"title": 1, "type": 1, "week": 1, "summary": 1, "created_at": 1},
        )
        .sort([("week", 1), ("created_at", 1)])
        .to_list(length=500)
    )
    sections: dict[ObjectId, list[dict]] = {}
    async for s in db.material_sections.find(
        {"course_id": course["_id"]}, {"material_id": 1, "order": 1, "title": 1, "summary": 1, "page_start": 1}
    ).sort([("material_id", 1), ("order", 1)]):
        sections.setdefault(s["material_id"], []).append(
            {
                "id": str(s["_id"]),
                "order": s["order"],
                "title": s["title"],
                "summary": s.get("summary", ""),
                "page_start": s.get("page_start"),
            }
        )
    # Unscheduled materials (no week) go last.
    materials.sort(key=lambda m: (m.get("week") is None, m.get("week") or 0))
    return [
        {
            "material_id": str(m["_id"]),
            "title": m["title"],
            "type": m.get("type", "other"),
            "week": m.get("week"),
            "summary": m.get("summary", ""),
            "sections": sections.get(m["_id"], []),
        }
        for m in materials
    ]


async def _content_response(db: AsyncIOMotorDatabase, material: dict) -> dict:
    sections = await db.material_sections.find({"material_id": material["_id"]}).sort("order", 1).to_list(length=500)
    names = await _names(db, [material.get("approved_by")])
    return {
        "material_id": str(material["_id"]),
        "course_id": str(material["course_id"]),
        "title": material["title"],
        "type": material.get("type", "other"),
        "week": material.get("week"),
        "file_url": material["file_url"],
        "status": material.get("status", "ready"),
        "summary": material.get("summary", ""),
        "learning_objectives": material.get("learning_objectives", []),
        "sections": [
            {
                "id": str(s["_id"]),
                "order": s["order"],
                "title": s["title"],
                "summary": s.get("summary", ""),
                "content": s["content"],
                "key_points": s.get("key_points", []),
                "key_terms": s.get("key_terms", []),
                "page_start": s.get("page_start"),
                "page_end": s.get("page_end"),
            }
            for s in sections
        ],
        "approved_by_name": names.get(material.get("approved_by"), ""),
        "approved_at": material.get("approved_at"),
    }


@router.get("/materials/{material_id}/content", response_model=MaterialContentResponse)
async def material_content(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    material = await get_material_or_404(db, material_id)
    if not material.get("section_count"):
        raise HTTPException(status_code=404, detail="This material has no structured content yet")
    return await _content_response(db, material)


@router.put("/materials/{material_id}/content", response_model=MaterialContentResponse)
async def update_material_content(
    material_id: str,
    payload: StructuredContent,
    background_tasks: BackgroundTasks,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Edit published content. The assistant is re-indexed from the edited sections."""
    material = await get_material_or_404(db, material_id)
    ensure_can_manage(user, await get_course_or_404(db, str(material["course_id"])))
    if material.get("status") == "processing":
        raise HTTPException(status_code=409, detail="This material is being indexed. Try again in a moment.")
    await replace_sections(db, material, payload.model_dump())
    material = await db.materials.find_one_and_update(
        {"_id": material["_id"]},
        {
            "$set": {
                "content_source": "structured",
                "status": "queued",
                "index_error": None,
                "approved_by": user["_id"],
                "approved_at": utcnow(),
            }
        },
        return_document=ReturnDocument.AFTER,
    )
    background_tasks.add_task(ingest_material, material_id, db, None, False)
    await audit(db, user, "material.content.update", "material", material["_id"], {"sections": len(payload.sections)})
    return await _content_response(db, material)
