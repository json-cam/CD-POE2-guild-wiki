// The visitor's local calendar date as YYYY-MM-DD.
// Use this in the browser; toISOString() gives the UTC date, which is a day off in the evening (Americas).
export function localIsoDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
