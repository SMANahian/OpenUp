import { describe, expect, it } from 'vitest'
import { parsePgn } from '../src/pgn/parse'
import { buildLines, type LineOptions, type PracticeLine } from '../src/practice/lines'
import {
  answer,
  countLines,
  extraLine,
  INTERVALS,
  lineInfo,
  nextLine,
  summarize,
  type Pick,
  type Progress,
} from '../src/practice/srs'
import { buildRepertoire } from '../src/repertoire'
import { lineText } from '../src/ui/format'

function lines(pgn: string, opts: Partial<LineOptions> = {}): PracticeLine[] {
  const rep = buildRepertoire(parsePgn(pgn).games)
  return buildLines(rep, { color: 'w', maxMove: null, chapters: null, ...opts })
}

const texts = (ls: PracticeLine[]) => ls.map((l) => lineText(l.moves))

/** Plays a line without mistakes: new moves are shown first, the others come from memory. */
function play(line: PracticeLine, progress: Progress, now: number, missed: number[] = []) {
  line.cards.forEach((k, i) => {
    progress[k] = answer(progress[k], missed.includes(i) ? 'wrong' : progress[k] ? 'right' : 'learned', now)
  })
}

describe('practice lines', () => {
  it('has one line per way through the file, ending on your own move', () => {
    const ls = lines('1. e4 e5 (1... c5 2. Nf3 d6 3. d4) 2. Nf3 Nc6 3. Bb5 a6 *')
    expect(texts(ls)).toEqual(['1.e4 e5 2.Nf3 Nc6 3.Bb5', '1.e4 c5 2.Nf3 d6 3.d4'])
    expect(ls[0].mine).toEqual([0, 2, 4])
    expect(ls[0].cards).toHaveLength(3)
  })

  it('works for Black: White moves first and Black ends the line', () => {
    const ls = lines('1. e4 c6 2. d4 d5 (2... g6) 3. e5 *', { color: 'b' })
    expect(texts(ls)).toEqual(['1.e4 c6 2.d4 d5', '1.e4 c6 2.d4 g6'])
    expect(ls[0].mine).toEqual([1, 3])
  })

  it('drops a line whose only difference is an opponent move you have no answer to', () => {
    const ls = lines('1. e4 e5 2. Nf3 Nc6 (2... d6) 3. Bb5 *')
    expect(texts(ls)).toEqual(['1.e4 e5 2.Nf3 Nc6 3.Bb5'])
  })

  it('keeps every one of your moves when the file has several (an unreduced file)', () => {
    const ls = lines('1. e4 (1. d4 d5 2. c4) 1... e5 2. Nf3 (2. Bc4) *')
    expect(texts(ls)).toEqual(['1.e4 e5 2.Nf3', '1.e4 e5 2.Bc4', '1.d4 d5 2.c4'])
  })

  it('stops at the chosen move number and merges lines that only differ later', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 (3. Bc4 Bc5 4. c3) 3... a6 4. Ba4 *'
    expect(texts(lines(pgn, { maxMove: 2 }))).toEqual(['1.e4 e5 2.Nf3'])
    expect(texts(lines(pgn, { maxMove: 3 }))).toEqual(['1.e4 e5 2.Nf3 Nc6 3.Bb5', '1.e4 e5 2.Nf3 Nc6 3.Bc4'])
    expect(lines(pgn)).toHaveLength(2)
  })

  it('stops a transposing move order where it joins a line practised earlier', () => {
    const ls = lines('1. d4 d5 2. c4 c6 3. Nc3 (3. Nf3 Nf6 4. e3 Bf5 5. Nc3) 3... Nf6 4. e3 Bf5 5. Nf3 e6 6. Nh4 *')
    expect(texts(ls)).toEqual(['1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 Bf5 5.Nf3 e6 6.Nh4', '1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5 5.Nc3'])
    expect(ls[1].joins).toBe(ls[0].moves[8].pos)
    // 5.Nc3 and 5.Nf3 reach the same position, so the 6.Nh4 card is shared, not repeated.
    expect(ls[1].cards).toHaveLength(5)
  })

  it('can be limited to some chapters', () => {
    const pgn = `[Event "A"]\n\n1. e4 e5 2. Nf3 *\n\n[Event "B"]\n\n1. d4 d5 2. c4 *`
    expect(texts(lines(pgn, { chapters: [1] }))).toEqual(['1.d4 d5 2.c4'])
    expect(lines(pgn, { chapters: [1] })[0].chapter).toBe(1)
    expect(lines(pgn)).toHaveLength(2)
  })

  it('has nothing to practise when the file only has opponent moves', () => {
    expect(lines('1. e4 *', { color: 'b' })).toEqual([])
  })
})

describe('spaced repetition', () => {
  const H = 3_600_000

  it('climbs the ladder on due, correct answers and drops to the bottom on a mistake', () => {
    let c = answer(undefined, 'learned', 0)
    expect(c).toMatchObject({ stage: 0, due: 0 })
    c = answer(c, 'right', 10)
    expect(c).toMatchObject({ stage: 1, due: 10 + 4 * H, right: 1 })
    c = answer(c, 'right', 20) // not due yet: no promotion
    expect(c).toMatchObject({ stage: 1, due: 10 + 4 * H, right: 2 })
    c = answer(c, 'right', 5 * H)
    expect(c).toMatchObject({ stage: 2, due: 5 * H + INTERVALS[1] })
    c = answer(c, 'wrong', 6 * H)
    expect(c).toMatchObject({ stage: 0, due: 6 * H, wrong: 1, right: 3 })
  })

  it('puts a move you knew without being shown straight on the first rung', () => {
    expect(answer(undefined, 'right', 0)).toMatchObject({ stage: 1, due: INTERVALS[0] })
  })

  it('learns two new lines, tests both, then moves on', () => {
    const ls = lines('1. e4 e5 2. Nf3 (2. Bc4) (2. Nc3) *')
    const progress: Progress = {}
    const order: string[] = []
    let previous: PracticeLine | null = null
    for (let t = 1; t <= 6; t++) {
      const pick: Pick = nextLine(ls, progress, t, previous)!
      order.push(`${pick.reason} ${lineText(pick.line.moves.slice(2))}`)
      play(pick.line, progress, t)
      previous = pick.line
    }
    expect(order).toEqual(['new 2.Nf3', 'new 2.Bc4', 'due 2.Nf3', 'due 2.Bc4', 'new 2.Nc3', 'due 2.Nc3'])
    expect(nextLine(ls, progress, 7, previous)).toBeNull()
    expect(ls.map((l) => lineInfo(l, progress, 7).status)).toEqual(['learned', 'learned', 'learned'])
  })

  it('asks a missed move again in the same session', () => {
    const ls = lines('1. e4 e5 2. Nf3 (2. Bc4) *')
    const progress: Progress = {}
    for (const l of ls) play(l, progress, 0)
    for (const l of ls) play(l, progress, 1)
    const late = 1 + 5 * H
    expect(nextLine(ls, progress, late, null)).toEqual({ line: ls[0], reason: 'due' })
    play(ls[1], progress, late, [1]) // 2.Bc4 forgotten
    expect(nextLine(ls, progress, late + 1, ls[1])?.line).toBe(ls[0]) // overdue longer
    play(ls[0], progress, late + 2)
    expect(nextLine(ls, progress, late + 3, ls[0])).toEqual({ line: ls[1], reason: 'due' })
    play(ls[1], progress, late + 4)
    expect(nextLine(ls, progress, late + 5, ls[1])).toBeNull()
  })

  it('offers extra practice on the weakest line when nothing is due', () => {
    const ls = lines('1. e4 e5 2. Nf3 (2. Bc4) *')
    const progress: Progress = {}
    for (const l of ls) play(l, progress, 0)
    for (const l of ls) play(l, progress, 1)
    progress[ls[1].cards[1]].stage = 0
    progress[ls[1].cards[1]].due = 1e12
    expect(extraLine(ls, progress, [])?.line).toBe(ls[1])
    expect(extraLine(ls, progress, [ls[1]])?.line).toBe(ls[0])
  })

  it('counts lines for the start page', () => {
    const ls = lines('1. e4 e5 2. Nf3 (2. Bc4) (2. Nc3) *')
    const progress: Progress = {}
    play(ls[0], progress, 0)
    play(ls[0], progress, 1)
    play(ls[1], progress, 2)
    const counts = countLines(summarize(ls, progress, 3).lines, 3)
    expect(counts).toMatchObject({ total: 3, due: 1, fresh: 1, learned: 1, nextDue: 1 + INTERVALS[0] })
    expect(countLines(summarize(ls, progress, 3).lines, 1 + INTERVALS[0]).due).toBe(2)
  })
})
