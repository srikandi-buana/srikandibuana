import type { PropsWithChildren, ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";
import { AppIcon, IconBadge, type IconName } from "@/icons";

export function Screen({
  children,
  scroll = true,
  padded = true,
  style,
  contentStyle,
  refreshing = false,
  onRefresh
}: PropsWithChildren<{
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
}>) {
  const content = (
    <View style={[padded && styles.padded, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={[styles.safe, style]} edges={["top"]}>
      <LinearGradient
        colors={["#F8FCFA", "#EEF6F2", "#F7F5EF"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.3, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            automaticallyAdjustKeyboardInsets
            refreshControl={
              onRefresh ? (
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.color.forest} />
              ) : undefined
            }
          >
            {content}
          </ScrollView>
        ) : (
          <View style={styles.flex}>{content}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
  compact = false,
  onBack
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  compact?: boolean;
  onBack?: () => void;
}) {
  return (
    <View style={[styles.header, compact && styles.headerCompact]}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          onPress={onBack}
          hitSlop={8}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <AppIcon name="arrowLeft" color={theme.color.forest} size={22} />
        </Pressable>
      ) : null}
      <View style={styles.headerCopy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {action ? <View style={styles.headerAction}>{action}</View> : null}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
  tone = "default"
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; tone?: "default" | "forest" | "soft" | "danger" }>) {
  if (tone === "forest") {
    return (
      <LinearGradient colors={["#0E7A5A", "#066247", "#044733"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.cardForest, style]}>
        {children}
      </LinearGradient>
    );
  }
  if (tone === "soft") {
    return (
      <LinearGradient colors={["#FBFDFC", "#F2F8F5"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.cardSoft, style]}>
        {children}
      </LinearGradient>
    );
  }
  if (tone === "danger") {
    return (
      <LinearGradient colors={["#FFF8F7", "#FBECEB"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, styles.cardDanger, style]}>
        {children}
      </LinearGradient>
    );
  }
  return (
    <LinearGradient colors={["#FFFFFF", "#F9FBFA"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.card, style]}>
      {children}
    </LinearGradient>
  );
}

export function RowLink({
  icon,
  title,
  body,
  onPress,
  right,
  accessibilityLabel
}: {
  icon: IconName;
  title: string;
  body?: string;
  onPress: () => void;
  right?: ReactNode;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.rowLink, pressed && styles.pressed]}
    >
      <IconBadge name={icon} />
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        {body ? <Text style={styles.rowBody}>{body}</Text> : null}
      </View>
      {right ?? <AppIcon name="chevron" color={theme.color.muted} />}
    </Pressable>
  );
}

export function StatCard({
  label,
  value,
  tone = "default"
}: {
  label: string;
  value: string | number;
  tone?: "default" | "forest";
}) {
  if (tone === "forest") {
    return (
      <LinearGradient colors={["#0E7A5A", "#055C43", "#044733"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, styles.statForest]}>
        <Text style={[styles.statValue, styles.statValueForest]}>{value}</Text>
        <Text style={[styles.statLabel, styles.statLabelForest]}>{label}</Text>
      </LinearGradient>
    );
  }
  return (
    <LinearGradient colors={["#FFFFFF", "#F7FAF9"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </LinearGradient>
  );
}

export function BadgePill({
  label,
  tone = "neutral"
}: {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
}) {
  return (
    <View
      style={[
        styles.badgePill,
        tone === "success" && styles.badgeSuccess,
        tone === "warning" && styles.badgeWarning,
        tone === "danger" && styles.badgeDanger,
        tone === "info" && styles.badgeInfo
      ]}
    >
      <Text
        style={[
          styles.badgePillText,
          tone === "success" && styles.badgeTextSuccess,
          tone === "warning" && styles.badgeTextWarning,
          tone === "danger" && styles.badgeTextDanger,
          tone === "info" && styles.badgeTextInfo
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function Avatar({
  label,
  size = 44
}: {
  label: string;
  size?: number;
}) {
  const initial = (label.trim().slice(0, 1) || "S").toUpperCase();
  return (
    <LinearGradient colors={["#0E7A5A", "#055C43"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.avatar, { width: size, height: size, borderRadius: size * 0.36 }]}>
      <Text style={[styles.avatarText, { fontSize: Math.max(14, size * 0.38) }]}>{initial}</Text>
    </LinearGradient>
  );
}

export function EmptyState({
  icon = "info",
  title,
  body,
  actionLabel,
  onAction
}: {
  icon?: IconName;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.empty}>
      <IconBadge name={icon} background={theme.color.surfaceSoft} color={theme.color.forest} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      {actionLabel && onAction ? <SecondaryButton label={actionLabel} onPress={onAction} /> : null}
    </Card>
  );
}

export function LoadingState({ label = "Memuat data..." }: { label?: string }) {
  return (
    <Card style={styles.loading}>
      <ActivityIndicator color={theme.color.forest} />
      <Text style={styles.loadingText}>{label}</Text>
    </Card>
  );
}

export function ErrorNotice({
  message,
  onRetry,
  retryLabel = "Coba lagi"
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorTitle}>Belum dapat dimuat</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retryButton}>
          <Text style={styles.retryText}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  tone = "primary"
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "primary" | "danger";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.primaryButtonWrap,
        (disabled || loading) && styles.buttonDisabled,
        pressed && styles.pressed
      ]}
    >
      <LinearGradient
        colors={tone === "danger" ? [...theme.gradient.danger] : [...theme.gradient.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.primaryButton}
      >
        {loading ? <ActivityIndicator color={theme.color.white} /> : <Text style={styles.primaryButtonText}>{label}</Text>}
      </LinearGradient>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.secondaryButtonWrap, disabled && styles.buttonDisabled, pressed && styles.pressed]}
    >
      <LinearGradient
        colors={[...theme.gradient.primarySoft]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryButtonText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

export function InfoBanner({
  title,
  body,
  tone = "info"
}: {
  title: string;
  body: string;
  tone?: "info" | "warning" | "neutral";
}) {
  return (
    <View style={[styles.banner, tone === "warning" && styles.bannerWarning, tone === "neutral" && styles.bannerNeutral]}>
      <Text style={styles.bannerTitle}>{title}</Text>
      <Text style={styles.bannerBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.canvas },
  flex: { flex: 1 },
  scrollContent: { paddingBottom: 28 },
  padded: { paddingHorizontal: 20, paddingTop: 14 },
  header: { marginBottom: 18, flexDirection: "row", alignItems: "flex-start" },
  backButton: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 8, marginLeft: -6, marginTop: 2 },
  headerCompact: { marginBottom: 12 },
  headerCopy: { flex: 1, paddingRight: 12 },
  headerAction: { paddingTop: 4 },
  eyebrow: { color: theme.color.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1.6, marginBottom: 6 },
  title: { color: theme.color.ink, fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.6 },
  titleCompact: { fontSize: 24, lineHeight: 30 },
  subtitle: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, marginTop: 8 },
  sectionHeader: { marginTop: 24, marginBottom: 12, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  sectionCopy: { flex: 1 },
  sectionTitle: { color: theme.color.ink, fontSize: 17, fontWeight: "800" },
  sectionSubtitle: { color: theme.color.muted, fontSize: 11, marginTop: 4, lineHeight: 16 },
  sectionAction: { color: theme.color.primary, fontSize: 12, fontWeight: "800" },
  card: {
    backgroundColor: theme.color.surface,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.color.border,
    padding: 16
  },
  cardForest: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  cardSoft: { backgroundColor: theme.color.surfaceSoft },
  cardDanger: { backgroundColor: theme.color.dangerBg, borderColor: "#E9C9C5" },
  rowLink: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10
  },
  rowCopy: { flex: 1, marginLeft: 12, marginRight: 8 },
  rowTitle: { color: theme.color.ink, fontSize: 13, fontWeight: "800" },
  rowBody: { color: theme.color.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  stat: {
    flex: 1,
    backgroundColor: theme.color.surface,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius.md,
    padding: 14,
    minHeight: 78
  },
  statForest: { backgroundColor: theme.color.forestDeep, borderColor: theme.color.forestDeep },
  statValue: { color: theme.color.forest, fontSize: 22, fontWeight: "900" },
  statValueForest: { color: theme.color.white },
  statLabel: { color: theme.color.muted, fontSize: 10, marginTop: 4, lineHeight: 14 },
  statLabelForest: { color: "#D8E9E2" },
  badgePill: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: theme.radius.pill, backgroundColor: theme.color.surfaceSoft },
  badgePillText: { fontSize: 10, fontWeight: "800", color: theme.color.inkSoft },
  badgeSuccess: { backgroundColor: theme.color.primarySoft },
  badgeWarning: { backgroundColor: theme.color.goldSoft },
  badgeDanger: { backgroundColor: theme.color.dangerBg },
  badgeInfo: { backgroundColor: theme.color.infoBg },
  badgeTextSuccess: { color: theme.color.forest },
  badgeTextWarning: { color: "#7A5600" },
  badgeTextDanger: { color: theme.color.danger },
  badgeTextInfo: { color: theme.color.info },
  avatar: { backgroundColor: theme.color.forestDeep, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: theme.color.gold },
  avatarText: { color: theme.color.white, fontWeight: "900" },
  empty: { alignItems: "center", paddingVertical: 24, paddingHorizontal: 18 },
  emptyTitle: { color: theme.color.ink, fontSize: 14, fontWeight: "800", marginTop: 12, textAlign: "center" },
  emptyBody: { color: theme.color.muted, fontSize: 11, lineHeight: 17, marginTop: 6, textAlign: "center", marginBottom: 4 },
  loading: { alignItems: "center", justifyContent: "center", paddingVertical: 26, gap: 10 },
  loadingText: { color: theme.color.muted, fontSize: 11 },
  errorBox: { backgroundColor: theme.color.goldSoft, borderRadius: theme.radius.md, padding: 14, marginTop: 14, borderWidth: 1, borderColor: "#F0E2B8" },
  errorTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  errorText: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 5 },
  retryButton: { alignSelf: "flex-start", marginTop: 10, backgroundColor: theme.color.forestDeep, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  retryText: { color: theme.color.white, fontSize: 11, fontWeight: "800" },
  primaryButtonWrap: { borderRadius: 16, overflow: "hidden", shadowColor: "#066145", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  primaryButton: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  primaryDanger: { backgroundColor: theme.color.danger },
  primaryButtonText: { color: theme.color.white, fontSize: 14, fontWeight: "800", letterSpacing: 0.2 },
  secondaryButtonWrap: { borderRadius: 14, overflow: "hidden", marginTop: 10, borderWidth: 1, borderColor: "#CFE2D9" },
  secondaryButton: { minHeight: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  secondaryButtonText: { color: theme.color.forest, fontSize: 12, fontWeight: "800" },
  buttonDisabled: { opacity: 0.55 },
  pressed: { opacity: 0.88 },
  banner: { backgroundColor: theme.color.infoBg, borderRadius: theme.radius.md, padding: 14, borderWidth: 1, borderColor: "#D7E8F4" },
  bannerWarning: { backgroundColor: theme.color.goldSoft, borderColor: "#F0E2B8" },
  bannerNeutral: { backgroundColor: theme.color.surface, borderColor: theme.color.border },
  bannerTitle: { color: theme.color.ink, fontSize: 12, fontWeight: "800" },
  bannerBody: { color: theme.color.inkSoft, fontSize: 11, lineHeight: 17, marginTop: 5 }
});
