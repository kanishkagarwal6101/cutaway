import { useTrafficStore } from './store'
import type { LiveTrace } from './types'

function liveUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${window.location.host}/live`
}

export function connectLiveTraffic() {
  let closed = false
  let socket: WebSocket | null = null
  let retry: number | null = null

  const connect = () => {
    if (closed) return
    socket = new WebSocket(liveUrl())
    socket.addEventListener('open', () => {
      useTrafficStore.getState().setConnected(true)
    })
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as {
        type: string
        trace?: LiveTrace
        nodeId?: string
        status?: string
      }
      if (message.type === 'trace' && message.trace) {
        useTrafficStore.getState().applyTrace(message.trace)
      }
      if (message.type === 'agent') {
        window.dispatchEvent(new CustomEvent('cutaway-agent', { detail: message }))
      }
    })
    socket.addEventListener('close', () => {
      useTrafficStore.getState().setConnected(false)
      if (!closed) retry = window.setTimeout(connect, 1000)
    })
    socket.addEventListener('error', () => {
      socket?.close()
    })
  }

  connect()

  return () => {
    closed = true
    if (retry) window.clearTimeout(retry)
    socket?.close()
  }
}

async function playLocalRecording() {
  const response = await fetch('/demo-traces.json')
  if (!response.ok) {
    throw new Error('No saved recording yet.')
  }
  const payload = (await response.json()) as { traces?: LiveTrace[] }
  const traces = payload.traces ?? []
  if (traces.length === 0) {
    throw new Error('No saved recording yet.')
  }
  for (const trace of traces) {
    if (trace.path?.length) {
      useTrafficStore.getState().applyTrace(trace)
      await new Promise((resolve) => window.setTimeout(resolve, 350))
    }
  }
}

export async function replayRecording() {
  try {
    const response = await fetch('/replay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'latest.json' }),
    })
    if (response.ok) return
  } catch {
    // Static demo hosting has no Cutaway backend.
  }
  await playLocalRecording()
}

export async function recordingAvailable() {
  try {
    const health = await fetch('/health')
    if (health.ok) return true
  } catch {
    // Fall through to the saved demo recording.
  }
  try {
    const response = await fetch('/demo-traces.json')
    return response.ok
  } catch {
    return false
  }
}
