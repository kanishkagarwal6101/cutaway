import { useEffect, useMemo, useRef } from 'react'
import { sortFoldersByPipeline } from '../graph/pipeline'
import { visibleFiles, visibleFolders, visibleSymbols } from '../graph/visibility'
import { useSceneStore } from '../store'

/** Everything on the stage right now, by name. Follows the level that is open. */
export function LevelStrip() {
  const files = useSceneStore((state) => state.files)
  const folders = useSceneStore((state) => state.folders)
  const symbols = useSceneStore((state) => state.symbols)
  const showSupport = useSceneStore((state) => state.showSupport)
  const selectedFolderId = useSceneStore((state) => state.selectedFolderId)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const activePieceId = useSceneStore((state) => state.activePieceId)
  const setHovered = useSceneStore((state) => state.setHovered)
  const setShowSupport = useSceneStore((state) => state.setShowSupport)
  const focusFolder = useSceneStore((state) => state.focusFolder)
  const openFolder = useSceneStore((state) => state.openFolder)
  const openFile = useSceneStore((state) => state.openFile)
  const list = useRef<HTMLUListElement>(null)

  const level = openedFileId ? 'file' : openedFolderId ? 'folder' : 'home'
  const items = useMemo(() => {
    if (openedFileId) return visibleSymbols(symbols, openedFileId)
    if (openedFolderId) {
      return visibleFiles(files, showSupport, openedFolderId)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
    }
    return sortFoldersByPipeline(visibleFolders(folders, showSupport))
  }, [files, folders, openedFileId, openedFolderId, showSupport, symbols])
  const currentId = level === 'home' ? selectedFolderId : activePieceId
  const noun = { home: 'folder', folder: 'file', file: 'function' }[level]

  useEffect(() => {
    const strip = list.current
    const current = strip?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!strip || !current) return
    const left = current.offsetLeft - strip.offsetLeft
    const right = left + current.offsetWidth
    if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: left - strip.clientWidth / 2 + current.offsetWidth / 2 })
    }
  }, [currentId, items])

  return (
    <div className="strip">
      <p className="strip-count">
        {items.length} {noun}
        {items.length === 1 ? '' : 's'}
      </p>
      <ul ref={list} aria-label={`${noun}s on the stage`}>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-current={item.id === currentId}
              onPointerEnter={() => setHovered(item.id)}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered(item.id)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                if (level === 'home') focusFolder(item.id)
                else if (level === 'folder') openFile(item.id)
                else setHovered(item.id)
              }}
              onDoubleClick={() => {
                if (level === 'home') openFolder(item.id)
              }}
            >
              {item.name}
            </button>
          </li>
        ))}
      </ul>
      <label className="support-toggle">
        <input
          type="checkbox"
          checked={showSupport}
          onChange={(event) => setShowSupport(event.target.checked)}
        />
        Tests and scripts
      </label>
    </div>
  )
}
