import asyncio
import logging
import time

import cloudinary
import cloudinary.uploader
import cloudinary.utils

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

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


async def upload_file(file_bytes: bytes, public_id: str, course_id: str) -> dict:
    """Upload a PDF. `public_id` must be unique (we use the material id) so that two
    files with the same name never overwrite each other."""
    _ensure_configured()
    try:
        result = await asyncio.to_thread(
            cloudinary.uploader.upload,
            file_bytes,
            resource_type="raw",
            folder=f"eastern-tides/{course_id}",
            public_id=f"{public_id}.pdf",
            overwrite=False,
            unique_filename=False,
        )
    except Exception as e:
        raise ExternalServiceError("file-storage", str(e))
    return {
        "secure_url": result["secure_url"],
        "public_id": result["public_id"],
        "bytes": result["bytes"],
    }


async def delete_file(public_id: str) -> None:
    if not public_id:
        return
    _ensure_configured()
    try:
        await asyncio.to_thread(cloudinary.uploader.destroy, public_id, resource_type="raw", invalidate=True)
    except Exception:
        logger.exception("Failed to delete Cloudinary asset %s", public_id)


def signed_download_url(public_id: str, ttl_seconds: int = 600) -> str:
    """A short-lived URL signed with the API secret, served by Cloudinary's API host.

    Works even when the account blocks public delivery of PDFs (the default for new
    Cloudinary accounts), so server-side downloads never depend on that setting.
    """
    _ensure_configured()
    return cloudinary.utils.private_download_url(
        public_id, "", resource_type="raw", type="upload", expires_at=int(time.time()) + ttl_seconds
    )
