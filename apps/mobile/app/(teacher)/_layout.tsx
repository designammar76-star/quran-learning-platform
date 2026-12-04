import { Tabs } from 'expo-router';

export default function TeacherLayout() {
  return (
    <Tabs screenOptions={{ headerTitleAlign: 'center', tabBarActiveTintColor: '#168B68' }}>
      <Tabs.Screen name="index" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية' }} />
      <Tabs.Screen name="classrooms" options={{ title: 'الغرف', tabBarLabel: 'الغرف' }} />
      <Tabs.Screen name="students" options={{ title: 'الطلاب', tabBarLabel: 'الطلاب' }} />
      <Tabs.Screen name="tasks" options={{ title: 'المهام', tabBarLabel: 'المهام' }} />
      <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي' }} />
    </Tabs>
  );
}
