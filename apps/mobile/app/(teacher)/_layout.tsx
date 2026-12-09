import { Tabs } from 'expo-router';
import { AppIcon } from '../../components/app-icon';

const COLORS = {
  emerald: '#087C68',
  muted: '#75847E',
  border: '#E2ECE7',
  white: '#FFFFFF',
};

export default function TeacherLayout() {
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
          height: 66,
          paddingTop: 7,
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
      <Tabs.Screen name="students" options={{ title: 'الطلاب', tabBarLabel: 'الطلاب', tabBarIcon: ({ color }) => <AppIcon name="users" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="classrooms" options={{ title: 'الحلقات', tabBarLabel: 'الحلقات', tabBarIcon: ({ color }) => <AppIcon name="book" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="recitations" options={{ title: 'التسميع', tabBarLabel: 'التسميع', tabBarIcon: ({ color }) => <AppIcon name="mic" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي', tabBarIcon: ({ color }) => <AppIcon name="user" color={String(color)} size={21} /> }} />
      <Tabs.Screen name="tasks" options={{ href: null }} />
    </Tabs>
  );
}
