export const PIPELINE_ORDER = [
  'app/collectors',
  'app/journalists',
  'app/dedupe',
  'app/extraction',
  'app/entities',
  'app/chunk',
  'app/index',
  'app/retrieval',
  'app/outcomes',
  'app/resolve',
  'app/reliability',
  'app/synthesis',
  'app/evals',
  'app/backtest',
  'app',
  'scripts',
  'tests',
] as const

const GAZETTE_PIPELINE_FOLDERS = new Set(
  PIPELINE_ORDER.filter((id) => id.includes('/')),
)

export function pipelineIndex(folderId: string): number {
  const index = PIPELINE_ORDER.indexOf(
    folderId as (typeof PIPELINE_ORDER)[number],
  )
  return index === -1 ? PIPELINE_ORDER.length : index
}

export function sortFoldersByPipeline<T extends { id: string }>(folders: T[]): T[] {
  const usesGazetteOrder = folders.some((folder) =>
    GAZETTE_PIPELINE_FOLDERS.has(folder.id as (typeof PIPELINE_ORDER)[number]),
  )
  if (!usesGazetteOrder) {
    return folders.slice().sort((a, b) => a.id.localeCompare(b.id))
  }
  return folders.slice().sort((a, b) => {
    const delta = pipelineIndex(a.id) - pipelineIndex(b.id)
    return delta !== 0 ? delta : a.id.localeCompare(b.id)
  })
}
