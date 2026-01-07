import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';
import { getAuthUrl, saveUserId } from '../services/api';

export default function LoginScreen({ onLogin }) {
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      const authUrl = await getAuthUrl();

      // Add redirect listener
      const handleRedirect = async (event) => {
        if (event.url.includes('auth-success')) {
          const params = new URLSearchParams(event.url.split('?')[1]);
          const userId = params.get('user_id');
          if (userId) {
            await saveUserId(userId);
            onLogin(userId);
          }
        }
        Linking.removeEventListener('url', handleRedirect);
        WebBrowser.dismissBrowser();
      };

      Linking.addEventListener('url', handleRedirect);

      await WebBrowser.openBrowserAsync(authUrl);
    } catch (error) {
      console.error('Login error:', error);
      Alert.alert('Login Failed', 'Could not connect to the server. Please try again.');
    }
    setIsLoading(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Ionicons name="sync-circle" size={100} color="#e94560" />
        <Text style={styles.title}>Playlist Sync</Text>
        <Text style={styles.subtitle}>
          Automatically sync your YouTube playlists to Google Drive
        </Text>
      </View>

      <View style={styles.featuresContainer}>
        <FeatureItem
          icon="cloud-upload"
          text="Auto-sync to Drive"
        />
        <FeatureItem
          icon="time"
          text="Updates every 10 minutes"
        />
        <FeatureItem
          icon="checkbox"
          text="Set and forget"
        />
      </View>

      <TouchableOpacity
        style={styles.loginButton}
        onPress={handleGoogleLogin}
        disabled={isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="logo-google" size={24} color="#fff" />
            <Text style={styles.loginButtonText}>Sign in with Google</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.disclaimer}>
        We'll request access to your YouTube playlists and Google Drive to enable automatic syncing.
      </Text>
    </View>
  );
}

function FeatureItem({ icon, text }) {
  return (
    <View style={styles.featureItem}>
      <Ionicons name={icon} size={24} color="#e94560" />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#16213e',
    padding: 24,
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 16,
  },
  subtitle: {
    fontSize: 16,
    color: '#a0a0a0',
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 20,
  },
  featuresContainer: {
    marginBottom: 48,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  featureText: {
    fontSize: 16,
    color: '#fff',
    marginLeft: 16,
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e94560',
    paddingVertical: 16,
    borderRadius: 12,
    marginHorizontal: 20,
  },
  loginButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginLeft: 12,
  },
  disclaimer: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    marginTop: 24,
    paddingHorizontal: 40,
  },
});
