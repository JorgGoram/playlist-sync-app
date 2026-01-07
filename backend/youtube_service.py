import httpx
from typing import Optional, List, Dict, Any

YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"


async def get_user_playlists(access_token: str) -> List[Dict[str, Any]]:
    """Fetch all playlists for the authenticated user"""
    playlists = []
    page_token = None

    async with httpx.AsyncClient() as client:
        while True:
            params = {
                "part": "snippet,contentDetails",
                "mine": "true",
                "maxResults": 50,
            }
            if page_token:
                params["pageToken"] = page_token

            response = await client.get(
                f"{YOUTUBE_API_BASE}/playlists",
                params=params,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            response.raise_for_status()
            data = response.json()

            for item in data.get("items", []):
                playlists.append({
                    "id": item["id"],
                    "title": item["snippet"]["title"],
                    "description": item["snippet"].get("description", ""),
                    "thumbnail": item["snippet"]["thumbnails"].get("medium", {}).get("url"),
                    "video_count": item["contentDetails"]["itemCount"],
                })

            page_token = data.get("nextPageToken")
            if not page_token:
                break

    return playlists


async def get_playlist_videos(
    access_token: str,
    playlist_id: str,
    etag: Optional[str] = None
) -> tuple[Optional[List[Dict[str, Any]]], Optional[str], bool]:
    """
    Fetch videos from a playlist with ETag optimization.
    Returns: (videos, new_etag, changed)
    """
    videos = []
    page_token = None
    new_etag = None

    async with httpx.AsyncClient() as client:
        while True:
            params = {
                "part": "snippet,contentDetails",
                "playlistId": playlist_id,
                "maxResults": 50,
            }
            if page_token:
                params["pageToken"] = page_token

            headers = {"Authorization": f"Bearer {access_token}"}
            if etag and not page_token:  # Only use ETag for first request
                headers["If-None-Match"] = etag

            response = await client.get(
                f"{YOUTUBE_API_BASE}/playlistItems",
                params=params,
                headers=headers,
            )

            # 304 Not Modified - playlist hasn't changed
            if response.status_code == 304:
                return None, etag, False

            response.raise_for_status()
            data = response.json()

            # Capture ETag from first page
            if not page_token:
                new_etag = response.headers.get("ETag")

            for item in data.get("items", []):
                snippet = item["snippet"]
                # Skip deleted or private videos
                if snippet.get("title") == "Deleted video" or snippet.get("title") == "Private video":
                    continue

                videos.append({
                    "video_id": snippet["resourceId"]["videoId"],
                    "title": snippet["title"],
                    "description": snippet.get("description", ""),
                    "thumbnail_url": snippet["thumbnails"].get("medium", {}).get("url"),
                    "channel_title": snippet.get("videoOwnerChannelTitle", ""),
                    "published_at": snippet.get("publishedAt"),
                    "position": snippet.get("position", 0),
                })

            page_token = data.get("nextPageToken")
            if not page_token:
                break

    return videos, new_etag, True


async def get_video_details(access_token: str, video_id: str) -> Optional[Dict[str, Any]]:
    """Get detailed info about a specific video"""
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/videos",
            params={
                "part": "snippet,contentDetails,statistics",
                "id": video_id,
            },
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        data = response.json()

        if not data.get("items"):
            return None

        item = data["items"][0]
        return {
            "video_id": item["id"],
            "title": item["snippet"]["title"],
            "description": item["snippet"]["description"],
            "channel_title": item["snippet"]["channelTitle"],
            "thumbnail_url": item["snippet"]["thumbnails"].get("high", {}).get("url"),
            "duration": item["contentDetails"]["duration"],
            "view_count": item["statistics"].get("viewCount"),
            "like_count": item["statistics"].get("likeCount"),
        }
