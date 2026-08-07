// web/app/api/share/[token]/comments/route.ts
//
// Anonymous, token-authorized comments on a shared session. Identity is a name
// the commenter types — deliberate: the audience is coaches and teammates
// holding a private URL. The only durable identity is an opaque token their
// browser keeps in localStorage, stored here as a hash so it can authorize a
// later delete without the server ever holding the secret.
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { createServiceSupabase } from '@/lib/supabase-server';
import { loadReviewSession } from '@/lib/share-access';
import { allowRequest, clientKey } from '@/lib/rate-limit';
import { parseTranscript, messageOffsetSeconds } from '@/lib/transcript';

const MAX_NAME = 60;
const MAX_BODY = 2000;
const MAX_AUTHOR_TOKEN = 256;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function publicComment(row: any, viewerHash: string | null) {
  return {
    id: row.id,
    author_name: row.author_name,
    body: row.body,
    anchor_message_index: row.anchor_message_index,
    anchor_offset_seconds: row.anchor_offset_seconds ?? null,
    created_at: row.created_at,
    mine: !!viewerHash && row.author_token_hash === viewerHash,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const service = createServiceSupabase();
  const session = await loadReviewSession(service, params.token);
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // The viewer's raw token arrives as a query param so the UI can mark which
  // comments they may delete. It is hashed here and never stored from a read.
  const raw = new URL(request.url).searchParams.get('author_token');
  const viewerHash = raw ? hashToken(raw) : null;

  const { data, error } = await service
    .from('session_comments')
    .select('id, author_name, body, anchor_message_index, anchor_offset_seconds, created_at, author_token_hash')
    .eq('session_id', session.id)
    .order('created_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    comments: (data ?? []).map((row: any) => publicComment(row, viewerHash)),
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: { token: string } },
) {
  const service = createServiceSupabase();
  const session = await loadReviewSession(service, params.token);
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (!allowRequest(`comment:${clientKey(request)}`, RATE_LIMIT, RATE_WINDOW_MS)) {
    return NextResponse.json({ error: 'Too many comments — try again later' }, { status: 429 });
  }

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });

  const authorName = typeof body.author_name === 'string' ? body.author_name.trim() : '';
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  const index = typeof body.anchor_message_index === 'number' ? body.anchor_message_index : -1;
  const authorToken = typeof body.author_token === 'string' ? body.author_token : '';

  if (!authorName || authorName.length > MAX_NAME) {
    return NextResponse.json({ error: 'A name is required' }, { status: 400 });
  }
  if (!text || text.length > MAX_BODY) {
    return NextResponse.json({ error: 'A comment of 1–2000 characters is required' }, { status: 400 });
  }
  if (!authorToken) {
    return NextResponse.json({ error: 'Missing author token' }, { status: 400 });
  }
  if (authorToken.length > MAX_AUTHOR_TOKEN) {
    return NextResponse.json({ error: 'Invalid author token' }, { status: 400 });
  }

  // The anchor must name a real line in this transcript — otherwise the comment
  // would render nowhere and could not be deleted from the UI.
  const messages = parseTranscript(session.transcript);
  if (!Number.isInteger(index) || index < 0 || index >= messages.length) {
    return NextResponse.json({ error: 'Comment is not anchored to a transcript line' }, { status: 400 });
  }

  // Derived server-side: a client must not be able to claim an arbitrary
  // position in the recording.
  const offset = messageOffsetSeconds(messages[index], session.started_at);

  const { data, error } = await service
    .from('session_comments')
    .insert({
      session_id: session.id,
      author_name: authorName,
      body: text,
      anchor_message_index: index,
      anchor_offset_seconds: offset,
      author_token_hash: hashToken(authorToken),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ comment: publicComment(data, hashToken(authorToken)) }, { status: 201 });
}
