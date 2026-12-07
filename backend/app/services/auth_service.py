import asyncio
import base64
import logging

import httpx
import jwt
from jwt import PyJWKClient

from app.config import settings

logger = logging.getLogger(__name__)

_jwks_client: PyJWKClient | None = None


def _clerk_frontend_api() -> str:
    encoded = settings.clerk_publishable_key.split("_", 2)[-1]
    padded = encoded + "=" * (-len(encoded) % 4)
    return base64.b64decode(padded).decode("utf-8").rstrip("$")


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        jwks_url = f"https://{_clerk_frontend_api()}/.well-known/jwks.json"
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)
    return _jwks_client


def _decode(token: str) -> dict:
    signing_key = _get_jwks_client().get_signing_key_from_jwt(token)
    payload = jwt.decode(
        token,
        signing_key.key,
        algorithms=["RS256"],
        leeway=10,
        options={"verify_aud": False, "require": ["exp", "sub"]},
    )
    allowed = settings.authorized_party_list
    if allowed and payload.get("azp") and payload["azp"] not in allowed:
        raise jwt.InvalidTokenError("Token issued for an unauthorized party")
    return payload


async def verify_clerk_token(token: str) -> dict:
    # PyJWKClient performs blocking HTTP on cache miss; keep it off the event loop.
    return await asyncio.to_thread(_decode, token)


async def fetch_clerk_user(clerk_id: str) -> dict | None:
    """Fetch profile data from the Clerk Backend API. Session tokens don't carry email/name."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(
                f"https://api.clerk.com/v1/users/{clerk_id}",
                headers={"Authorization": f"Bearer {settings.clerk_secret_key}"},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception:
        logger.warning("Could not fetch Clerk profile for %s", clerk_id)
        return None


def profile_from_clerk(data: dict) -> dict:
    email = ""
    primary_id = data.get("primary_email_address_id")
    addresses = data.get("email_addresses") or []
    for addr in addresses:
        if addr.get("id") == primary_id:
            email = addr.get("email_address", "")
            break
    if not email and addresses:
        email = addresses[0].get("email_address", "")
    return {
        "email": email.lower(),
        "first_name": data.get("first_name") or "",
        "last_name": data.get("last_name") or "",
        "avatar_url": data.get("image_url"),
    }
