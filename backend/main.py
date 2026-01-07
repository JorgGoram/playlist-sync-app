import os
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import List, Optional

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import init_db, get_db, User, Playlist, PlaylistVideo, SyncJob
from auth import (
    get_google_auth_url,
    exchange_code_for_tokens,
    get_user_info,
    encrypt_token,
    get_valid_access_token,
)
from youtube_service import get_user_playlists, get_playlist_videos
from drive_service import get_or_create_folder
from scheduler import start_scheduler, stop_scheduler, run_sync_job, sync_playlist


# Pydantic models for API
class PlaylistCreate(BaseModel):
    youtube_playlist_id: str
    title: str


class PlaylistResponse(BaseModel):
    id: int
    youtube_playlist_id: str
    title: str
    sync_enabled: bool
    last_checked_at: Optional[datetime]
    video_count: int

    class Config:
        from_attributes = True


class VideoResponse(BaseModel):
    id: int
    youtube_video_id: str
    title: str
    thumbnail_url: Optional[str]
    channel_title: Optional[str]
    uploaded_to_drive: bool
    added_at: datetime

    class Config:
        from_attributes = True


class SyncStatus(BaseModel):
    playlist_id: int
    playlist_title: str
    last_checked: Optional[datetime]
    total_videos: int
    synced_videos: int
    pending_jobs: int


class UserResponse(BaseModel):
    id: int
    email: str
    name: Optional[str]
    youtube_connected: bool
    drive_connected: bool


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    init_db()
    start_scheduler()
    yield
    # Shutdown
    stop_scheduler()


app = FastAPI(
    title="Playlist Sync API",
    description="Automatically sync YouTube playlists to Google Drive",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS for mobile app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure properly in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==================== AUTH ENDPOINTS ====================

@app.get("/auth/login")
async def login():
    """Redirect to Google OAuth"""
    auth_url = get_google_auth_url()
    return {"auth_url": auth_url}


@app.get("/auth/callback")
async def auth_callback(code: str, db: Session = Depends(get_db)):
    """Handle OAuth callback from Google"""
    try:
        # Exchange code for tokens
        token_data = await exchange_code_for_tokens(code)

        # Get user info
        user_info = await get_user_info(token_data["access_token"])

        # Find or create user
        user = db.query(User).filter(User.email == user_info["email"]).first()
        if not user:
            user = User(email=user_info["email"], name=user_info.get("name"))
            db.add(user)

        # Update tokens (encrypted)
        user.youtube_access_token = encrypt_token(token_data["access_token"])
        user.youtube_refresh_token = encrypt_token(token_data["refresh_token"])
        user.youtube_token_expiry = datetime.utcnow() + timedelta(seconds=token_data.get("expires_in", 3600))

        # Same tokens work for Drive
        user.drive_access_token = user.youtube_access_token
        user.drive_refresh_token = user.youtube_refresh_token
        user.drive_token_expiry = user.youtube_token_expiry

        db.commit()
        db.refresh(user)

        # Redirect to success page (mobile app deep link in production)
        frontend_url = os.getenv("FRONTEND_URL", "http://localhost:19006")
        return RedirectResponse(url=f"{frontend_url}/auth-success?user_id={user.id}")

    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/auth/status/{user_id}")
async def auth_status(user_id: int, db: Session = Depends(get_db)):
    """Check user's authentication status"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "user_id": user.id,
        "email": user.email,
        "name": user.name,
        "youtube_connected": user.youtube_refresh_token is not None,
        "drive_connected": user.drive_refresh_token is not None,
    }


# ==================== PLAYLIST ENDPOINTS ====================

@app.get("/playlists/available/{user_id}")
async def get_available_playlists(user_id: int, db: Session = Depends(get_db)):
    """Get all YouTube playlists available for the user to sync"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    try:
        access_token = await get_valid_access_token(user, db)
        playlists = await get_user_playlists(access_token)
        return {"playlists": playlists}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/playlists/{user_id}", response_model=List[PlaylistResponse])
async def get_user_playlists_synced(user_id: int, db: Session = Depends(get_db)):
    """Get all playlists the user has added for syncing"""
    playlists = db.query(Playlist).filter(Playlist.user_id == user_id).all()

    result = []
    for p in playlists:
        video_count = db.query(PlaylistVideo).filter(PlaylistVideo.playlist_id == p.id).count()
        result.append(PlaylistResponse(
            id=p.id,
            youtube_playlist_id=p.youtube_playlist_id,
            title=p.title,
            sync_enabled=p.sync_enabled,
            last_checked_at=p.last_checked_at,
            video_count=video_count,
        ))

    return result


@app.post("/playlists/{user_id}")
async def add_playlist(user_id: int, playlist: PlaylistCreate, db: Session = Depends(get_db)):
    """Add a playlist to sync"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Check if already exists
    existing = db.query(Playlist).filter(
        Playlist.user_id == user_id,
        Playlist.youtube_playlist_id == playlist.youtube_playlist_id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Playlist already added")

    new_playlist = Playlist(
        user_id=user_id,
        youtube_playlist_id=playlist.youtube_playlist_id,
        title=playlist.title,
        sync_enabled=True,
    )
    db.add(new_playlist)
    db.commit()
    db.refresh(new_playlist)

    return {"message": "Playlist added", "playlist_id": new_playlist.id}


@app.patch("/playlists/{playlist_id}/toggle")
async def toggle_playlist_sync(playlist_id: int, db: Session = Depends(get_db)):
    """Enable or disable syncing for a playlist"""
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")

    playlist.sync_enabled = not playlist.sync_enabled
    db.commit()

    return {"sync_enabled": playlist.sync_enabled}


@app.delete("/playlists/{playlist_id}")
async def remove_playlist(playlist_id: int, db: Session = Depends(get_db)):
    """Remove a playlist from syncing"""
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")

    # Delete related videos and jobs
    db.query(PlaylistVideo).filter(PlaylistVideo.playlist_id == playlist_id).delete()
    db.query(SyncJob).filter(SyncJob.playlist_id == playlist_id).delete()
    db.delete(playlist)
    db.commit()

    return {"message": "Playlist removed"}


# ==================== VIDEO ENDPOINTS ====================

@app.get("/videos/{playlist_id}", response_model=List[VideoResponse])
async def get_playlist_videos_endpoint(
    playlist_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """Get videos for a specific playlist"""
    videos = db.query(PlaylistVideo).filter(
        PlaylistVideo.playlist_id == playlist_id
    ).order_by(PlaylistVideo.added_at.desc()).offset(skip).limit(limit).all()

    return videos


# ==================== SYNC ENDPOINTS ====================

@app.get("/sync/status/{user_id}")
async def get_sync_status(user_id: int, db: Session = Depends(get_db)):
    """Get sync status for all user's playlists"""
    playlists = db.query(Playlist).filter(Playlist.user_id == user_id).all()

    statuses = []
    for p in playlists:
        total = db.query(PlaylistVideo).filter(PlaylistVideo.playlist_id == p.id).count()
        synced = db.query(PlaylistVideo).filter(
            PlaylistVideo.playlist_id == p.id,
            PlaylistVideo.uploaded_to_drive == True
        ).count()
        pending = db.query(SyncJob).filter(
            SyncJob.playlist_id == p.id,
            SyncJob.status.in_(["pending", "processing"])
        ).count()

        statuses.append(SyncStatus(
            playlist_id=p.id,
            playlist_title=p.title,
            last_checked=p.last_checked_at,
            total_videos=total,
            synced_videos=synced,
            pending_jobs=pending,
        ))

    return {"statuses": statuses}


@app.post("/sync/manual/{user_id}")
async def trigger_manual_sync(user_id: int, db: Session = Depends(get_db)):
    """Manually trigger a sync for all user's playlists"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    playlists = db.query(Playlist).filter(
        Playlist.user_id == user_id,
        Playlist.sync_enabled == True
    ).all()

    synced = 0
    errors = []

    for playlist in playlists:
        try:
            await sync_playlist(user, playlist, db)
            synced += 1
        except Exception as e:
            errors.append({"playlist": playlist.title, "error": str(e)})

    return {
        "message": f"Synced {synced} playlists",
        "errors": errors if errors else None,
    }


@app.post("/sync/playlist/{playlist_id}")
async def trigger_playlist_sync(playlist_id: int, db: Session = Depends(get_db)):
    """Manually trigger sync for a specific playlist"""
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")

    user = db.query(User).filter(User.id == playlist.user_id).first()

    try:
        await sync_playlist(user, playlist, db)
        return {"message": "Sync completed"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ==================== HEALTH CHECK ====================

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


@app.get("/")
async def root():
    return {
        "name": "Playlist Sync API",
        "version": "1.0.0",
        "docs": "/docs",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
