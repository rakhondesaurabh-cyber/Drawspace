export interface StickerItem {
  id: string;
  label: string;
  category: "gaming" | "reactions" | "badges" | "emoji";
  src: string;
}

export const BUILTIN_STICKERS: StickerItem[] = [
  { id: "gg-badge", label: "GG!", category: "gaming", src: "/stickers/gg.svg" },
  { id: "crown-gold", label: "MVP Crown", category: "badges", src: "/stickers/crown.svg" },
  { id: "rocket-boost", label: "Boost", category: "gaming", src: "/stickers/rocket.svg" },
  { id: "lightning-bolt", label: "Spark", category: "gaming", src: "/stickers/bolt.svg" },
  { id: "star-burst", label: "Superstar", category: "badges", src: "/stickers/star.svg" },
  { id: "heart-neon", label: "Love", category: "reactions", src: "/stickers/heart.svg" },
  { id: "fire-streak", label: "On Fire", category: "reactions", src: "/stickers/fire.svg" },
  { id: "trophy-win", label: "Victory", category: "badges", src: "/stickers/trophy.svg" },
  { id: "gamepad-pro", label: "Gamer", category: "gaming", src: "/stickers/gamepad.svg" },
  { id: "speech-wow", label: "WOW!", category: "reactions", src: "/stickers/wow.svg" },
  { id: "emoji-laugh", label: "Laugh", category: "emoji", src: "/stickers/emoji-laugh.svg" },
  { id: "emoji-cool", label: "Cool", category: "emoji", src: "/stickers/emoji-cool.svg" },
];
