export const RAID_ID = 1;
export const RAID_BASE_HP = 3600;

export function raidMaxHp(epoch: number) {
  return RAID_BASE_HP + (epoch - 1) * 2400;
}

export function sanitizeName(value: unknown) {
  const raw = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-À-ÿ]/g, "").slice(0, 24);
  return cleaned || "HEROI_ANONIMO";
}

export function clampInt(value: unknown, min: number, max: number, fallback = min) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
