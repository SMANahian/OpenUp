import { useRef, useState } from 'react'
import { describeBackup, makeBackup, parseBackup, restoreBackup } from '../storage/backup'
import { store } from '../storage/slots'
import { ask, confirm } from './dialogs'
import { downloadText } from './download'

function prefsStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Footer links to save everything to a file and to load it back (e.g. after the site moves). */
export function BackupLinks() {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const backup = async () => {
    setError(null)
    const b = await makeBackup(store(), prefsStorage())
    if (!Object.keys(b.data).length) {
      await ask({
        title: 'Nothing to back up yet',
        body: <p>Add a repertoire in Reduce or Practice first.</p>,
        choices: [{ id: 'ok', label: 'OK', kind: 'primary' }],
      })
      return
    }
    downloadText(`openup-backup-${b.exportedAt.slice(0, 10)}.json`, JSON.stringify(b), 'application/json')
  }

  const restore = async (file: File) => {
    setError(null)
    try {
      const b = parseBackup(await file.text())
      const items = describeBackup(b)
      const ok = await confirm({
        title: 'Restore this backup?',
        body: (
          <>
            <p>
              Saved {new Date(b.exportedAt).toLocaleString()}
              {items.length ? ', with:' : ', with no files.'}
            </p>
            {items.length > 0 && (
              <ul className="ask-list">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            <p>It replaces everything saved in this browser, including progress.</p>
          </>
        ),
        ok: 'Restore',
        danger: true,
      })
      if (!ok) return
      await restoreBackup(store(), prefsStorage(), b)
      location.reload()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <span className="backup-links">
      <button className="link" onClick={() => void backup()} title="Download your files and progress as one file">
        Back up your data
      </button>
      {' · '}
      <button className="link" onClick={() => input.current?.click()} title="Load a backup made here or on another site address">
        Restore a backup
      </button>
      {error && <span className="error"> {error}</span>}
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void restore(file)
          e.target.value = ''
        }}
      />
    </span>
  )
}
