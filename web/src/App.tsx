import { useEffect, useRef, useState } from 'react'
import { Scene } from './scene/Scene'
import { useHandTracking } from './hands/useHandTracking'
import { useSceneStore } from './store'
import type { CodeGraph } from './graph/types'
import {
  connectLiveTraffic,
  recordingAvailable,
  replayRecording,
} from './traffic/live'
import { rollupTraffic } from './traffic/map'
import { useTrafficStore } from './traffic/store'
import { AgentPanel } from './ui/AgentPanel'
import { HelpPanel } from './ui/HelpPanel'
import { Inspector } from './ui/Inspector'
import { LevelStrip } from './ui/LevelStrip'
import { Navbar } from './ui/Navbar'
import './App.css'

function cameraText(
  status: ReturnType<typeof useHandTracking>['status'],
  handCount: number,
) {
  if (status === 'starting') return 'Starting the camera and hand model.'
  if (handCount === 0) return 'Show a hand to the camera.'
  return handCount === 1 ? 'Tracking 1 hand.' : `Tracking ${handCount} hands.`
}

export default function App() {
  const tracking = useHandTracking()
  const cameraOn = tracking.status === 'running' || tracking.status === 'starting'
  const graphRoot = useSceneStore((state) => state.graphRoot)
  const files = useSceneStore((state) => state.files)
  const folders = useSceneStore((state) => state.folders)
  const symbols = useSceneStore((state) => state.symbols)
  const selectedFolderId = useSceneStore((state) => state.selectedFolderId)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const grabbedId = useSceneStore((state) => state.grabbedId)
  const activePieceId = useSceneStore((state) => state.activePieceId)
  const loadGraph = useSceneStore((state) => state.loadGraph)
  const setBlast = useSceneStore((state) => state.setBlast)
  const setRecordingReady = useTrafficStore((state) => state.setRecordingReady)
  const nodeTraffic = useTrafficStore((state) => state.nodeTraffic)
  const labelOverlayRef = useRef<HTMLDivElement>(null)
  const [graphFailed, setGraphFailed] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [wide, setWide] = useState(false)
  const [replayError, setReplayError] = useState<string | null>(null)

  const repoName = graphRoot.split(/[\\/]/).filter(Boolean).at(-1) ?? 'codebase'
  const selectedFolder = folders.find((folder) => folder.id === selectedFolderId)
  const pointedId = grabbedId ?? activePieceId
  const symbol = openedFileId
    ? symbols.find((item) => item.id === pointedId)
    : undefined
  const file = openedFolderId
    ? files.find((item) => item.id === (openedFileId ?? pointedId))
    : undefined
  const selectedId = symbol?.id ?? file?.id ?? selectedFolder?.id ?? null
  const selectedTraffic = selectedId
    ? rollupTraffic(nodeTraffic, files, openedFolderId, openedFileId)[selectedId] ??
      rollupTraffic(nodeTraffic, files, null, null)[selectedId]
    : undefined
  const notice = tracking.errorMessage ?? replayError

  useEffect(() => {
    let cancelled = false
    fetch('/graph.json')
      .then((response) => {
        if (!response.ok) throw new Error('Could not load the code graph.')
        return response.json() as Promise<CodeGraph>
      })
      .then((graph) => {
        if (!cancelled) loadGraph(graph)
      })
      .catch(() => {
        if (cancelled) return
        setGraphFailed(true)
        loadGraph({ root: '', nodes: [], edges: [], errors: [] })
      })
    return () => {
      cancelled = true
    }
  }, [loadGraph])

  useEffect(() => connectLiveTraffic(), [])

  useEffect(() => {
    let cancelled = false
    void recordingAvailable().then((ready) => {
      if (!cancelled && ready) setRecordingReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [setRecordingReady])

  useEffect(() => {
    if (!selectedId) {
      setBlast(null, null, {})
      return
    }
    let cancelled = false
    setBlast(selectedId, selectedId, {})
    const applyPayload = (payload: {
      scopeId: string
      dependents: Record<string, number>
    }) => {
      if (!cancelled) setBlast(selectedId, payload.scopeId, payload.dependents)
    }
    fetch(`/nodes/${encodeURIComponent(selectedId)}/dependents`)
      .then((response) => {
        if (!response.ok) throw new Error('Could not load dependents.')
        return response.json() as Promise<{
          scopeId: string
          dependents: Record<string, number>
        }>
      })
      .then(applyPayload)
      .catch(() =>
        fetch('/dependents.json')
          .then((response) => {
            if (!response.ok) throw new Error('Could not load dependents.')
            return response.json() as Promise<Record<string, Record<string, number>>>
          })
          .then((table) => {
            applyPayload({
              scopeId: selectedId.split('::')[0] ?? selectedId,
              dependents: table[selectedId] ?? {},
            })
          })
          .catch(() => {
            if (!cancelled) setBlast(selectedId, selectedId, {})
          }),
      )
    return () => {
      cancelled = true
    }
  }, [selectedId, setBlast])

  const replay = () => {
    setReplayError(null)
    replayRecording().catch((error: unknown) => {
      setReplayError(
        error instanceof Error ? error.message : 'Could not replay the recording.',
      )
    })
  }

  return (
    <div className={wide && file ? 'app is-wide' : 'app'}>
      <Navbar
        repoName={repoName}
        cameraOn={cameraOn}
        helpOpen={helpOpen}
        onReplay={replay}
        onToggleCamera={() => {
          if (cameraOn) tracking.stop()
          else void tracking.start()
        }}
        onToggleHelp={() => setHelpOpen((open) => !open)}
      />

      <main className={grabbedId ? 'app-stage is-grabbing' : 'app-stage'}>
        <Scene handsRef={tracking.handsRef} labelOverlayRef={labelOverlayRef} />
        <div ref={labelOverlayRef} className="label-layer" aria-hidden="true" />
        <canvas ref={tracking.overlayRef} className="hand-overlay" aria-hidden="true" />
        {folders.length === 0 ? (
          <p className="stage-note">
            {graphFailed
              ? 'Could not load graph.json. Run the parser, then reload.'
              : 'Loading the code graph.'}
          </p>
        ) : null}
        {notice ? (
          <p className="stage-alert" role="alert">
            {notice}
          </p>
        ) : null}
        <figure className="camera" hidden={!cameraOn}>
          <video ref={tracking.videoRef} playsInline muted />
          <figcaption>{cameraText(tracking.status, tracking.hands.length)}</figcaption>
        </figure>
      </main>

      <LevelStrip />

      <aside className="side" aria-label="Details">
        <Inspector
          folder={selectedFolder}
          file={file}
          symbol={symbol}
          traffic={selectedTraffic}
          wide={wide}
          onToggleWide={() => setWide((value) => !value)}
        />
        <AgentPanel nodeId={selectedId} />
      </aside>

      {helpOpen ? <HelpPanel onClose={() => setHelpOpen(false)} /> : null}
    </div>
  )
}
