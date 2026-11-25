/** Reads a PGN file as UTF-8, falling back to Windows-1252 (common for ChessBase exports). */
export async function readPgnFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}
