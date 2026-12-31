import { SourceView } from '../SourceView'
import type { GraphNode } from '../graph/types'
import { folderLinesOfCode, visibleFiles, visibleSymbols } from '../graph/visibility'
import { useSceneStore } from '../store'
import { timingLabel } from '../traffic/map'
import type { NodeTraffic } from '../traffic/types'

type InspectorProps = {
  folder: GraphNode | undefined
  /** The open file, or the file being pointed at inside an open folder. */
  file: GraphNode | undefined
  symbol: GraphNode | undefined
  traffic: NodeTraffic | undefined
  wide: boolean
  onToggleWide: () => void
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function Dependents({ nodeId }: { nodeId: string }) {
  const scopeId = useSceneStore((state) => state.blastScopeId)
  const dependents = useSceneStore((state) => state.blastDependents)
  const entries = Object.entries(dependents).sort(
    (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]),
  )
  if (entries.length === 0) {
    return <p className="panel-note">Nothing in the graph depends on this.</p>
  }
  return (
    <>
      {scopeId && scopeId !== nodeId ? (
        <p className="panel-note">Counted by imports of {scopeId}.</p>
      ) : null}
      <ul className="rows">
        {entries.map(([id, distance]) => (
          <li key={id}>
            <span>{id}</span>
            <span className="row-meta">{plural(distance, 'step')}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Inspector({
  folder,
  file,
  symbol,
  traffic,
  wide,
  onToggleWide,
}: InspectorProps) {
  const files = useSceneStore((state) => state.files)
  const symbols = useSceneStore((state) => state.symbols)
  const showSupport = useSceneStore((state) => state.showSupport)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const dependentCount = useSceneStore(
    (state) => Object.keys(state.blastDependents).length,
  )
  const openFolder = useSceneStore((state) => state.openFolder)
  const openFile = useSceneStore((state) => state.openFile)
  const closeTop = useSceneStore((state) => state.closeTop)

  const node = symbol ?? file ?? folder
  if (!node) {
    return (
      <section className="inspect">
        <p className="panel-note">Pick a folder to see what is inside it.</p>
      </section>
    )
  }

  const folderFiles = visibleFiles(files, showSupport, folder?.id)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
  const facts =
    node.kind === 'folder'
      ? [
          plural(folderFiles.length, 'file'),
          plural(folderLinesOfCode(files, node.id, showSupport), 'line'),
        ]
      : node.kind === 'file'
        ? [
            plural(visibleSymbols(symbols, node.id).length, 'function'),
            plural(node.linesOfCode, 'line'),
          ]
        : [`Lines ${node.startLine} to ${node.endLine}`, plural(node.linesOfCode, 'line')]

  return (
    <section className="inspect">
      <div className="inspect-head">
        <div className="inspect-title" aria-live="polite">
          <h2>{node.name}</h2>
          <p>
            {node.kind}, {facts.join(', ').toLowerCase()}
          </p>
        </div>
        {openedFolderId ? (
          <button type="button" className="btn" onClick={closeTop}>
            {openedFileId ? 'Close file' : 'Close folder'}
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => openFolder(node.id)}>
            Open folder
          </button>
        )}
        <p className="inspect-timing">{timingLabel(traffic)}</p>
      </div>

      {file ? (
        <>
          <div className="code-bar">
            <p title={file.path}>{file.path}</p>
            <button type="button" className="text-btn" onClick={onToggleWide}>
              {wide ? 'Narrower' : 'Wider'}
            </button>
          </div>
          <SourceView
            path={file.path}
            startLine={symbol?.startLine}
            endLine={symbol?.endLine}
          />
          <details className="dependents">
            <summary>
              Dependents <span className="row-meta">{dependentCount}</span>
            </summary>
            <Dependents nodeId={node.id} />
          </details>
        </>
      ) : (
        <div className="folder-lists">
          <h3>Files</h3>
          <ul className="rows">
            {folderFiles.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (openedFolderId !== node.id) openFolder(node.id)
                    openFile(item.id)
                  }}
                >
                  <span>{item.name}</span>
                  <span className="row-meta">{plural(item.linesOfCode, 'line')}</span>
                </button>
              </li>
            ))}
          </ul>
          <h3>
            Dependents <span className="row-meta">{dependentCount}</span>
          </h3>
          <Dependents nodeId={node.id} />
        </div>
      )}
    </section>
  )
}
