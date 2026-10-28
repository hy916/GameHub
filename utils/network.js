export function isValidIPv4(value) {
  if (typeof value !== "string") return false;
  const parts = value.trim().split(".");
  return (
    parts.length === 4 &&
    parts.every(
      (part) =>
        /^\d{1,3}$/.test(part) &&
        Number(part) >= 0 &&
        Number(part) <= 255,
    )
  );
}

export function isValidRoomCode(value) {
  return typeof value === "string" && /^\d{6}$/.test(value.trim());
}

export function createRoomCode() {
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
}
