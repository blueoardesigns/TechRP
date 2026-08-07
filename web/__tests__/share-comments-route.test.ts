import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createHash } from 'crypto'

const mockLoadReviewSession = vi.fn()
const mockAllowRequest = vi.fn()
const mockInsert = vi.fn()
const mockSelectList = vi.fn()
const mockRequireUser = vi.fn()
const mockCanAccessOwned = vi.fn()
const mockDelete = vi.fn()
const mockCommentRow = vi.fn()

vi.mock('@/lib/share-access', () => ({
  loadReviewSession: (...a: unknown[]) => mockLoadReviewSession(...a),
}))
vi.mock('@/lib/rate-limit', () => ({
  allowRequest: (...a: unknown[]) => mockAllowRequest(...a),
  clientKey: () => 'test-client',
}))
vi.mock('@/lib/api-auth', () => ({
  requireUser: (...a: unknown[]) => mockRequireUser(...a),
  canAccessOwned: (...a: unknown[]) => mockCanAccessOwned(...a),
}))
vi.mock('@/lib/supabase-server', () => ({
  createServiceSupabase: () => ({
    from: () => ({
      insert: (row: unknown) => {
        mockInsert(row)
        return { select: () => ({ single: async () => ({ data: { id: 'c-1', ...(row as object) }, error: null }) }) }
      },
      select: () => ({
        eq: () => ({
          order: async () => mockSelectList(),
          maybeSingle: async () => ({ data: mockCommentRow(), error: null }),
        }),
      }),
      delete: () => ({
        eq: async () => { mockDelete(); return { error: null } },
      }),
    }),
  }),
}))

const { GET, POST } = await import('../app/api/share/[token]/comments/route')
const { DELETE } = await import('../app/api/share/[token]/comments/[commentId]/route')

const START = '2026-08-07T12:00:00.000Z'
const SESSION = {
  id: 'sess-1',
  user_id: 'owner-1',
  organization_id: 'org-1',
  started_at: START,
  transcript: JSON.stringify([
    { role: 'assistant', content: 'Hello', timestamp: START },
    { role: 'user', content: 'Hi there', timestamp: '2026-08-07T12:00:45.000Z' },
  ]),
  vapi_call_id: 'call-1',
}

function post(body: unknown) {
  return new Request('http://localhost/api/share/tok/comments', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  }) as any
}

const params = { params: { token: 'tok' } }
const VALID = { author_name: 'Dana', body: 'Nice recovery here.', anchor_message_index: 1, author_token: 'abc123' }

beforeEach(() => {
  mockLoadReviewSession.mockResolvedValue(SESSION)
  mockAllowRequest.mockReturnValue(true)
  mockSelectList.mockResolvedValue({ data: [], error: null })
})
afterEach(() => vi.clearAllMocks())

describe('POST /api/share/[token]/comments', () => {
  it('creates a comment anchored to a transcript line', async () => {
    const res = await POST(post(VALID), params)
    expect(res.status).toBe(201)
    expect(mockInsert).toHaveBeenCalled()
    const row = mockInsert.mock.calls[0][0]
    expect(row.session_id).toBe('sess-1')
    expect(row.anchor_message_index).toBe(1)
    expect(row.author_name).toBe('Dana')
  })

  // The offset is what makes the comment surface at the right moment during
  // playback, and it must be derived server-side so a client cannot claim an
  // arbitrary position in the recording.
  it('derives the offset from the anchored message, ignoring any client value', async () => {
    await POST(post({ ...VALID, anchor_offset_seconds: 9999 }), params)
    expect(mockInsert.mock.calls[0][0].anchor_offset_seconds).toBe(45)
  })

  it('stores a hash of the author token, never the token itself', async () => {
    await POST(post(VALID), params)
    const row = mockInsert.mock.calls[0][0]
    expect(row.author_token_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(JSON.stringify(row)).not.toContain('abc123')
  })

  it('rejects an anchor that is not a line in this transcript', async () => {
    const res = await POST(post({ ...VALID, anchor_message_index: 47 }), params)
    expect(res.status).toBe(400)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('rejects an empty name or body, and an over-long body', async () => {
    expect((await POST(post({ ...VALID, author_name: '   ' }), params)).status).toBe(400)
    expect((await POST(post({ ...VALID, body: '' }), params)).status).toBe(400)
    expect((await POST(post({ ...VALID, body: 'x'.repeat(2001) }), params)).status).toBe(400)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('404s for a token that does not grant review access', async () => {
    mockLoadReviewSession.mockResolvedValue(null)
    const res = await POST(post(VALID), params)
    expect(res.status).toBe(404)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  // author_token is unauthenticated input fed straight into sha256 — without
  // a cap, nothing stops an oversized value from being sent on every request
  // to this public route. Legitimate callers only ever send a 64-char hex
  // token, so this cannot reject a real client.
  it('rejects an author token over 256 characters', async () => {
    const res = await POST(post({ ...VALID, author_token: 'a'.repeat(257) }), params)
    expect(res.status).toBe(400)
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('429s when the caller exceeds the rate limit', async () => {
    mockAllowRequest.mockReturnValue(false)
    const res = await POST(post(VALID), params)
    expect(res.status).toBe(429)
    expect(mockInsert).not.toHaveBeenCalled()
  })
})

describe('GET /api/share/[token]/comments', () => {
  it('never leaks the author token hash to the browser', async () => {
    mockSelectList.mockResolvedValue({
      data: [{
        id: 'c-1', author_name: 'Dana', body: 'Nice.', anchor_message_index: 1,
        anchor_offset_seconds: 45, created_at: START, author_token_hash: 'deadbeef',
      }],
      error: null,
    })
    const req = new Request('http://localhost/api/share/tok/comments') as any
    const res = await GET(req, params)
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(json.comments[0].id).toBe('c-1')
    expect(JSON.stringify(json)).not.toContain('deadbeef')
    expect(json.comments[0].author_token_hash).toBeUndefined()
  })

  it('404s for a token that does not grant review access', async () => {
    mockLoadReviewSession.mockResolvedValue(null)
    const req = new Request('http://localhost/api/share/tok/comments') as any
    expect((await GET(req, params)).status).toBe(404)
  })
})

describe('DELETE /api/share/[token]/comments/[commentId]', () => {
  const delParams = { params: { token: 'tok', commentId: 'c-1' } }
  const AUTHOR_HASH = createHash('sha256').update('abc123').digest('hex')

  beforeEach(() => {
    mockCommentRow.mockReturnValue({ id: 'c-1', session_id: 'sess-1', author_token_hash: AUTHOR_HASH })
    mockRequireUser.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) })
  })

  it('lets the original author delete their own comment', async () => {
    const req = new Request('http://localhost/api/share/tok/comments/c-1?author_token=abc123', { method: 'DELETE' }) as any
    expect((await DELETE(req, delParams)).status).toBe(200)
    expect(mockDelete).toHaveBeenCalled()
  })

  // Without this, anyone holding the public link could delete anyone's comment.
  it('refuses a different visitor holding the same public link', async () => {
    const req = new Request('http://localhost/api/share/tok/comments/c-1?author_token=someone-else', { method: 'DELETE' }) as any
    expect((await DELETE(req, delParams)).status).toBe(403)
    expect(mockDelete).not.toHaveBeenCalled()
  })

  it('lets the session owner moderate any comment', async () => {
    mockRequireUser.mockResolvedValue({ ok: true, user: { profileId: 'owner-1' }, service: {} })
    mockCanAccessOwned.mockReturnValue(true)
    const req = new Request('http://localhost/api/share/tok/comments/c-1', { method: 'DELETE' }) as any
    expect((await DELETE(req, delParams)).status).toBe(200)
  })

  it('refuses to delete a comment belonging to a different session', async () => {
    mockCommentRow.mockReturnValue({ id: 'c-1', session_id: 'other-session', author_token_hash: AUTHOR_HASH })
    const req = new Request('http://localhost/api/share/tok/comments/c-1?author_token=abc123', { method: 'DELETE' }) as any
    expect((await DELETE(req, delParams)).status).toBe(404)
    expect(mockDelete).not.toHaveBeenCalled()
  })
})
