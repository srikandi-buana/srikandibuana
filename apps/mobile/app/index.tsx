import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { theme } from "@/theme";

export default function IndexScreen() {
  const [destination, setDestination] = useState<"/login" | "/(tabs)" | null>(null);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync("sb_mobile_session")
      .then((token) => {
        if (active) setDestination(token ? "/(tabs)" : "/login");
      })
      .catch(() => {
        if (active) setDestination("/login");
      });
    return () => { active = false; };
  }, []);

  if (destination) return <Redirect href={destination} />;
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.color.forest} />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: theme.color.canvas, alignItems: "center", justifyContent: "center" }
});
