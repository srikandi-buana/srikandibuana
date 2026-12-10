import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAuth } from "@/auth-context";
import { theme } from "@/theme";

export default function IndexScreen() {
  const { status } = useAuth();

  if (status === "loading") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={theme.color.forest} />
      </View>
    );
  }

  if (status === "signed-out") return <Redirect href="/login" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: theme.color.canvas, alignItems: "center", justifyContent: "center" }
});
