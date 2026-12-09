// Tokens del boceto de docs/mockups (LEEME del rediseño 2026-12-09).
// design-system.md los documenta. Los componentes leen roles, nunca `palette`.

export const palette = {
  green900: "#0B4A35",
  green700: "#0F5C42",
  green500: "#1F9D6B",
  green50: "#E1F0E9",
  ink900: "#0E1A14",
  ink600: "#55655C",
  ink400: "#8A9A91",
  sand50: "#F3F6F4",
  sand100: "#EEF2F0",
  sand200: "#E1E8E4",
  white: "#FFFFFF",
  amber50: "#FFF6E3",
  amber100: "#FFF1D6",
  amber500: "#E8820C",
  amber800: "#8A5300",
  amber900: "#6B4200",
  red50: "#FDE8E6",
  red600: "#D92D20",
  red700: "#B42318",
  blue50: "#E9F0FF",
  blue800: "#1E3FA8",
  violet600: "#5B3FD1",
  // Orden programada: no tiene par en el boceto, se conserva su violeta.
  violet50: "#F5F3FF",
  violet200: "#DDD6FE",
  violet900: "#4C1D95",
  violet500: "#8B5CF6",
  violet700: "#6D28D9",
  // Cámara del POD y trazado del mapa: sin par en el boceto.
  slate700: "#334155",
  sky500: "#0EA5E9",
} as const;

export const colors = {
  primary: palette.green700,
  primaryPressed: palette.green900,
  primaryTint: palette.green50,
  background: palette.sand50,
  surface: palette.white,
  surfaceMuted: palette.sand100,
  border: palette.sand200,
  text: palette.ink900,
  textMuted: palette.ink600,
  onPrimary: palette.white,
} as const;

// El semáforo de docs/CLAUDE_MOBILE.md: cada estado tiene fondo, acento y
// texto legible sobre ese fondo. Los acentos de éxito y advertencia solo
// rellenan gráficos y puntos (no llegan a 4.5:1 como texto).
export const semantic = {
  success: {
    background: palette.green50,
    accent: palette.green500,
    text: palette.green900,
  },
  warning: {
    background: palette.amber100,
    backgroundSoft: palette.amber50,
    accent: palette.amber500,
    text: palette.amber900,
    action: palette.amber800,
  },
  danger: {
    background: palette.red50,
    accent: palette.red600,
    text: palette.red700,
  },
  info: {
    background: palette.blue50,
    accent: palette.blue800,
    text: palette.blue800,
  },
} as const;

export type SemanticTone = keyof typeof semantic;

// Orden programada y aviso de recogida futura: el violeta que ya usaban.
export const scheduled = {
  background: palette.violet50,
  border: palette.violet200,
  accent: palette.violet500,
  text: palette.violet700,
  title: palette.violet900,
} as const;

// Fondo y avatar decorativos que no son un estado.
export const decorative = {
  avatar: palette.violet600,
  routeLine: palette.sky500,
} as const;

// Degradado de la pantalla de login (09_driver_login.html).
export const brandGradient = [palette.green900, palette.green700] as const;

// Capas translúcidas sobre el degradado del login (clases bg-white/10 y
// border-white/20 del mockup 09).
export const loginOverlay = {
  field: "rgba(255, 255, 255, 0.10)",
  fieldFocused: "rgba(255, 255, 255, 0.15)",
  border: "rgba(255, 255, 255, 0.20)",
  borderFocused: "rgba(255, 255, 255, 0.40)",
} as const;

// Fondo que atenúa la pantalla detrás de un diálogo (ink900 al 50%).
export const scrim = "rgba(14, 26, 20, 0.50)";

export const radius = {
  md: 8,
  lg: 12,
  xl: 16,
  chip: 14,
  card: 24,
  hero: 28,
  full: 9999,
} as const;

// Barra inferior y tarjeta principal. Las demás tarjetas no llevan sombra.
export const shadow = {
  card: {
    shadowColor: "#0E1A14",
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 24,
    elevation: 6,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

// El conductor maneja: nada tocable por debajo de 60px, nada leído por debajo de 16.
export const TOUCH_TARGET_MIN = 60;

// Tope de la letra del sistema: a más de 130% las pantallas de 360px se rompen.
export const MAX_FONT_SCALE = 1.3;

export const fontFamily = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
} as const;

// `caption` es solo para leyendas no esenciales (componente Caption).
export const fontSize = {
  caption: 12,
  body: 16,
  lead: 18,
  title: 24,
  display: 30,
} as const;

// La cámara del POD es oscura como la del mockup 15: el visor y sus textos
// no usan la paleta clara de las demás pantallas.
export const cameraColors = {
  background: palette.ink900,
  panel: "rgba(14, 26, 20, 0.80)",
  panelBorder: "rgba(255, 255, 255, 0.20)",
  text: palette.white,
  textMuted: palette.sand200,
  frame: palette.white,
  shutterRing: palette.white,
  idle: palette.slate700,
  idleText: palette.sand200,
  currentText: palette.sand200,
  doneText: palette.green50,
} as const;
