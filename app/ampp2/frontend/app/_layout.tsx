import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { PlantProvider } from '../src/context/PlantContext';
import { terminal, useTheme } from '../src/theme';
import { registerPush, setupNotificationHandlers } from '../src/push';

function Inner() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    const atWelcome = (segments as readonly string[]).length === 0;
    if (!user && !inAuth && !atWelcome) {
      router.dismissAll();
      router.replace('/');
    } else if (user && inAuth) {
      router.dismissAll();
      router.replace('/' as any);
    }
  }, [user, loading, segments, router]);
  useEffect(() => { if (user) registerPush(); }, [user]);
  useEffect(() => { return setupNotificationHandlers(() => router.push('/(tabs)/notifications' as any)); }, [router]);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
    <Stack.Screen name="(auth)" />
    <Stack.Screen name="(tabs)" />
  </Stack>;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [terminal.fonts.shareTechMono]: require('../assets/fonts/ShareTechMono-Regular.ttf'),
    [terminal.fonts.minecraft]: require('../assets/fonts/Minecraft.ttf'),
  });

  if (fontError) throw fontError;
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: terminal.colors.white }} />;

  return (
    <AuthProvider>
      <PlantProvider>
        <View style={{ flex: 1, backgroundColor: terminal.colors.white }}>
          <Inner />
        </View>
      </PlantProvider>
    </AuthProvider>
  );
}
