// Numeric Annotation Glyphs (NAGs): parsing symbols <-> $n, and display glyphs.

/** Symbols that may appear in movetext (glued to a move or standalone) and the NAG they mean. */
export const SYMBOL_TO_NAG: Record<string, number> = {
  '!': 1,
  '?': 2,
  '!!': 3,
  '??': 4,
  '!?': 5,
  '?!': 6,
  '□': 7,
  '=': 10,
  '∞': 13,
  '⩲': 14,
  '+=': 14,
  '+/=': 14,
  '⩱': 15,
  '=+': 15,
  '=/+': 15,
  '±': 16,
  '+/-': 16,
  '∓': 17,
  '-/+': 17,
  '+-': 18,
  '+−': 18,
  '-+': 19,
  '−+': 19,
  '⨀': 22,
  '⟳': 32,
  '↑': 36,
  '→': 40,
  '⇆': 132,
  '∆': 140,
  'Δ': 140,
  '⌓': 142,
  N: 146,
}

/** Words that carry no meaning for us and can be dropped silently. */
export const IGNORABLE_WORDS = new Set(['e.p.', 'ep', 'e.p', '+', '#'])

/** Glyphs used when exporting: move-quality NAGs are written attached to the move. */
export const MOVE_GLYPHS: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!' }

const DISPLAY: Record<number, string> = {
  ...MOVE_GLYPHS,
  7: '□',
  10: '=',
  13: '∞',
  14: '⩲',
  15: '⩱',
  16: '±',
  17: '∓',
  18: '+−',
  19: '−+',
  22: '⨀',
  23: '⨀',
  32: '⟳',
  33: '⟳',
  36: '↑',
  37: '↑',
  40: '→',
  41: '→',
  132: '⇆',
  133: '⇆',
  138: '⊕',
  139: '⊕',
  140: '∆',
  142: '⌓',
  145: 'RR',
  146: 'N',
}

/** Human-readable glyph for a NAG, or `$n` when there is no common symbol. */
export function nagGlyph(n: number): string {
  return DISPLAY[n] ?? `$${n}`
}

/** Move-quality NAGs ($1–$6) attach to the SAN; everything else is shown separately. */
export function isMoveQualityNag(n: number): boolean {
  return n >= 1 && n <= 6
}
