import { useEffect, useMemo, useRef, useState } from 'react'
import { highlightPython } from './highlight'

type SourceViewProps = {
  path: string
  startLine?: number
  endLine?: number
}

export function SourceView({ path, startLine, endLine }: SourceViewProps) {
  const [source, setSource] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    setSource(null)
    setError(null)
    fetch(`/source?path=${encodeURIComponent(path)}`)
      .then(async (response) => {
        if (response.ok) return response.text()
        const fallback = await fetch(`/repo-source/${path}`)
        if (!fallback.ok) throw new Error('Could not load this file.')
        return fallback.text()
      })
      .then((text) => {
        if (!cancelled) setSource(text)
      })
      .catch(() => {
        if (!cancelled) setError('Could not load this file.')
      })
    return () => {
      cancelled = true
    }
  }, [path])

  const lines = useMemo(
    () => (source === null ? [] : highlightPython(source.replace(/\n$/, ''))),
    [source],
  )

  useEffect(() => {
    const view = viewRef.current
    const active = activeRef.current
    if (!view || !active) return
    // Scroll only the code, never the page around it.
    const top =
      active.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop
    view.scrollTo({ top: Math.max(0, top - 24) })
  }, [lines, startLine, endLine])

  if (error) return <p className="source-status">{error}</p>
  if (source === null) return <p className="source-status">Loading source.</p>

  const from = startLine ?? 0
  const to = endLine ?? 0

  return (
    <div
      ref={viewRef}
      className="source-view"
      tabIndex={0}
      role="region"
      aria-label={`Source of ${path}`}
    >
      <div className="source-lines">
        {lines.map((tokens, index) => {
          const number = index + 1
          const active = from > 0 && number >= from && number <= to
          return (
            <div
              key={number}
              ref={active && number === from ? activeRef : undefined}
              className={active ? 'source-line is-active' : 'source-line'}
            >
              <span className="source-number">{number}</span>
              <span className="source-text">
                {tokens.length === 0
                  ? ' '
                  : tokens.map((token, position) => (
                      <span key={position} className={`tok-${token.kind}`}>
                        {token.text}
                      </span>
                    ))}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
