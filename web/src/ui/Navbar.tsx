import { useSceneStore } from '../store'
import { useTrafficStore } from '../traffic/store'

type NavbarProps = {
  repoName: string
  cameraOn: boolean
  helpOpen: boolean
  onReplay: () => void
  onToggleCamera: () => void
  onToggleHelp: () => void
}

export function Navbar({
  repoName,
  cameraOn,
  helpOpen,
  onReplay,
  onToggleCamera,
  onToggleHelp,
}: NavbarProps) {
  const folders = useSceneStore((state) => state.folders)
  const files = useSceneStore((state) => state.files)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const closeFolder = useSceneStore((state) => state.closeFolder)
  const closeFile = useSceneStore((state) => state.closeFile)
  const connected = useTrafficStore((state) => state.connected)
  const recordingReady = useTrafficStore((state) => state.recordingReady)
  const folder = folders.find((item) => item.id === openedFolderId)
  const file = files.find((item) => item.id === openedFileId)

  return (
    <header className="navbar">
      <h1 className="brand">
        <img src="/logo.svg" alt="" width="26" height="26" />
        Cutaway
      </h1>

      <nav className="crumbs" aria-label="Where you are">
        <ol>
          <li>
            {folder ? (
              <button type="button" onClick={closeFolder}>
                {repoName}
              </button>
            ) : (
              <span aria-current="page">{repoName}</span>
            )}
          </li>
          {folder ? (
            <li>
              {file ? (
                <button type="button" onClick={closeFile}>
                  {folder.name}
                </button>
              ) : (
                <span aria-current="page">{folder.name}</span>
              )}
            </li>
          ) : null}
          {file ? (
            <li>
              <span aria-current="page">{file.name}</span>
            </li>
          ) : null}
        </ol>
      </nav>

      <div className="nav-actions">
        <p className={connected ? 'live is-on' : 'live'} role="status">
          {connected ? 'Live' : 'Not connected'}
        </p>
        <button
          type="button"
          className="btn"
          onClick={onReplay}
          title={
            recordingReady
              ? 'Play the saved requests again'
              : 'Works after at least one request has been saved'
          }
        >
          Replay
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={cameraOn}
          onClick={onToggleCamera}
        >
          {cameraOn ? 'Stop camera' : 'Use hands'}
        </button>
        <button
          type="button"
          className="btn"
          aria-expanded={helpOpen}
          aria-controls="scene-help"
          onClick={onToggleHelp}
        >
          Help
        </button>
      </div>
    </header>
  )
}
