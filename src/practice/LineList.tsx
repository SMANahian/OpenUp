import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { shortLineText } from '../ui/format'
import type { PracticeLine } from './lines'
import { lineInfo, type LineStatus, type Progress } from './srs'

interface Props {
  lines: PracticeLine[]
  progress: Progress
  /** Chapter names, when the file has more than one chapter. */
  titles: string[] | null
  onPick(line: PracticeLine, status: LineStatus): void
}

/** Row height in px; must match `.ll-row` in the stylesheet. Rows are virtualised. */
const ROW = 32
const OVERSCAN = 8

const LABEL: Record<LineStatus, string> = { due: 'Due', new: 'New', learned: 'Learned' }

export function LineList({ lines, progress, titles, onPick }: Props) {
  const [open, setOpen] = useState(lines.length <= 60)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewHeight, setViewHeight] = useState(360)
  const box = useRef<HTMLDivElement>(null)
  const status = useMemo(() => {
    const now = Date.now()
    return lines.map((l) => lineInfo(l, progress, now).status)
  }, [lines, progress])

  useLayoutEffect(() => {
    if (box.current) setViewHeight(box.current.clientHeight)
  }, [open, lines.length])
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0
    setScrollTop(0)
  }, [lines])

  if (!lines.length) return null
  const first = Math.max(0, Math.floor(scrollTop / ROW) - OVERSCAN)
  const last = Math.min(lines.length, Math.ceil((scrollTop + viewHeight) / ROW) + OVERSCAN)

  return (
    <section className="card outline line-list">
      <button className="outline-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>
          All lines <span className="muted">({lines.length.toLocaleString()}) · click one to practice it</span>
        </span>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="ol-scroll" ref={box} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
          <ol style={{ height: lines.length * ROW }}>
            {lines.slice(first, last).map((line, k) => {
              const i = first + k
              const s = status[i]
              return (
                <li key={i} className="ll-row" style={{ top: i * ROW }}>
                  <button className="ll-item" onClick={() => onPick(line, s)} title={`Practice line ${i + 1}`}>
                    <span className={`ll-dot ${s}`} aria-hidden="true" />
                    <span className="ll-no muted">{i + 1}</span>
                    <span className="ol-label">{shortLineText(line.moves, 10)}</span>
                    {titles && <span className="ll-chapter muted">{titles[line.chapter]}</span>}
                    <span className={`ll-status ${s}`}>{LABEL[s]}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </section>
  )
}
