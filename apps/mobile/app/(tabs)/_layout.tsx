import { Tabs, router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { BackHandler, Platform, ToastAndroid } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "@/theme";
import { AppIcon } from "@/icons";

export default function MainTabs() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const lastBackRef = useRef(0);
  const bottom = Math.max(insets.bottom, 8);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const onBack = () => {
      // If there's navigation history, let the default back behavior happen.
      if (router.canGoBack()) return false;

      const onHomeTab =
        !pathname ||
        pathname === "/" ||
        pathname === "/index" ||
        pathname === "/(tabs)" ||
        pathname === "/(tabs)/" ||
        pathname.endsWith("/(tabs)") ||
        pathname.endsWith("/(tabs)/index");

      if (!onHomeTab) {
        router.replace("/(tabs)");
        return true;
      }

      const now = Date.now();
      if (now - lastBackRef.current < 1500) {
        BackHandler.exitApp();
        return true;
      }
      lastBackRef.current = now;
      ToastAndroid.show("Tekan sekali lagi untuk keluar", ToastAndroid.SHORT);
      return true;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => sub.remove();
  }, [pathname]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.color.forest,
        tabBarInactiveTintColor: "#8A9992",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 60 + bottom,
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
          tabBarIcon: ({ color, focused }) => <AppIcon name={focused ? "homeFilled" : "home"} color={color} size={22} />
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "Komunitas",
          tabBarIcon: ({ color, focused }) => <AppIcon name={focused ? "communityFilled" : "community"} color={color} size={22} />
        }}
      />
      <Tabs.Screen
        name="activity"
        options={{
          title: "Aktivitas",
          tabBarIcon: ({ color, focused }) => <AppIcon name={focused ? "activityFilled" : "activity"} color={color} size={22} />
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Jelajahi",
          tabBarIcon: ({ color, focused }) => <AppIcon name={focused ? "exploreFilled" : "explore"} color={color} size={22} />
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "Lainnya",
          tabBarIcon: ({ color, focused }) => <AppIcon name={focused ? "moreFilled" : "more"} color={color} size={22} />
        }}
      />
    </Tabs>
  );
}
