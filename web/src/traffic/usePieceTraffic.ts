import { useSceneStore } from '../store'
import { rollupTraffic } from './map'
import { useTrafficStore } from './store'

export function usePieceTraffic(pieceId: string) {
  const files = useSceneStore((state) => state.files)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const nodeTraffic = useTrafficStore((state) => state.nodeTraffic)
  return rollupTraffic(nodeTraffic, files, openedFolderId, openedFileId)[pieceId]
}
