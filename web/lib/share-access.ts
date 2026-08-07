// web/lib/share-access.ts
//
// A review-mode share token is the entire authentication for the public
// recording and comment routes, so this is the one place that decides whether a
// token grants access. A summary-mode token must never pass: that link is meant
// to be posted publicly and exposes only the score and coaching feedback.
export interface ReviewSession {
  id: string;
  user_id: string | null;
  organization_id: string | null;
  started_at: string;
  transcript: unknown;
  vapi_call_id: string | null;
}

export async function loadReviewSession(
  service: any,
  token: unknown,
): Promise<ReviewSession | null> {
  if (typeof token !== 'string' || !token) return null;

  const { data } = await service
    .from('training_sessions')
    .select('id, user_id, organization_id, started_at, transcript, vapi_call_id, share_token, share_mode, share_expires_at')
    .eq('share_token', token)
    .maybeSingle();

  if (!data || !data.share_token) return null;
  if (data.share_mode !== 'review') return null;

  // If expiry is present, it must be a valid, unexpired date. An unparsable value
  // is treated as expired—authorization must fail closed, never proceed on malformed state.
  if (data.share_expires_at) {
    const expiryTime = new Date(data.share_expires_at).getTime();
    if (!Number.isFinite(expiryTime) || expiryTime < Date.now()) return null;
  }

  return {
    id: data.id,
    user_id: data.user_id ?? null,
    organization_id: data.organization_id ?? null,
    started_at: data.started_at,
    transcript: data.transcript,
    vapi_call_id: data.vapi_call_id ?? null,
  };
}
