// A practice file: its settings and progress, and the sessions played from it.

import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { PracticeDoc } from '../pages/actions'
import type { Color } from '../pgn/types'
import { resetProgress, saveProgress, saveSettings, store, type PracticeSettings } from '../storage/slots'
import { AppHeader, Footer } from '../ui/Chrome'
import { confirm } from '../ui/dialogs'
import { plural, sideName, timeAgo } from '../ui/format'
import { LearnBar } from '../ui/SlotCard'
import { Warnings } from '../ui/Warnings'
import { LineList } from './LineList'
import { buildLines, deepestMove, type PracticeLine } from './lines'
import { answer, countLines, extraLine, nextLine, summarize, type Outcome, type Pick, type Progress } from './srs'
import { Trainer } from './Trainer'

interface Props {
  color: Color
  doc: PracticeDoc
  onBack(): void
}

export function PracticeScreen({ color, doc, onBack }: Props) {
  const { rep } = doc
  const [settings, setSettings] = useState<PracticeSettings>(doc.settings)
  const [progress, setProgress] = useState<Progress>(doc.progress)
  const [running, setRunning] = useState<Pick | null>(null)
  // Lines follow the settings a moment later, so dragging the depth slider stays smooth.
  const wanted = useDeferredValue(settings)
  const lines = useMemo(
    () => buildLines(rep, { color, maxMove: wanted.maxMove, chapters: wanted.chapters }),
    [rep, color, wanted.maxMove, wanted.chapters],
  )

  useEffect(() => {
    void saveSettings(store(), color, settings)
  }, [color, settings])

  // Progress (and the counts on the start page) are saved shortly after each answer, and
  // whatever is still waiting when the page is hidden or left.
  const pending = useRef<{ progress: Progress; lines: PracticeLine[] } | null>(null)
  const flush = useEffectEvent(() => {
    const p = pending.current
    if (!p) return
    pending.current = null
    void saveProgress(store(), color, p.progress, summarize(p.lines, p.progress, Date.now()))
  })
  useEffect(() => {
    pending.current = { progress, lines }
    const t = setTimeout(() => flush(), 400)
    return () => clearTimeout(t)
  }, [progress, lines])
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [])

  const record = (card: string, outcome: Outcome) =>
    setProgress((p) => ({ ...p, [card]: answer(p[card], outcome, Date.now()) }))

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset your practice progress?',
      body: <p>Every move in your {sideName(color)} practice file will be new again.</p>,
      ok: 'Reset',
      danger: true,
    })
    if (!ok) return
    pending.current = null
    await resetProgress(store(), color)
    setProgress({})
  }

  if (running) {
    return (
      <Trainer
        color={color}
        doc={doc}
        lines={lines}
        progress={progress}
        settings={settings}
        first={running}
        onAnswer={record}
        onExit={() => setRunning(null)}
      />
    )
  }
  return (
    <Setup
      color={color}
      doc={doc}
      settings={settings}
      onSettings={setSettings}
      lines={lines}
      stale={wanted !== settings}
      progress={progress}
      onStart={setRunning}
      onBack={onBack}
      onReset={reset}
    />
  )
}

interface SetupProps {
  color: Color
  doc: PracticeDoc
  settings: PracticeSettings
  onSettings(s: PracticeSettings): void
  lines: PracticeLine[]
  /** The lines are still being worked out for new settings. */
  stale: boolean
  progress: Progress
  onStart(p: Pick): void
  onBack(): void
  onReset(): void
}

function Setup({ color, doc, settings, onSettings, lines, stale, progress, onStart, onBack, onReset }: SetupProps) {
  const { rep } = doc
  const deepest = deepestMove(rep)
  const depth = Math.min(settings.maxMove ?? deepest, deepest)
  const chapters = rep.games.length
  const counts = useMemo(() => {
    const now = Date.now()
    return countLines(summarize(lines, progress, now).lines, now)
  }, [lines, progress])
  const first = useMemo(() => nextLine(lines, progress, Date.now(), null), [lines, progress])
  const touched = Object.keys(progress).length > 0

  const start = () => {
    const p = first ?? extraLine(lines, progress, [])
    if (p) onStart(p)
  }
  const label =
    first?.reason === 'due'
      ? `Review ${plural(counts.due, 'due line')}`
      : first?.reason === 'new'
        ? counts.learned + counts.due
          ? 'Learn the next line'
          : 'Start learning'
        : 'Practice anyway'

  const setDepth = (v: number) => onSettings({ ...settings, maxMove: v >= deepest ? null : v })
  const toggleChapter = (i: number) => {
    const current = settings.chapters ?? rep.games.map((_, j) => j)
    const nextSet = current.includes(i) ? current.filter((c) => c !== i) : [...current, i].sort((a, b) => a - b)
    onSettings({ ...settings, chapters: nextSet.length === chapters ? null : nextSet })
  }

  return (
    <div className="start practice-setup">
      <AppHeader page="practice" />
      <main className="start-main">
        <section className="setup-head">
          <svg className="slot-king" viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
            <use href={`#op-${color}k`} />
          </svg>
          <div className="setup-title">
            <h1>Practice {sideName(color)}</h1>
            <span className="muted">{doc.fileName}</span>
          </div>
          <button className="btn ghost" onClick={onBack}>
            ← All practice files
          </button>
        </section>
        <Warnings warnings={doc.warnings} />

        <div className="setup-grid">
          <section className="card setup-card">
            <h2>Your progress</h2>
            <div className="counts" aria-live="polite">
              <Count n={counts.due} label="due" tone="due" />
              <Count n={counts.fresh} label="new" />
              <Count n={counts.learned} label="learned" tone="learned" />
              <span className="muted">of {plural(counts.total, 'line')}</span>
            </div>
            <LearnBar counts={counts} />
            {!first && counts.total > 0 && (
              <p className="muted small">
                Nothing is due{Number.isFinite(counts.nextDue) ? `; the next review is ${timeAgo(counts.nextDue)}` : ''}.
              </p>
            )}
            <button className="btn primary big" onClick={start} disabled={!lines.length || stale}>
              {label} →
            </button>
            {counts.total === 0 && !stale && (
              <p className="warn">
                {settings.chapters?.length === 0
                  ? 'Pick at least one chapter.'
                  : `There are no ${sideName(color)} moves to practice in this file at this depth.`}
              </p>
            )}
          </section>

          <section className="card setup-card">
            <h2>What to practice</h2>
            <label className="depth">
              <span>
                Up to move <strong>{settings.maxMove == null ? `${deepest} (whole lines)` : depth}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={deepest}
                value={depth}
                onChange={(e) => setDepth(Number(e.target.value))}
                aria-valuetext={settings.maxMove == null ? 'whole lines' : `move ${depth}`}
              />
              <span className="depth-presets">
                {[6, 10, 15]
                  .filter((n) => n < deepest)
                  .map((n) => (
                    <button key={n} className={`chip${settings.maxMove === n ? ' on' : ''}`} onClick={() => setDepth(n)}>
                      {n}
                    </button>
                  ))}
                <button className={`chip${settings.maxMove == null ? ' on' : ''}`} onClick={() => setDepth(deepest)}>
                  Whole lines
                </button>
              </span>
            </label>

            {chapters > 1 && (
              <details className="chapters">
                <summary>
                  Chapters:{' '}
                  <strong>{settings.chapters ? `${settings.chapters.length} of ${chapters}` : `all ${chapters}`}</strong>
                </summary>
                <div className="chapter-list">
                  <div className="chapter-bulk">
                    <button className="link" onClick={() => onSettings({ ...settings, chapters: null })}>
                      All
                    </button>
                    <button className="link" onClick={() => onSettings({ ...settings, chapters: [] })}>
                      None
                    </button>
                  </div>
                  {rep.titles.map((t, i) => (
                    <label key={i}>
                      <input
                        type="checkbox"
                        checked={!settings.chapters || settings.chapters.includes(i)}
                        onChange={() => toggleChapter(i)}
                      />
                      <span>{t}</span>
                    </label>
                  ))}
                </div>
              </details>
            )}

            <label className="check">
              <input
                type="checkbox"
                checked={settings.showNew}
                onChange={(e) => onSettings({ ...settings, showNew: e.target.checked })}
              />
              <span>
                Show me a new move before asking for it
                <span className="muted small"> (off: guess first; a wrong guess shows the move)</span>
              </span>
            </label>
          </section>
        </div>

        <LineList
          lines={lines}
          progress={progress}
          titles={chapters > 1 ? rep.titles : null}
          onPick={(line, status) => onStart({ line, reason: status === 'learned' ? 'extra' : status })}
        />

        {touched && (
          <p className="muted small reset-row">
            <button className="link danger-text" onClick={onReset}>
              Reset progress for this file
            </button>
          </p>
        )}
      </main>
      <Footer />
    </div>
  )
}

function Count({ n, label, tone }: { n: number; label: string; tone?: 'due' | 'learned' }) {
  return (
    <span className={`count${tone ? ` ${tone}` : ''}`}>
      <strong>{n.toLocaleString()}</strong> {label}
    </span>
  )
}
