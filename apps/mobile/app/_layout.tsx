import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/auth-context";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="register" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="messages" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="messages/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="directory" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="products" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="forum" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="agenda" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="workspace" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="profile" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="settings" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="help" options={{ animation: "slide_from_right" }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
