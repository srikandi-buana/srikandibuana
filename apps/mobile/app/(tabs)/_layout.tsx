import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { theme } from "@/theme";

function TabGlyph({ glyph, color }: { glyph: string; color: ColorValue }) {
  return <Text style={{ color, fontSize: 20, fontWeight: "700" }}>{glyph}</Text>;
}

export default function MainTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.forest,
        tabBarInactiveTintColor: theme.color.muted,
        tabBarStyle: {
          height: 72,
          paddingTop: 8,
          paddingBottom: 9,
          backgroundColor: theme.color.surface,
          borderTopColor: theme.color.border,
          borderTopWidth: 1,
          elevation: 12
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700" }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Beranda", tabBarIcon: ({ color }) => <TabGlyph glyph="⌂" color={color} /> }}
      />
      <Tabs.Screen
        name="community"
        options={{ title: "Komunitas", tabBarIcon: ({ color }) => <TabGlyph glyph="◉" color={color} /> }}
      />
      <Tabs.Screen
        name="activity"
        options={{ title: "Aktivitas", tabBarIcon: ({ color }) => <TabGlyph glyph="▤" color={color} /> }}
      />
      <Tabs.Screen
        name="explore"
        options={{ title: "Jelajahi", tabBarIcon: ({ color }) => <TabGlyph glyph="⌕" color={color} /> }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: "Lainnya", tabBarIcon: ({ color }) => <TabGlyph glyph="•••" color={color} /> }}
      />
    </Tabs>
  );
}
