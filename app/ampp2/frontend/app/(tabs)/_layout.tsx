import { Stack } from 'expo-router';
import { terminal } from '../../src/theme';

export default function TabsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: terminal.colors.white },
      }}
    />
  );
}
