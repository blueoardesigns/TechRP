// web/lib/transcript.ts
//
// Transcripts are written by two clients with different shapes: the web app
// stores JSON.stringify(messages), the mobile app inserts the array directly.
// Both carry ISO timestamps per message, which is what lets a comment anchored
// to a transcript line resolve to a position in the recording.
export interface TranscriptMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
}

function isTranscriptMessage(value: unknown): value is TranscriptMessage {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  return (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string';
}

export function parseTranscript(raw: unknown): TranscriptMessage[] {
  let value = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.filter(isTranscriptMessage);
}

/**
 * Seconds from the start of the call to this message. Null when it cannot be
 * computed — the caller must treat that as "not seekable" rather than zero,
 * since zero would silently point every unsynced comment at the call opening.
 */
export function messageOffsetSeconds(
  message: TranscriptMessage,
  startedAt: string | null,
): number | null {
  if (!message.timestamp || !startedAt) return null;
  const at = new Date(message.timestamp).getTime();
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(at) || Number.isNaN(start)) return null;
  return Math.max(0, Math.floor((at - start) / 1000));
}
