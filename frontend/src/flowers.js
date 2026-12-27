export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export const flowerLabels = [
  "Hạt giống", "Mầm non", "Cây nhỏ", "Cây lớn",
  "Ra nụ", "Hé nở", "Đã nở", "Hoa héo",
];

export function flowerStage(pot, now) {
  const learned = pot.total ? pot.bloomed / pot.total : 0;
  if (learned < 0.3) return 0;
  if (learned < 0.5) return 1;
  if (learned < 0.7) return 2;
  if (learned < 1) return 3;
  if (!pot.reviewWins) return 4;
  if (pot.reviewWins === 1) return 5;
  return pot.nextWitherAt && Date.parse(pot.nextWitherAt) <= now ? 7 : 6;
}

export function vietnamDate(instant) {
  return new Date(instant).toLocaleString("vi-VN", {
    dateStyle: "short", timeStyle: "short", timeZone: VIETNAM_TIMEZONE,
  });
}

const vnDatePartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: VIETNAM_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayIsoInVietnam(now = new Date()) {
  const parts = vnDatePartsFormatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function shiftIsoYmd(isoYmd, deltaDays) {
  const base = new Date(`${isoYmd}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoYmd;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}
