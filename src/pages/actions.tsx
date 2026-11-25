// Opening, filling and emptying the White/Black slots of both tools.

import { useCallback, useEffect, useRef, useState } from 'react'
import { guessSide, hashText, parseCached, unusable, type LoadedDoc } from '../doc'
import { exportPgn, reducedFileName } from '../export'
import type { Color, ParseResult, ParseWarning } from '../pgn/types'
import type { Progress } from '../practice/srs'
import { buildRepertoire, syncPositions, type Repertoire } from '../repertoire'
import { navigate } from '../router'
import {
  clearSlot,
  readMeta,
  readProgress,
  readReduceState,
  readSettings,
  readSlotInfo,
  readText,
  saveFile,
  store,
  type PracticeSettings,
  type ReduceState,
  type SlotInfo,
  type Tool,
} from '../storage/slots'
import { ask, confirm } from '../ui/dialogs'
import { sideName } from '../ui/format'
import type { ReviewPosition } from '../ui/ReviewScreen'

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const what = (tool: Tool) => (tool === 'reduce' ? 'repertoire' : 'practice file')

// ---- start pages ----------------------------------------------------------------------

/** Both slots of a tool, for its start page (undefined while loading). */
export function useSlotInfos(tool: Tool) {
  const [infos, setInfos] = useState<Record<Color, SlotInfo | null> | undefined>(undefined)
  const refresh = useCallback(async () => {
    const kv = store()
    const [w, b] = await Promise.all([readSlotInfo(kv, tool, 'w'), readSlotInfo(kv, tool, 'b')])
    setInfos({ w, b })
  }, [tool])
  useEffect(() => {
    void refresh()
  }, [refresh])
  return { infos, refresh }
}

export interface UploadStatus {
  busy: boolean
  /** Reading progress, 0–1. */
  progress: number | null
  error: string | null
}

const IDLE: UploadStatus = { busy: false, progress: null, error: null }

/** Reads a file for a slot, checks it, asks before replacing anything, saves it and opens the slot. */
export function useSlotUpload(tool: Tool) {
  const [status, setStatus] = useState<Record<Color, UploadStatus>>({ w: IDLE, b: IDLE })
  const runs = useRef<Record<Color, number>>({ w: 0, b: 0 })
  const set = (c: Color, s: UploadStatus) => setStatus((prev) => ({ ...prev, [c]: s }))

  /** Runs one load for a slot; a newer load for the same slot makes an older one stop. */
  const run = async (color: Color, task: (onProgress: (f: number) => void, live: () => boolean) => Promise<Color | null>) => {
    const id = ++runs.current[color]
    const live = () => id === runs.current[color]
    set(color, { busy: true, progress: 0, error: null })
    try {
      const target = await task((f) => live() && set(color, { busy: true, progress: f, error: null }), live)
      if (!live()) return
      set(color, IDLE)
      if (target) navigate({ page: tool, color: target })
    } catch (e) {
      if (live()) set(color, { ...IDLE, error: (e as Error).message })
    }
  }

  const upload = (color: Color, text: string, fileName: string) =>
    run(color, async (onProgress, live) => {
      const hash = hashText(text)
      let parsed: ParseResult
      try {
        parsed = await parseCached(text, hash, onProgress)
      } catch (e) {
        throw new Error(`Could not read this PGN: ${(e as Error).message}`)
      }
      if (!live()) return null
      const problem = unusable(parsed)
      if (problem) throw new Error(problem)
      const target = await chooseSide(color, parsed)
      if (!target || !(await confirmReplace(tool, target, fileName, hash))) return null
      await saveFile(store(), tool, target, fileName, text)
      return target
    })

  /** Practice: fills the slot with the reduced version of the same side's repertoire. */
  const fromReduce = (color: Color) =>
    run(color, async (onProgress) => {
      const opened = await openReduce(color, onProgress)
      if (!opened || 'error' in opened) throw new Error(opened?.error ?? 'Your repertoire could not be opened.')
      const name = reducedFileName(opened.doc.fileName)
      const { text } = exportPgn(opened.doc.rep, { mode: 'chapters', comments: true, nags: true }, name.replace(/\.pgn$/, ''))
      await saveFile(store(), 'practice', color, name, text)
      return color
    })

  return { status, upload, fromReduce }
}

/** When a file looks like the other side's repertoire, asks which slot it belongs in. */
async function chooseSide(color: Color, parsed: ParseResult): Promise<Color | null> {
  const guess = guessSide(parsed)
  if (!guess || guess.color === color) return color
  const looks = guess.color
  const id = await ask({
    title: `This looks like a ${sideName(looks)} repertoire`,
    body:
      guess.how === 'tag' ? (
        <p>The file says it is a {sideName(looks)} repertoire (its board is shown from {sideName(looks)}'s side).</p>
      ) : (
        <p>
          Most of the choices in it are {sideName(other(looks))}'s moves. That is how a {sideName(looks)} repertoire
          usually looks: one move of your own, and an answer to each of the opponent's tries.
        </p>
      ),
    choices: [
      { id: 'cancel', label: 'Cancel', kind: 'ghost' },
      { id: 'keep', label: `Keep it as ${sideName(color)}` },
      { id: 'switch', label: `Put it under ${sideName(looks)}`, kind: 'primary' },
    ],
  })
  return id === 'keep' ? color : id === 'switch' ? looks : null
}

async function confirmReplace(tool: Tool, color: Color, fileName: string, hash: string): Promise<boolean> {
  const meta = await readMeta(store(), tool, color)
  if (!meta || meta.hash === hash) return true
  return confirm({
    title: `Replace your ${sideName(color)} ${what(tool)}?`,
    body:
      tool === 'reduce' ? (
        <p>
          <strong>{meta.fileName}</strong> and your review of it will be replaced by <strong>{fileName}</strong>.
        </p>
      ) : (
        <p>
          <strong>{fileName}</strong> takes the place of <strong>{meta.fileName}</strong>. Moves that are in both files
          keep their practice progress.
        </p>
      ),
    ok: 'Replace',
    danger: tool === 'reduce',
  })
}

/** Asks, then forgets a slot's file and everything saved about it. */
export async function removeSlot(tool: Tool, color: Color): Promise<boolean> {
  const meta = await readMeta(store(), tool, color)
  if (!meta) return false
  const ok = await confirm({
    title: `Remove your ${sideName(color)} ${what(tool)}?`,
    body: (
      <p>
        <strong>{meta.fileName}</strong> and {tool === 'reduce' ? 'your review of it' : 'your practice progress'} will be
        deleted from this browser. The file on your computer isn't affected.
      </p>
    ),
    ok: 'Remove',
    danger: true,
  })
  if (ok) await clearSlot(store(), tool, color)
  return ok
}

/** Puts a reduced repertoire into practice for the same side, then opens practice. */
export async function sendToPractice(color: Color, text: string, fileName: string): Promise<void> {
  if (!(await confirmReplace('practice', color, fileName, hashText(text)))) return
  await saveFile(store(), 'practice', color, fileName, text)
  navigate({ page: 'practice', color })
}

// ---- opening a slot -------------------------------------------------------------------

export type Opened<T> = T | { error: string } | null

/** Applies saved review state to a freshly built repertoire (null when it doesn't fit). */
export function applyReduceState(rep: Repertoire, s: ReduceState, hash: string): ReviewPosition | null {
  if (s.hash !== hash || s.nodeCount !== rep.nodes.length) return null
  for (const id of s.disabled) if (rep.nodes[id]) rep.nodes[id].enabled = false
  syncPositions(rep)
  // Saves before positions were shared stored tree node ids.
  const positionOf = (id: number) => (s.format === 2 ? rep.positions[id] : rep.nodes[id]?.pos)
  for (const id of s.reviewed) {
    const p = positionOf(id)
    if (p) p.reviewed = true
  }
  const current = s.currentId != null ? (positionOf(s.currentId)?.id ?? null) : null
  return { currentId: current, filter: s.filter, order: s.order, atEnd: s.atEnd }
}

async function readSlotFile(tool: Tool, color: Color, onProgress?: (f: number) => void) {
  const kv = store()
  const meta = await readMeta(kv, tool, color)
  const text = meta && (await readText(kv, tool, color))
  if (!meta || text == null) return null
  const parsed = await parseCached(text, meta.hash, onProgress)
  return { meta, parsed, problem: unusable(parsed) }
}

/** The trimming review of a slot, with its saved progress applied. Null when the slot is empty. */
export async function openReduce(
  color: Color,
  onProgress?: (f: number) => void,
): Promise<Opened<{ doc: LoadedDoc; initial: ReviewPosition | null }>> {
  const file = await readSlotFile('reduce', color, onProgress)
  if (!file) return null
  if (file.problem) return { error: file.problem }
  const rep = buildRepertoire(file.parsed.games)
  const saved = await readReduceState(store(), color)
  const initial = saved ? applyReduceState(rep, saved, file.meta.hash) : null
  return { doc: { fileName: file.meta.fileName, hash: file.meta.hash, rep, warnings: file.parsed.warnings }, initial }
}

export interface PracticeDoc {
  fileName: string
  hash: string
  rep: Repertoire
  warnings: ParseWarning[]
  settings: PracticeSettings
  progress: Progress
}

export async function openPractice(color: Color, onProgress?: (f: number) => void): Promise<Opened<PracticeDoc>> {
  const file = await readSlotFile('practice', color, onProgress)
  if (!file) return null
  if (file.problem) return { error: file.problem }
  const kv = store()
  const [settings, progress] = await Promise.all([readSettings(kv, color), readProgress(kv, color)])
  return {
    fileName: file.meta.fileName,
    hash: file.meta.hash,
    rep: buildRepertoire(file.parsed.games),
    warnings: file.parsed.warnings,
    settings,
    progress,
  }
}
