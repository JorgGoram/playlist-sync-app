import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

// Update this to your Replit URL after deployment
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// User storage
export const saveUserId = async (userId) => {
  await SecureStore.setItemAsync('user_id', String(userId));
};

export const getUserId = async () => {
  return await SecureStore.getItemAsync('user_id');
};

export const clearUserId = async () => {
  await SecureStore.deleteItemAsync('user_id');
};

// Auth endpoints
export const getAuthUrl = async () => {
  const response = await api.get('/auth/login');
  return response.data.auth_url;
};

export const getAuthStatus = async (userId) => {
  const response = await api.get(`/auth/status/${userId}`);
  return response.data;
};

// Playlist endpoints
export const getAvailablePlaylists = async (userId) => {
  const response = await api.get(`/playlists/available/${userId}`);
  return response.data.playlists;
};

export const getSyncedPlaylists = async (userId) => {
  const response = await api.get(`/playlists/${userId}`);
  return response.data;
};

export const addPlaylist = async (userId, playlistId, title) => {
  const response = await api.post(`/playlists/${userId}`, {
    youtube_playlist_id: playlistId,
    title: title,
  });
  return response.data;
};

export const togglePlaylistSync = async (playlistId) => {
  const response = await api.patch(`/playlists/${playlistId}/toggle`);
  return response.data;
};

export const removePlaylist = async (playlistId) => {
  const response = await api.delete(`/playlists/${playlistId}`);
  return response.data;
};

// Video endpoints
export const getPlaylistVideos = async (playlistId, skip = 0, limit = 50) => {
  const response = await api.get(`/videos/${playlistId}`, {
    params: { skip, limit },
  });
  return response.data;
};

// Sync endpoints
export const getSyncStatus = async (userId) => {
  const response = await api.get(`/sync/status/${userId}`);
  return response.data.statuses;
};

export const triggerManualSync = async (userId) => {
  const response = await api.post(`/sync/manual/${userId}`);
  return response.data;
};

export const triggerPlaylistSync = async (playlistId) => {
  const response = await api.post(`/sync/playlist/${playlistId}`);
  return response.data;
};

// Health check
export const checkHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

export default api;
