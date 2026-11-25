// Small preferences, kept in localStorage (files and progress live in IndexedDB, see storage/).

import type { Order } from './repertoire'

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
