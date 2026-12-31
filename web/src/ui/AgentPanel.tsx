import { useEffect, useState, type FormEvent } from 'react'
import { useSceneStore } from '../store'

type AgentRun = {
  status: string
  answer?: string | null
  error?: string | null
  looks?: string[]
  patchId?: string | null
  proposal?: { reason?: string; paths?: string[]; diff?: string } | null
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function AgentPanel({ nodeId }: { nodeId: string | null }) {
  const setAgentLook = useSceneStore((state) => state.setAgentLook)
  const [question, setQuestion] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [runId, setRunId] = useState<string | null>(null)
  const [patchId, setPatchId] = useState<string | null>(null)
  const [proposal, setProposal] = useState<string | null>(null)
  const [approval, setApproval] = useState<string | null>(null)

  const reset = () => {
    setStatus(null)
    setError(null)
    setAnswer(null)
    setRunId(null)
    setPatchId(null)
    setProposal(null)
    setApproval(null)
  }

  useEffect(() => {
    const onAgent = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        nodeId?: string
        text?: string
        status?: string
        answer?: string
        error?: string
      }
      if (detail.nodeId) setAgentLook(detail.nodeId)
      if (detail.text) setStatus(detail.text)
      if (detail.status === 'done') {
        setBusy(false)
        setAnswer(detail.answer ?? '')
        setStatus('Investigation finished.')
      }
      if (detail.status === 'error') {
        setBusy(false)
        setError(detail.error ?? 'The agent failed.')
      }
    }
    window.addEventListener('cutaway-agent', onAgent)
    return () => window.removeEventListener('cutaway-agent', onAgent)
  }, [setAgentLook])

  const poll = async (id: string) => {
    const response = await fetch(`/agent/runs/${id}`)
    if (!response.ok) return
    const run = (await response.json()) as AgentRun
    if (run.looks?.length) setAgentLook(run.looks[run.looks.length - 1] ?? null)
    if (run.status === 'running') {
      window.setTimeout(() => void poll(id), 400)
      return
    }
    setBusy(false)
    setRunId(id)
    if (run.status === 'error') {
      setError(run.error || 'The agent failed.')
      return
    }
    setAnswer(run.answer || '')
    setPatchId(run.patchId ?? null)
    if (run.proposal) {
      const paths = (run.proposal.paths || []).join(', ')
      setProposal(`${run.proposal.reason || 'Proposed patch'}${paths ? ` (${paths})` : ''}`)
      setStatus('Waiting for approval. Nothing has been applied.')
    } else {
      setStatus('Investigation finished.')
    }
  }

  const ask = async (event: FormEvent) => {
    event.preventDefault()
    const text = question.trim()
    if (!text || busy) return
    reset()
    setBusy(true)
    setStatus('Starting investigation.')
    setAgentLook(nodeId)
    try {
      const response = await fetch('/agent/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, nodeId }),
      })
      const payload = (await response.json()) as { id?: string; detail?: string }
      if (!response.ok) throw new Error(payload.detail || 'Could not start the agent.')
      if (!payload.id) throw new Error('The agent did not return a run id.')
      void poll(payload.id)
    } catch (caught) {
      setBusy(false)
      setError(messageOf(caught, 'Could not start the agent.'))
    }
  }

  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(`/agent/runs/${runId}/approve`, { method: 'POST' })
      const payload = (await response.json()) as {
        detail?: string
        status?: string
        tests?: { ok?: boolean }
      }
      if (!response.ok) throw new Error(payload.detail || 'Could not approve the patch.')
      setApproval(
        `Approved in a worktree. ${payload.tests?.ok ? 'Tests passed.' : 'Tests did not pass.'} The working copy was not edited.`,
      )
      setStatus(payload.status || 'approved')
    } catch (caught) {
      setError(messageOf(caught, 'Could not approve the patch.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="agent" onSubmit={(event) => void ask(event)}>
      {status || error ? (
        <div className="agent-result" aria-live="polite">
          <div className="agent-status">
            <p>{error ?? status}</p>
            {busy ? null : (
              <button type="button" className="text-btn" onClick={reset}>
                Clear
              </button>
            )}
          </div>
          {answer ? <p className="agent-answer">{answer}</p> : null}
          {proposal ? <p className="agent-answer">{proposal}</p> : null}
          {patchId && runId && !approval ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void approve()}
            >
              Approve proposed fix
            </button>
          ) : null}
          {approval ? <p>{approval}</p> : null}
        </div>
      ) : null}
      <label htmlFor="agent-question">Ask the agent</label>
      <div className="agent-ask">
        <textarea
          id="agent-question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          rows={2}
          placeholder="Where is Claim defined?"
        />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Asking' : 'Ask'}
        </button>
      </div>
    </form>
  )
}
