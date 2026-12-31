import { useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/auth-context";
import { useNotificationResponseHandler } from "@/push";
import { autentikasiBiometrik, bacaKunciBiometrik } from "@/biometrik";
import { theme } from "@/theme";

function NotificationBridge() {
  useNotificationResponseHandler();
  return null;
}

/**
 * Kunci biometrik: menutupi seluruh aplikasi saat kunci diaktifkan — baik
 * pada awal maupun ketika aplikasi kembali dari latar belakang. Selama
 * terkunci, tidak ada konten yang terlihat.
 */
function BiometricGate() {
  const [terkunci, setTerkunci] = useState(false);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    let hidup = true;
    void bacaKunciBiometrik().then((aktif) => {
      if (hidup && aktif) setTerkunci(true);
    });
    const langganan = AppState.addEventListener("change", (status) => {
      if (status === "active") {
        void bacaKunciBiometrik().then((aktif) => {
          if (aktif) setTerkunci(true);
        });
      }
    });
    return () => {
      hidup = false;
      langganan.remove();
    };
  }, []);

  useEffect(() => {
    if (terkunci && !sibuk) {
      void (async () => {
        setSibuk(true);
        setPesan("");
        const hasil = await autentikasiBiometrik("Buka Srikandi Buana");
        if (hasil.ok) setTerkunci(false);
        else setPesan(hasil.pesan);
        setSibuk(false);
      })();
    }
  }, [terkunci, sibuk]);

  if (!terkunci) return null;
  return (
    <View style={styles.gate}>
      <Text style={styles.gateJudul}>Terkunci</Text>
      <Text style={styles.gateTeks}>
        Aplikasi dikunci dengan biometrik perangkat Anda. Verifikasi untuk melanjutkan.
      </Text>
      <Pressable
        accessibilityRole="button"
        style={styles.gateTombol}
        disabled={sibuk}
        onPress={() => {
          setTerkunci(true);
          setSibuk(false);
        }}
      >
        <Text style={styles.gateTombolTeks}>{sibuk ? "Memeriksa…" : "Coba lagi"}</Text>
      </Pressable>
      {pesan ? <Text style={styles.gatePesan}>{pesan}</Text> : null}
    </View>
  );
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
        <BiometricGate />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gate: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    elevation: 100,
    backgroundColor: theme.color.canvas,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    gap: 12,
  },
  gateJudul: { fontSize: 22, fontWeight: "800", color: theme.color.ink },
  gateTeks: { fontSize: 14, color: theme.color.inkSoft, textAlign: "center", lineHeight: 20 },
  gateTombol: {
    backgroundColor: theme.color.forest,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  gateTombolTeks: { color: theme.color.white, fontWeight: "700", fontSize: 15 },
  gatePesan: { fontSize: 13, color: theme.color.danger, textAlign: "center" },
});
