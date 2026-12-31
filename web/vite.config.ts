import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { gazetteRootFromGraph, readGazetteSource } from './gazetteSource.ts'

const graphPath = path.resolve(import.meta.dirname, 'public/graph.json')

function sendSource(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (!req.url?.startsWith('/source')) {
    next()
    return
  }

  const url = new URL(req.url, 'http://127.0.0.1')
  if (url.pathname !== '/source') {
    next()
    return
  }

  const relPath = url.searchParams.get('path') ?? ''
  const source = readGazetteSource(gazetteRootFromGraph(graphPath), relPath)
  if (source === null) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Source not found.')
    return
  }

  res.statusCode = 200
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.end(source)
}

function gazetteSourcePlugin(): Plugin {
  return {
    name: 'gazette-source',
    configureServer(server) {
      server.middlewares.use(sendSource)
    },
    configurePreviewServer(server) {
      server.middlewares.use(sendSource)
    },
  }
}

export default defineConfig({
  plugins: [react(), gazetteSourcePlugin()],
  server: {
    proxy: {
      '/live': {
        target: 'ws://127.0.0.1:8002',
        ws: true,
      },
      '/ingest': 'http://127.0.0.1:8002',
      '/replay': 'http://127.0.0.1:8002',
      '/health': 'http://127.0.0.1:8002',
      '/nodes': 'http://127.0.0.1:8002',
      '/agent': 'http://127.0.0.1:8002',
    },
  },
  preview: {
    proxy: {
      '/live': {
        target: 'ws://127.0.0.1:8002',
        ws: true,
      },
      '/ingest': 'http://127.0.0.1:8002',
      '/replay': 'http://127.0.0.1:8002',
      '/health': 'http://127.0.0.1:8002',
      '/nodes': 'http://127.0.0.1:8002',
      '/agent': 'http://127.0.0.1:8002',
    },
  },
})
