import { describe, expect, it } from 'vitest'
import { formatScore, grade, moverValue } from '../src/engine/score'
import { parseInfo, toWhite } from '../src/engine/uci'

describe('parseInfo', () => {
  it('reads depth, multipv, score and pv from real Stockfish output', () => {
    expect(
      parseInfo(
        'info depth 18 seldepth 25 multipv 2 score cp 28 nodes 1654321 nps 980000 hashfull 400 tbhits 0 time 1687 pv c1e3 e7e5 d4b3',
      ),
    ).toEqual({ depth: 18, multipv: 2, score: { cp: 28 }, move: 'c1e3', pv: ['c1e3', 'e7e5', 'd4b3'] })
  })

  it('reads mate scores', () => {
    expect(parseInfo('info depth 30 multipv 1 score mate -3 nodes 10 pv e1e2 d8h4')?.score).toEqual({ mate: -3 })
  })

  it('ignores bounds, currmove lines and strings', () => {
    expect(parseInfo('info depth 12 multipv 1 score cp 40 lowerbound nodes 5 pv e2e4')).toBeNull()
    expect(parseInfo('info depth 12 currmove e2e4 currmovenumber 1')).toBeNull()
    expect(parseInfo('info string NNUE evaluation using nn-61e7af4bb97d.nnue')).toBeNull()
  })
})

describe('scores', () => {
  it('turns side-to-move scores into White scores', () => {
    expect(toWhite({ cp: 35 }, 'b')).toEqual({ cp: -35 })
    expect(toWhite({ mate: 2 }, 'b')).toEqual({ mate: -2 })
    expect(toWhite({ cp: 35 }, 'w')).toEqual({ cp: 35 })
  })

  it('formats like other chess software', () => {
    expect(formatScore({ cp: 31 })).toBe('+0.31')
    expect(formatScore({ cp: -120 })).toBe('−1.20')
    expect(formatScore({ cp: 0 })).toBe('0.00')
    expect(formatScore({ mate: 3 })).toBe('#3')
    expect(formatScore({ mate: -2 })).toBe('#−2')
  })

  it('grades moves against the best one from the mover’s side', () => {
    // Black to move: lower White scores are better for Black.
    const best = moverValue({ cp: -20 }, 'b')
    expect(grade(best - moverValue({ cp: -20 }, 'b'))).toBe('best')
    expect(grade(best - moverValue({ cp: 10 }, 'b'))).toBe('good')
    expect(grade(best - moverValue({ cp: 80 }, 'b'))).toBe('dubious')
    expect(grade(best - moverValue({ cp: 250 }, 'b'))).toBe('bad')
    // A mate for the mover beats any centipawn score; a faster mate beats a slower one.
    expect(moverValue({ mate: 2 }, 'w')).toBeGreaterThan(moverValue({ mate: 5 }, 'w'))
    expect(moverValue({ mate: 5 }, 'w')).toBeGreaterThan(moverValue({ cp: 900 }, 'w'))
    expect(moverValue({ mate: -5 }, 'w')).toBeLessThan(moverValue({ cp: -900 }, 'w'))
  })
})
