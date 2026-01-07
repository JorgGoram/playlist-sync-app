import asyncio
import logging
from datetime import datetime
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from database import SessionLocal, User, Playlist, PlaylistVideo, SyncJob
from auth import get_valid_access_token, decrypt_token
from youtube_service import get_playlist_videos
from drive_service import get_or_create_folder, upload_video_metadata, create_playlist_index

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

scheduler = AsyncIOScheduler()


async def sync_playlist(user: User, playlist: Playlist, db):
    """Sync a single playlist for a user"""
    try:
        logger.info(f"Syncing playlist: {playlist.title} for user {user.email}")

        # Get valid access token
        access_token = await get_valid_access_token(user, db)

        # Fetch playlist videos with ETag optimization
        videos, new_etag, changed = await get_playlist_videos(
            access_token,
            playlist.youtube_playlist_id,
            playlist.etag
        )

        if not changed:
            logger.info(f"Playlist {playlist.title} unchanged (ETag match)")
            playlist.last_checked_at = datetime.utcnow()
            db.commit()
            return

        if videos is None:
            return

        # Get existing video IDs
        existing_video_ids = {v.youtube_video_id for v in playlist.videos}

        # Find new videos
        new_videos = [v for v in videos if v["video_id"] not in existing_video_ids]

        if new_videos:
            logger.info(f"Found {len(new_videos)} new videos in {playlist.title}")

            # Ensure playlist folder exists in Drive
            if not playlist.drive_folder_id:
                # Get or create root folder
                if not user.drive_folder_id:
                    root_folder = await get_or_create_folder(access_token, "PlaylistSync")
                    user.drive_folder_id = root_folder
                    db.commit()

                # Create playlist folder
                playlist_folder = await get_or_create_folder(
                    access_token,
                    playlist.title,
                    user.drive_folder_id
                )
                playlist.drive_folder_id = playlist_folder
                db.commit()

            # Process each new video
            for video_data in new_videos:
                # Create video record
                video = PlaylistVideo(
                    playlist_id=playlist.id,
                    youtube_video_id=video_data["video_id"],
                    title=video_data["title"],
                    description=video_data.get("description", ""),
                    thumbnail_url=video_data.get("thumbnail_url"),
                    channel_title=video_data.get("channel_title"),
                )
                db.add(video)
                db.commit()
                db.refresh(video)

                # Create sync job
                job = SyncJob(
                    user_id=user.id,
                    playlist_id=playlist.id,
                    video_id=video.id,
                    status="processing",
                )
                db.add(job)
                db.commit()

                try:
                    # Upload metadata to Drive
                    file_id = await upload_video_metadata(
                        access_token,
                        playlist.drive_folder_id,
                        {
                            "video_id": video_data["video_id"],
                            "title": video_data["title"],
                            "description": video_data.get("description", ""),
                            "thumbnail_url": video_data.get("thumbnail_url"),
                            "channel_title": video_data.get("channel_title"),
                            "youtube_url": f"https://www.youtube.com/watch?v={video_data['video_id']}",
                            "synced_at": datetime.utcnow().isoformat(),
                        }
                    )

                    video.uploaded_to_drive = True
                    video.drive_file_id = file_id
                    job.status = "completed"
                    db.commit()
                    logger.info(f"Uploaded metadata for: {video.title}")

                except Exception as e:
                    logger.error(f"Failed to upload video {video.title}: {e}")
                    job.status = "failed"
                    job.error_message = str(e)
                    job.retry_count += 1
                    db.commit()

            # Update playlist index
            try:
                all_videos = db.query(PlaylistVideo).filter(
                    PlaylistVideo.playlist_id == playlist.id
                ).all()
                await create_playlist_index(
                    access_token,
                    playlist.drive_folder_id,
                    {"youtube_playlist_id": playlist.youtube_playlist_id, "title": playlist.title, "last_checked_at": datetime.utcnow().isoformat()},
                    all_videos
                )
            except Exception as e:
                logger.error(f"Failed to update playlist index: {e}")

        # Update playlist metadata
        playlist.etag = new_etag
        playlist.last_checked_at = datetime.utcnow()
        db.commit()

        logger.info(f"Completed sync for {playlist.title}")

    except Exception as e:
        logger.error(f"Error syncing playlist {playlist.title}: {e}")
        raise


async def run_sync_job():
    """Main sync job that runs every 10 minutes"""
    logger.info("Starting scheduled sync job")
    db = SessionLocal()

    try:
        # Get all users with active playlists
        users = db.query(User).filter(User.youtube_refresh_token.isnot(None)).all()

        for user in users:
            # Get enabled playlists for this user
            playlists = db.query(Playlist).filter(
                Playlist.user_id == user.id,
                Playlist.sync_enabled == True
            ).all()

            for playlist in playlists:
                try:
                    await sync_playlist(user, playlist, db)
                except Exception as e:
                    logger.error(f"Failed to sync playlist {playlist.id}: {e}")
                    continue

    except Exception as e:
        logger.error(f"Sync job failed: {e}")
    finally:
        db.close()

    logger.info("Sync job completed")


def start_scheduler():
    """Start the background scheduler"""
    scheduler.add_job(
        run_sync_job,
        trigger=IntervalTrigger(minutes=10),
        id="playlist_sync",
        name="Sync all playlists",
        replace_existing=True,
    )
    scheduler.start()
    logger.info("Scheduler started - running every 10 minutes")


def stop_scheduler():
    """Stop the background scheduler"""
    scheduler.shutdown()
    logger.info("Scheduler stopped")
