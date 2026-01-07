import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  getSyncedPlaylists,
  togglePlaylistSync,
  removePlaylist,
  triggerPlaylistSync,
} from '../services/api';

export default function PlaylistsScreen({ navigation, userId }) {
  const [playlists, setPlaylists] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncingPlaylist, setSyncingPlaylist] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadPlaylists();
    }, [userId])
  );

  const loadPlaylists = async () => {
    try {
      const data = await getSyncedPlaylists(userId);
      setPlaylists(data);
    } catch (error) {
      console.error('Load playlists error:', error);
      Alert.alert('Error', 'Failed to load playlists');
    }
    setIsLoading(false);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadPlaylists();
    setIsRefreshing(false);
  };

  const handleToggleSync = async (playlistId) => {
    try {
      const result = await togglePlaylistSync(playlistId);
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId ? { ...p, sync_enabled: result.sync_enabled } : p
        )
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to toggle sync');
    }
  };

  const handleRemovePlaylist = (playlist) => {
    Alert.alert(
      'Remove Playlist',
      `Are you sure you want to remove "${playlist.title}" from syncing? This won't delete any files from your Drive.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removePlaylist(playlist.id);
              setPlaylists((prev) => prev.filter((p) => p.id !== playlist.id));
            } catch (error) {
              Alert.alert('Error', 'Failed to remove playlist');
            }
          },
        },
      ]
    );
  };

  const handleSyncNow = async (playlistId) => {
    setSyncingPlaylist(playlistId);
    try {
      await triggerPlaylistSync(playlistId);
      await loadPlaylists();
      Alert.alert('Success', 'Playlist synced successfully');
    } catch (error) {
      Alert.alert('Error', 'Failed to sync playlist');
    }
    setSyncingPlaylist(null);
  };

  const renderPlaylist = ({ item }) => (
    <View style={styles.playlistCard}>
      <TouchableOpacity
        style={styles.playlistContent}
        onPress={() =>
          navigation.navigate('Videos', {
            playlistId: item.id,
            title: item.title,
          })
        }
      >
        <View style={styles.playlistIcon}>
          <Ionicons
            name={item.sync_enabled ? 'play-circle' : 'pause-circle'}
            size={40}
            color={item.sync_enabled ? '#e94560' : '#666'}
          />
        </View>
        <View style={styles.playlistInfo}>
          <Text style={styles.playlistTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.playlistMeta}>
            {item.video_count} videos
            {item.last_checked_at && (
              <>
                {' • '}
                Last synced: {formatDate(item.last_checked_at)}
              </>
            )}
          </Text>
          <View
            style={[
              styles.statusBadge,
              item.sync_enabled ? styles.statusActive : styles.statusPaused,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                item.sync_enabled ? styles.statusTextActive : styles.statusTextPaused,
              ]}
            >
              {item.sync_enabled ? 'Syncing' : 'Paused'}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={24} color="#666" />
      </TouchableOpacity>

      <View style={styles.playlistActions}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => handleToggleSync(item.id)}
        >
          <Ionicons
            name={item.sync_enabled ? 'pause' : 'play'}
            size={20}
            color="#fff"
          />
          <Text style={styles.actionText}>
            {item.sync_enabled ? 'Pause' : 'Resume'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.syncActionButton]}
          onPress={() => handleSyncNow(item.id)}
          disabled={syncingPlaylist === item.id}
        >
          {syncingPlaylist === item.id ? (
            <ActivityIndicator size="small" color="#e94560" />
          ) : (
            <>
              <Ionicons name="sync" size={20} color="#e94560" />
              <Text style={[styles.actionText, styles.syncActionText]}>Sync</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteActionButton]}
          onPress={() => handleRemovePlaylist(item)}
        >
          <Ionicons name="trash-outline" size={20} color="#f87171" />
        </TouchableOpacity>
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#e94560" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={playlists}
        renderItem={renderPlaylist}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#e94560"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="albums-outline" size={64} color="#333" />
            <Text style={styles.emptyTitle}>No playlists added</Text>
            <Text style={styles.emptyText}>
              Add playlists from your YouTube account to start syncing
            </Text>
          </View>
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('AddPlaylist')}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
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
  listContent: {
    padding: 16,
    paddingBottom: 80,
  },
  playlistCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  playlistContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  playlistIcon: {
    marginRight: 12,
  },
  playlistInfo: {
    flex: 1,
  },
  playlistTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  playlistMeta: {
    fontSize: 12,
    color: '#888',
    marginBottom: 8,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusActive: {
    backgroundColor: 'rgba(233, 69, 96, 0.2)',
  },
  statusPaused: {
    backgroundColor: 'rgba(102, 102, 102, 0.2)',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
  },
  statusTextActive: {
    color: '#e94560',
  },
  statusTextPaused: {
    color: '#888',
  },
  playlistActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#2a2a4a',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
    backgroundColor: '#0f3460',
    borderRadius: 8,
  },
  syncActionButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#e94560',
  },
  deleteActionButton: {
    marginLeft: 'auto',
    marginRight: 0,
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
  },
  actionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 4,
  },
  syncActionText: {
    color: '#e94560',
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
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e94560',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#e94560',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
});
