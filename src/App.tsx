import { useRef, useState } from 'react'
import { readPgnFile } from './load'
import { detectOrientation } from './pgn/headers'
import { parsePgnAsync } from './pgn/parse'
import type { Color } from './pgn/types'
import { buildRepertoire, syncPositions } from './repertoire'
import { clearSession, hashText, loadSession } from './session'
import { PieceSprite } from './ui/Logo'
import { ReviewScreen, type ReviewPosition } from './ui/ReviewScreen'
import { StartScreen, type LoadedDoc } from './ui/StartScreen'

async function readDoc(
  text: string,
  fileName: string,
  onProgress?: (fraction: number) => void,
): Promise<LoadedDoc | string> {
  const parsed = await parsePgnAsync(text, onProgress)
  if (!parsed.games.length) return 'No games found. Is this a PGN file?'
  if (!parsed.games.some((g) => g.root.children.length)) return 'This PGN has no moves in it.'
  return {
    fileName,
    text,
    hash: hashText(text),
    rep: buildRepertoire(parsed.games),
    warnings: parsed.warnings,
    orientation: detectOrientation(parsed.games),
  }
}

export function App() {
  const [doc, setDoc] = useState<LoadedDoc | null>(null)
  const [color, setColor] = useState<Color | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [initial, setInitial] = useState<ReviewPosition | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(() => loadSession())
  // Only the latest load may finish (a second click while a big file is parsing wins).
  const loadId = useRef(0)

  const run = async (task: (onProgress: (f: number) => void) => Promise<void>) => {
    const id = ++loadId.current
    setBusy(true)
    setError(null)
    setProgress(0)
    try {
      await task((f) => id === loadId.current && setProgress(f))
    } catch (e) {
      if (id === loadId.current) setError(`Could not read this PGN: ${(e as Error).message}`)
    } finally {
      if (id === loadId.current) {
        setBusy(false)
        setProgress(null)
      }
    }
  }

  const applyText = async (text: string, fileName: string, onProgress: (f: number) => void) => {
    const id = loadId.current
    const result = await readDoc(text, fileName, onProgress)
    if (id !== loadId.current) return
    if (typeof result === 'string') setError(result)
    else {
      setDoc(result)
      setColor(result.orientation)
    }
  }

  const loadText = (text: string, fileName: string) => run((onProgress) => applyText(text, fileName, onProgress))
  const loadFile = (file: File) =>
    run(async (onProgress) => applyText(await readPgnFile(file), file.name, onProgress))

  const resume = () =>
    run(async (onProgress) => {
      if (!saved) return
      const { session, text } = saved
      const result = await readDoc(text, session.fileName, onProgress)
      if (typeof result === 'string' || result.rep.nodes.length !== session.nodeCount) {
        clearSession()
        setSaved(null)
        setError('The saved review could not be restored. Please load the file again.')
        return
      }
      const rep = result.rep
      for (const id of session.disabled) if (rep.nodes[id]) rep.nodes[id].enabled = false
      syncPositions(rep)
      // Older saves stored tree node ids for the current and reviewed branch points.
      const positionOf = (id: number) => (session.format === 2 ? rep.positions[id] : rep.nodes[id]?.pos)
      for (const id of session.reviewed) {
        const p = positionOf(id)
        if (p) p.reviewed = true
      }
      const current = session.currentId != null ? (positionOf(session.currentId)?.id ?? null) : null
      setDoc(result)
      setColor(session.color)
      setInitial({ currentId: current, filter: session.filter, order: session.order, atEnd: session.atEnd })
      setReviewing(true)
    })

  const backToStart = () => {
    setReviewing(false)
    setDoc(null)
    setColor(null)
    setInitial(null)
    setError(null)
    setSaved(loadSession())
  }

  return (
    <>
      <PieceSprite />
      {reviewing && doc && color ? (
        <ReviewScreen key={doc.hash} doc={doc} color={color} initial={initial} onColor={setColor} onNewFile={backToStart} />
      ) : (
        <StartScreen
          doc={doc}
          color={color}
          busy={busy}
          progress={progress}
          error={error}
          saved={saved?.session ?? null}
          onFile={loadFile}
          onText={loadText}
          onColor={setColor}
          onStart={() => {
            setInitial(null)
            setReviewing(true)
          }}
          onResume={resume}
          onDiscardSaved={() => {
            clearSession()
            setSaved(null)
          }}
          onClear={() => {
            setDoc(null)
            setColor(null)
            setError(null)
          }}
        />
      )}
    </>
  )
}
