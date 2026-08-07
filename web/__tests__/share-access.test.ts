import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { loadReviewSession } from '../lib/share-access'
import { allowRequest } from '../lib/rate-limit'

const FUTURE = new Date(Date.now() + 86_400_000).toISOString()
const PAST = new Date(Date.now() - 86_400_000).toISOString()

const ROW = {
  id: 'sess-1',
  user_id: 'owner-1',
  organization_id: 'org-1',
  started_at: '2026-08-07T12:00:00.000Z',
  transcript: '[]',
  vapi_call_id: 'call-1',
  share_token: 'tok',
  share_mode: 'review',
  share_expires_at: FUTURE,
}

function serviceReturning(row: unknown) {
  return { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }
}

describe('loadReviewSession', () => {
  it('returns the session for a valid review-mode token', async () => {
    const s = await loadReviewSession(serviceReturning(ROW), 'tok')
    expect(s?.id).toBe('sess-1')
  })

  // A summary link is the LinkedIn-shareable page. It must never grant access
  // to audio or transcript, which is exactly what these routes hand out.
  it('refuses a summary-mode token', async () => {
    const s = await loadReviewSession(serviceReturning({ ...ROW, share_mode: 'summary' }), 'tok')
    expect(s).toBeNull()
  })

  it('refuses an expired token', async () => {
    const s = await loadReviewSession(serviceReturning({ ...ROW, share_expires_at: PAST }), 'tok')
    expect(s).toBeNull()
  })

  it('refuses a revoked token', async () => {
    const s = await loadReviewSession(serviceReturning({ ...ROW, share_token: null }), 'tok')
    expect(s).toBeNull()
  })

  it('refuses an unknown token', async () => {
    expect(await loadReviewSession(serviceReturning(null), 'nope')).toBeNull()
  })

  it('refuses a missing or non-string token without querying', async () => {
    const from = vi.fn()
    expect(await loadReviewSession({ from } as any, undefined)).toBeNull()
    expect(await loadReviewSession({ from } as any, 123)).toBeNull()
    expect(from).not.toHaveBeenCalled()
  })

  it('treats a token with no expiry as still valid', async () => {
    const s = await loadReviewSession(serviceReturning({ ...ROW, share_expires_at: null }), 'tok')
    expect(s?.id).toBe('sess-1')
  })

  // An unparsable expiry date is treated as malformed state. Authorization must fail
  // closed when expiry is corrupted or invalid—never proceed with uncertain dates.
  it('refuses a token with an unparsable expiry date', async () => {
    const s = await loadReviewSession(serviceReturning({ ...ROW, share_expires_at: 'not a date' }), 'tok')
    expect(s).toBeNull()
  })
})

describe('allowRequest', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('allows up to the limit then refuses', () => {
    expect(allowRequest('ip-a', 2, 1000)).toBe(true)
    expect(allowRequest('ip-a', 2, 1000)).toBe(true)
    expect(allowRequest('ip-a', 2, 1000)).toBe(false)
  })

  it('tracks keys independently', () => {
    allowRequest('ip-b', 1, 1000)
    expect(allowRequest('ip-b', 1, 1000)).toBe(false)
    expect(allowRequest('ip-c', 1, 1000)).toBe(true)
  })

  it('allows again once the window has passed', () => {
    allowRequest('ip-d', 1, 1000)
    expect(allowRequest('ip-d', 1, 1000)).toBe(false)
    vi.advanceTimersByTime(1001)
    expect(allowRequest('ip-d', 1, 1000)).toBe(true)
  })
})
