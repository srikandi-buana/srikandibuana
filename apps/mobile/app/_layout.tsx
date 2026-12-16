import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/auth-context";
import { useNotificationResponseHandler } from "@/push";
import { theme } from "@/theme";

function NotificationBridge() {
  useNotificationResponseHandler();
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NotificationBridge />
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: "slide_from_right",
            contentStyle: { backgroundColor: theme.color.canvas }
          }}
        >
          <Stack.Screen name="index" options={{ animation: "fade" }} />
          <Stack.Screen name="onboarding" options={{ animation: "fade" }} />
          <Stack.Screen name="login" options={{ animation: "fade" }} />
          <Stack.Screen name="register" />
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          <Stack.Screen name="messages" />
          <Stack.Screen name="messages/[id]" />
          <Stack.Screen name="directory" />
          <Stack.Screen name="products" />
          <Stack.Screen name="forum" />
          <Stack.Screen name="agenda" />
          <Stack.Screen name="workspace" />
          <Stack.Screen name="secretariat" />
          <Stack.Screen name="secretariat-letters" />
          <Stack.Screen name="secretariat-letter-draft" />
          <Stack.Screen name="secretariat-document-finalization" />
          <Stack.Screen name="secretariat-meetings" />
          <Stack.Screen name="secretariat-meeting-detail" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="contributions" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="settings-security" />
          <Stack.Screen name="help" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="search" />
          <Stack.Screen name="tasks" />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
