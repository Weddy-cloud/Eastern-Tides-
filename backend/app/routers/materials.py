import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import ensure_can_manage, get_course_or_404, get_current_user, get_db
from app.models.material import MaterialResponse, MaterialUpdate
from app.services.cloudinary_service import delete_file
from app.services.ingestion_service import ingest_material, remove_material_index
from app.services.notification_service import audit
from app.utils.helpers import serialize_doc, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(tags=["materials"])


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
    await db.material_sections.delete_many({"material_id": material["_id"]})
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
