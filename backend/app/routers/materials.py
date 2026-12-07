import logging

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.config import settings
from app.core.rate_limit import upload_limit
from app.dependencies import ensure_can_manage, get_course_or_404, get_current_user, get_db
from app.models.material import MaterialResponse, MaterialUpdate
from app.services.cloudinary_service import delete_file, upload_file
from app.services.ingestion_service import ingest_material, remove_material_index
from app.services.notification_service import audit
from app.services.pdf_service import looks_like_pdf
from app.utils.helpers import sanitize_filename, serialize_doc, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(tags=["materials"])

VALID_TYPES = ("slides", "past_question", "notes", "other")


def _material_response(doc: dict) -> dict:
    out = serialize_doc(doc)
    out.setdefault("status", "ready" if doc.get("is_indexed") else ("failed" if doc.get("index_error") else "queued"))
    return out


async def get_material_or_404(db: AsyncIOMotorDatabase, material_id: str) -> dict:
    material = await db.materials.find_one({"_id": to_object_id(material_id)})
    if not material:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Material not found")
    return material


@router.get("/api/v1/courses/{course_id}/materials", response_model=list[MaterialResponse])
async def list_materials(
    course_id: str,
    type: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    query: dict = {"course_id": course["_id"]}
    if type:
        query["type"] = type
    materials = await db.materials.find(query).sort([("week", 1), ("created_at", -1)]).to_list(length=500)
    return [_material_response(m) for m in materials]


@router.post(
    "/api/v1/courses/{course_id}/materials",
    response_model=MaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_material(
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

    material_oid = ObjectId()
    file_name = sanitize_filename(file.filename or "material.pdf")
    cloud = await upload_file(file_bytes, str(material_oid), course_id)

    now = utcnow()
    doc = {
        "_id": material_oid,
        "course_id": course["_id"],
        "title": title.strip(),
        "type": type,
        "week": week,
        "description": description.strip(),
        "file_url": cloud["secure_url"],
        "cloudinary_public_id": cloud["public_id"],
        "file_name": file_name,
        "file_size": cloud["bytes"],
        "page_count": 0,
        "chunk_count": 0,
        "uploaded_by": user["_id"],
        "status": "queued",
        "is_indexed": False,
        "index_error": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.materials.insert_one(doc)
    await db.courses.update_one({"_id": course["_id"]}, {"$inc": {"material_count": 1}, "$set": {"updated_at": now}})
    background_tasks.add_task(ingest_material, str(material_oid), db, file_bytes)
    await audit(db, user, "material.upload", "material", material_oid, {"course_id": course_id, "title": title})
    return _material_response(doc)


@router.get("/api/v1/materials/{material_id}", response_model=MaterialResponse)
async def get_material(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return _material_response(await get_material_or_404(db, material_id))


@router.patch("/api/v1/materials/{material_id}", response_model=MaterialResponse)
async def update_material(
    material_id: str,
    payload: MaterialUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await get_material_or_404(db, material_id)
    course = await get_course_or_404(db, str(material["course_id"]))
    ensure_can_manage(user, course)
    update = payload.model_dump(exclude_unset=True)
    if not update:
        return _material_response(material)
    update["updated_at"] = utcnow()
    updated = await db.materials.find_one_and_update(
        {"_id": material["_id"]}, {"$set": update}, return_document=ReturnDocument.AFTER
    )
    return _material_response(updated)


@router.post("/api/v1/materials/{material_id}/reindex", response_model=MaterialResponse)
async def reindex_material(
    material_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await get_material_or_404(db, material_id)
    course = await get_course_or_404(db, str(material["course_id"]))
    ensure_can_manage(user, course)
    if material.get("status") == "processing":
        raise HTTPException(status_code=409, detail="This material is already being indexed")
    updated = await db.materials.find_one_and_update(
        {"_id": material["_id"]},
        {"$set": {"status": "queued", "index_error": None, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    background_tasks.add_task(ingest_material, material_id, db, None, False)
    return _material_response(updated)


@router.delete("/api/v1/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_material_endpoint(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await get_material_or_404(db, material_id)
    course = await get_course_or_404(db, str(material["course_id"]))
    ensure_can_manage(user, course)

    await remove_material_index(db, material)
    await delete_file(material.get("cloudinary_public_id", ""))
    await db.materials.delete_one({"_id": material["_id"]})
    await db.courses.update_one({"_id": material["course_id"], "material_count": {"$gt": 0}}, {"$inc": {"material_count": -1}})
    await audit(db, user, "material.delete", "material", material["_id"], {"title": material.get("title")})


@router.get("/api/v1/materials/{material_id}/download")
async def get_download_url(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await get_material_or_404(db, material_id)
    return {"url": material["file_url"], "file_name": material.get("file_name", "")}
