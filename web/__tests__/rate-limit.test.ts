import { describe, it, expect } from 'vitest'
import { clientKey } from '../lib/rate-limit'

function req(headers: Record<string, string>) {
  return new Request('http://localhost/api/share/tok/comments', { headers }) as any
}

describe('clientKey', () => {
  it('prefers x-forwarded-for when present', () => {
    expect(clientKey(req({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }))).toBe('1.2.3.4')
  })

  // Not every platform sets x-forwarded-for. Without this fallback, every
  // caller on such a platform collapses into a single 'unknown' bucket and
  // shares one rate-limit budget — the throttle then behaves like a broken
  // feature (one commenter's traffic can lock out everyone else) rather than
  // a per-caller limit.
  it('falls back to x-real-ip when x-forwarded-for is absent', () => {
    expect(clientKey(req({ 'x-real-ip': '9.9.9.9' }))).toBe('9.9.9.9')
  })

  it('falls back to a shared bucket only when neither header is present', () => {
    expect(clientKey(req({}))).toBe('unknown')
  })
})
