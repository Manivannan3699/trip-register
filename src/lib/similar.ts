import type { ListItem } from "./fields";
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Edits between two strings, counting a swap of neighbours (ALPAH / ALPHA) as one. */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
/** Pairs that are probably one name spelled two ways. The less used spelling is offered for merging into the other. */
export function similar(items: ListItem[]) {
  const out: { from: ListItem; to: ListItem; sure: boolean }[] = [], used = [...items].sort((a, b) => b.used - a.used);
  for (let j = 1; j < used.length; j++) for (let i = 0; i < j; i++) {
    const a = flat(used[i].name), b = flat(used[j].name); if (!a || !b) continue;
    const same = a === b, near = Math.min(a.length, b.length) >= 5 && distance(a, b) <= (Math.min(a.length, b.length) >= 9 && !/\d/.test(a + b) ? 2 : 1);
    if (same || near) { out.push({ from: used[j], to: used[i], sure: same }); break; }
  }
  return out;
}
