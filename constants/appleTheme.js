/**
 * Apple design tokens (Liquid Glass v3 · anti-card edition)
 * Visual language follows naplesblue/apple-design-skill:
 *   open canvas · full-bleed bands · hairlines · glass only where layers overlap
 *   grayscale + one accent · standard 400/500/600/700 weights
 * Motion follows emilkowalski/apple-design (+ animate-expo):
 *   press feedback on touch-down · damped springs · interruptible sheets
 */

export const palette = {
  // Canvas & bands
  canvas: "#ffffff",
  bg: "#f5f5f7",
  surface: "#ffffff",
  hover: "#fbfbfd",
  dark: "#1d1d1f",

  // Text neutrals
  text: "#1d1d1f",
  textBody: "#424245",
  text2: "#6e6e73",
  text3: "#86868b",
  text4: "#aeaeb2",
  faint: "#d2d2d7",

  // On-dark neutrals (inside .band--dark)
  onDark: "#f5f5f7",
  onDark2: "#a1a1a6",
  onDark3: "#86868b",

  // Hairlines
  hairline: "rgba(0, 0, 0, 0.07)",
  hairlineStrong: "rgba(0, 0, 0, 0.16)",
  hairlineDark: "rgba(255, 255, 255, 0.14)",

  // Accents
  accent: "#0071e3",
  accentLink: "#0066cc",
  accentDark: "#2997ff",
  indigo: "#5e5ce6",
  heat: "#ff6b00",
  live: "#30d158",
  orange: "#ff9f0a",
  danger: "#ff3b30",
  track: "#e8e8ed",
  fill: "rgba(118, 118, 128, 0.12)",
};

export const radius = {
  pill: 999,
  chip: 6,
  thumb: 12,
  sheet: 16,
  card: 18,
  panel: 22,
  hero: 26,
};

// Two-layer feel on iOS (tight contact + soft spread) collapses to one
// native shadow; values below keep the same restrained character.
export const shadow = {
  card: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  panel: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 24,
    elevation: 2,
  },
  overlay: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.2,
    shadowRadius: 40,
    elevation: 20,
  },
  cta: {
    shadowColor: "#0071e3",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 6,
  },
  lift: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 28,
    elevation: 6,
  },
};

// Only 400 / 500 / 600 / 700 — CJK fallback fonts jump between intermediate weights.
export const weight = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
};

// Shared motion constants (see emilkowalski/apple-design)
export const motion = {
  pressScale: 0.97,
  pressInDuration: 120,
  pressOutDuration: 180,
  // Default settle, no overshoot (damping 1.0, response 0.3–0.4s)
  settleSpring: { duration: 400, dampingRatio: 1 },
  // Sheet / drawer — a little give because a finger throws it
  sheetSpring: { duration: 320, dampingRatio: 0.86 },
  sheetDismissSpring: { duration: 300, dampingRatio: 0.8 },
  fadeDuration: 200,
};
