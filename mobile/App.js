import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';

import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import PlaylistsScreen from './src/screens/PlaylistsScreen';
import AddPlaylistScreen from './src/screens/AddPlaylistScreen';
import VideosScreen from './src/screens/VideosScreen';
import { getUserId, saveUserId } from './src/services/api';

const Stack = createNativeStackNavigator();

const linking = {
  prefixes: [Linking.createURL('/'), 'playlistsync://'],
  config: {
    screens: {
      AuthSuccess: 'auth-success',
      Dashboard: 'dashboard',
    },
  },
};

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState(null);

  useEffect(() => {
    checkAuth();
    setupDeepLinking();
  }, []);

  const checkAuth = async () => {
    try {
      const storedUserId = await getUserId();
      if (storedUserId) {
        setUserId(storedUserId);
      }
    } catch (error) {
      console.log('Auth check error:', error);
    }
    setIsLoading(false);
  };

  const setupDeepLinking = () => {
    // Handle deep link when app opens from auth callback
    Linking.addEventListener('url', handleDeepLink);

    // Check if app was opened via deep link
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleDeepLink({ url });
      }
    });
  };

  const handleDeepLink = async ({ url }) => {
    if (url.includes('auth-success')) {
      const params = new URLSearchParams(url.split('?')[1]);
      const newUserId = params.get('user_id');
      if (newUserId) {
        await saveUserId(newUserId);
        setUserId(newUserId);
      }
    }
  };

  const handleLogin = (newUserId) => {
    setUserId(newUserId);
  };

  const handleLogout = async () => {
    setUserId(null);
  };

  if (isLoading) {
    return null;
  }

  return (
    <NavigationContainer linking={linking}>
      <StatusBar style="light" />
      <Stack.Navigator
        screenOptions={{
          headerStyle: {
            backgroundColor: '#1a1a2e',
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
          contentStyle: {
            backgroundColor: '#16213e',
          },
        }}
      >
        {!userId ? (
          <Stack.Screen name="Login" options={{ headerShown: false }}>
            {(props) => <LoginScreen {...props} onLogin={handleLogin} />}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Dashboard" options={{ title: 'Playlist Sync' }}>
              {(props) => (
                <DashboardScreen {...props} userId={userId} onLogout={handleLogout} />
              )}
            </Stack.Screen>
            <Stack.Screen
              name="Playlists"
              options={{ title: 'My Playlists' }}
            >
              {(props) => <PlaylistsScreen {...props} userId={userId} />}
            </Stack.Screen>
            <Stack.Screen
              name="AddPlaylist"
              options={{ title: 'Add Playlist' }}
            >
              {(props) => <AddPlaylistScreen {...props} userId={userId} />}
            </Stack.Screen>
            <Stack.Screen name="Videos" options={{ title: 'Videos' }}>
              {(props) => <VideosScreen {...props} />}
            </Stack.Screen>
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
