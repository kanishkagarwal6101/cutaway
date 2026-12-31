import { useSceneStore } from '../store'
import { pieceIdForDependent } from './blast'

export function useAgentLook(pieceId: string): boolean {
  const files = useSceneStore((state) => state.files)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const agentLookId = useSceneStore((state) => state.agentLookId)
  if (!agentLookId) return false
  if (agentLookId === pieceId) return true
  return (
    pieceIdForDependent(agentLookId, files, openedFolderId, openedFileId) ===
    pieceId
  )
}
