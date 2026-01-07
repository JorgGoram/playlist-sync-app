import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  getAuthStatus,
  getSyncStatus,
  triggerManualSync,
  clearUserId,
} from '../services/api';

export default function DashboardScreen({ navigation, userId, onLogout }) {
  const [user, setUser] = useState(null);
  const [syncStatuses, setSyncStatuses] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [userId])
  );

  const loadData = async () => {
    try {
      const [authData, statusData] = await Promise.all([
        getAuthStatus(userId),
        getSyncStatus(userId),
      ]);
      setUser(authData);
      setSyncStatuses(statusData);
    } catch (error) {
      console.error('Load data error:', error);
      Alert.alert('Error', 'Failed to load data');
    }
    setIsLoading(false);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const result = await triggerManualSync(userId);
      Alert.alert('Sync Complete', result.message);
      await loadData();
    } catch (error) {
      Alert.alert('Sync Failed', error.message);
    }
    setIsSyncing(false);
  };

  const handleLogout = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout? Your playlists will continue syncing in the background.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await clearUserId();
            onLogout();
          },
        },
      ]
    );
  };

  const getTotalStats = () => {
    const total = syncStatuses.reduce((acc, s) => acc + s.total_videos, 0);
    const synced = syncStatuses.reduce((acc, s) => acc + s.synced_videos, 0);
    return { total, synced };
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#e94560" />
      </View>
    );
  }

  const stats = getTotalStats();

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor="#e94560"
        />
      }
    >
      {/* User Card */}
      <View style={styles.card}>
        <View style={styles.userHeader}>
          <View style={styles.userInfo}>
            <Ionicons name="person-circle" size={48} color="#e94560" />
            <View style={styles.userText}>
              <Text style={styles.userName}>{user?.name || 'User'}</Text>
              <Text style={styles.userEmail}>{user?.email}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={24} color="#666" />
          </TouchableOpacity>
        </View>

        <View style={styles.connectionStatus}>
          <StatusBadge
            connected={user?.youtube_connected}
            label="YouTube"
            icon="logo-youtube"
          />
          <StatusBadge
            connected={user?.drive_connected}
            label="Drive"
            icon="cloud"
          />
        </View>
      </View>

      {/* Stats Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sync Overview</Text>
        <View style={styles.statsRow}>
          <StatItem value={syncStatuses.length} label="Playlists" icon="list" />
          <StatItem value={stats.total} label="Videos" icon="videocam" />
          <StatItem value={stats.synced} label="Synced" icon="checkmark-circle" />
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => navigation.navigate('Playlists')}
        >
          <Ionicons name="list" size={20} color="#fff" />
          <Text style={styles.buttonText}>Manage Playlists</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => navigation.navigate('AddPlaylist')}
        >
          <Ionicons name="add" size={20} color="#e94560" />
          <Text style={styles.secondaryButtonText}>Add Playlist</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.syncButton, isSyncing && styles.syncButtonDisabled]}
          onPress={handleManualSync}
          disabled={isSyncing}
        >
          {isSyncing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="sync" size={20} color="#fff" />
              <Text style={styles.buttonText}>Sync Now</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Playlist Status List */}
      {syncStatuses.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Playlist Status</Text>
          {syncStatuses.map((status) => (
            <TouchableOpacity
              key={status.playlist_id}
              style={styles.playlistItem}
              onPress={() =>
                navigation.navigate('Videos', {
                  playlistId: status.playlist_id,
                  title: status.playlist_title,
                })
              }
            >
              <View style={styles.playlistInfo}>
                <Text style={styles.playlistTitle} numberOfLines={1}>
                  {status.playlist_title}
                </Text>
                <Text style={styles.playlistMeta}>
                  {status.synced_videos}/{status.total_videos} synced
                  {status.last_checked && (
                    ` • ${formatDate(status.last_checked)}`
                  )}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#666" />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {syncStatuses.length === 0 && (
        <View style={styles.emptyState}>
          <Ionicons name="musical-notes" size={64} color="#333" />
          <Text style={styles.emptyTitle}>No playlists yet</Text>
          <Text style={styles.emptyText}>
            Add your first playlist to start syncing
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function StatusBadge({ connected, label, icon }) {
  return (
    <View style={[styles.badge, connected ? styles.badgeConnected : styles.badgeDisconnected]}>
      <Ionicons
        name={icon}
        size={16}
        color={connected ? '#4ade80' : '#f87171'}
      />
      <Text style={[styles.badgeText, connected ? styles.badgeTextConnected : styles.badgeTextDisconnected]}>
        {label}
      </Text>
    </View>
  );
}

function StatItem({ value, label, icon }) {
  return (
    <View style={styles.statItem}>
      <Ionicons name={icon} size={24} color="#e94560" />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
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
  card: {
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    padding: 16,
    margin: 16,
    marginBottom: 0,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 16,
  },
  userHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userText: {
    marginLeft: 12,
  },
  userName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  userEmail: {
    fontSize: 14,
    color: '#888',
  },
  connectionStatus: {
    flexDirection: 'row',
    gap: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  badgeConnected: {
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
  },
  badgeDisconnected: {
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  badgeTextConnected: {
    color: '#4ade80',
  },
  badgeTextDisconnected: {
    color: '#f87171',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
  },
  actionsContainer: {
    padding: 16,
    gap: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e94560',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#e94560',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f3460',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  syncButtonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e94560',
  },
  playlistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a4a',
  },
  playlistInfo: {
    flex: 1,
  },
  playlistTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#fff',
  },
  playlistMeta: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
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
  },
});
