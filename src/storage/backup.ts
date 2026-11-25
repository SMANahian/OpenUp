// Everything the site remembers, as one JSON file, and back. Browser storage belongs to one
// web address, so this is also how to take your files and progress along when the site
// moves (say from a github.io address to its own domain), or to another browser.

import type { KV } from './kv'

const APP = 'OpenUp'
const KIND = 'backup'
const VERSION = 1

/** Keys of the IndexedDB store that a backup may contain. */
const DATA_KEY = /^(reduce|practice)\/(white|black)\/(meta|text|state|settings|progress|summary)$/

/** Small preferences kept in localStorage. */
const PREF_KEYS = ['openup.prefs.v1', 'openup.engine.v1']

export interface Backup {
  app: typeof APP
  kind: typeof KIND
  version: number
  exportedAt: string
  data: Record<string, unknown>
  prefs: Record<string, string>
}

type Prefs = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null

export async function makeBackup(kv: KV, prefs: Prefs, now = new Date()): Promise<Backup> {
  const data: Record<string, unknown> = {}
  for (const k of (await kv.keys()).sort()) {
    if (!DATA_KEY.test(k)) continue
    const v = await kv.get(k)
    if (v !== undefined) data[k] = v
  }
  const p: Record<string, string> = {}
  for (const k of PREF_KEYS) {
    const v = prefs?.getItem(k)
    if (v != null) p[k] = v
  }
  return { app: APP, kind: KIND, version: VERSION, exportedAt: now.toISOString(), data, prefs: p }
}

/** Reads a backup file; throws with a readable message when it isn't one. */
export function parseBackup(text: string): Backup {
  let b: Partial<Backup>
  try {
    b = JSON.parse(text) as Partial<Backup>
  } catch {
    throw new Error('This is not an OpenUp backup file.')
  }
  if (!b || b.app !== APP || b.kind !== KIND || typeof b.data !== 'object' || b.data === null) {
    throw new Error('This is not an OpenUp backup file.')
  }
  if (typeof b.version !== 'number' || b.version > VERSION) {
    throw new Error('This backup was made by a newer version of OpenUp. Reload the page and try again.')
  }
  return { ...b, prefs: b.prefs ?? {} } as Backup
}

/** What a backup holds, for the question before restoring it. */
export function describeBackup(b: Backup): string[] {
  const out: string[] = []
  for (const tool of ['reduce', 'practice'] as const) {
    for (const side of ['white', 'black'] as const) {
      const meta = b.data[`${tool}/${side}/meta`] as { fileName?: string } | undefined
      if (meta?.fileName) {
        out.push(`${tool === 'reduce' ? 'Reduce' : 'Practice'}, ${side === 'white' ? 'White' : 'Black'}: ${meta.fileName}`)
      }
    }
  }
  return out
}

/** Replaces everything saved in this browser with the backup. */
export async function restoreBackup(kv: KV, prefs: Prefs, b: Backup): Promise<void> {
  const entries: Record<string, unknown> = {}
  for (const k of await kv.keys()) if (DATA_KEY.test(k)) entries[k] = undefined
  for (const [k, v] of Object.entries(b.data)) if (DATA_KEY.test(k)) entries[k] = v
  await kv.put(entries)
  for (const k of PREF_KEYS) {
    try {
      const v = b.prefs[k]
      if (typeof v === 'string') prefs?.setItem(k, v)
      else prefs?.removeItem(k)
    } catch {
      // preferences are optional
    }
  }
}
