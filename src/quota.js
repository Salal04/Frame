// Stops the action with the plan's message. If the server cannot be reached (plain vite dev) nothing is blocked.
export async function takeQuota(kind, count = 1) {
  const r = await fetch('/api/quota', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, count }) }).catch(() => null)
  if (r?.status === 429) throw new Error((await r.json()).error)
}
