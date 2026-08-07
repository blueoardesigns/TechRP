-- Review-mode share links and transcript-anchored comments.
--
-- share_mode defaults to 'summary', which is exactly what every share link
-- created before this migration renders: score, coaching summary, strengths,
-- improvements, actions. Only 'review' exposes the recording and transcript,
-- so no previously-shared URL starts leaking audio.
ALTER TABLE training_sessions
  ADD COLUMN IF NOT EXISTS share_mode TEXT NOT NULL DEFAULT 'summary';

ALTER TABLE training_sessions
  DROP CONSTRAINT IF EXISTS training_sessions_share_mode_check;

ALTER TABLE training_sessions
  ADD CONSTRAINT training_sessions_share_mode_check
  CHECK (share_mode IN ('summary', 'review'));

-- Comments are anchored to a transcript line, not to a wall-clock position:
-- anchor_message_index is the index into the parsed transcript array and is the
-- durable anchor. anchor_offset_seconds is derived from that message's
-- timestamp at insert time and is nullable, because sessions recorded before
-- per-message timestamps existed cannot produce one.
CREATE TABLE IF NOT EXISTS session_comments (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id            UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  author_name           TEXT NOT NULL,
  body                  TEXT NOT NULL,
  anchor_message_index  INT  NOT NULL,
  anchor_offset_seconds INT,
  -- sha256 of an opaque token the commenter's browser keeps in localStorage.
  -- The raw token is never stored; it is the only thing that lets an anonymous
  -- commenter delete their own comment.
  author_token_hash     TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_session_comments_session
  ON session_comments (session_id, anchor_message_index);

-- Anonymous clients never reach this table directly. Every read and write goes
-- through a service-role route that authorizes by share token or by session
-- ownership, so RLS is enabled with no permissive policy at all.
ALTER TABLE session_comments ENABLE ROW LEVEL SECURITY;
