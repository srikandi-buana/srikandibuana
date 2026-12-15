import { Image, StyleSheet, Text, View } from "react-native";

export type OnboardingArtworkKind = "welcome" | "community" | "workspace";

const artwork = {
  welcome: require("../assets/onboarding-welcome-art.png"),
  community: require("../assets/onboarding-community-art.png"),
  workspace: require("../assets/onboarding-workspace-art.png")
} as const;

const captions: Record<OnboardingArtworkKind, string> = {
  welcome: "TUMBUH · BERDAYA · BERSAMA",
  community: "KOMUNITAS & JARINGAN",
  workspace: "EVALUASI & CAPAIAN"
};

const descriptions: Record<OnboardingArtworkKind, string> = {
  welcome: "Ilustrasi lambang Srikandi Buana yang dikelilingi daun dan aksen emas",
  community: "Ilustrasi anggota perempuan yang saling terhubung dan berkolaborasi",
  workspace: "Ilustrasi evaluasi, grafik, daftar kerja, dan capaian mutu"
};

export function OnboardingIllustration({ kind }: { kind: OnboardingArtworkKind }) {
  return (
    <View style={styles.stage} accessibilityRole="image" accessibilityLabel={descriptions[kind]}>
      <Image source={artwork[kind]} style={styles.art} resizeMode="contain" />
      {kind === "welcome" ? (
        <Image source={require("../assets/brand-mark.png")} style={styles.brandMark} resizeMode="contain" accessibilityLabel="Lambang Srikandi Buana" />
      ) : null}
      <Text style={styles.caption}>{captions[kind]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { width: "100%", maxWidth: 340, height: 238, alignSelf: "center", position: "relative", justifyContent: "center", alignItems: "center", backgroundColor: "#FFFFFF" },
  art: { width: "100%", height: 214 },
  brandMark: { position: "absolute", width: 76, height: 94, top: 48, alignSelf: "center" },
  caption: { position: "absolute", bottom: 1, alignSelf: "center", color: "#8A6A22", fontSize: 9, fontWeight: "800", letterSpacing: 1.1 }
});
