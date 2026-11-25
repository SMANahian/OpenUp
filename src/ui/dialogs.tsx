// Questions that need an answer before something is replaced or deleted. `ask` can be
// called from anywhere; the one <DialogHost/> in the app shows the question.

import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface Choice {
  id: string
  label: string
  kind?: 'primary' | 'danger' | 'ghost'
}

export interface Question {
  title: string
  body: ReactNode
  /** Shown left to right; the last one is the default. Closing the dialog answers null. */
  choices: Choice[]
}

type Pending = { q: Question; resolve: (id: string | null) => void }

let show: ((p: Pending) => void) | null = null

export function ask(q: Question): Promise<string | null> {
  return new Promise((resolve) => (show ? show({ q, resolve }) : resolve(null)))
}

export async function confirm(opts: { title: string; body: ReactNode; ok: string; danger?: boolean }): Promise<boolean> {
  const id = await ask({
    title: opts.title,
    body: opts.body,
    choices: [
      { id: 'cancel', label: 'Cancel', kind: 'ghost' },
      { id: 'ok', label: opts.ok, kind: opts.danger ? 'danger' : 'primary' },
    ],
  })
  return id === 'ok'
}

export function DialogHost() {
  const [queue, setQueue] = useState<Pending[]>([])
  const ref = useRef<HTMLDialogElement>(null)
  const current = queue[0] ?? null

  useEffect(() => {
    show = (p) => setQueue((q) => [...q, p])
    return () => {
      show = null
    }
  }, [])

  useEffect(() => {
    const d = ref.current
    if (current && d && !d.open) d.showModal()
  }, [current])

  const answer = (id: string | null) => {
    if (!current) return
    current.resolve(id)
    ref.current?.close()
    setQueue((q) => q.slice(1))
  }

  if (!current) return null
  return (
    <dialog
      ref={ref}
      className="dialog ask"
      aria-labelledby="ask-title"
      onCancel={(e) => {
        e.preventDefault()
        answer(null)
      }}
    >
      <div className="dialog-inner">
        <h2 id="ask-title">{current.q.title}</h2>
        <div className="ask-body">{current.q.body}</div>
        <footer className="dialog-foot">
          {current.q.choices.map((c, i) => (
            <button
              key={c.id}
              className={`btn ${c.kind ?? ''}`}
              autoFocus={i === current.q.choices.length - 1}
              onClick={() => answer(c.id)}
            >
              {c.label}
            </button>
          ))}
        </footer>
      </div>
    </dialog>
  )
}
