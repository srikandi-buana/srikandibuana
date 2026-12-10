import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";

export default function MainTabs() {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.forest,
        tabBarInactiveTintColor: "#7C8A84",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 58 + bottom,
          paddingTop: 8,
          paddingBottom: bottom,
          backgroundColor: theme.color.surface,
          borderTopColor: theme.color.border,
          borderTopWidth: 1,
          elevation: 10,
          shadowColor: "#10231C",
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: -2 }
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "700",
          marginTop: 2,
          letterSpacing: 0.1
        },
        tabBarItemStyle: {
          paddingVertical: 2
        }
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Beranda",
          tabBarIcon: ({ color, focused }) => <AppIcon name="home" color={color} size={focused ? 22 : 20} />
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "Komunitas",
          tabBarIcon: ({ color, focused }) => <AppIcon name="community" color={color} size={focused ? 22 : 20} />
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: "Aktivitas",
          tabBarIcon: ({ color, focused }) => <AppIcon name="activity" color={color} size={focused ? 22 : 20} />
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Jelajahi",
          tabBarIcon: ({ color, focused }) => <AppIcon name="explore" color={color} size={focused ? 22 : 20} />
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "Lainnya",
          tabBarIcon: ({ color, focused }) => <AppIcon name="more" color={color} size={focused ? 22 : 20} />
        }}
      />
    </Tabs>
  );
}
