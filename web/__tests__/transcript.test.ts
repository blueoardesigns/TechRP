import { describe, it, expect } from 'vitest'
import { parseTranscript, messageOffsetSeconds } from '../lib/transcript'

const START = '2026-08-07T12:00:00.000Z'

describe('parseTranscript', () => {
  it('parses the JSON string the web app stores', () => {
    const raw = JSON.stringify([{ role: 'user', content: 'Hi', timestamp: START }])
    expect(parseTranscript(raw)).toEqual([{ role: 'user', content: 'Hi', timestamp: START }])
  })

  // The mobile app inserts the transcript as an array rather than a JSON
  // string, so rows written from the phone arrive already parsed.
  it('accepts an array that was stored without stringifying', () => {
    const raw = [{ role: 'assistant', content: 'Hello', timestamp: START }]
    expect(parseTranscript(raw)).toEqual(raw)
  })

  it('returns an empty list for null, malformed JSON, or a non-array', () => {
    expect(parseTranscript(null)).toEqual([])
    expect(parseTranscript('{not json')).toEqual([])
    expect(parseTranscript('{"role":"user"}')).toEqual([])
    expect(parseTranscript(42)).toEqual([])
  })

  it('drops entries that are not usable transcript lines', () => {
    const raw = JSON.stringify([
      { role: 'user', content: 'kept' },
      { role: 'user' },
      null,
      'nope',
    ])
    expect(parseTranscript(raw)).toEqual([{ role: 'user', content: 'kept' }])
  })
})

describe('messageOffsetSeconds', () => {
  it('returns whole seconds elapsed since the call started', () => {
    const msg = { role: 'user' as const, content: 'x', timestamp: '2026-08-07T12:01:30.400Z' }
    expect(messageOffsetSeconds(msg, START)).toBe(90)
  })

  // Sessions recorded before per-message timestamps existed cannot be synced to
  // audio. Their comments still anchor to a line; they just do not seek.
  it('returns null when the message has no timestamp', () => {
    expect(messageOffsetSeconds({ role: 'user', content: 'x' }, START)).toBeNull()
  })

  it('returns null when the session has no start time or the values are unparsable', () => {
    const msg = { role: 'user' as const, content: 'x', timestamp: START }
    expect(messageOffsetSeconds(msg, null)).toBeNull()
    expect(messageOffsetSeconds({ ...msg, timestamp: 'garbage' }, START)).toBeNull()
    expect(messageOffsetSeconds(msg, 'garbage')).toBeNull()
  })

  // Clock skew between the client that timestamped the message and the stored
  // start time must never produce a negative seek target.
  it('clamps a message stamped before the call start to zero', () => {
    const msg = { role: 'user' as const, content: 'x', timestamp: '2026-08-07T11:59:58.000Z' }
    expect(messageOffsetSeconds(msg, START)).toBe(0)
  })
})
