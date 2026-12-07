import base64

import jwt
from jwt import PyJWKClient

from app.config import settings

_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        encoded = settings.clerk_publishable_key.replace("pk_test_", "").replace("pk_live_", "")
        padded = encoded + "=" * (-len(encoded) % 4)
        clerk_domain = base64.b64decode(padded).decode("utf-8").rstrip("$")
        jwks_url = f"https://{clerk_domain}/.well-known/jwks.json"
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True)
    return _jwks_client


async def verify_clerk_token(token: str) -> dict:
    client = _get_jwks_client()
    signing_key = client.get_signing_key_from_jwt(token)
    payload = jwt.decode(
        token,
        signing_key.key,
        algorithms=["RS256"],
        options={
            "verify_aud": False,
        },
    )
    return payload
