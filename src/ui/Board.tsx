import { Chess } from 'chess.js'
import { memo, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Color } from '../pgn/types'

export type ArrowTone = 'keep' | 'drop' | 'engine' | 'hint'

export interface BoardArrow {
  key: string | number
  from: string
  to: string
  tone: ArrowTone
  focus?: boolean
}

/** A coloured square: the piece to move (hint), a wrong move, another move from the file, a right one. */
export type MarkTone = 'hint' | 'wrong' | 'other' | 'right'

export interface SquareMark {
  sq: string
  tone: MarkTone
}

/** Slides the piece now standing on `to` in from `from`; plays once per id. */
export interface BoardAnim {
  id: number
  from: string
  to: string
}

interface Props {
  fen: string
  orientation: Color
  lastMove?: { from: string; to: string } | null
  arrows?: BoardArrow[]
  /** The side to move is in check. */
  check?: boolean
  label?: string
  /** Lets the player move this side's pieces (click or drag) when it is that side's turn. */
  movable?: Color | null
  onMove?(from: string, to: string, promotion?: string): void
  marks?: SquareMark[]
  anim?: BoardAnim | null
}

const FILES = 'abcdefgh'
const S = 100 // square size in SVG units
const PROMOTIONS = ['q', 'n', 'r', 'b'] as const

function squareXY(sq: string, orientation: Color): [number, number] {
  const f = FILES.indexOf(sq[0])
  const r = Number(sq[1]) - 1
  return orientation === 'w' ? [f * S, (7 - r) * S] : [(7 - f) * S, r * S]
}

function pieces(fen: string): { sq: string; piece: string }[] {
  const out: { sq: string; piece: string }[] = []
  const rows = fen.split(' ')[0].split('/')
  rows.forEach((row, i) => {
    let f = 0
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        f += Number(ch)
        continue
      }
      const color = ch === ch.toUpperCase() ? 'w' : 'b'
      out.push({ sq: `${FILES[f]}${8 - i}`, piece: color + ch.toLowerCase() })
      f++
    }
  })
  return out
}

interface Target {
  to: string
  promotion: boolean
}

/** Legal moves by origin square. A king can also be dropped on its rook to castle. */
function legalTargets(fen: string): Map<string, Map<string, Target>> {
  const out = new Map<string, Map<string, Target>>()
  let moves
  try {
    moves = new Chess(fen).moves({ verbose: true })
  } catch {
    return out
  }
  for (const m of moves) {
    let t = out.get(m.from)
    if (!t) out.set(m.from, (t = new Map()))
    t.set(m.to, { to: m.to, promotion: !!m.promotion })
    if (m.flags.includes('k') || m.flags.includes('q')) {
      const rook = (m.flags.includes('k') ? 'h' : 'a') + m.from[1]
      if (!t.has(rook)) t.set(rook, { to: m.to, promotion: false })
    }
  }
  return out
}

function Arrow({ a, orientation }: { a: BoardArrow; orientation: Color }) {
  const [x1, y1] = squareXY(a.from, orientation).map((v) => v + S / 2)
  const [x2, y2] = squareXY(a.to, orientation).map((v) => v + S / 2)
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const head = a.focus ? 42 : 36
  const half = a.focus ? 24 : 20
  const tipX = x2 - ux * 6
  const tipY = y2 - uy * 6
  const bx = tipX - ux * head
  const by = tipY - uy * head
  const points = `${tipX},${tipY} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`
  return (
    <g className={`arrow arrow-${a.tone}${a.focus ? ' arrow-focus' : ''}`}>
      <line x1={x1} y1={y1} x2={bx + ux} y2={by + uy} strokeWidth={a.focus ? 17 : 14} strokeLinecap="round" />
      <polygon points={points} />
    </g>
  )
}

interface Drag {
  from: string
  pointerId: number
  /** Pointer position in board units. */
  x: number
  y: number
  startX: number
  startY: number
  moved: boolean
  over: string | null
  /** The piece was already selected (a click on it again deselects). */
  wasSelected: boolean
}

function BoardImpl({ fen, orientation, lastMove, arrows = [], check, label, movable, onMove, marks = [], anim }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const placed = pieces(fen)
  const turn: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const canMove = !!onMove && movable === turn
  // Interaction state belongs to one position; a new position starts clean.
  const [selection, setSelection] = useState<{ fen: string; sq: string } | null>(null)
  const [promo, setPromo] = useState<{ fen: string; from: string; to: string } | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  /** The last move made by dragging: it is already where it belongs, so it doesn't slide. */
  const dropped = useRef<string | null>(null)

  const legal = useMemo(() => (canMove ? legalTargets(fen) : new Map<string, Map<string, Target>>()), [fen, canMove])
  const selected = canMove && selection?.fen === fen ? selection.sq : null
  const promotion = canMove && promo?.fen === fen ? promo : null
  const dragging = canMove && drag ? drag : null

  const kingSq = check ? placed.find((p) => p.piece === `${turn}k`)?.sq : undefined
  const hasFocus = arrows.some((a) => a.focus)
  // Removed arrows underneath, kept ones above, the hovered one on top.
  const rank = (a: BoardArrow) => (a.focus ? 4 : a.tone === 'hint' ? 3 : a.tone === 'keep' ? 2 : a.tone === 'engine' ? 1 : 0)
  const ordered = [...arrows].sort((a, b) => rank(a) - rank(b))

  // ---- input ----------------------------------------------------------------------------

  const box = () => svg.current!.getBoundingClientRect()
  const squareAt = (clientX: number, clientY: number): string | null => {
    const r = box()
    const col = Math.floor(((clientX - r.left) / r.width) * 8)
    const row = Math.floor(((clientY - r.top) / r.height) * 8)
    if (col < 0 || col > 7 || row < 0 || row > 7) return null
    return orientation === 'w' ? `${FILES[col]}${8 - row}` : `${FILES[7 - col]}${row + 1}`
  }
  const boardPoint = (clientX: number, clientY: number): [number, number] => {
    const r = box()
    return [((clientX - r.left) / r.width) * 8 * S, ((clientY - r.top) / r.height) * 8 * S]
  }

  const play = (from: string, sq: string, byDrag: boolean) => {
    const t = legal.get(from)?.get(sq)
    if (!t || !onMove) return
    setSelection(null)
    if (t.promotion) {
      setPromo({ fen, from, to: t.to })
      return
    }
    dropped.current = byDrag ? from + t.to : null
    onMove(from, t.to)
  }

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!canMove || e.button !== 0 || promotion) return
    const sq = squareAt(e.clientX, e.clientY)
    if (!sq) return
    if (selected && selected !== sq && legal.get(selected)?.has(sq)) {
      e.preventDefault()
      play(selected, sq, false)
      return
    }
    if (!legal.has(sq)) {
      setSelection(null)
      return
    }
    e.preventDefault()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // not a real pointer (some synthetic events): dragging still works inside the board
    }
    const [x, y] = boardPoint(e.clientX, e.clientY)
    setSelection({ fen, sq })
    setDrag({ from: sq, pointerId: e.pointerId, x, y, startX: e.clientX, startY: e.clientY, moved: false, over: sq, wasSelected: selected === sq })
  }

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    const [x, y] = boardPoint(e.clientX, e.clientY)
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4
    setDrag({ ...drag, x, y, moved, over: squareAt(e.clientX, e.clientY) })
  }

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return
    setDrag(null)
    const sq = squareAt(e.clientX, e.clientY)
    if (drag.moved) {
      if (sq && sq !== drag.from && legal.get(drag.from)?.has(sq)) play(drag.from, sq, true)
    } else if (drag.wasSelected) setSelection(null)
  }

  const choosePromotion = (piece: string) => {
    if (!promotion || !onMove) return
    setPromo(null)
    dropped.current = null
    onMove(promotion.from, promotion.to, piece)
  }

  // ---- drawing ----------------------------------------------------------------------------

  const squares = []
  const coords = []
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${r + 1}`
      const [x, y] = squareXY(sq, orientation)
      const dark = (f + r) % 2 === 0
      squares.push(<rect key={sq} x={x} y={y} width={S} height={S} className={dark ? 'sq-dark' : 'sq-light'} />)
      const bottomRank = orientation === 'w' ? r === 0 : r === 7
      const leftFile = orientation === 'w' ? f === 0 : f === 7
      const cls = dark ? 'coord coord-on-dark' : 'coord coord-on-light'
      if (bottomRank)
        coords.push(
          <text key={`f${sq}`} x={x + S - 6} y={y + S - 7} textAnchor="end" className={cls}>
            {FILES[f]}
          </text>,
        )
      if (leftFile)
        coords.push(
          <text key={`r${sq}`} x={x + 5} y={y + 20} className={cls}>
            {r + 1}
          </text>,
        )
    }
  }

  const square = (sq: string, className: string, key = `${className}${sq}`) => {
    const [x, y] = squareXY(sq, orientation)
    return <rect key={key} x={x} y={y} width={S} height={S} className={className} />
  }

  // Pieces that slide in: the moved piece, and the rook when castling.
  const slides = new Map<string, { dx: number; dy: number; key: string }>()
  if (anim && dropped.current !== anim.from + anim.to) {
    const add = (from: string, to: string, key: string) => {
      const [x1, y1] = squareXY(from, orientation)
      const [x2, y2] = squareXY(to, orientation)
      slides.set(to, { dx: x1 - x2, dy: y1 - y2, key })
    }
    add(anim.from, anim.to, `a${anim.id}`)
    const kingMove = placed.find((p) => p.sq === anim.to)?.piece[1] === 'k'
    if (kingMove && Math.abs(FILES.indexOf(anim.from[0]) - FILES.indexOf(anim.to[0])) === 2) {
      const [rf, rt] = anim.to[0] === 'g' ? ['h', 'f'] : ['a', 'd']
      add(rf + anim.to[1], rt + anim.to[1], `r${anim.id}`)
    }
  }

  let lifted = null
  const drawn = []
  for (const { sq, piece } of placed) {
    const [x, y] = squareXY(sq, orientation)
    if (dragging?.moved && sq === dragging.from) {
      lifted = (
        <use key="lifted" href={`#op-${piece}`} x={dragging.x - S / 2} y={dragging.y - S / 2} width={S} height={S} className="piece lifted" />
      )
      continue
    }
    const slide = slides.get(sq)
    drawn.push(
      <use
        key={slide ? slide.key : sq + piece}
        href={`#op-${piece}`}
        x={x}
        y={y}
        width={S}
        height={S}
        className={slide ? 'piece sliding' : 'piece'}
        style={slide ? ({ '--dx': `${slide.dx}px`, '--dy': `${slide.dy}px` } as CSSProperties) : undefined}
      />,
    )
  }

  const occupied = new Set(placed.map((p) => p.sq))
  const targets = selected ? [...new Set([...(legal.get(selected)?.values() ?? [])].map((t) => t.to))] : []

  return (
    <svg
      ref={svg}
      className={`board${canMove ? ' movable' : ''}${dragging?.moved ? ' dragging' : ''}`}
      viewBox={`0 0 ${8 * S} ${8 * S}`}
      role="img"
      aria-label={label ?? 'Chess board'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      <defs>
        <radialGradient id="op-check">
          <stop offset="0%" stopColor="#ff0000" stopOpacity="1" />
          <stop offset="25%" stopColor="#e70000" stopOpacity="1" />
          <stop offset="90%" stopColor="#a90000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {squares}
      {lastMove?.from && [square(lastMove.from, 'last-move'), square(lastMove.to, 'last-move')]}
      {marks.map((m) => square(m.sq, `mark mark-${m.tone}`, `m${m.sq}${m.tone}`))}
      {selected && square(selected, 'selected')}
      {dragging?.moved && dragging.over && square(dragging.over, 'drag-over')}
      {kingSq &&
        (() => {
          const [x, y] = squareXY(kingSq, orientation)
          return <circle cx={x + S / 2} cy={y + S / 2} r={S / 2} fill="url(#op-check)" />
        })()}
      {coords}
      {drawn}
      {targets.map((to) => {
        const [x, y] = squareXY(to, orientation)
        return occupied.has(to) ? (
          <circle key={`t${to}`} className="target capture" cx={x + S / 2} cy={y + S / 2} r={S / 2 - 5} />
        ) : (
          <circle key={`t${to}`} className="target" cx={x + S / 2} cy={y + S / 2} r={S * 0.15} />
        )
      })}
      <g className={hasFocus ? 'arrows has-focus' : 'arrows'}>
        {ordered.map((a) => (
          <Arrow key={a.key} a={a} orientation={orientation} />
        ))}
      </g>
      {lifted}
      {promotion &&
        (() => {
          const [x, y0] = squareXY(promotion.to, orientation)
          const step = y0 === 0 ? S : -S // from the edge towards the middle
          return (
            <g className="promotion" role="group" aria-label="Promote to">
              <rect
                width={8 * S}
                height={8 * S}
                className="promotion-shade"
                onPointerDown={(e) => {
                  e.stopPropagation()
                  setPromo(null)
                }}
              />
              {PROMOTIONS.map((p, i) => (
                <g
                  key={p}
                  className="promotion-choice"
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    choosePromotion(p)
                  }}
                >
                  <circle cx={x + S / 2} cy={y0 + i * step + S / 2} r={S / 2 - 3} />
                  <use href={`#op-${turn}${p}`} x={x} y={y0 + i * step} width={S} height={S} />
                </g>
              ))}
            </g>
          )
        })()}
    </svg>
  )
}

export const Board = memo(BoardImpl)
