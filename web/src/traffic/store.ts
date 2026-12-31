import { create } from 'zustand'
import type { Flight, LiveTrace, NodeTraffic } from './types'

const MAX_FLIGHTS = 8
const FLIGHT_MS = 1800

type TrafficState = {
  connected: boolean
  recordingReady: boolean
  nodeTraffic: Record<string, NodeTraffic>
  flights: Flight[]
  setConnected: (connected: boolean) => void
  setRecordingReady: (recordingReady: boolean) => void
  applyTrace: (trace: LiveTrace) => void
  pruneFlights: (now: number) => void
}

export const useTrafficStore = create<TrafficState>((set) => ({
  connected: false,
  recordingReady: false,
  nodeTraffic: {},
  flights: [],
  setConnected: (connected) => set({ connected }),
  setRecordingReady: (recordingReady) => set({ recordingReady }),
  applyTrace: (trace) =>
    set((state) => ({
      nodeTraffic: { ...state.nodeTraffic, ...trace.nodes },
      recordingReady: true,
      flights: [
        ...state.flights,
        {
          id: `${trace.traceId}-${Date.now()}`,
          path: trace.path,
          status: trace.status,
          startedAt: performance.now(),
        },
      ].slice(-MAX_FLIGHTS),
    })),
  pruneFlights: (now) =>
    set((state) => {
      const flights = state.flights.filter(
        (flight) => now - flight.startedAt < FLIGHT_MS,
      )
      return flights.length === state.flights.length ? state : { flights }
    }),
}))

export { FLIGHT_MS }
