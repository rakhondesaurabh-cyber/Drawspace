export const DRAWSPACE_PALETTE = [
  "#FFFFFF",
  "#94A3B8",
  "#1E293B",
  "#0B0F1A",
  "#EF4444",
  "#F97316",
  "#FACC15",
  "#22C55E",
  "#06B6D4",
  "#3B82F6",
  "#7C3AED",
  "#EC4899",
] as const;

export const BOARD_BACKGROUND_PRESETS = [
  { label: "Deep Navy", value: "#0B0F1A" },
  { label: "Charcoal", value: "#111827" },
  { label: "Midnight Slate", value: "#161B2E" },
  { label: "Studio Dark", value: "#18181B" },
  { label: "Warm Paper", value: "#F8FAFC" },
] as const;

export const PLAYER_CURSOR_COLORS = [
  "#06B6D4", // Cyan
  "#A855F7", // Purple
  "#3B82F6", // Blue
  "#EC4899", // Pink
  "#22C55E", // Emerald
  "#F59E0B", // Amber
  "#F43F5E", // Rose
  "#14B8A6", // Teal
] as const;

export function pickCursorColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return PLAYER_CURSOR_COLORS[hash % PLAYER_CURSOR_COLORS.length]!;
}

export const AVATAR_PRESETS = [
  { id: "cyber-fox", label: "Cyber Fox", gradient: ["#7C3AED", "#06B6D4"], icon: "🦊" },
  { id: "neon-cat", label: "Neon Cat", gradient: ["#3B82F6", "#EC4899"], icon: "🐱" },
  { id: "pixel-bot", label: "Pixel Bot", gradient: ["#06B6D4", "#22C55E"], icon: "🤖" },
  { id: "astro-bear", label: "Astro Bear", gradient: ["#8B5CF6", "#F59E0B"], icon: "🐻" },
  { id: "spark-owl", label: "Spark Owl", gradient: ["#2563EB", "#38BDF8"], icon: "🦉" },
  { id: "glitch-dragon", label: "Glitch Dragon", gradient: ["#EC4899", "#F43F5E"], icon: "🐉" },
] as const;
