import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockLoadReviewSession = vi.fn()
const mockResolveRecordingUrl = vi.fn()
const mockAllowRequest = vi.fn()

vi.mock('@/lib/share-access', () => ({
  loadReviewSession: (...a: unknown[]) => mockLoadReviewSession(...a),
}))
vi.mock('@/lib/recording', () => ({
  resolveRecordingUrl: (...a: unknown[]) => mockResolveRecordingUrl(...a),
}))
vi.mock('@/lib/supabase-server', () => ({ createServiceSupabase: () => ({}) }))
vi.mock('@/lib/rate-limit', () => ({
  allowRequest: (...a: unknown[]) => mockAllowRequest(...a),
  clientKey: () => 'test-client',
}))

const { POST } = await import('../app/api/share/[token]/recording/route')

const SIGNED = 'https://acct.r2.cloudflarestorage.com/x-mono.mp3?X-Amz-Signature=deadbeef'
const params = { params: { token: 'tok' } }
function req() {
  return new Request('http://localhost/api/share/tok/recording', { method: 'POST' }) as any
}

beforeEach(() => {
  mockLoadReviewSession.mockResolvedValue({ id: 'sess-1', vapi_call_id: 'call-1', started_at: '2026-08-07T12:00:00.000Z' })
  mockResolveRecordingUrl.mockResolvedValue({ ok: true, url: SIGNED })
  mockAllowRequest.mockReturnValue(true)
})
afterEach(() => vi.clearAllMocks())

describe('POST /api/share/[token]/recording', () => {
  it('presigns the recording for a review-mode token with no logged-in user', async () => {
    const res = await POST(req(), params)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual({ recordingUrl: SIGNED })
  })

  // The call id must come from the session the token resolves to, never from
  // the caller — otherwise any share link would mint audio for any call.
  it('uses the call id from the token-resolved session', async () => {
    await POST(req(), params)
    expect(mockResolveRecordingUrl).toHaveBeenCalledWith('call-1')
  })

  it('404s when the token is summary-mode, expired, revoked, or unknown', async () => {
    mockLoadReviewSession.mockResolvedValue(null)
    const res = await POST(req(), params)
    expect(res.status).toBe(404)
    expect(mockResolveRecordingUrl).not.toHaveBeenCalled()
  })

  it('404s when the session never had a recording', async () => {
    mockLoadReviewSession.mockResolvedValue({ id: 'sess-1', vapi_call_id: null })
    expect((await POST(req(), params)).status).toBe(404)
    expect(mockResolveRecordingUrl).not.toHaveBeenCalled()
  })

  it('propagates an upstream failure status', async () => {
    mockResolveRecordingUrl.mockResolvedValue({ ok: false, status: 404, error: 'Recording not available yet' })
    expect((await POST(req(), params)).status).toBe(404)
  })

  // Anyone holding a review link can loop this endpoint — each hit costs a
  // Vapi API call plus a SigV4 signature. Without a limit here, the presign
  // route is the cheapest way to run up that cost against someone else's link.
  it('429s when the caller exceeds the rate limit, without resolving a recording', async () => {
    mockAllowRequest.mockReturnValue(false)
    const res = await POST(req(), params)
    expect(res.status).toBe(429)
    expect(mockResolveRecordingUrl).not.toHaveBeenCalled()
  })
})
