export const DOG_CONFIG = {
  cols: 10,
  rows: 14,
  total: 140,
  maxLevel: 18,
  iconSlots: 70,
};

export const DOG_DIFFICULTY = [
  { name: "初级", typeCount: 5 },
  { name: "中级", typeCount: 7 },
  { name: "进阶", typeCount: 10 },
  { name: "高级", typeCount: 14 },
  { name: "大师", typeCount: 18 },
  { name: "地狱", typeCount: 20 },
];

const palette = [
  "#c0392b",
  "#2980b9",
  "#27ae60",
  "#f1c40f",
  "#8e44ad",
  "#e67e22",
  "#f39c12",
  "#1abc9c",
  "#2c3e50",
  "#e74c3c",
  "#16a085",
  "#d35400",
  "#9b59b6",
  "#3498db",
  "#e94560",
  "#7f8c8d",
  "#e74c3c",
  "#f39c12",
  "#1abc9c",
  "#8e44ad",
];

export function getDogColor(type) {
  if (type < palette.length) return palette[type];
  const hue = (type * 137) % 360;
  return `hsl(${hue}, 60%, 45%)`;
}

export function getDogGlow(type) {
  const hue = (type * 137 + 50) % 360;
  return `hsl(${hue}, 80%, 72%)`;
}
