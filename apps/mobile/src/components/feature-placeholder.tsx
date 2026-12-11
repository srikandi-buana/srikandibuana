import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { theme } from "@/theme";

export function FeaturePlaceholder({ eyebrow, title, description, state }: {
  eyebrow: string; title: string; description: string; state: string;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>‹  Kembali</Text>
        </Pressable>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
        <View style={styles.stateCard}>
          <View style={styles.stateMark}><Text style={styles.stateGlyph}>◇</Text></View>
          <Text style={styles.stateTitle}>Layar sudah disiapkan</Text>
          <Text style={styles.stateBody}>{state}</Text>
          <Text style={styles.stateFoot}>Integrasi produksi belum diaktifkan.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 14, paddingBottom: 28 },
  back: { alignSelf: "flex-start", paddingVertical: 9, paddingRight: 14, marginBottom: 25 },
  backText: { color: theme.color.forest, fontSize: 13, fontWeight: "800" },
  eyebrow: { color: theme.color.primary, fontSize: 9, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: theme.color.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  description: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  stateCard: { alignItems: "center", backgroundColor: theme.color.surface, borderColor: theme.color.border, borderWidth: 1, borderRadius: 20, padding: 25, marginTop: 28 },
  stateMark: { width: 52, height: 52, borderRadius: 18, backgroundColor: theme.color.primarySoft, alignItems: "center", justifyContent: "center" },
  stateGlyph: { color: theme.color.forest, fontSize: 27, fontWeight: "700" },
  stateTitle: { color: theme.color.ink, fontSize: 15, fontWeight: "800", marginTop: 16 },
  stateBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 8 },
  stateFoot: { color: theme.color.primary, fontSize: 10, fontWeight: "800", marginTop: 15 }
});
