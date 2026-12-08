import { Tabs } from 'expo-router';
import { AppIcon } from '../../components/app-icon';

const COLORS = {
  emerald: '#087C68',
  muted: '#75847E',
  border: '#E2ECE7',
  white: '#FFFFFF',
};

export default function StudentLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.emerald,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 68,
          paddingTop: 6,
          paddingBottom: 8,
          elevation: 10,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginTop: 1,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية', tabBarIcon: ({ color }) => <AppIcon name="home" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="quran" options={{ title: 'القرآن', tabBarLabel: 'القرآن', tabBarIcon: ({ color }) => <AppIcon name="book" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="journey" options={{ title: 'رحلتي', tabBarLabel: 'رحلتي', tabBarIcon: ({ color }) => <AppIcon name="mapPin" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="communication" options={{ title: 'التواصل', tabBarLabel: 'التواصل', tabBarIcon: ({ color }) => <AppIcon name="message" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي', tabBarIcon: ({ color }) => <AppIcon name="user" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="classrooms" options={{ href: null }} />
    </Tabs>
  );
}
