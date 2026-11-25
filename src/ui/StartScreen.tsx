import { useMemo, useRef, useState, type DragEvent } from 'react'
import type { Color, ParseWarning } from '../pgn/types'
import { visibleBranches, type Repertoire } from '../repertoire'
import { SAMPLES } from '../sample'
import type { SavedSession } from '../session'
import { plural, sideName, timeAgo } from './format'
import { Logo } from './Logo'

export interface LoadedDoc {
  fileName: string
  text: string
  hash: string
  rep: Repertoire
  warnings: ParseWarning[]
  orientation: Color | null
}

interface Props {
  doc: LoadedDoc | null
  color: Color | null
  busy: boolean
  /** Parsing progress (0–1) while busy. */
  progress: number | null
  error: string | null
  saved: SavedSession | null
  onFile(file: File): void
  onText(text: string, fileName: string): void
  onColor(c: Color): void
  onStart(): void
  onResume(): void
  onDiscardSaved(): void
  onClear(): void
}

export function StartScreen(p: Props) {
  const [dragging, setDragging] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) p.onFile(file)
  }

  return (
    <div className="start">
      <header className="start-head">
        <div className="brand">
          <Logo />
          <span>OpenUp</span>
        </div>
      </header>

      <main className="start-main">
        <section className="hero">
          <h1>Trim your opening repertoire</h1>
          <p>
            Upload a PGN, then go through every position where it offers more than one move. Switch off the lines
            you don't want to learn and download a smaller PGN.
          </p>
        </section>

        {p.saved && !p.doc && (
          <section className="card resume">
            <div>
              <h2>Continue where you left off</h2>
              <p className="muted">
                <strong>{p.saved.fileName}</strong> · playing {sideName(p.saved.color)} ·{' '}
                {p.saved.summary.reviewed} of {plural(p.saved.summary.branches, 'branch point')} reviewed ·{' '}
                {p.saved.summary.lines} of {plural(p.saved.summary.originalLines, 'line')} kept · saved{' '}
                {timeAgo(p.saved.savedAt)}
              </p>
            </div>
            <div className="row-actions">
              <button className="btn primary" onClick={p.onResume} disabled={p.busy}>
                {p.busy ? `Restoring…${p.progress ? ` ${Math.round(p.progress * 100)}%` : ''}` : 'Continue'}
              </button>
              <button className="btn ghost" onClick={p.onDiscardSaved}>
                Discard
              </button>
            </div>
          </section>
        )}

        <section className="card step">
          <h2>
            <span className="step-no">1</span> Your PGN
          </h2>
          {p.doc ? (
            <FileSummary doc={p.doc} onClear={p.onClear} />
          ) : (
            <>
              <div
                className={`dropzone${dragging ? ' dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => input.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    input.current?.click()
                  }
                }}
              >
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                  <path
                    d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <strong>
                  {p.busy
                    ? `Reading…${p.progress ? ` ${Math.round(p.progress * 100)}%` : ''}`
                    : 'Drop a .pgn file here, or click to choose one'}
                </strong>
                <span className="muted">One game with variations, or a study with many chapters</span>
                <input
                  ref={input}
                  type="file"
                  accept=".pgn,.txt,application/x-chess-pgn,application/vnd.chess-pgn,text/plain"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) p.onFile(file)
                    e.target.value = ''
                  }}
                />
              </div>
              <div className="alt-sources">
                <button className="link" onClick={() => setPasting((v) => !v)}>
                  {pasting ? 'Hide the text box' : 'Paste PGN text instead'}
                </button>
                <span className="muted">or try a sample:</span>
                {SAMPLES.map((s) => (
                  <button key={s.id} className="chip" onClick={() => p.onText(s.pgn, s.fileName)}>
                    {s.label}
                  </button>
                ))}
              </div>
              {pasting && (
                <div className="paste">
                  <textarea
                    value={pasted}
                    onChange={(e) => setPasted(e.target.value)}
                    placeholder={'[Event "My repertoire"]\n\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 *'}
                    rows={7}
                    spellCheck={false}
                  />
                  <button
                    className="btn"
                    disabled={!pasted.trim()}
                    onClick={() => p.onText(pasted, 'pasted-repertoire.pgn')}
                  >
                    Read this PGN
                  </button>
                </div>
              )}
            </>
          )}
          {p.error && <p className="error">{p.error}</p>}
        </section>

        <section className={`card step${p.doc ? '' : ' disabled'}`}>
          <h2>
            <span className="step-no">2</span> Which side do you play?
          </h2>
          <div className="side-pick" role="radiogroup" aria-label="Your side">
            {(['w', 'b'] as const).map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={p.color === c}
                className={`side-btn${p.color === c ? ' selected' : ''}`}
                disabled={!p.doc}
                onClick={() => p.onColor(c)}
              >
                <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
                  <use href={`#op-${c}k`} />
                </svg>
                <span>
                  <strong>{sideName(c)}</strong>
                  <small>Board shown from {sideName(c)}'s side</small>
                </span>
              </button>
            ))}
          </div>
          {p.doc && <SideHint doc={p.doc} />}
          <div className="start-cta">
            <button className="btn primary big" disabled={!p.doc || !p.color} onClick={p.onStart}>
              Start reviewing →
            </button>
          </div>
        </section>

        <section className="how">
          <div>
            <strong>Walk through every branch.</strong>
            <span>The review follows the lines in book order, one branch point at a time.</span>
          </div>
          <div>
            <strong>Switch lines off.</strong>
            <span>Turning a move off removes everything after it. Undo is always one key away.</span>
          </div>
          <div>
            <strong>Download the result.</strong>
            <span>Comments, annotations and chapters are kept, so it imports cleanly anywhere.</span>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}

function FileSummary({ doc, onClear }: { doc: LoadedDoc; onClear(): void }) {
  const [open, setOpen] = useState(false)
  const branches = useMemo(() => visibleBranches(doc.rep, 'all', 'w').length, [doc])
  const o = doc.rep.original
  return (
    <div className="file-summary">
      <div className="file-line">
        <span className="file-icon" aria-hidden="true">
          ♞
        </span>
        <div>
          <strong>{doc.fileName}</strong>
          <div className="muted">
            {plural(o.chapters, 'game')} · {plural(o.moves, 'move')} · {plural(o.lines, 'line')} ·{' '}
            {plural(branches, 'branch point')}
          </div>
        </div>
        <button className="btn ghost small" onClick={onClear}>
          Change
        </button>
      </div>
      {doc.warnings.length > 0 && (
        <div className="warnings">
          <button className="link" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            ⚠ {plural(doc.warnings.length, 'problem')} found while reading{open ? '' : ' — show'}
          </button>
          {open && (
            <ul>
              {doc.warnings.slice(0, 100).map((w, i) => (
                <li key={i}>
                  {w.game != null && <span className="muted">Game {w.game} · </span>}
                  {w.line != null && <span className="muted">line {w.line}: </span>}
                  {w.message}
                </li>
              ))}
              {doc.warnings.length > 100 && <li className="muted">…and {doc.warnings.length - 100} more</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function SideHint({ doc }: { doc: LoadedDoc }) {
  const counts = useMemo(() => {
    const all = visibleBranches(doc.rep, 'all', 'w')
    const w = all.filter((n) => n.turn === 'w').length
    return { w, b: all.length - w }
  }, [doc])
  if (doc.orientation) {
    return <p className="hint">The file says it is a {sideName(doc.orientation)} repertoire.</p>
  }
  if (counts.w === counts.b) return null
  const guess: Color = counts.w < counts.b ? 'w' : 'b'
  return (
    <p className="hint">
      Hint: White has a choice at {plural(counts.w, 'position')} and Black at {counts.b}. It looks like a{' '}
      {sideName(guess)} repertoire.
    </p>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Runs entirely in your browser. Your files never leave your device.</span>
      <span>
        Analysis by{' '}
        <a href="https://github.com/official-stockfish/Stockfish" target="_blank" rel="noreferrer">
          Stockfish
        </a>{' '}
        (
        <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">
          stockfish.js
        </a>
        , <a href="./engine/COPYING.txt">GPLv3</a>)
      </span>
      <span>
        Chess pieces by{' '}
        <a href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard" target="_blank" rel="noreferrer">
          Cburnett
        </a>
        , <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>
      </span>
    </footer>
  )
}
