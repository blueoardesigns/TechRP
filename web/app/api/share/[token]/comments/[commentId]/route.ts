// web/app/api/share/[token]/comments/[commentId]/route.ts
//
// Two parties may delete a comment: the anonymous author, proven by the opaque
// token their browser stored when they posted it, and the session owner, proven
// by an authenticated session. Nobody else.
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { createServiceSupabase } from '@/lib/supabase-server';
import { loadReviewSession } from '@/lib/share-access';
import { requireUser, canAccessOwned } from '@/lib/api-auth';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { token: string; commentId: string } },
) {
  const service = createServiceSupabase();
  const session = await loadReviewSession(service, params.token);
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const { data: comment } = await service
    .from('session_comments')
    .select('id, session_id, author_token_hash')
    .eq('id', params.commentId)
    .maybeSingle();

  if (!comment || comment.session_id !== session.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const raw = new URL(request.url).searchParams.get('author_token');
  let permitted = !!raw && hashToken(raw) === comment.author_token_hash;

  if (!permitted) {
    // Fall back to owner moderation. An anonymous caller simply fails this.
    const auth = await requireUser();
    permitted = auth.ok && canAccessOwned(auth.user, session.user_id, session.organization_id);
  }

  if (!permitted) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { error } = await service.from('session_comments').delete().eq('id', params.commentId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
