import { Tabs } from 'expo-router';

const COLORS = {
  emerald: '#087C68',
  deep: '#064C40',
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
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية' }} />
      <Tabs.Screen name="classrooms" options={{ title: 'الغرف', tabBarLabel: 'الحلقات' }} />
      <Tabs.Screen name="students" options={{ title: 'الطلاب', tabBarLabel: 'الطلاب' }} />
      <Tabs.Screen name="tasks" options={{ title: 'المهام', tabBarLabel: 'المهام' }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي' }} />
    </Tabs>
  );
}
