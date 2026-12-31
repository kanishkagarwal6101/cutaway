import { CanvasTexture, SRGBColorSpace } from 'three'

function wrapLabel(label: string, maxChars: number): string[] {
  if (label.length <= maxChars) return [label]
  const parts = label.split(/[\/._-]/).filter(Boolean)
  if (parts.length > 1) {
    const lines: string[] = []
    let current = ''
    for (const part of parts) {
      const next = current ? `${current}/${part}` : part
      if (next.length > maxChars && current) {
        lines.push(current)
        current = part
      } else {
        current = next
      }
    }
    if (current) lines.push(current)
    return lines.slice(0, 3)
  }
  return [label.slice(0, maxChars - 1) + '…']
}

export function makeNameTexture(label: string, active: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) {
    return new CanvasTexture(canvas)
  }

  context.clearRect(0, 0, canvas.width, canvas.height)
  context.font = '600 54px "Instrument Sans", system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = active ? '#f4e4b3' : '#e8d7a8'
  context.fillText(label, canvas.width / 2, canvas.height / 2, 480)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

export function makeFaceTexture(label: string, active: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (!context) {
    return new CanvasTexture(canvas)
  }

  context.fillStyle = active ? '#6d7786' : '#3a4250'
  context.fillRect(0, 0, 256, 256)
  context.strokeStyle = active ? '#7ad7ff' : '#c6a15b'
  context.lineWidth = 10
  context.strokeRect(12, 12, 232, 232)

  const lines = wrapLabel(label.replace(/\.py$/, ''), 12)
  context.fillStyle = active ? '#f4e4b3' : '#e8edf4'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `600 ${lines.length > 1 ? 28 : 34}px "Instrument Sans", system-ui, sans-serif`
  const startY = 128 - ((lines.length - 1) * 32) / 2
  lines.forEach((line, index) => {
    context.fillText(line, 128, startY + index * 32, 210)
  })

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  return texture
}
