// Autosave to localStorage so a reload doesn't lose a half-finished review.
// The PGN text is stored once; the small review state is saved on every change.

import type { Color } from './pgn/types'
import type { Order, SideFilter } from './repertoire'

const STATE_KEY = 'openup.session.v1'
const TEXT_KEY = 'openup.pgn.v1'

export interface SavedSession {
  /** 2: `currentId` and `reviewed` are position ids. Missing (older saves): tree node ids. */
  format?: 2
  fileName: string
  hash: string
  nodeCount: number
  color: Color
  filter: SideFilter
  order?: Order
  currentId: number | null
  atEnd: boolean
  disabled: number[]
  reviewed: number[]
  savedAt: number
  summary: { reviewed: number; branches: number; lines: number; originalLines: number }
}

/** FNV-1a, enough to tell whether the stored text belongs to the stored state. */
export function hashText(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16) + ':' + text.length
}

export function loadSession(): { session: SavedSession; text: string } | null {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    const text = localStorage.getItem(TEXT_KEY)
    if (!raw || text == null) return null
    const session = JSON.parse(raw) as SavedSession
    if (session.hash !== hashText(text)) return null
    return { session, text }
  } catch {
    return null
  }
}

/** Stores the PGN text unless it is already there. Returns false when storage is full. */
export function saveSessionText(text: string, hash: string): boolean {
  try {
    const current = localStorage.getItem(TEXT_KEY)
    if (current != null && hashText(current) === hash) return true
    localStorage.removeItem(STATE_KEY)
    localStorage.setItem(TEXT_KEY, text)
    return true
  } catch {
    return false
  }
}

export function saveSessionState(session: SavedSession): boolean {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(STATE_KEY)
    localStorage.removeItem(TEXT_KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
}

const PREFS_KEY = 'openup.prefs.v1'

export interface Prefs {
  order: Order
}

export function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>
    return { order: p.order === 'line' ? 'line' : 'depth' }
  } catch {
    return { order: 'depth' }
  }
}

export function savePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // storage unavailable: the preference just won't stick
  }
}
