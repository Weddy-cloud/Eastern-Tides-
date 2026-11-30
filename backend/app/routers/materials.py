from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database
from app.dependencies import get_current_user, get_db
from app.models.material import MaterialResponse
from app.services.cloudinary_service import delete_file, upload_file
from app.services.pinecone_service import delete_material_vectors
from app.services.rag_service import ingest_material
from app.utils.helpers import serialize_doc, to_object_id

router = APIRouter(tags=["materials"])


@router.get("/api/v1/courses/{course_id}/materials", response_model=list[MaterialResponse])
async def list_materials(
    course_id: str,
    type: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    oid = to_object_id(course_id)
    query: dict = {"course_id": oid}
    if type:
        query["type"] = type

    cursor = db.materials.find(query).sort("created_at", -1)
    materials = await cursor.to_list(length=200)
    return [serialize_doc(m) for m in materials]


@router.post(
    "/api/v1/courses/{course_id}/materials",
    response_model=MaterialResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_material(
    course_id: str,
    background_tasks: BackgroundTasks,
    title: str = Form(...),
    type: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course_oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": course_oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if user.get("role") not in ("lecturer", "admin") and course.get("lecturer_id") != user["_id"]:
        raise HTTPException(status_code=403, detail="Not authorized to upload materials")

    if type not in ("slides", "past_question", "notes", "other"):
        raise HTTPException(status_code=400, detail="Invalid material type")

    file_bytes = await file.read()
    file_name = file.filename or "material.pdf"

    cloud_result = await upload_file(
        file_bytes,
        file_name.rsplit(".", 1)[0],
        course_id,
    )

    now = datetime.now(timezone.utc)
    doc = {
        "course_id": course_oid,
        "title": title,
        "type": type,
        "file_url": cloud_result["secure_url"],
        "cloudinary_public_id": cloud_result["public_id"],
        "file_name": file_name,
        "file_size": cloud_result["bytes"],
        "page_count": 0,
        "uploaded_by": user["_id"],
        "is_indexed": False,
        "index_error": None,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.materials.insert_one(doc)
    doc["_id"] = result.inserted_id

    await db.courses.update_one({"_id": course_oid}, {"$inc": {"material_count": 1}})

    background_tasks.add_task(
        ingest_material,
        str(doc["_id"]),
        course_id,
        cloud_result["secure_url"],
        get_database(),
    )

    return serialize_doc(doc)


@router.get("/api/v1/materials/{material_id}", response_model=MaterialResponse)
async def get_material(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await db.materials.find_one({"_id": to_object_id(material_id)})
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")
    return serialize_doc(material)


@router.delete("/api/v1/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_material_endpoint(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    oid = to_object_id(material_id)
    material = await db.materials.find_one({"_id": oid})
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")

    course = await db.courses.find_one({"_id": material["course_id"]})
    if user.get("role") not in ("lecturer", "admin") and (
        not course or course.get("lecturer_id") != user["_id"]
    ):
        raise HTTPException(status_code=403, detail="Not authorized to delete this material")

    await delete_file(material["cloudinary_public_id"])
    await delete_material_vectors(str(material["course_id"]), material_id)
    await db.material_chunks.delete_many({"material_id": oid})
    await db.materials.delete_one({"_id": oid})
    await db.courses.update_one(
        {"_id": material["course_id"]},
        {"$inc": {"material_count": -1}},
    )


@router.get("/api/v1/materials/{material_id}/download")
async def get_download_url(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material = await db.materials.find_one({"_id": to_object_id(material_id)})
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")
    return {"url": material["file_url"]}
