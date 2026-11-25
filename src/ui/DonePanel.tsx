import { useMemo } from 'react'
import type { Color } from '../pgn/types'
import { conflicts, routeTo, totals, visibleBranches, type Decision, type PNode, type Repertoire } from '../repertoire'
import { moveText, plural, shortLineText, sideName } from './format'

interface Props {
  rep: Repertoire
  color: Color
  version: number
  unreviewed: number
  onDownload(): void
  onPractice(): void
  onRestart(): void
  onNextUnreviewed(): void
  onJump(p: PNode): void
}

export function DonePanel({ rep, color, version, unreviewed, onDownload, onPractice, onRestart, onNextUnreviewed, onJump }: Props) {
  const t = useMemo(() => totals(rep), [rep, version])
  const multiple = useMemo(
    () =>
      visibleBranches(rep, 'mine', color).filter((b) => b.moves.filter((c) => c.enabled).length > 1),
    [rep, color, version],
  )
  const pct = rep.original.lines ? Math.round((t.lines / rep.original.lines) * 100) : 100
  const clashes = useMemo(() => conflicts(rep, color), [rep, color, version])

  return (
    <div className="card done">
      <h2>You reached the end</h2>
      <p>
        Your repertoire now has <strong>{plural(t.lines, 'line')}</strong> of {rep.original.lines.toLocaleString()} (
        {pct}%), with {plural(t.moves, 'move')} instead of {rep.original.moves.toLocaleString()}.
      </p>
      {unreviewed > 0 && (
        <p className="warn">
          You skipped {plural(unreviewed, 'branch point')}.{' '}
          <button className="link" onClick={onNextUnreviewed}>
            Review the first one
          </button>
        </p>
      )}
      {multiple.length > 0 && (
        <div className="multi">
          <p>
            You still keep more than one {sideName(color)} move at {plural(multiple.length, 'position')}:
          </p>
          <ul>
            {multiple.slice(0, 12).map((b) => (
              <li key={b.id}>
                <button className="link" onClick={() => onJump(b)}>
                  {routeTo(rep, b).length ? shortLineText(routeTo(rep, b)) : 'Starting position'}
                </button>{' '}
                <span className="muted">
                  →{' '}
                  {b.moves
                    .filter((c) => c.enabled)
                    .map((c) => c.san)
                    .join(', ')}
                </span>
              </li>
            ))}
            {multiple.length > 12 && <li className="muted">…and {multiple.length - 12} more</li>}
          </ul>
        </div>
      )}
      {clashes && clashes.length > 0 && (
        <div className="multi">
          <p>
            You play different moves in {plural(clashes.length, 'pair')} of positions that look almost the same:
          </p>
          <ul className="clashes">
            {clashes.slice(0, 8).map((c) => (
              <li key={`${c.a.pos.id}-${c.b.pos.id}`}>
                <ClashSide rep={rep} d={c.a} onJump={onJump} />
                <ClashSide rep={rep} d={c.b} onJump={onJump} />
                <span className="muted">
                  {c.distance === 0 ? 'Same position, different move order' : `${plural(c.distance, 'square')} different`}
                </span>
              </li>
            ))}
            {clashes.length > 8 && <li className="muted">…and {clashes.length - 8} more</li>}
          </ul>
        </div>
      )}
      <div className="row-actions">
        <button className="btn primary" onClick={onDownload}>
          Download reduced PGN
        </button>
        <button className="btn" onClick={onPractice} title={`Practice these lines as your ${sideName(color)} repertoire`}>
          Practice these lines →
        </button>
        <button className="btn ghost" onClick={onRestart}>
          Back to the first branch point
        </button>
      </div>
    </div>
  )
}

function ClashSide({ rep, d, onJump }: { rep: Repertoire; d: Decision; onJump(p: PNode): void }) {
  const route = routeTo(rep, d.pos)
  const where = route.length ? shortLineText(route, 6) : 'the starting position'
  return (
    <div>
      <strong>{moveText(d.move)}</strong> after{' '}
      {d.pos.moves.length > 1 ? (
        <button className="link" onClick={() => onJump(d.pos)} title="Go to this branch point">
          {where}
        </button>
      ) : (
        <span>{where}</span>
      )}
    </div>
  )
}
