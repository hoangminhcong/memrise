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
    dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  });
}
