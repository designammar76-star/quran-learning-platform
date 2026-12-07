import { Tabs } from 'expo-router';

export default function StudentLayout() {
  return (
    <Tabs screenOptions={{ headerTitleAlign: 'center', tabBarActiveTintColor: '#168B68' }}>
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية' }} />
      <Tabs.Screen name="classrooms" options={{ title: 'حلقاتي', tabBarLabel: 'حلقاتي' }} />
      <Tabs.Screen name="tasks" options={{ title: 'المهام', href: null }} />
      <Tabs.Screen name="quran" options={{ title: 'القرآن', tabBarLabel: 'القرآن' }} />
      <Tabs.Screen name="journey" options={{ title: 'رحلتي', tabBarLabel: 'رحلتي' }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي' }} />
    </Tabs>
  );
}
