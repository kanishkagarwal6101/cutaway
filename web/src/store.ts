import { create } from 'zustand'
import { wrapDelta, type FolderPose } from './graph/layout'
import { sortFoldersByPipeline } from './graph/pipeline'
import {
  offsetFromOrigin,
  readSavedOffsets,
  writeSavedOffsets,
  type FileOffsets,
} from './graph/savedLayout'
import type { CodeGraph, GraphEdge, GraphNode, Vec3 } from './graph/types'
import {
  CAMERA_DISTANCE_DEFAULT,
  clampCameraDistance,
} from './hands/gestures'

type GraphError = CodeGraph['errors'][number]
import { visibleFolders } from './graph/visibility'

type SceneState = {
  graphRoot: string
  files: GraphNode[]
  folders: GraphNode[]
  symbols: GraphNode[]
  edges: GraphEdge[]
  errors: GraphError[]
  showSupport: boolean
  selectedFolderId: string | null
  openedFolderId: string | null
  openedFileId: string | null
  hoveredId: string | null
  /** Last file, function or class pointed at. Stays set after the pointer leaves. */
  activePieceId: string | null
  grabbedId: string | null
  handGrabbing: boolean
  carouselOffset: number
  carouselTarget: number
  spinning: boolean
  folderPoses: Record<string, FolderPose>
  filePositions: Record<string, Vec3>
  savedFileOffsets: FileOffsets
  focusPoint: Vec3 | null
  cameraDistance: number
  blastNodeId: string | null
  blastScopeId: string | null
  blastDependents: Record<string, number>
  agentLookId: string | null
  loadGraph: (graph: CodeGraph) => void
  setShowSupport: (showSupport: boolean) => void
  setHovered: (id: string | null) => void
  setGrabbed: (id: string | null) => void
  setHandGrabbing: (handGrabbing: boolean) => void
  selectFolder: (id: string | null) => void
  openFolder: (id: string) => void
  closeFolder: () => void
  openFile: (id: string) => void
  closeFile: () => void
  closeTop: () => void
  setFocusPoint: (point: Vec3 | null) => void
  setCarouselOffset: (offset: number) => void
  setCarouselTarget: (target: number) => void
  setSpinning: (spinning: boolean) => void
  snapCarousel: () => void
  nudgeCarousel: (direction: number) => void
  focusFolder: (id: string) => void
  moveFile: (id: string, position: Vec3) => void
  setFilePositions: (positions: Record<string, Vec3>) => void
  setFolderPoses: (poses: Record<string, FolderPose>) => void
  setCameraDistance: (distance: number) => void
  setBlast: (
    blastNodeId: string | null,
    blastScopeId: string | null,
    blastDependents: Record<string, number>,
  ) => void
  setAgentLook: (agentLookId: string | null) => void
}

function orderedVisible(folders: GraphNode[], showSupport: boolean) {
  return sortFoldersByPipeline(visibleFolders(folders, showSupport))
}

function firstFolderId(folders: GraphNode[], showSupport: boolean) {
  return orderedVisible(folders, showSupport)[0]?.id ?? null
}

export const useSceneStore = create<SceneState>((set, get) => ({
  graphRoot: '',
  files: [],
  folders: [],
  symbols: [],
  edges: [],
  errors: [],
  showSupport: false,
  selectedFolderId: null,
  openedFolderId: null,
  openedFileId: null,
  hoveredId: null,
  activePieceId: null,
  grabbedId: null,
  handGrabbing: false,
  carouselOffset: 0,
  carouselTarget: 0,
  spinning: false,
  folderPoses: {},
  filePositions: {},
  savedFileOffsets: readSavedOffsets(),
  focusPoint: null,
  cameraDistance: CAMERA_DISTANCE_DEFAULT,
  blastNodeId: null,
  blastScopeId: null,
  blastDependents: {},
  agentLookId: null,
  loadGraph: (graph) => {
    const files = graph.nodes.filter((node) => node.kind === 'file')
    const folders = graph.nodes.filter((node) => node.kind === 'folder')
    const symbols = graph.nodes.filter(
      (node) => node.kind === 'function' || node.kind === 'class',
    )
    const selectedFolderId = firstFolderId(folders, false)
    set({
      graphRoot: graph.root,
      files,
      folders,
      symbols,
      edges: graph.edges,
      errors: graph.errors,
      showSupport: false,
      selectedFolderId,
      openedFolderId: null,
      openedFileId: null,
      hoveredId: null,
      activePieceId: null,
      grabbedId: null,
      handGrabbing: false,
      carouselOffset: 0,
      carouselTarget: 0,
      spinning: false,
      folderPoses: {},
      filePositions: {},
      focusPoint: null,
      cameraDistance: CAMERA_DISTANCE_DEFAULT,
      blastNodeId: null,
      blastScopeId: null,
      blastDependents: {},
      agentLookId: null,
    })
  },
  setShowSupport: (showSupport) =>
    set((state) => ({
      showSupport,
      selectedFolderId: firstFolderId(state.folders, showSupport),
      openedFolderId: null,
      openedFileId: null,
      hoveredId: null,
      activePieceId: null,
      grabbedId: null,
      handGrabbing: false,
      carouselOffset: 0,
      carouselTarget: 0,
      spinning: false,
      filePositions: {},
    })),
  setHovered: (hoveredId) =>
    set((state) => {
      if (state.hoveredId === hoveredId) return state
      if (!hoveredId || state.folders.some((folder) => folder.id === hoveredId)) {
        return { hoveredId }
      }
      return { hoveredId, activePieceId: hoveredId }
    }),
  setGrabbed: (grabbedId) => set({ grabbedId }),
  setHandGrabbing: (handGrabbing) => set({ handGrabbing }),
  selectFolder: (selectedFolderId) => {
    if (!selectedFolderId) return
    get().focusFolder(selectedFolderId)
  },
  openFolder: (openedFolderId) => {
    get().focusFolder(openedFolderId)
    set({
      selectedFolderId: openedFolderId,
      openedFolderId,
      openedFileId: null,
      activePieceId: null,
      grabbedId: null,
    })
  },
  closeFolder: () =>
    set({
      openedFolderId: null,
      openedFileId: null,
      activePieceId: null,
      grabbedId: null,
      filePositions: {},
    }),
  openFile: (openedFileId) =>
    set({
      openedFileId,
      activePieceId: null,
      grabbedId: null,
      hoveredId: null,
    }),
  closeFile: () =>
    set({
      openedFileId: null,
      activePieceId: null,
      grabbedId: null,
    }),
  closeTop: () => {
    if (get().openedFileId) get().closeFile()
    else get().closeFolder()
  },
  setFocusPoint: (focusPoint) => set({ focusPoint }),
  setCarouselOffset: (carouselOffset) => set({ carouselOffset }),
  setCarouselTarget: (carouselTarget) => set({ carouselTarget }),
  setSpinning: (spinning) => set({ spinning }),
  snapCarousel: () =>
    set((state) => {
      const count = orderedVisible(state.folders, state.showSupport).length
      if (count === 0) return state
      const snapped = Math.round(state.carouselOffset)
      const index = ((snapped % count) + count) % count
      const selectedFolderId = orderedVisible(state.folders, state.showSupport)[index]
        ?.id ?? state.selectedFolderId
      return {
        carouselOffset: snapped,
        carouselTarget: snapped,
        spinning: false,
        selectedFolderId,
        openedFolderId:
          state.openedFolderId && state.openedFolderId === selectedFolderId
            ? state.openedFolderId
            : null,
        openedFileId:
          state.openedFolderId && state.openedFolderId === selectedFolderId
            ? state.openedFileId
            : null,
        filePositions:
          state.openedFolderId && state.openedFolderId === selectedFolderId
            ? state.filePositions
            : {},
      }
    }),
  nudgeCarousel: (direction) =>
    set((state) => ({
      carouselTarget: Math.round(state.carouselTarget) + direction,
      spinning: false,
      openedFolderId: null,
      openedFileId: null,
      activePieceId: null,
      filePositions: {},
    })),
  focusFolder: (id) =>
    set((state) => {
      const ordered = orderedVisible(state.folders, state.showSupport)
      const index = ordered.findIndex((folder) => folder.id === id)
      if (index < 0) return state
      const delta = wrapDelta(index - state.carouselOffset, ordered.length)
      const target = state.carouselOffset + delta
      return {
        selectedFolderId: id,
        carouselTarget: target,
        openedFolderId:
          state.openedFolderId === id ? state.openedFolderId : null,
        openedFileId:
          state.openedFolderId === id ? state.openedFileId : null,
        filePositions: state.openedFolderId === id ? state.filePositions : {},
        grabbedId: null,
      }
    }),
  moveFile: (id, position) =>
    set((state) => {
      const filePositions = { ...state.filePositions, [id]: position }
      const file = state.files.find((item) => item.id === id)
      if (!file || !state.focusPoint || state.openedFileId) {
        return { filePositions }
      }
      const savedFileOffsets = {
        ...state.savedFileOffsets,
        [id]: offsetFromOrigin(position, state.focusPoint),
      }
      writeSavedOffsets(savedFileOffsets)
      return { filePositions, savedFileOffsets }
    }),
  setFilePositions: (filePositions) => set({ filePositions }),
  setFolderPoses: (folderPoses) => set({ folderPoses }),
  setCameraDistance: (distance) =>
    set((state) => {
      const cameraDistance = clampCameraDistance(distance)
      return state.cameraDistance === cameraDistance ? state : { cameraDistance }
    }),
  setBlast: (blastNodeId, blastScopeId, blastDependents) =>
    set({ blastNodeId, blastScopeId, blastDependents }),
  setAgentLook: (agentLookId) => set({ agentLookId }),
}))
