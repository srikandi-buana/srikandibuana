import type { ComponentProps } from "react";
import { StyleSheet, View, type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "@/theme";

const glyphs = {
  home: "home-outline",
  homeFilled: "home",
  homeOutline: "home-outline",
  community: "people-outline",
  communityFilled: "people",
  activity: "pulse-outline",
  activityFilled: "pulse",
  explore: "compass-outline",
  exploreFilled: "compass",
  more: "ellipsis-horizontal-circle-outline",
  moreFilled: "ellipsis-horizontal-circle",
  bell: "notifications-outline",
  message: "chatbubble-ellipses-outline",
  forum: "chatbubbles-outline",
  agenda: "calendar-outline",
  directory: "book-outline",
  workspace: "briefcase-outline",
  profile: "person-outline",
  settings: "settings-outline",
  help: "help-circle-outline",
  arrowRight: "chevron-forward",
  arrowLeft: "chevron-back",
  chevron: "chevron-forward",
  search: "search-outline",
  refresh: "refresh-outline",
  mic: "mic-outline",
  micFilled: "mic",
  stop: "stop-circle-outline",
  check: "checkmark-circle",
  dot: "ellipse",
  plus: "add",
  close: "close",
  logout: "log-out-outline",
  shield: "shield-checkmark-outline",
  org: "business-outline",
  task: "checkbox-outline",
  clock: "time-outline",
  pin: "location-outline",
  doc: "document-text-outline",
  send: "send",
  info: "information-circle-outline"
} as const;

export type IconName = keyof typeof glyphs;

type IoniconName = ComponentProps<typeof Ionicons>["name"];

export function AppIcon({
  name,
  size = 20,
  color = theme.color.forest,
  style
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const iconName = (glyphs[name] ?? "ellipse-outline") as IoniconName;
  const resolvedColor: string = typeof color === "string" ? color : String(color ?? theme.color.forest);
  return (
    <View
      style={[styles.wrap, { width: size + 6, height: size + 6 }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name={iconName} size={size} color={resolvedColor} />
    </View>
  );
}

export function IconBadge({
  name,
  size = 20,
  color = theme.color.forest,
  background = theme.color.primarySoft,
  badgeSize = 42
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  background?: string;
  badgeSize?: number;
}) {
  const useGradient = background === theme.color.primarySoft;
  const inner = <AppIcon name={name} size={size} color={color} />;
  const baseStyle = {
    width: badgeSize,
    height: badgeSize,
    borderRadius: badgeSize * 0.32
  } as const;

  if (useGradient) {
    return (
      <LinearGradient
        colors={["#EDF7F2", "#DCEFE7"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.badge, baseStyle]}
      >
        {inner}
      </LinearGradient>
    );
  }

  return (
    <View style={[styles.badge, baseStyle, { backgroundColor: background }]}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  badge: { alignItems: "center", justifyContent: "center" }
});
