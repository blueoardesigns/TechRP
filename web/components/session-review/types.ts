// web/components/session-review/types.ts
//
// One review UI serves two callers with different auth: the public share page
// (token in the URL) and the owner's session page (cookie session). They differ
// only in which endpoints back the CommentApi and whether moderation is on, so
// the components take behavior as props rather than reaching for auth
// themselves.
export interface SessionComment {
  id: string;
  author_name: string;
  body: string;
  anchor_message_index: number;
  anchor_offset_seconds: number | null;
  created_at: string;
  /** True when this browser's stored author token created the comment. */
  mine: boolean;
}

/** Opaque per-browser identity, the only thing that lets an anonymous
 *  commenter delete their own comment later. */
export function getAuthorToken(): string {
  const KEY = 'techrp_comment_token';
  const existing = localStorage.getItem(KEY);
  if (existing) return existing;
  const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  localStorage.setItem(KEY, token);
  return token;
}

export const COMMENT_NAME_KEY = 'techrp_comment_name';
