import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { AppIcon } from "@/icons";
import { theme } from "@/theme";

export type OnboardingArtworkKind = "welcome" | "community" | "workspace";

export function OnboardingIllustration({ kind }: { kind: OnboardingArtworkKind }) {
  if (kind === "community") return <CommunityIllustration />;
  if (kind === "workspace") return <WorkspaceIllustration />;
  return <WelcomeIllustration />;
}

function WelcomeIllustration() {
  return (
    <View style={[styles.stage, styles.welcomeStage]} accessibilityRole="image" accessibilityLabel="Lambang Srikandi Buana dengan aksen cahaya keemasan">
      <View style={styles.welcomeGlow} />
      <View style={styles.welcomeArc} />
      <Image source={require("../assets/brand-mark.png")} style={styles.welcomeMark} resizeMode="contain" />
      <View style={[styles.spark, styles.sparkOne]} />
      <View style={[styles.spark, styles.sparkTwo]} />
      <View style={[styles.spark, styles.sparkThree]} />
      <View style={styles.welcomeCaption}>
        <View style={styles.captionLine} />
        <Text style={styles.captionText}>TUMBUH · BERDAYA · BERSAMA</Text>
        <View style={styles.captionLine} />
      </View>
    </View>
  );
}

function CommunityIllustration() {
  return (
    <View style={[styles.stage, styles.communityStage]} accessibilityRole="image" accessibilityLabel="Ilustrasi anggota yang saling terhubung dalam komunitas">
      <LinearGradient colors={["#E8F5EF", "#F5FBF8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.communityPanel}>
        <View style={styles.communityPanelTop}>
          <View style={styles.communityPanelIcon}>
            <AppIcon name="community" size={21} color={theme.color.forest} />
          </View>
          <View style={styles.panelHeadingLines}>
            <View style={styles.headingLineLong} />
            <View style={styles.headingLineShort} />
          </View>
          <View style={styles.onlineDot} />
        </View>
        <View style={styles.memberRow}>
          <View style={[styles.memberAvatar, styles.memberAvatarGold]}><AppIcon name="profile" size={19} color="#916600" /></View>
          <View style={[styles.memberAvatar, styles.memberAvatarGreen]}><AppIcon name="profile" size={19} color="#087451" /></View>
          <View style={[styles.memberAvatar, styles.memberAvatarRose]}><AppIcon name="profile" size={19} color="#A85548" /></View>
          <View style={styles.memberCount}><Text style={styles.memberCountText}>+12</Text></View>
          <View style={styles.memberLines}>
            <View style={styles.memberLineLong} />
            <View style={styles.memberLineShort} />
          </View>
        </View>
        <View style={styles.topicRow}>
          <View style={styles.topicIcon}><AppIcon name="forum" size={15} color={theme.color.primary} /></View>
          <View style={styles.topicLines}>
            <View style={styles.topicLineLong} />
            <View style={styles.topicLineShort} />
          </View>
          <AppIcon name="arrowRight" size={15} color={theme.color.muted} />
        </View>
      </LinearGradient>
      <View style={[styles.chatBubble, styles.chatBubbleTop]}>
        <View style={styles.chatBubbleDot} />
        <View style={styles.chatBubbleLine} />
        <View style={styles.chatBubbleLineShort} />
      </View>
      <View style={[styles.chatBubble, styles.chatBubbleBottom]}>
        <AppIcon name="message" size={17} color="#9A6A00" />
        <View style={styles.chatBubbleLineGold} />
      </View>
      <View style={styles.communityAccentOne} />
      <View style={styles.communityAccentTwo} />
    </View>
  );
}

function WorkspaceIllustration() {
  return (
    <View style={[styles.stage, styles.workspaceStage]} accessibilityRole="image" accessibilityLabel="Ilustrasi evaluasi dan rencana kerja dengan indikator hasil">
      <View style={styles.workspaceCard}>
        <View style={styles.workspaceHeader}>
          <LinearGradient colors={["#0B8C66", "#066145"]} style={styles.workspaceHeaderIcon}>
            <AppIcon name="doc" size={17} color="#FFFFFF" />
          </LinearGradient>
          <View style={styles.workspaceHeaderCopy}>
            <Text style={styles.workspaceEyebrow}>PENILAIAN PROGRAM</Text>
            <View style={styles.workspaceTitleLine} />
          </View>
          <View style={styles.workspaceStatus}><AppIcon name="check" size={13} color="#087451" /></View>
        </View>
        <View style={styles.assessmentBody}>
          <View style={styles.assessmentSteps}>
            <AssessmentStep label="Rencana" complete />
            <AssessmentStep label="Evaluasi" complete />
            <AssessmentStep label="Hasil" />
          </View>
          <View style={styles.assessmentChart}>
            <View style={styles.chartGridLine} />
            <View style={styles.chartGridLine} />
            <View style={styles.chartBars}>
              <View style={[styles.chartBar, styles.chartBarOne]} />
              <View style={[styles.chartBar, styles.chartBarTwo]} />
              <View style={[styles.chartBar, styles.chartBarThree]} />
              <View style={[styles.chartBar, styles.chartBarFour]} />
              <View style={[styles.chartBar, styles.chartBarFive]} />
            </View>
            <View style={styles.chartGoal}><AppIcon name="check" size={10} color="#FFFFFF" /></View>
          </View>
        </View>
        <View style={styles.qualityFooter}>
          <View style={styles.qualityFooterIcon}><AppIcon name="shield" size={14} color="#087451" /></View>
          <Text style={styles.qualityFooterText}>Mutu & capaian terpantau</Text>
          <Text style={styles.qualityPercent}>88%</Text>
        </View>
      </View>
      <View style={styles.workspaceFloatCard}>
        <View style={styles.workspaceFloatCheck}><AppIcon name="check" size={15} color="#087451" /></View>
        <View style={styles.workspaceFloatLines}>
          <View style={styles.floatLineLong} />
          <View style={styles.floatLineShort} />
        </View>
      </View>
      <View style={styles.workspaceGoldSpark} />
      <View style={styles.workspaceGreenSpark} />
    </View>
  );
}

function AssessmentStep({ label, complete }: { label: string; complete?: boolean }) {
  return (
    <View style={styles.assessmentStep}>
      <View style={[styles.stepDot, complete && styles.stepDotComplete]}>
        {complete ? <AppIcon name="check" size={9} color="#FFFFFF" /> : null}
      </View>
      <Text style={styles.stepLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { width: "100%", maxWidth: 340, height: 238, alignSelf: "center", position: "relative", justifyContent: "center", alignItems: "center" },
  welcomeStage: { marginTop: 2 },
  welcomeGlow: { position: "absolute", width: 196, height: 164, borderRadius: 82, backgroundColor: "#FFF7E5", opacity: 0.9, transform: [{ rotate: "-14deg" }] },
  welcomeArc: { position: "absolute", width: 230, height: 178, borderTopWidth: 1, borderColor: "#EBCB75", opacity: 0.7, transform: [{ rotate: "-18deg" }], top: 22 },
  welcomeMark: { width: 130, height: 174, zIndex: 1 },
  spark: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: "#E7B23B" },
  sparkOne: { top: 40, right: "24%" },
  sparkTwo: { top: 98, left: "22%", width: 4, height: 4, opacity: 0.7 },
  sparkThree: { bottom: 48, right: "29%", width: 4, height: 4, opacity: 0.65 },
  welcomeCaption: { position: "absolute", bottom: 4, flexDirection: "row", alignItems: "center", gap: 9 },
  captionLine: { width: 24, height: 1, backgroundColor: "#D5B363", opacity: 0.8 },
  captionText: { color: "#8A6A22", fontSize: 9, fontWeight: "800", letterSpacing: 1.15 },
  communityStage: { alignItems: "center" },
  communityPanel: { width: 248, height: 176, borderRadius: 24, borderWidth: 1, borderColor: "#D8E9E1", padding: 17, justifyContent: "space-between", transform: [{ rotate: "-2deg" }], shadowColor: "#164C39", shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  communityPanelTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  communityPanelIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  panelHeadingLines: { gap: 6, flex: 1 },
  headingLineLong: { width: 108, height: 7, borderRadius: 4, backgroundColor: "#527469" },
  headingLineShort: { width: 72, height: 5, borderRadius: 3, backgroundColor: "#B5C9C0" },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#35A778" },
  memberRow: { flexDirection: "row", alignItems: "center", marginLeft: 3 },
  memberAvatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#F5FBF8", marginLeft: -3 },
  memberAvatarGold: { backgroundColor: "#FBE9B8" },
  memberAvatarGreen: { backgroundColor: "#CCE8DB" },
  memberAvatarRose: { backgroundColor: "#F4D8D2" },
  memberCount: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginLeft: -3, borderWidth: 1, borderColor: "#E3ECE7" },
  memberCountText: { color: theme.color.forest, fontSize: 9, fontWeight: "800" },
  memberLines: { marginLeft: 11, gap: 5 },
  memberLineLong: { width: 59, height: 5, borderRadius: 3, backgroundColor: "#B7C9C1" },
  memberLineShort: { width: 39, height: 4, borderRadius: 3, backgroundColor: "#D3E1DA" },
  topicRow: { height: 39, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.8)", flexDirection: "row", alignItems: "center", paddingHorizontal: 10, gap: 9 },
  topicIcon: { width: 26, height: 26, borderRadius: 8, backgroundColor: "#E8F5EF", alignItems: "center", justifyContent: "center" },
  topicLines: { flex: 1, gap: 4 },
  topicLineLong: { width: 90, height: 5, borderRadius: 3, backgroundColor: "#729388" },
  topicLineShort: { width: 58, height: 4, borderRadius: 3, backgroundColor: "#C7D8D0" },
  chatBubble: { position: "absolute", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E4ECE7", borderRadius: 15, flexDirection: "row", alignItems: "center", gap: 8, shadowColor: "#164C39", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  chatBubbleTop: { right: 4, top: 22, width: 94, height: 42, paddingHorizontal: 11, flexWrap: "wrap", justifyContent: "center" },
  chatBubbleBottom: { left: 3, bottom: 26, width: 104, height: 44, paddingHorizontal: 11 },
  chatBubbleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#E6B13B" },
  chatBubbleLine: { width: 49, height: 5, borderRadius: 3, backgroundColor: "#A9C4B8" },
  chatBubbleLineShort: { width: 35, height: 4, borderRadius: 3, backgroundColor: "#D2DFD9", marginLeft: 16, marginTop: -7 },
  chatBubbleLineGold: { width: 50, height: 5, borderRadius: 3, backgroundColor: "#E5D5AF" },
  communityAccentOne: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: "#D9AF48", top: 44, left: 53 },
  communityAccentTwo: { position: "absolute", width: 5, height: 5, borderRadius: 3, backgroundColor: "#86B9A2", bottom: 37, right: 49 },
  workspaceStage: { alignItems: "center" },
  workspaceCard: { width: 258, minHeight: 178, borderRadius: 19, padding: 13, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2EAE6", shadowColor: "#193C31", shadowOpacity: 0.1, shadowRadius: 20, shadowOffset: { width: 0, height: 9 }, elevation: 4 },
  workspaceHeader: { flexDirection: "row", alignItems: "center", gap: 9 },
  workspaceHeaderIcon: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  workspaceHeaderCopy: { flex: 1, gap: 5 },
  workspaceEyebrow: { color: "#688077", fontSize: 8, fontWeight: "800", letterSpacing: 0.75 },
  workspaceTitleLine: { width: 108, height: 6, borderRadius: 4, backgroundColor: "#48685D" },
  workspaceStatus: { width: 23, height: 23, borderRadius: 8, backgroundColor: "#E7F4EE", alignItems: "center", justifyContent: "center" },
  assessmentBody: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 12 },
  assessmentSteps: { width: 83, gap: 8 },
  assessmentStep: { flexDirection: "row", alignItems: "center", gap: 5 },
  stepDot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: "#CAD7D1", alignItems: "center", justifyContent: "center" },
  stepDotComplete: { borderColor: "#13845F", backgroundColor: "#13845F" },
  stepLabel: { color: "#53675F", fontSize: 8, fontWeight: "700" },
  assessmentChart: { flex: 1, height: 80, justifyContent: "flex-end", paddingBottom: 1, position: "relative", overflow: "hidden" },
  chartGridLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "#ECF1EE" },
  chartBars: { flex: 1, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 6 },
  chartBar: { width: 12, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartBarOne: { height: 29, backgroundColor: "#A9D6C4" },
  chartBarTwo: { height: 41, backgroundColor: "#78BFA0" },
  chartBarThree: { height: 34, backgroundColor: "#E9C45D" },
  chartBarFour: { height: 57, backgroundColor: "#4DAD84" },
  chartBarFive: { height: 68, backgroundColor: "#13845F" },
  chartGoal: { position: "absolute", right: 2, top: 1, width: 19, height: 19, borderRadius: 10, backgroundColor: "#D8AD42", alignItems: "center", justifyContent: "center" },
  qualityFooter: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, borderTopColor: "#EDF1EF", marginTop: 11, paddingTop: 8 },
  qualityFooterIcon: { width: 22, height: 22, borderRadius: 7, backgroundColor: "#E8F5EF", alignItems: "center", justifyContent: "center" },
  qualityFooterText: { flex: 1, color: "#63766D", fontSize: 8, fontWeight: "700" },
  qualityPercent: { color: "#087451", fontSize: 12, fontWeight: "900" },
  workspaceFloatCard: { position: "absolute", right: 12, bottom: 15, minWidth: 106, height: 45, borderRadius: 13, backgroundColor: "#FFFEFB", borderWidth: 1, borderColor: "#EEE7D2", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 9, shadowColor: "#463613", shadowOpacity: 0.09, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  workspaceFloatCheck: { width: 25, height: 25, borderRadius: 8, backgroundColor: "#E5F2EB", alignItems: "center", justifyContent: "center" },
  workspaceFloatLines: { gap: 5 },
  floatLineLong: { width: 48, height: 5, borderRadius: 3, backgroundColor: "#849D92" },
  floatLineShort: { width: 30, height: 4, borderRadius: 3, backgroundColor: "#D3DDD8" },
  workspaceGoldSpark: { position: "absolute", top: 27, right: 41, width: 7, height: 7, borderRadius: 4, backgroundColor: "#E7B23B" },
  workspaceGreenSpark: { position: "absolute", bottom: 33, left: 38, width: 5, height: 5, borderRadius: 3, backgroundColor: "#82B69E" }
});
