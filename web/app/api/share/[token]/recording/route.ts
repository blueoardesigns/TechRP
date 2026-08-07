// web/app/api/share/[token]/recording/route.ts
//
// Public sibling of /api/recording. Same presign, different gate: a review-mode
// share token instead of an authenticated session. Summary-mode tokens are
// rejected in loadReviewSession, so the LinkedIn-shareable link never yields
// audio.
import { NextRequest, NextResponse } from 'next/server';
import { createServiceSupabase } from '@/lib/supabase-server';
import { loadReviewSession } from '@/lib/share-access';
import { resolveRecordingUrl } from '@/lib/recording';

export async function POST(
  _request: NextRequest,
  { params }: { params: { token: string } },
) {
  try {
    const service = createServiceSupabase();
    const session = await loadReviewSession(service, params.token);
    if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!session.vapi_call_id) {
      return NextResponse.json({ error: 'Session has no recording' }, { status: 404 });
    }

    const result = await resolveRecordingUrl(session.vapi_call_id);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ recordingUrl: result.url });
  } catch (error) {
    console.error('Error fetching shared recording:', error);
    return NextResponse.json({ error: 'Failed to fetch recording' }, { status: 500 });
  }
}
