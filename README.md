# Playlist Sync

Automatically sync your YouTube playlists to Google Drive. Set it once and forget about it - the app runs 24/7 on Replit, checking for new videos every 10 minutes.

## Features

- **OAuth Authentication**: Single sign-in with Google for both YouTube and Drive access
- **Automatic Sync**: Background scheduler runs every 10 minutes
- **ETag Optimization**: Only processes playlists that have changed (saves API quota)
- **Mobile Dashboard**: Expo app to manage playlists and view sync status
- **Metadata Storage**: Saves video metadata as JSON files in organized folders
- **Secure Token Storage**: Encrypted refresh tokens for headless operation

## Architecture

```
┌─────────────────┐         ┌──────────────────────────────┐
│  Expo Mobile    │ ◄─────► │  Replit Backend (FastAPI)    │
│  App (Dashboard)│   API   │  - Scheduler (every 10 min)  │
└─────────────────┘         │  - YouTube API integration   │
                            │  - Google Drive upload       │
                            │  - SQLite/Postgres DB        │
                            └──────────────────────────────┘
```

---

## Setup Guide

### Step 1: Google Cloud Console Setup

1. **Go to Google Cloud Console**: https://console.cloud.google.com/

2. **Create a New Project**:
   - Click the project dropdown at the top
   - Click "New Project"
   - Name it "Playlist Sync" and create

3. **Enable APIs**:
   - Go to "APIs & Services" > "Library"
   - Search and enable:
     - **YouTube Data API v3**
     - **Google Drive API**

4. **Configure OAuth Consent Screen**:
   - Go to "APIs & Services" > "OAuth consent screen"
   - Choose "External" user type
   - Fill in:
     - App name: "Playlist Sync"
     - User support email: your email
     - Developer contact: your email
   - Click "Save and Continue"
   - **Add Scopes**: Click "Add or Remove Scopes" and add:
     - `https://www.googleapis.com/auth/youtube.readonly`
     - `https://www.googleapis.com/auth/drive.file`
     - `https://www.googleapis.com/auth/userinfo.email`
     - `https://www.googleapis.com/auth/userinfo.profile`
   - Click "Save and Continue"
   - **Add Test Users**: Add your email as a test user
   - Click "Save and Continue"

5. **Create OAuth Credentials**:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - Application type: **Web application**
   - Name: "Playlist Sync Backend"
   - **Authorized redirect URIs**:
     - For local testing: `http://localhost:8000/auth/callback`
     - For Replit: `https://YOUR-REPL-NAME.YOUR-USERNAME.repl.co/auth/callback`
   - Click "Create"
   - **Copy the Client ID and Client Secret** - you'll need these!

### Step 2: Deploy Backend to Replit

1. **Create a Replit Account**: https://replit.com/

2. **Import from GitHub**:
   - Click "Create Repl"
   - Choose "Import from GitHub"
   - Enter your repository URL
   - Select "Python" as the language

3. **Configure Replit**:
   - Create a file called `.replit` in the root:
   ```toml
   run = "cd backend && pip install -r requirements.txt && python main.py"

   [nix]
   channel = "stable-23_11"

   [deployment]
   run = ["sh", "-c", "cd backend && pip install -r requirements.txt && python main.py"]
   ```

4. **Set Environment Variables** (Secrets tab in Replit):
   ```
   GOOGLE_CLIENT_ID=your_client_id_from_step_1
   GOOGLE_CLIENT_SECRET=your_client_secret_from_step_1
   ENCRYPTION_KEY=generate_a_fernet_key
   BACKEND_URL=https://YOUR-REPL-NAME.YOUR-USERNAME.repl.co
   FRONTEND_URL=exp://YOUR-EXPO-URL
   DATABASE_URL=sqlite:///./playlist_sync.db
   ```

   To generate an encryption key, run this in Python:
   ```python
   from cryptography.fernet import Fernet
   print(Fernet.generate_key().decode())
   ```

5. **Update Google OAuth Redirect URI**:
   - Go back to Google Cloud Console > Credentials
   - Edit your OAuth client
   - Add your Replit URL to redirect URIs:
     `https://YOUR-REPL-NAME.YOUR-USERNAME.repl.co/auth/callback`

6. **Run the Repl**:
   - Click the "Run" button
   - Your backend is now running 24/7!

### Step 3: Set Up Mobile App

1. **Install Expo Go** on your phone:
   - iOS: App Store
   - Android: Play Store

2. **Update API URL**:
   - Edit `mobile/src/services/api.js`
   - Change `API_URL` to your Replit backend URL

3. **Run the mobile app**:
   ```bash
   cd mobile
   npm install
   npx expo start
   ```

4. **Scan the QR code** with Expo Go

### Step 4: Connect Your Accounts

1. Open the mobile app
2. Tap "Sign in with Google"
3. Authorize YouTube and Drive access
4. Select playlists to sync
5. Done! The app will now sync automatically every 10 minutes

---

## Local Development

### Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows

# Install dependencies
pip install -r requirements.txt

# Create .env file
cp .env.example .env
# Edit .env with your credentials

# Run the server
python main.py
```

### Mobile App

```bash
cd mobile

# Install dependencies
npm install

# Start Expo
npx expo start
```

---

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/login` | GET | Get Google OAuth URL |
| `/auth/callback` | GET | OAuth callback handler |
| `/auth/status/{user_id}` | GET | Check auth status |
| `/playlists/available/{user_id}` | GET | List YouTube playlists |
| `/playlists/{user_id}` | GET | List synced playlists |
| `/playlists/{user_id}` | POST | Add playlist to sync |
| `/playlists/{playlist_id}/toggle` | PATCH | Enable/disable sync |
| `/playlists/{playlist_id}` | DELETE | Remove playlist |
| `/videos/{playlist_id}` | GET | List videos in playlist |
| `/sync/status/{user_id}` | GET | Get sync status |
| `/sync/manual/{user_id}` | POST | Trigger manual sync |
| `/health` | GET | Health check |

---

## How It Works

1. **Authentication**: User signs in with Google, granting access to YouTube (read) and Drive (write)

2. **Playlist Selection**: User selects which playlists to sync via the mobile app

3. **Automatic Monitoring**: Every 10 minutes, the scheduler:
   - Fetches each playlist using YouTube API with ETag
   - If ETag matches (304), skips - no changes
   - If new videos found, creates database records

4. **Cloud Upload**: For each new video:
   - Creates a folder per playlist in Google Drive
   - Uploads video metadata as JSON file
   - Updates playlist index file

5. **Background Operation**: Once set up, runs completely headless on Replit

---

## Database Schema

```sql
-- Users table
users: id, email, name, youtube_tokens, drive_tokens, timestamps

-- Playlists table
playlists: id, user_id, youtube_playlist_id, title, etag, sync_enabled, drive_folder_id

-- Videos table
playlist_videos: id, playlist_id, youtube_video_id, title, uploaded_to_drive

-- Jobs table
sync_jobs: id, user_id, playlist_id, video_id, status, error_message
```

---

## Troubleshooting

### "Access blocked" during OAuth
- Make sure you added yourself as a test user in OAuth consent screen
- Wait a few minutes after adding - it can take time to propagate

### Scheduler not running
- Check Replit logs for errors
- Verify environment variables are set correctly
- Make sure the Repl is set to "Always On" (Replit paid feature) or use a service like UptimeRobot to ping it

### Videos not syncing
- Check the `/sync/status/{user_id}` endpoint for errors
- Verify Drive permissions are granted
- Check API quota in Google Cloud Console

### Mobile app can't connect
- Verify `API_URL` in `mobile/src/services/api.js` matches your Replit URL
- Make sure the Replit is running
- Check if CORS is enabled (it is by default)

---

## Keeping Replit Running 24/7

Replit free tier will sleep after inactivity. Options:

1. **Replit Deployments** (Recommended): Deploy your Repl for always-on hosting

2. **UptimeRobot** (Free):
   - Create account at uptimerobot.com
   - Add HTTP monitor for your `/health` endpoint
   - Set to check every 5 minutes

3. **Replit Hacker Plan**: Includes "Always On" feature

---

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

---

## License

MIT License - feel free to use and modify as needed.
