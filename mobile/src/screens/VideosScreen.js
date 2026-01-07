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
  Linking,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPlaylistVideos } from '../services/api';

export default function VideosScreen({ route, navigation }) {
  const { playlistId, title } = route.params;
  const [videos, setVideos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    navigation.setOptions({ title });
    loadVideos();
  }, [playlistId, title]);

  const loadVideos = async (append = false) => {
    try {
      const skip = append ? videos.length : 0;
      const data = await getPlaylistVideos(playlistId, skip, 50);

      if (append) {
        setVideos((prev) => [...prev, ...data]);
      } else {
        setVideos(data);
      }

      setHasMore(data.length === 50);
    } catch (error) {
      console.error('Load videos error:', error);
      Alert.alert('Error', 'Failed to load videos');
    }
    setIsLoading(false);
    setIsRefreshing(false);
    setIsLoadingMore(false);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadVideos(false);
  };

  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore) {
      setIsLoadingMore(true);
      loadVideos(true);
    }
  };

  const openYouTube = (videoId) => {
    Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`);
  };

  const renderVideo = ({ item }) => (
    <TouchableOpacity
      style={styles.videoCard}
      onPress={() => openYouTube(item.youtube_video_id)}
    >
      {item.thumbnail_url ? (
        <Image source={{ uri: item.thumbnail_url }} style={styles.thumbnail} />
      ) : (
        <View style={[styles.thumbnail, styles.thumbnailPlaceholder]}>
          <Ionicons name="videocam" size={24} color="#666" />
        </View>
      )}

      <View style={styles.videoInfo}>
        <Text style={styles.videoTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.videoChannel} numberOfLines={1}>
          {item.channel_title}
        </Text>
        <View style={styles.videoMeta}>
          <Text style={styles.videoDate}>
            Added {formatDate(item.added_at)}
          </Text>
          <View
            style={[
              styles.syncBadge,
              item.uploaded_to_drive ? styles.syncBadgeSynced : styles.syncBadgePending,
            ]}
          >
            <Ionicons
              name={item.uploaded_to_drive ? 'cloud-done' : 'cloud-upload-outline'}
              size={12}
              color={item.uploaded_to_drive ? '#4ade80' : '#fbbf24'}
            />
            <Text
              style={[
                styles.syncBadgeText,
                item.uploaded_to_drive ? styles.syncTextSynced : styles.syncTextPending,
              ]}
            >
              {item.uploaded_to_drive ? 'Synced' : 'Pending'}
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        style={styles.playButton}
        onPress={() => openYouTube(item.youtube_video_id)}
      >
        <Ionicons name="play" size={20} color="#e94560" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderFooter = () => {
    if (!isLoadingMore) return null;
    return (
      <View style={styles.loadingFooter}>
        <ActivityIndicator size="small" color="#e94560" />
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#e94560" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.stats}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{videos.length}</Text>
            <Text style={styles.statLabel}>Videos</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>
              {videos.filter((v) => v.uploaded_to_drive).length}
            </Text>
            <Text style={styles.statLabel}>Synced</Text>
          </View>
        </View>
      </View>

      <FlatList
        data={videos}
        renderItem={renderVideo}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.3}
        ListFooterComponent={renderFooter}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor="#e94560"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="videocam-outline" size={64} color="#333" />
            <Text style={styles.emptyTitle}>No videos yet</Text>
            <Text style={styles.emptyText}>
              Videos will appear here after the first sync
            </Text>
          </View>
        }
      />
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

  if (minutes < 1) return 'just now';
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
  header: {
    padding: 16,
    backgroundColor: '#1a1a2e',
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a4a',
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 48,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  statLabel: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  listContent: {
    padding: 16,
  },
  videoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  thumbnail: {
    width: 100,
    height: 70,
    borderRadius: 8,
    backgroundColor: '#2a2a4a',
  },
  thumbnailPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoInfo: {
    flex: 1,
    marginLeft: 12,
  },
  videoTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#fff',
    lineHeight: 18,
  },
  videoChannel: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  videoMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  videoDate: {
    fontSize: 11,
    color: '#666',
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
  },
  syncBadgeSynced: {
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
  },
  syncBadgePending: {
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
  },
  syncBadgeText: {
    fontSize: 10,
    fontWeight: '500',
  },
  syncTextSynced: {
    color: '#4ade80',
  },
  syncTextPending: {
    color: '#fbbf24',
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(233, 69, 96, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  loadingFooter: {
    paddingVertical: 20,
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
