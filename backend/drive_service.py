import httpx
import json
from typing import Optional, Dict, Any

DRIVE_API_BASE = "https://www.googleapis.com/drive/v3"


async def create_folder(access_token: str, name: str, parent_id: Optional[str] = None) -> str:
    """Create a folder in Google Drive and return its ID"""
    metadata = {
        "name": name,
        "mimeType": "application/vnd.google-apps.folder",
    }
    if parent_id:
        metadata["parents"] = [parent_id]

    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{DRIVE_API_BASE}/files",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            json=metadata,
        )
        response.raise_for_status()
        return response.json()["id"]


async def find_folder(access_token: str, name: str, parent_id: Optional[str] = None) -> Optional[str]:
    """Find a folder by name and return its ID"""
    query = f"name='{name}' and mimeType='application/vnd.google-apps.folder' and trashed=false"
    if parent_id:
        query += f" and '{parent_id}' in parents"

    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{DRIVE_API_BASE}/files",
            params={"q": query, "fields": "files(id,name)"},
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        files = response.json().get("files", [])
        return files[0]["id"] if files else None


async def get_or_create_folder(access_token: str, name: str, parent_id: Optional[str] = None) -> str:
    """Get existing folder or create new one"""
    folder_id = await find_folder(access_token, name, parent_id)
    if folder_id:
        return folder_id
    return await create_folder(access_token, name, parent_id)


async def upload_video_metadata(
    access_token: str,
    folder_id: str,
    video_data: Dict[str, Any]
) -> str:
    """Upload video metadata as a JSON file to Drive"""
    filename = f"{video_data['video_id']}.json"

    # Check if file already exists
    existing_file = await find_file(access_token, filename, folder_id)
    if existing_file:
        return existing_file

    metadata = {
        "name": filename,
        "parents": [folder_id],
        "mimeType": "application/json",
    }

    # Create multipart upload
    boundary = "playlist_sync_boundary"
    content = json.dumps(video_data, indent=2)

    body = (
        f"--{boundary}\r\n"
        f'Content-Type: application/json; charset=UTF-8\r\n\r\n'
        f'{json.dumps(metadata)}\r\n'
        f"--{boundary}\r\n"
        f"Content-Type: application/json\r\n\r\n"
        f"{content}\r\n"
        f"--{boundary}--"
    )

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": f"multipart/related; boundary={boundary}",
            },
            content=body,
        )
        response.raise_for_status()
        return response.json()["id"]


async def find_file(access_token: str, name: str, parent_id: Optional[str] = None) -> Optional[str]:
    """Find a file by name and return its ID"""
    query = f"name='{name}' and trashed=false"
    if parent_id:
        query += f" and '{parent_id}' in parents"

    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{DRIVE_API_BASE}/files",
            params={"q": query, "fields": "files(id,name)"},
            headers={"Authorization": f"Bearer {access_token}"},
        )
        response.raise_for_status()
        files = response.json().get("files", [])
        return files[0]["id"] if files else None


async def create_playlist_index(
    access_token: str,
    folder_id: str,
    playlist_data: Dict[str, Any],
    videos: list
) -> str:
    """Create/update an index file for the playlist"""
    filename = "_playlist_index.json"

    index_data = {
        "playlist_id": playlist_data["youtube_playlist_id"],
        "title": playlist_data["title"],
        "last_updated": playlist_data.get("last_checked_at"),
        "video_count": len(videos),
        "videos": [
            {
                "video_id": v.youtube_video_id,
                "title": v.title,
                "added_at": v.added_at.isoformat() if v.added_at else None,
            }
            for v in videos
        ],
    }

    # Delete existing index if present
    existing = await find_file(access_token, filename, folder_id)
    if existing:
        await delete_file(access_token, existing)

    metadata = {
        "name": filename,
        "parents": [folder_id],
        "mimeType": "application/json",
    }

    boundary = "playlist_sync_boundary"
    content = json.dumps(index_data, indent=2)

    body = (
        f"--{boundary}\r\n"
        f'Content-Type: application/json; charset=UTF-8\r\n\r\n'
        f'{json.dumps(metadata)}\r\n'
        f"--{boundary}\r\n"
        f"Content-Type: application/json\r\n\r\n"
        f"{content}\r\n"
        f"--{boundary}--"
    )

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": f"multipart/related; boundary={boundary}",
            },
            content=body,
        )
        response.raise_for_status()
        return response.json()["id"]


async def delete_file(access_token: str, file_id: str) -> None:
    """Delete a file from Drive"""
    async with httpx.AsyncClient() as client:
        response = await client.delete(
            f"{DRIVE_API_BASE}/files/{file_id}",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        # 404 is ok - file might already be deleted
        if response.status_code not in [200, 204, 404]:
            response.raise_for_status()
