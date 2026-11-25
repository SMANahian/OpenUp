import { useEffect, useMemo, useRef, useState } from 'react'
import { exportPgn, reducedFileName, type ExportOptions } from '../export'
import { chapterSurvival, type Repertoire } from '../repertoire'
import { formatSize, plural } from './format'

interface Props {
  rep: Repertoire
  fileName: string
  /** Event name of the game when chapters are merged. */
  title: string
  /** Sends this exact text to Practice. */
  onPractice(text: string): void
  onClose(): void
}

const PREVIEW_CHARS = 12000

export function DownloadDialog({ rep, fileName, title, onPractice, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [mode, setMode] = useState<ExportOptions['mode']>('chapters')
  const [comments, setComments] = useState(true)
  const [nags, setNags] = useState(true)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  const result = useMemo(() => exportPgn(rep, { mode, comments, nags }, title), [rep, mode, comments, nags, title])
  const keptChapters = useMemo(() => chapterSurvival(rep).filter(Boolean).length, [rep])
  const bytes = useMemo(() => new Blob([result.text]).size, [result])
  const outName = reducedFileName(fileName)

  const download = () => {
    const blob = new Blob([result.text], { type: 'application/x-chess-pgn;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = outName
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(result.text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = result.text
      ref.current?.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close()
      }}
      aria-labelledby="dl-title"
    >
      <div className="dialog-inner">
        <header className="dialog-head">
          <h2 id="dl-title">Download the reduced PGN</h2>
          <button className="btn ghost icon" onClick={() => ref.current?.close()} aria-label="Close">
            ✕
          </button>
        </header>

        <p className="dl-summary">
          {plural(result.lines, 'line')} in {plural(result.games, 'game')} · {formatSize(bytes)}
        </p>

        <div className="dl-options">
          {rep.games.length > 1 && (
            <fieldset>
              <legend>Layout</legend>
              <label>
                <input type="radio" name="mode" checked={mode === 'chapters'} onChange={() => setMode('chapters')} />
                <span>
                  Keep the chapters as separate games{' '}
                  <span className="muted">
                    ({keptChapters} of {rep.games.length} still have lines)
                  </span>
                </span>
              </label>
              <label>
                <input type="radio" name="mode" checked={mode === 'merged'} onChange={() => setMode('merged')} />
                <span>Merge everything into one game with variations</span>
              </label>
            </fieldset>
          )}
          <fieldset>
            <legend>Include</legend>
            <label>
              <input type="checkbox" checked={comments} onChange={(e) => setComments(e.target.checked)} />
              <span>Comments</span>
            </label>
            <label>
              <input type="checkbox" checked={nags} onChange={(e) => setNags(e.target.checked)} />
              <span>Annotation symbols (!, ?, ±…)</span>
            </label>
          </fieldset>
        </div>

        <pre className="pgn-preview" tabIndex={0} aria-label="Preview">
          {result.text.length > PREVIEW_CHARS ? `${result.text.slice(0, PREVIEW_CHARS)}\n…` : result.text}
        </pre>

        <footer className="dialog-foot">
          <button className="btn ghost" onClick={copy}>
            {copied ? 'Copied ✓' : 'Copy to clipboard'}
          </button>
          <button className="btn" onClick={() => onPractice(result.text)} title="Practice this version of the repertoire">
            Practice it
          </button>
          <button className="btn primary" onClick={download}>
            Download {outName}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
