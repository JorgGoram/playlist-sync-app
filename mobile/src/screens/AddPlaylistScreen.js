import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getAvailablePlaylists, addPlaylist, getSyncedPlaylists } from '../services/api';

export default function AddPlaylistScreen({ navigation, userId }) {
  const [playlists, setPlaylists] = useState([]);
  const [syncedIds, setSyncedIds] = useState(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [addingPlaylist, setAddingPlaylist] = useState(null);

  useEffect(() => {
    loadPlaylists();
  }, [userId]);

  const loadPlaylists = async () => {
    try {
      const [available, synced] = await Promise.all([
        getAvailablePlaylists(userId),
        getSyncedPlaylists(userId),
      ]);
      setPlaylists(available);
      setSyncedIds(new Set(synced.map((p) => p.youtube_playlist_id)));
    } catch (error) {
      console.error('Load playlists error:', error);
      Alert.alert('Error', 'Failed to load playlists from YouTube');
    }
    setIsLoading(false);
  };

  const handleAddPlaylist = async (playlist) => {
    if (syncedIds.has(playlist.id)) {
      Alert.alert('Already Added', 'This playlist is already being synced');
      return;
    }

    setAddingPlaylist(playlist.id);
    try {
      await addPlaylist(userId, playlist.id, playlist.title);
      setSyncedIds((prev) => new Set([...prev, playlist.id]));
      Alert.alert(
        'Playlist Added',
        `"${playlist.title}" will now be synced to your Google Drive.`,
        [
          { text: 'Add More', style: 'cancel' },
          {
            text: 'View Playlists',
            onPress: () => navigation.navigate('Playlists'),
          },
        ]
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to add playlist');
    }
    setAddingPlaylist(null);
  };

  const renderPlaylist = ({ item }) => {
    const isAdded = syncedIds.has(item.id);
    const isAdding = addingPlaylist === item.id;

    return (
      <TouchableOpacity
        style={[styles.playlistCard, isAdded && styles.playlistCardAdded]}
        onPress={() => handleAddPlaylist(item)}
        disabled={isAdded || isAdding}
      >
        {item.thumbnail ? (
          <Image source={{ uri: item.thumbnail }} style={styles.thumbnail} />
        ) : (
          <View style={[styles.thumbnail, styles.thumbnailPlaceholder]}>
            <Ionicons name="musical-notes" size={24} color="#666" />
          </View>
        )}

        <View style={styles.playlistInfo}>
          <Text style={styles.playlistTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.playlistMeta}>
            {item.video_count} videos
          </Text>
          {item.description ? (
            <Text style={styles.playlistDescription} numberOfLines={1}>
              {item.description}
            </Text>
          ) : null}
        </View>

        <View style={styles.addButtonContainer}>
          {isAdding ? (
            <ActivityIndicator size="small" color="#e94560" />
          ) : isAdded ? (
            <View style={styles.addedBadge}>
              <Ionicons name="checkmark" size={16} color="#4ade80" />
              <Text style={styles.addedText}>Added</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => handleAddPlaylist(item)}
            >
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#e94560" />
        <Text style={styles.loadingText}>Loading your playlists...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Your YouTube Playlists</Text>
        <Text style={styles.headerSubtitle}>
          Select playlists to sync to Google Drive
        </Text>
      </View>

      <FlatList
        data={playlists}
        renderItem={renderPlaylist}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="albums-outline" size={64} color="#333" />
            <Text style={styles.emptyTitle}>No playlists found</Text>
            <Text style={styles.emptyText}>
              Create playlists on YouTube to sync them here
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#16213e',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#16213e',
  },
  loadingText: {
    color: '#888',
    marginTop: 16,
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a4a',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#888',
    marginTop: 4,
  },
  listContent: {
    padding: 16,
  },
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  playlistCardAdded: {
    opacity: 0.6,
  },
  thumbnail: {
    width: 80,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#2a2a4a',
  },
  thumbnailPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  playlistInfo: {
    flex: 1,
    marginLeft: 12,
  },
  playlistTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  playlistMeta: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  playlistDescription: {
    fontSize: 11,
    color: '#666',
    marginTop: 4,
  },
  addButtonContainer: {
    marginLeft: 12,
    width: 60,
    alignItems: 'center',
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#e94560',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
    borderRadius: 12,
  },
  addedText: {
    fontSize: 12,
    color: '#4ade80',
    marginLeft: 4,
  },
  emptyState: {
    alignItems: 'center',
    padding: 48,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: '#555',
    marginTop: 8,
    textAlign: 'center',
  },
});
