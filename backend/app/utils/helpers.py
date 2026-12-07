import re
from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException, status


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def to_object_id(id_str: str | ObjectId) -> ObjectId:
    if isinstance(id_str, ObjectId):
        return id_str
    if not isinstance(id_str, str) or not ObjectId.is_valid(id_str):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid ID")
    return ObjectId(id_str)


def _convert(value):
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, list):
        return [_convert(v) for v in value]
    if isinstance(value, dict):
        return {k: _convert(v) for k, v in value.items()}
    return value


def serialize_doc(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    out = {k: _convert(v) for k, v in doc.items() if k != "_id"}
    if "_id" in doc:
        out["id"] = str(doc["_id"])
    return out


def serialize_docs(docs: list[dict]) -> list[dict]:
    return [serialize_doc(doc) for doc in docs]


def full_name(user: dict | None) -> str:
    if not user:
        return ""
    return f"{user.get('first_name', '') or ''} {user.get('last_name', '') or ''}".strip()


def safe_regex(term: str, max_len: int = 100) -> str:
    """Escape user input so it can be used inside a Mongo $regex without injection or ReDoS."""
    return re.escape(term.strip()[:max_len])


_FILENAME_UNSAFE = re.compile(r"[^A-Za-z0-9._ -]+")


def sanitize_filename(name: str, default: str = "material.pdf") -> str:
    name = (name or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _FILENAME_UNSAFE.sub("_", name).strip(" ._")
    return name[:150] or default


_TAG_UNSAFE = re.compile(r"[^a-z0-9+#.\-]+")


def normalize_tags(tags, limit: int = 5) -> list[str]:
    """Lower-case, hyphenated, de-duplicated tags such as `c#`, `ef-core` or `week-3`."""
    if isinstance(tags, str):
        tags = tags.split(",")
    out: list[str] = []
    for raw in tags or []:
        tag = _TAG_UNSAFE.sub("-", str(raw).strip().lower()).strip("-.")[:24]
        if tag and tag not in out:
            out.append(tag)
    return out[:limit]


def excerpt(markdown: str, length: int = 220) -> str:
    """Plain-text preview of Markdown for list views."""
    text = re.sub(r"```.*?```", " ", markdown, flags=re.S)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"(?m)^\s*(?:[-+*]|\d+\.)\s+", "", text)
    text = re.sub(r"[*_`~]+", "", text)
    text = re.sub(r"[#>|]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= length else text[: length - 1].rsplit(" ", 1)[0] + "…"


def normalize_question(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", text.lower())).strip()
