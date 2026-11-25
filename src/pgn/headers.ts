import type { Color, Game } from './types'

export function getHeader(game: Game, name: string): string | undefined {
  const lower = name.toLowerCase()
  return game.headers.find(([k]) => k.toLowerCase() === lower)?.[1]
}

const meaningful = (v: string | undefined): v is string => !!v && v.trim() !== '' && v.trim() !== '?'

/**
 * A short name per game for the UI. Lichess study exports name chapters
 * "Study name: Chapter name" in the Event tag, so a prefix shared by every
 * game is dropped.
 */
export function chapterTitles(games: Game[]): string[] {
  const raw = games.map((g, i) => {
    const chapter = getHeader(g, 'ChapterName')
    if (meaningful(chapter)) return { text: chapter, fromEvent: false }
    const event = getHeader(g, 'Event')
    if (meaningful(event)) return { text: event, fromEvent: true }
    const white = getHeader(g, 'White')
    const black = getHeader(g, 'Black')
    if (meaningful(white) || meaningful(black)) return { text: `${white ?? '?'} – ${black ?? '?'}`, fromEvent: false }
    const opening = getHeader(g, 'Opening')
    if (meaningful(opening)) {
      const variation = getHeader(g, 'Variation')
      return { text: meaningful(variation) ? `${opening}: ${variation}` : opening, fromEvent: false }
    }
    return { text: `Chapter ${i + 1}`, fromEvent: false }
  })
  const fromEvent = raw.filter((r) => r.fromEvent)
  if (fromEvent.length > 1) {
    const prefix = /^(.+?):\s+/.exec(fromEvent[0].text)?.[0]
    if (prefix && fromEvent.every((r) => r.text.startsWith(prefix) && r.text.length > prefix.length)) {
      for (const r of fromEvent) r.text = r.text.slice(prefix.length)
    }
  }
  return raw.map((r) => r.text)
}

/** Lichess study exports carry the board orientation, which tells us whose repertoire it is. */
export function detectOrientation(games: Game[]): Color | null {
  for (const g of games) {
    const o = getHeader(g, 'Orientation')?.toLowerCase().trim()
    if (o === 'white') return 'w'
    if (o === 'black') return 'b'
  }
  return null
}
