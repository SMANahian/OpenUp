import type { Color } from '../pgn/types'
import type { Score } from './uci'

/** "+0.31", "−1.20", "0.00", "#3" (White mates in 3), "#−2" (Black mates in 2). Score is White's view. */
export function formatScore(s: Score): string {
  if (s.mate !== undefined) return s.mate > 0 ? `#${s.mate}` : `#−${-s.mate}`
  const v = s.cp / 100
  if (Math.abs(v) < 0.005) return '0.00'
  return `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`
}

/** A single number to compare scores: mates beat any centipawn score, faster mates beat slower ones. */
function whiteValue(s: Score): number {
  if (s.mate !== undefined) return s.mate > 0 ? 100_000 - s.mate * 100 : -100_000 - s.mate * 100
  return s.cp
}

/** How good the score is for the side that played the move. */
export function moverValue(s: Score, mover: Color): number {
  return mover === 'w' ? whiteValue(s) : -whiteValue(s)
}

export type Quality = 'best' | 'good' | 'dubious' | 'bad'

/** Grades a move by how much it gives away compared with the best move in the position (centipawns). */
export function grade(loss: number): Quality {
  if (loss <= 0) return 'best'
  if (loss < 40) return 'good'
  if (loss < 120) return 'dubious'
  return 'bad'
}

export const QUALITY_LABEL: Record<Quality, string> = {
  best: "Stockfish's best move here",
  good: 'Nearly as good as the best move',
  dubious: 'Noticeably worse than the best move',
  bad: 'Much worse than the best move',
}
