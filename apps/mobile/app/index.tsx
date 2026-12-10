import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { Image, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";

const ONBOARD_KEY = "sb_mobile_onboarded_v1";

export default function IndexScreen() {
  const { status } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const value = await SecureStore.getItemAsync(ONBOARD_KEY);
        if (active) setOnboarded(value === "1");
      } catch {
        if (active) setOnboarded(true);
      }
    })();
    return () => { active = false; };
  }, []);

  if (status === "loading" || onboarded === null) {
    return (
      <View style={styles.splash}>
        <StatusBar style="light" />
        <View style={styles.glow} />
        <Image
          source={require("../assets/brand-mark.png")}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Logo Srikandi Buana"
        />
        <Text style={styles.name}>Srikandi Buana</Text>
        <Text style={styles.tagline}>EKOSISTEM ORGANISASI</Text>
        <View style={styles.footer}>
          <View style={styles.rule} />
          <Text style={styles.footerText}>Memuat ruang kerja Anda...</Text>
        </View>
      </View>
    );
  }

  if (!onboarded) return <Redirect href="/onboarding" />;
  if (status === "signed-out") return <Redirect href="/login" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: theme.color.forestDeep,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32
  },
  glow: {
    position: "absolute",
    top: "18%",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "#0A6A4D",
    opacity: 0.45
  },
  logo: {
    width: 96,
    height: 96,
    marginBottom: 18
  },
  name: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5
  },
  tagline: {
    color: "#E8C46B",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 2.2,
    marginTop: 10
  },
  footer: {
    position: "absolute",
    bottom: 64,
    alignItems: "center"
  },
  rule: {
    width: 36,
    height: 3,
    borderRadius: 3,
    backgroundColor: theme.color.gold,
    marginBottom: 14
  },
  footerText: {
    color: "#D4E6DE",
    fontSize: 12,
    fontWeight: "600"
  }
});
