// web/lib/rate-limit.ts
//
// Best-effort in-process throttle for anonymous writes. On serverless this is
// per-instance, so it slows a naive flood rather than guaranteeing a global
// cap — which is the right trade for a feature whose audience is coaches
// holding a private URL, not the open internet.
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
