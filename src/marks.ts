const latin = (s: string) => s.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
/** "2 × 5 = 10" → 10, "৫+৫" → 10. Unreadable input counts as 0. */
export function marksValue(text: string): number {
  const s = latin(text).split('=').pop()!.trim()
  if (!s) return 0
  const n = s.split('+').reduce((sum, term) =>
    sum + term.split(/[×xX*]/).reduce((p, f) => p * (f.trim() ? Number(f) : NaN), 1), 0)
  return Number.isFinite(n) ? n : 0
}
