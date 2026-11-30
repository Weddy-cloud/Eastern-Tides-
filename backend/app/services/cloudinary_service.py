import cloudinary
import cloudinary.uploader

from app.config import settings

_configured = False


def _ensure_configured():
    global _configured
    if not _configured:
        cloudinary.config(
            cloud_name=settings.cloudinary_cloud_name,
            api_key=settings.cloudinary_api_key,
            api_secret=settings.cloudinary_api_secret,
            secure=True,
        )
        _configured = True


async def upload_file(file_bytes: bytes, filename: str, course_id: str) -> dict:
    _ensure_configured()
    result = cloudinary.uploader.upload(
        file_bytes,
        resource_type="raw",
        folder=f"eastern-tides/{course_id}",
        public_id=filename,
        overwrite=True,
    )
    return {
        "secure_url": result["secure_url"],
        "public_id": result["public_id"],
        "bytes": result["bytes"],
    }


async def delete_file(public_id: str):
    _ensure_configured()
    cloudinary.uploader.destroy(public_id, resource_type="raw")
