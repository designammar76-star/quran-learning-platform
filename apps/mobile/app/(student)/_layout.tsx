import { Tabs } from 'expo-router';
import { Text, type TextStyle } from 'react-native';

const COLORS = {
  emerald: '#087C68',
  muted: '#75847E',
  border: '#E2ECE7',
  white: '#FFFFFF',
};

function TabGlyph({ symbol, color }: { symbol: string; color: NonNullable<TextStyle['color']> }) {
  return <Text style={{ color, fontSize: 21, fontWeight: '800' }}>{symbol}</Text>;
}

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
      <Tabs.Screen
        name="index"
        options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية', tabBarIcon: ({ color }) => <TabGlyph symbol="⌂" color={color} /> }}
      />
      <Tabs.Screen
        name="quran"
        options={{ title: 'القرآن', tabBarLabel: 'القرآن', tabBarIcon: ({ color }) => <TabGlyph symbol="▤" color={color} /> }}
      />
      <Tabs.Screen
        name="journey"
        options={{ title: 'رحلتي', tabBarLabel: 'رحلتي', tabBarIcon: ({ color }) => <TabGlyph symbol="◇" color={color} /> }}
      />
      <Tabs.Screen
        name="communication"
        options={{ title: 'التواصل', tabBarLabel: 'التواصل', tabBarIcon: ({ color }) => <TabGlyph symbol="•••" color={color} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'حسابي', tabBarLabel: 'حسابي', tabBarIcon: ({ color }) => <TabGlyph symbol="♙" color={color} /> }}
      />
      <Tabs.Screen name="classrooms" options={{ href: null }} />
    </Tabs>
  );
}
