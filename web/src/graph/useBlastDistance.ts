import { useSceneStore } from '../store'
import { visibleBlast } from './blast'

export function useBlastDistance(pieceId: string): number | undefined {
  const files = useSceneStore((state) => state.files)
  const openedFolderId = useSceneStore((state) => state.openedFolderId)
  const openedFileId = useSceneStore((state) => state.openedFileId)
  const blastDependents = useSceneStore((state) => state.blastDependents)
  return visibleBlast(blastDependents, files, openedFolderId, openedFileId)[
    pieceId
  ]
}
