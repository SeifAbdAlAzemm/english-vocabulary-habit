// Pure comparison utility only. The database remains the production write gate.
export function normalizeProductionV1(text: string): string {
  return text.normalize("NFKC")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, "-")
    .replace(/[A-Z]/g, letter => letter.toLowerCase())
    .replace(/[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g, " ")
    .replace(/^ +| +$/g, "").replace(/[.!? ]+$/g, "").replace(/ +$/g, "");
}

export function productionSimilarityV1(left: string, right: string): number {
  const a = normalizeProductionV1(left).split(" ");
  const b = normalizeProductionV1(right).split(" ");
  if (a.length < 5 || b.length < 5) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current.push(Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}
