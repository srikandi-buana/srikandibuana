import { StyleSheet, Text, View, type ColorValue, type StyleProp, type ViewStyle } from "react-native";
import { theme } from "@/theme";

const glyphs = {
  home: "⌂",
  homeOutline: "⌂",
  community: "◉",
  activity: "▣",
  explore: "⌕",
  more: "⋯",
  bell: "◔",
  message: "✉",
  forum: "▤",
  agenda: "▦",
  directory: "◌",
  workspace: "▥",
  profile: "◐",
  settings: "⚙",
  help: "?",
  arrowRight: "›",
  arrowLeft: "‹",
  chevron: "›",
  search: "⌕",
  check: "✓",
  dot: "•",
  plus: "+",
  close: "×",
  logout: "↪",
  shield: "◈",
  org: "▣",
  task: "☑",
  clock: "◷",
  pin: "◍",
  doc: "▤",
  send: "➤",
  info: "i"
} as const;

export type IconName = keyof typeof glyphs;

export function AppIcon({
  name,
  size = 18,
  color = theme.color.forest,
  style
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.wrap, { width: size + 8, height: size + 8 }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={{ fontSize: size, lineHeight: size + 2, color, fontWeight: "700" }}>{glyphs[name]}</Text>
    </View>
  );
}

export function IconBadge({
  name,
  size = 18,
  color = theme.color.forest,
  background = theme.color.primarySoft,
  badgeSize = 40
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  background?: ColorValue;
  badgeSize?: number;
}) {
  return (
    <View style={[styles.badge, { width: badgeSize, height: badgeSize, borderRadius: badgeSize * 0.34, backgroundColor: background }]}>
      <AppIcon name={name} size={size} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  badge: { alignItems: "center", justifyContent: "center" }
});
