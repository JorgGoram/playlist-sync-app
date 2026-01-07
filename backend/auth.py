import os
import httpx
from datetime import datetime, timedelta
from urllib.parse import urlencode
from cryptography.fernet import Fernet

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
ENCRYPTION_KEY = os.getenv("ENCRYPTION_KEY")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:8000")

# YouTube scopes
YOUTUBE_SCOPES = [
    "https://www.googleapis.com/auth/youtube.readonly",
]

# Drive scopes
DRIVE_SCOPES = [
    "https://www.googleapis.com/auth/drive.file",
]

# Combined scopes for single auth flow
ALL_SCOPES = YOUTUBE_SCOPES + DRIVE_SCOPES + [
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
]


def get_cipher():
    if not ENCRYPTION_KEY:
        raise ValueError("ENCRYPTION_KEY not set")
    return Fernet(ENCRYPTION_KEY.encode())


def encrypt_token(token: str) -> str:
    cipher = get_cipher()
    return cipher.encrypt(token.encode()).decode()


def decrypt_token(encrypted_token: str) -> str:
    cipher = get_cipher()
    return cipher.decrypt(encrypted_token.encode()).decode()


def get_google_auth_url(state: str = None) -> str:
    """Generate Google OAuth URL for YouTube + Drive access"""
    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": f"{BACKEND_URL}/auth/callback",
        "response_type": "code",
        "scope": " ".join(ALL_SCOPES),
        "access_type": "offline",
        "prompt": "consent",
    }
    if state:
        params["state"] = state
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"


async def exchange_code_for_tokens(code: str) -> dict:
    """Exchange authorization code for access and refresh tokens"""
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "code": code,
                "grant_type": "authorization_code",
                "redirect_uri": f"{BACKEND_URL}/auth/callback",
            },
        )
        response.raise_for_status()
        return response.json()


async def refresh_access_token(refresh_token: str) -> dict:
    """Refresh an expired access token"""
    decrypted_refresh = decrypt_token(refresh_token)
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "refresh_token": decrypted_refresh,
                "grant_type": "refresh_token",
            },
        )
        response.raise_for_status()
        return response.json()


async def get_user_info(access_token: str) -> dict:
    """Get user info from Google"""
    async with httpx.AsyncClient() as client:
        response = await client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        return response.json()


async def get_valid_access_token(user, db) -> str:
    """Get a valid access token, refreshing if necessary"""
    from database import User

    # Check if token is expired (with 5 min buffer)
    if user.youtube_token_expiry and user.youtube_token_expiry > datetime.utcnow() + timedelta(minutes=5):
        return decrypt_token(user.youtube_access_token)

    # Refresh the token
    if user.youtube_refresh_token:
        token_data = await refresh_access_token(user.youtube_refresh_token)
        user.youtube_access_token = encrypt_token(token_data["access_token"])
        user.youtube_token_expiry = datetime.utcnow() + timedelta(seconds=token_data.get("expires_in", 3600))

        # Also update drive token since they share the same refresh token
        user.drive_access_token = encrypt_token(token_data["access_token"])
        user.drive_token_expiry = user.youtube_token_expiry

        db.commit()
        return token_data["access_token"]

    raise ValueError("No valid refresh token available")
