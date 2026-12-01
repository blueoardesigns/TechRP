// web/lib/rate-limit.ts
//
// Best-effort in-process throttle for anonymous writes. On serverless this is
// per-instance, so it slows a naive flood rather than guaranteeing a global
// cap — which is the right trade for a feature whose audience is coaches
// holding a private URL, not the open internet.
import type { NextRequest } from 'next/server';

const hits = new Map<string, number[]>();

export function allowRequest(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

/**
 * Best-effort caller identity for anonymous share routes. Not every platform
 * sets x-forwarded-for, so falling back to x-real-ip (and only then to a
 * shared 'unknown' bucket) avoids collapsing every caller on such a platform
 * into one shared budget.
 */
export function clientKey(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}
