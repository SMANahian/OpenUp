import { useEffect, useState } from 'react'
import type { LoadedDoc } from '../doc'
import type { Color } from '../pgn/types'
import { navigate } from '../router'
import { SIDES } from '../storage/slots'
import { BackupLinks } from '../ui/BackupLinks'
import { AppHeader, Footer } from '../ui/Chrome'
import { sideName } from '../ui/format'
import { ReviewScreen, type ReviewPosition } from '../ui/ReviewScreen'
import { SlotCard } from '../ui/SlotCard'
import { openReduce, removeSlot, useSlotInfos, useSlotUpload } from './actions'
import { LoadingScreen, StorageNote, useTitle } from './common'

export function ReducePage({ color }: { color: Color | null }) {
  return color ? <ReduceSlot key={color} color={color} /> : <ReduceHome />
}

function ReduceHome() {
  useTitle('OpenUp · Reduce your opening repertoire')
  const { infos, refresh } = useSlotInfos('reduce')
  const { status, upload } = useSlotUpload('reduce')
  return (
    <div className="start">
      <AppHeader page="reduce" />
      <main className="start-main">
        <section className="hero">
          <h1>Reduce your opening repertoire</h1>
          <p>
            Add a PGN for White and one for Black. OpenUp takes you through every position where a file offers more
            than one move. Switch off the lines you don't want, then download a smaller PGN or practice it right away.
          </p>
        </section>
        <StorageNote />
        <div className="slots">
          {SIDES.map((c) => (
            <SlotCard
              key={c}
              tool="reduce"
              color={c}
              info={infos?.[c]}
              status={status[c]}
              onUpload={(text, name) => void upload(c, text, name)}
              onOpen={() => navigate({ page: 'reduce', color: c })}
              onRemove={async () => {
                if (await removeSlot('reduce', c)) void refresh()
              }}
            />
          ))}
        </div>
        <section className="how">
          <div>
            <strong>Walk through every branch.</strong>
            <span>Every move-1 choice first, then every move-2 choice, and so on. Or one line at a time.</span>
          </div>
          <div>
            <strong>Switch lines off.</strong>
            <span>Turning a move off removes everything after it. Undo is always one key away.</span>
          </div>
          <div>
            <strong>Keep the result.</strong>
            <span>Download it with comments and chapters intact, or send it straight to Practice.</span>
          </div>
        </section>
        <p className="saved-note muted">
          Both files and your progress are remembered in this browser, each side separately, until you remove them.
        </p>
      </main>
      <Footer>
        <BackupLinks />
      </Footer>
    </div>
  )
}

type State =
  | { kind: 'loading'; progress: number | null }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; doc: LoadedDoc; initial: ReviewPosition | null }

function ReduceSlot({ color }: { color: Color }) {
  useTitle(`OpenUp · ${sideName(color)} repertoire`)
  const [state, setState] = useState<State>({ kind: 'loading', progress: null })

  useEffect(() => {
    let alive = true
    openReduce(color, (f) => alive && setState({ kind: 'loading', progress: f }))
      .then((r) => {
        if (!alive) return
        if (!r) navigate({ page: 'reduce', color: null }, { replace: true })
        else if ('error' in r) setState({ kind: 'error', message: r.error })
        else setState({ kind: 'ready', doc: r.doc, initial: r.initial })
      })
      .catch((e: Error) => alive && setState({ kind: 'error', message: e.message }))
    return () => {
      alive = false
    }
  }, [color])

  if (state.kind === 'ready') {
    return (
      <ReviewScreen
        doc={state.doc}
        color={color}
        initial={state.initial}
        onBack={() => navigate({ page: 'reduce', color: null })}
      />
    )
  }
  return (
    <LoadingScreen
      page="reduce"
      title={`Opening your ${sideName(color)} repertoire`}
      progress={state.kind === 'loading' ? state.progress : null}
      error={state.kind === 'error' ? state.message : null}
    />
  )
}
