import { useEffect, useRef, useState, type RefObject } from 'react'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { createHandLandmarker } from './createLandmarker'
import { drawHands } from './drawHands'
import { toHandFrames } from './toHandFrames'
import type { HandFrame, TrackingStatus } from './types'

type UseHandTrackingResult = {
  videoRef: RefObject<HTMLVideoElement | null>
  overlayRef: RefObject<HTMLCanvasElement | null>
  status: TrackingStatus
  hands: HandFrame[]
  handsRef: RefObject<HandFrame[]>
  errorMessage: string | null
  start: () => Promise<void>
  stop: () => void
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

export function useHandTracking(): UseHandTrackingResult {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const overlayRef = useRef<HTMLCanvasElement | null>(null)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number>(0)
  const lastVideoTimeRef = useRef(-1)
  const lastTimestampRef = useRef(0)
  const lastHandCountRef = useRef(0)
  const runningRef = useRef(false)

  const [status, setStatus] = useState<TrackingStatus>('idle')
  const [hands, setHands] = useState<HandFrame[]>([])
  const handsRef = useRef<HandFrame[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const stop = () => {
    runningRef.current = false
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }
    stopStream(streamRef.current)
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    const overlay = overlayRef.current
    const context = overlay?.getContext('2d')
    if (overlay && context) {
      context.clearRect(0, 0, overlay.width, overlay.height)
    }
    handsRef.current = []
    lastHandCountRef.current = 0
    setHands([])
    setStatus('idle')
  }

  const start = async () => {
    if (runningRef.current || status === 'starting') return

    setStatus('starting')
    setErrorMessage(null)

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('missing')
        setErrorMessage('This browser cannot open a camera.')
        return
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      streamRef.current = stream

      const video = videoRef.current
      if (!video) {
        stopStream(stream)
        setStatus('error')
        setErrorMessage('The camera preview is not ready.')
        return
      }

      video.srcObject = stream
      await video.play()

      if (!landmarkerRef.current) {
        landmarkerRef.current = await createHandLandmarker()
      }

      runningRef.current = true
      lastVideoTimeRef.current = -1
      setStatus('running')

      const tick = () => {
        if (!runningRef.current) return

        const currentVideo = videoRef.current
        const overlay = overlayRef.current
        const landmarker = landmarkerRef.current
        const context = overlay?.getContext('2d')

        if (
          currentVideo &&
          overlay &&
          landmarker &&
          context &&
          currentVideo.readyState >= 2 &&
          currentVideo.currentTime !== lastVideoTimeRef.current
        ) {
          lastVideoTimeRef.current = currentVideo.currentTime
          const timestampMs = Math.max(
            performance.now(),
            lastTimestampRef.current + 1,
          )
          lastTimestampRef.current = timestampMs

          const result = landmarker.detectForVideo(currentVideo, timestampMs)
          const nextHands = toHandFrames(result, timestampMs)
          handsRef.current = nextHands
          if (nextHands.length !== lastHandCountRef.current) {
            lastHandCountRef.current = nextHands.length
            setHands(nextHands)
          }

          const width = overlay.clientWidth
          const height = overlay.clientHeight
          if (overlay.width !== width || overlay.height !== height) {
            overlay.width = width
            overlay.height = height
          }
          drawHands(context, nextHands, width, height)
        }

        frameRef.current = requestAnimationFrame(tick)
      }

      frameRef.current = requestAnimationFrame(tick)
    } catch (error) {
      stopStream(streamRef.current)
      streamRef.current = null
      const denied =
        error instanceof DOMException &&
        (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError')
      const missing =
        error instanceof DOMException &&
        (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')

      if (denied) {
        setStatus('denied')
        setErrorMessage('Camera permission was denied. Mouse still works.')
        return
      }
      if (missing) {
        setStatus('missing')
        setErrorMessage('No camera was found. Mouse still works.')
        return
      }

      setStatus('error')
      setErrorMessage(
        error instanceof Error ? error.message : 'Hand tracking failed to start.',
      )
    }
  }

  useEffect(() => {
    return () => {
      runningRef.current = false
      if (frameRef.current) cancelAnimationFrame(frameRef.current)
      stopStream(streamRef.current)
      landmarkerRef.current?.close()
      landmarkerRef.current = null
    }
  }, [])

  return {
    videoRef,
    overlayRef,
    status,
    hands,
    handsRef,
    errorMessage,
    start,
    stop,
  }
}
