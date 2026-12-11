export const palette = {
  forest900: "#044733",
  forest800: "#06583F",
  forest700: "#066145",
  forest600: "#087F5B",
  forest100: "#E1F0EB",
  forest50: "#F3F9F7",
  gold600: "#A57300",
  gold500: "#E5A000",
  gold200: "#F6DFA8",
  gold100: "#FAEED1",
  gold50: "#FDF8ED",
  ink: "#10231C",
  ink2: "#2C3E37",
  muted: "#52645C",
  muted2: "#718078",
  canvas: "#F7FAF9",
  surface: "#FFFFFF",
  surface2: "#EDF4F1",
  border: "#E1E8E5",
  borderStrong: "#CBD8D2",
  danger: "#B3261E",
  dangerBg: "#FDECEA",
  dangerBorder: "#E9C9C5",
  info: "#1D5F8A",
  infoBg: "#E8F3FA",
  white: "#FFFFFF",
  black: "#000000"
} as const;

export const theme = {
  color: {
    forest: palette.forest700,
    forestDeep: palette.forest900,
    primary: palette.forest600,
    primarySoft: palette.forest100,
    gold: palette.gold500,
    goldSoft: palette.gold100,
    canvas: palette.canvas,
    surface: palette.surface,
    surfaceSoft: palette.surface2,
    border: palette.border,
    borderStrong: palette.borderStrong,
    ink: palette.ink,
    inkSoft: palette.muted,
    muted: palette.muted2,
    danger: palette.danger,
    dangerBg: palette.dangerBg,
    success: palette.forest600,
    info: palette.info,
    infoBg: palette.infoBg,
    white: palette.white
  },
  gradient: {
    primary: ["#0B8C66", "#066145"] as const,
    primarySoft: ["#F5FBF8", "#E7F3EE"] as const,
    forest: ["#0A6A4D", "#044733"] as const,
    hero: ["#0C7A5A", "#044E38"] as const,
    gold: ["#F2C14E", "#D99600"] as const,
    warm: ["#FFFDF8", "#F7F2E8"] as const,
    surface: ["#FFFFFF", "#F7FAF9"] as const,
    danger: ["#E05A50", "#C0382E"] as const,
    muted: ["#F8FAFA", "#EEF3F1"] as const
  },
  radius: {
    xs: 10,
    sm: 12,
    md: 16,
    lg: 22,
    xl: 28,
    pill: 999
  },
  space: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 22,
    xl: 30,
    xxl: 40
  },
  text: {
    micro: 10,
    caption: 11,
    body: 13,
    bodyLg: 15,
    title: 18,
    heading: 24,
    display: 32
  },
  shadow: {
    card: {
      shadowColor: "#10231C",
      shadowOpacity: 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2
    },
    soft: {
      shadowColor: "#10231C",
      shadowOpacity: 0.04,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 1
    }
  }
} as const;

export type Theme = typeof theme;
