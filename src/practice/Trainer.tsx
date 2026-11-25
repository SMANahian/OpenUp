// One practice session: a line at a time, you play your moves and the book plays the rest.

import { Chess } from 'chess.js'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { PracticeDoc } from '../pages/actions'
import type { Color } from '../pgn/types'
import { moveComments, uciOf, type RNode } from '../repertoire'
import type { PracticeSettings } from '../storage/slots'
import { Board, type BoardAnim, type BoardArrow, type SquareMark } from '../ui/Board'
import { Footer } from '../ui/Chrome'
import { lineText, moveText, plural, sideName, timeAgo } from '../ui/format'
import { Logo } from '../ui/Logo'
import { positionBefore, type PracticeLine } from './lines'
import { countLines, extraLine, nextLine, summarize, type Outcome, type Pick, type PickReason, type Progress } from './srs'

interface Props {
  color: Color
  doc: PracticeDoc
  lines: PracticeLine[]
  progress: Progress
  settings: PracticeSettings
  first: Pick
  onAnswer(card: string, outcome: Outcome): void
  onExit(): void
}

type Feedback =
  | { kind: 'right'; san: string; learned: boolean; clean: boolean }
  | { kind: 'wrong'; san: string; reveal: boolean }
  | { kind: 'other'; san: string }

interface Flash {
  fen: string
  from: string
  to: string
  tone: 'wrong' | 'other'
}

/** Pause before the book plays the opponent's move, and how long a wrong move stays on the board. */
const OPPONENT_DELAY = 450
const FIRST_DELAY = 650
const FLASH_TIME = 700

const REASON_LABEL: Record<PickReason, string> = { new: 'New line', due: 'Review', extra: 'Extra practice' }

export function Trainer({ color, doc, lines, progress, settings, first, onAnswer, onExit }: Props) {
  const [pick, setPick] = useState(first)
  const [ply, setPly] = useState(0)
  /** For the move being asked: 1 = the piece to move is shown, 2 = the move is shown. */
  const [hint, setHint] = useState(0)
  /** A wrong move or a hint at the move being asked. */
  const [missed, setMissed] = useState(false)
  const [tries, setTries] = useState(0)
  /** Indices of the moves in this line you got wrong or needed a hint for. */
  const [slips, setSlips] = useState<number[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [flash, setFlash] = useState<Flash | null>(null)
  const [anim, setAnim] = useState<BoardAnim | null>(null)
  const [caughtUp, setCaughtUp] = useState(false)
  const [extra, setExtra] = useState(false)
  const [session, setSession] = useState({ lines: 0, clean: 0 })
  const recent = useRef<PracticeLine[]>([])
  const animId = useRef(0)
  const flashTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  const line = pick.line
  const done = ply >= line.moves.length
  const next: RNode | null = done ? null : line.moves[ply]
  const yourTurn = !!next && next.color === color
  const position = positionBefore(line, ply)
  const fen = ply === 0 ? line.start.fen : line.moves[ply - 1].fen
  const card = yourTurn ? line.cards[line.mine.indexOf(ply)] : null
  /** A move you have never seen is shown before you are asked for it. */
  const showing = !!card && !progress[card] && settings.showNew
  const shownHint = showing ? 2 : hint
  const counts = useMemo(() => {
    const now = Date.now()
    return countLines(summarize(lines, progress, now).lines, now)
  }, [lines, progress])

  // ---- moving through the line ---------------------------------------------------------

  const start = (p: Pick) => {
    clearTimeout(flashTimer.current)
    setPick(p)
    setPly(0)
    setAnim(null)
    setFlash(null)
    setFeedback(null)
    setHint(0)
    setMissed(false)
    setTries(0)
    setSlips([])
    setCaughtUp(false)
  }

  const advance = (moved: BoardAnim) => {
    setPly(ply + 1)
    setAnim(moved)
    setHint(0)
    setMissed(false)
    setTries(0)
    if (ply + 1 >= line.moves.length) {
      recent.current = [line, ...recent.current.filter((l) => l !== line)].slice(0, 5)
      setSession((s) => ({ lines: s.lines + 1, clean: s.clean + (slips.length ? 0 : 1) }))
    }
  }

  const nextRound = () => {
    const p = nextLine(lines, progress, Date.now(), line) ?? (extra ? extraLine(lines, progress, recent.current) : null)
    if (p) start(p)
    else setCaughtUp(true)
  }

  const keepGoing = () => {
    setExtra(true)
    const p = nextLine(lines, progress, Date.now(), line) ?? extraLine(lines, progress, recent.current)
    if (p) start(p)
  }

  const again = () => start({ line, reason: pick.reason })

  // The book plays the opponent's moves after a short pause.
  const bookMove = useEffectEvent(() => {
    if (!next || yourTurn) return
    advance({ id: ++animId.current, from: next.from, to: next.to })
    setFeedback(null)
  })
  useEffect(() => {
    if (done || yourTurn || caughtUp) return
    const t = setTimeout(() => bookMove(), ply === 0 ? FIRST_DELAY : OPPONENT_DELAY)
    return () => clearTimeout(t)
  }, [pick, ply, done, yourTurn, caughtUp])

  const slip = () => {
    setMissed(true)
    setSlips((s) => (s.includes(ply) ? s : [...s, ply]))
  }

  /** Shows a move that isn't the one asked for, then takes it back. */
  const showFlash = (f: Flash) => {
    clearTimeout(flashTimer.current)
    setFlash(f)
    setAnim({ id: ++animId.current, from: f.from, to: f.to })
    flashTimer.current = window.setTimeout(() => {
      setFlash(null)
      setAnim({ id: ++animId.current, from: f.to, to: f.from })
    }, FLASH_TIME)
  }

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!next || !yourTurn || flash || !card) return
    let san: string
    let after: string
    try {
      const chess = new Chess(fen)
      san = chess.move({ from, to, promotion }).san
      after = chess.fen()
    } catch {
      return
    }
    const uci = from + to + (promotion ?? '')
    if (uci === uciOf(next)) {
      const outcome: Outcome = showing ? 'learned' : missed || hint > 0 ? 'wrong' : 'right'
      onAnswer(card, outcome)
      setFeedback({ kind: 'right', san, learned: showing, clean: outcome === 'right' })
      advance({ id: ++animId.current, from, to })
      return
    }
    const alsoMine = position.moves.some((m) => m.color === color && uciOf(m) === uci)
    showFlash({ fen: after, from, to, tone: alsoMine ? 'other' : 'wrong' })
    if (alsoMine) {
      setFeedback({ kind: 'other', san })
      return
    }
    const t = tries + 1
    setTries(t)
    if (!showing) slip()
    if (t >= 2 && !showing) setHint(2)
    setFeedback({ kind: 'wrong', san, reveal: showing || t >= 2 })
  }

  const giveHint = () => {
    if (!yourTurn || showing || flash || hint >= 2) return
    setHint(hint + 1)
    slip()
  }

  // ---- keyboard -------------------------------------------------------------------------

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || caughtUp) return
    const t = e.target as HTMLElement | null
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return
    // A focused button handles Enter and Space itself.
    if (t?.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return
    if (done && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
      e.preventDefault()
      nextRound()
    } else if (e.key === 'h' || e.key === 'H') giveHint()
    else if (e.key === 'r' || e.key === 'R') again()
  })
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // ---- board ----------------------------------------------------------------------------

  const shownFen = flash ? flash.fen : fen
  const inCheck = useMemo(() => {
    try {
      return new Chess(shownFen).inCheck()
    } catch {
      return false
    }
  }, [shownFen])
  const last = ply > 0 ? line.moves[ply - 1] : null
  const arrows: BoardArrow[] =
    next && yourTurn && !flash && shownHint >= 2 ? [{ key: 'hint', from: next.from, to: next.to, tone: 'hint' }] : []
  const marks: SquareMark[] = []
  if (next && yourTurn && !flash && shownHint === 1) marks.push({ sq: next.from, tone: 'hint' })
  if (flash) marks.push({ sq: flash.to, tone: flash.tone })

  const multiChapter = doc.rep.games.length > 1
  const comments = last && !flash ? moveComments(last) : []
  const joined = line.joins ? joinedLine(lines, line) : null

  return (
    <div className="review practice">
      <header className="topbar">
        <a className="brand small" href="#/practice" title="Your practice files">
          <Logo size={24} />
          <span>OpenUp</span>
        </a>
        <span className="side-chip">
          <svg viewBox="0 0 40 40" width="18" height="18" aria-hidden="true">
            <use href={`#op-${color}k`} />
          </svg>
          {sideName(color)}
        </span>
        <span className="file-chip" title={doc.fileName}>
          {doc.fileName}
        </span>
        <div className="stats" aria-label="Lines">
          <span className="stat">
            <strong className={counts.due ? 'due-text' : undefined}>{counts.due}</strong>
            <span className="muted"> due</span>
          </span>
          <span className="stat">
            <strong>{counts.fresh}</strong>
            <span className="muted"> new</span>
          </span>
          <span className="stat">
            <strong className="learned-text">{counts.learned}</strong>
            <span className="muted"> / {counts.total} learned</span>
          </span>
        </div>
        <div className="top-actions">
          <button className="btn" onClick={onExit} title="Back to the overview of this file">
            End session
          </button>
        </div>
      </header>

      <main className="review-main">
        <section className="board-col">
          <div className="board-wrap">
            <Board
              fen={shownFen}
              orientation={color}
              lastMove={flash ? { from: flash.from, to: flash.to } : last?.from ? { from: last.from, to: last.to } : null}
              arrows={arrows}
              marks={marks}
              check={inCheck}
              movable={yourTurn && !flash && !caughtUp ? color : null}
              onMove={onMove}
              anim={anim}
              label="Practice board"
            />
          </div>
          <MoveList line={line} ply={ply} color={color} slips={slips} asking={yourTurn && !caughtUp} />
        </section>

        <section className="panel-col">
          {caughtUp ? (
            <CaughtUp counts={counts} onMore={keepGoing} onExit={onExit} />
          ) : (
            <div className="card round" aria-live="polite">
              <div className="round-head">
                <span className={`badge reason-${pick.reason}`}>{REASON_LABEL[pick.reason]}</span>
                <span className="muted">
                  Line {line.index + 1} of {lines.length}
                  {multiChapter && <> · {doc.rep.titles[line.chapter]}</>}
                </span>
              </div>

              {done ? (
                <div className="round-done">
                  <h2>{slips.length ? 'Line complete' : '✓ Line complete'}</h2>
                  <p>
                    {slips.length ? (
                      <>
                        {plural(slips.length, 'move')} to work on:{' '}
                        <strong>{slips.map((i) => moveText(line.moves[i])).join(', ')}</strong>.{' '}
                        {slips.length === 1 ? 'It comes' : 'They come'} back soon.
                      </>
                    ) : (
                      'No mistakes.'
                    )}
                  </p>
                  {joined && (
                    <p className="muted">
                      This move order reaches the position after <strong>{joined}</strong>, which goes on in another line.
                    </p>
                  )}
                  <div className="row-actions">
                    <button className="btn primary" onClick={nextRound} autoFocus>
                      Next line →
                    </button>
                    <button className="btn" onClick={again} title="Play this line again (R)">
                      Again
                    </button>
                  </div>
                </div>
              ) : (
                <Status
                  feedback={feedback}
                  flash={flash}
                  yourTurn={yourTurn}
                  next={next}
                  showing={showing}
                  hint={shownHint}
                  color={color}
                />
              )}

              {comments.length > 0 && (
                <div className="round-comments">
                  {comments.slice(0, 3).map((c, i) => (
                    <p key={i} className="context">
                      {c}
                    </p>
                  ))}
                </div>
              )}

              {!done && (
                <div className="row-actions round-actions">
                  <button className="btn" onClick={giveHint} disabled={!yourTurn || showing || !!flash || hint >= 2} title="Hint (H)">
                    {hint === 0 ? 'Hint' : 'Show the move'}
                  </button>
                  <button className="btn ghost" onClick={again} disabled={ply === 0} title="Start this line again (R)">
                    Restart line
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="card session">
            <span>
              This session: <strong>{plural(session.lines, 'line')}</strong>
              {session.lines > 0 && <span className="muted"> · {session.clean} without mistakes</span>}
            </span>
            <span className="muted small">
              {settings.maxMove ? `Up to move ${settings.maxMove}` : 'Whole lines'}
              {settings.showNew ? ' · new moves shown first' : ''}
            </span>
          </div>

          <div className="shortcuts muted">
            <span>
              Drag or click to move · <kbd>H</kbd> hint · <kbd>R</kbd> restart
            </span>
            <span>
              <kbd>Enter</kbd> next line
            </span>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}

function Status({
  feedback,
  flash,
  yourTurn,
  next,
  showing,
  hint,
  color,
}: {
  feedback: Feedback | null
  flash: Flash | null
  yourTurn: boolean
  next: RNode | null
  showing: boolean
  hint: number
  color: Color
}) {
  const result =
    feedback?.kind === 'right' ? (
      <p className="status-result right">
        ✓ {feedback.san}
        {feedback.learned ? ' — learned' : feedback.clean ? '' : ' — it comes back soon'}
      </p>
    ) : feedback?.kind === 'wrong' ? (
      <p className="status-result wrong">
        ✗ {feedback.san} isn't in your repertoire here.{' '}
        {feedback.reveal ? 'Play the move shown on the board.' : 'Try again.'}
      </p>
    ) : feedback?.kind === 'other' ? (
      <p className="status-result other">
        {feedback.san} is in your repertoire too, but this line goes on with another move. What else do you play here?
      </p>
    ) : null

  let prompt
  if (!next || flash) prompt = null
  else if (!yourTurn) prompt = <p className="status-prompt muted">{sideName(color === 'w' ? 'b' : 'w')} is playing…</p>
  else if (showing)
    prompt = (
      <p className="status-prompt">
        <span className="badge reason-new">New move</span> Play <strong>{moveText(next)}</strong>, shown by the arrow.
      </p>
    )
  else if (hint === 2)
    prompt = (
      <p className="status-prompt">
        Play <strong>{moveText(next)}</strong>.
      </p>
    )
  else if (hint === 1) prompt = <p className="status-prompt">Your move. Hint: move the highlighted piece.</p>
  else prompt = <p className="status-prompt">Your move.</p>

  return (
    <div className="status">
      {result}
      {prompt}
    </div>
  )
}

/** The moves of the line so far; the one you are asked for is a "?". */
function MoveList({ line, ply, color, slips, asking }: { line: PracticeLine; ply: number; color: Color; slips: number[]; asking: boolean }) {
  const shown = line.moves.slice(0, ply)
  return (
    <div className="pathbar practice-moves" aria-label="Moves so far">
      {shown.length === 0 && !asking && <span className="muted">Starting position</span>}
      {shown.map((m, i) => (
        <span
          key={i}
          className={`pm${m.color === color ? ' mine' : ''}${slips.includes(i) ? ' slipped' : ''}${i === ply - 1 ? ' here' : ''}`}
        >
          {moveText(m, i === 0 || m.color === 'w')}
        </span>
      ))}
      {asking && ply < line.moves.length && (
        <span className="pm ask">{line.moves[ply].color === 'w' ? `${line.moves[ply].moveNo}.?` : `${line.moves[ply].moveNo}…?`}</span>
      )}
    </div>
  )
}

function CaughtUp({
  counts,
  onMore,
  onExit,
}: {
  counts: { total: number; nextDue: number; fresh: number }
  onMore(): void
  onExit(): void
}) {
  return (
    <div className="card round caught-up">
      <h2>All caught up</h2>
      <p>
        You have seen every line at this depth and nothing is due.
        {Number.isFinite(counts.nextDue) && <> The next review is {timeAgo(counts.nextDue)}.</>}
      </p>
      <div className="row-actions">
        <button className="btn primary" onClick={onMore}>
          Keep practicing
        </button>
        <button className="btn" onClick={onExit}>
          Back to the overview
        </button>
      </div>
      <p className="muted small">Extra practice goes through your weakest lines first. It doesn't move reviews forward.</p>
    </div>
  )
}

/** The moves of the earlier line up to the position this line runs into. */
function joinedLine(lines: PracticeLine[], line: PracticeLine): string | null {
  for (const other of lines) {
    if (other === line) continue
    const i = other.moves.findIndex((m) => m.pos === line.joins)
    if (i >= 0) return lineText(other.moves.slice(0, i + 1))
  }
  return null
}
