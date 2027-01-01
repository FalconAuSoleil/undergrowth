export function duration(s: number): string {
  if (s < 1) return "the same second";
  if (s < 50) return `${Math.round(s)} second${Math.round(s) === 1 ? "" : "s"}`;
  if (s < 100) return "about a minute";
  if (s < 5400) return `${Math.round(s / 60)} minutes`;
  return `${Math.round(s / 3600)} hours`;
}
