// Spaced repetition for opening moves.
//
// Every move you are asked to play (a position plus your move there) has a card. A move
// you recall when it is due climbs one rung of a ladder of waiting times; a move you get
// wrong, or need a hint for, goes back to the bottom and is asked again soon (Leitner boxes).
// Cards are keyed by position, so progress carries over between move orders, between
// depth settings, and to a new version of the same file.
//
// A line is new while some of your moves in it are unseen, due when one of its moves is
// due, and learned otherwise.

import type { PNode, RNode } from '../repertoire'
import type { PracticeLine } from './lines'

export interface MoveCard {
  /** Rung on the ladder: 0 = just learned or just missed (asked again soon), 1… = recalled. */
  stage: number
  /** When to ask again (ms since 1970). */
  due: number
  /** Times played right and wrong. */
  right: number
  wrong: number
  /** Last time it came up (ms since 1970). */
  last: number
}

export type Progress = Record<string, MoveCard>

const HOUR = 3_600_000

/** Waiting time after a correct, due answer at each rung: 4 h, 1 d, 3 d, 1 w, 2 w, 1 mo, 3 mo, 6 mo. */
export const INTERVALS = [4, 24, 72, 168, 336, 720, 2160, 4320].map((h) => h * HOUR)
export const MAX_STAGE = INTERVALS.length

/** A card's key: the position (without move counters) and your move there. */
export function cardKey(from: PNode, move: RNode): string {
  return `${from.key}|${move.san}`
}

/**
 * `learned`: a new move, shown before you played it.
 * `right`: played from memory, first try, no hint.
 * `wrong`: a wrong move, or a hint was needed.
 */
export type Outcome = 'learned' | 'right' | 'wrong'

export function answer(card: MoveCard | undefined, outcome: Outcome, now: number): MoveCard {
  if (outcome === 'wrong') {
    return { stage: 0, due: now, right: card?.right ?? 0, wrong: (card?.wrong ?? 0) + 1, last: now }
  }
  if (!card) {
    // Shown first: ask again soon. Known without being shown: straight to the first rung.
    return outcome === 'learned'
      ? { stage: 0, due: now, right: 0, wrong: 0, last: now }
      : { stage: 1, due: now + INTERVALS[0], right: 1, wrong: 0, last: now }
  }
  if (card.due > now) return { ...card, right: card.right + 1, last: now } // early: no promotion
  const stage = Math.min(card.stage + 1, MAX_STAGE)
  return { stage, due: now + INTERVALS[stage - 1], right: card.right + 1, wrong: card.wrong, last: now }
}

export type LineStatus = 'due' | 'new' | 'learned'

export interface LineInfo {
  status: LineStatus
  /** Earliest due time among your moves you have seen (0 if none seen yet). */
  due: number
  /** Your moves in the line you haven't seen yet. */
  unseen: number
  /** Lowest rung among the moves you have seen (MAX_STAGE + 1 if none). */
  weakest: number
  /** Most recent time a move of the line came up (0 if never). */
  last: number
}

export function lineInfo(line: PracticeLine, progress: Progress, now: number): LineInfo {
  let due = 0
  let unseen = 0
  let weakest = MAX_STAGE + 1
  let last = 0
  for (const k of line.cards) {
    const c = progress[k]
    if (!c) {
      unseen++
      continue
    }
    if (!due || c.due < due) due = c.due
    if (c.stage < weakest) weakest = c.stage
    if (c.last > last) last = c.last
  }
  const status: LineStatus = unseen ? 'new' : due && due <= now ? 'due' : 'learned'
  return { status, due, unseen, weakest, last }
}

export type PickReason = 'due' | 'new' | 'extra'

export interface Pick {
  line: PracticeLine
  reason: PickReason
}

/**
 * The next line to practise: the most overdue line, else the first new line in book order.
 * The line just played is only repeated when there is nothing else, so a line learned a
 * moment ago is tested again after one other line.
 */
export function nextLine(lines: PracticeLine[], progress: Progress, now: number, previous: PracticeLine | null): Pick | null {
  let due: PracticeLine | null = null
  let dueAt = Infinity
  let fresh: PracticeLine | null = null
  let fallback: Pick | null = null
  for (const line of lines) {
    const info = lineInfo(line, progress, now)
    if (info.status === 'learned') continue
    if (line === previous) {
      fallback = { line, reason: info.status }
      continue
    }
    if (info.status === 'due') {
      if (info.due < dueAt) {
        due = line
        dueAt = info.due
      }
    } else if (!fresh) fresh = line
  }
  if (due) return { line: due, reason: 'due' }
  if (fresh) return { line: fresh, reason: 'new' }
  return fallback
}

/** When nothing is due or new: the weakest line, least recently practised, not one of the last few. */
export function extraLine(lines: PracticeLine[], progress: Progress, recent: PracticeLine[]): Pick | null {
  let best: PracticeLine | null = null
  let bestInfo: LineInfo | null = null
  const skip = new Set(recent.slice(0, Math.min(3, lines.length - 1)))
  for (const line of lines) {
    if (skip.has(line)) continue
    const info = lineInfo(line, progress, 0)
    if (!bestInfo || info.weakest < bestInfo.weakest || (info.weakest === bestInfo.weakest && info.last < bestInfo.last)) {
      best = line
      bestInfo = info
    }
  }
  return best ? { line: best, reason: 'extra' } : null
}

/** What the start page shows about a practice file, without parsing it again. */
export interface PracticeSummary {
  savedAt: number
  /** One entry per line: earliest due time among the moves seen (0: none), and 1 if some moves are unseen. */
  lines: [number, 0 | 1][]
}

export function summarize(lines: PracticeLine[], progress: Progress, now: number): PracticeSummary {
  return {
    savedAt: now,
    lines: lines.map((l) => {
      const info = lineInfo(l, progress, now)
      return [info.due, info.unseen ? 1 : 0]
    }),
  }
}

export interface LineCounts {
  total: number
  due: number
  fresh: number
  learned: number
  /** Earliest time a learned line becomes due (Infinity if none). */
  nextDue: number
}

export function countLines(entries: [number, 0 | 1][], now: number): LineCounts {
  const out: LineCounts = { total: entries.length, due: 0, fresh: 0, learned: 0, nextDue: Infinity }
  for (const [due, unseen] of entries) {
    if (unseen) out.fresh++
    else if (due <= now) out.due++
    else {
      out.learned++
      if (due < out.nextDue) out.nextDue = due
    }
  }
  return out
}
