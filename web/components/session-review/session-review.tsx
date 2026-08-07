'use client';

// web/components/session-review/session-review.tsx
//
// Data-fetching container that wires TranscriptReview (presentational) and
// ReviewPlayer (audio + time state) together. Used by both the public share
// page and the owner's session page — recordingEndpoint/commentsEndpoint are
// optional because a session that has never been shared has no share token,
// and there is nothing to authorize comment reads/writes with.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseTranscript, messageOffsetSeconds } from '@/lib/transcript';
import { TranscriptReview } from './transcript-review';
import { ReviewPlayer } from './review-player';
import { getAuthorToken, type SessionComment } from './types';

export function SessionReview({
  transcript,
  startedAt,
  personaName,
  hasRecording,
  recordingEndpoint,
  commentsEndpoint,
  canModerate,
}: {
  transcript: unknown;
  startedAt: string;
  personaName: string | null;
  hasRecording: boolean;
  /** Absent when no share token exists yet — the player is then not rendered. */
  recordingEndpoint?: string;
  /** Absent when no share token exists yet — commenting is then disabled. */
  commentsEndpoint?: string;
  canModerate: boolean;
}) {
  const messages = useMemo(() => parseTranscript(transcript), [transcript]);
  const offsets = useMemo(
    () => messages.map((m) => messageOffsetSeconds(m, startedAt)),
    [messages, startedAt],
  );

  const [comments, setComments] = useState<SessionComment[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [seekRequest, setSeekRequest] = useState<{ index: number; nonce: number } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!commentsEndpoint) return;
    let cancelled = false;
    fetch(`${commentsEndpoint}?author_token=${getAuthorToken()}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.comments)) setComments(d.comments);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [commentsEndpoint]);

  const onCreate = useCallback(
    async (messageIndex: number, authorName: string, body: string) => {
      if (!commentsEndpoint) return;
      const res = await fetch(commentsEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author_name: authorName,
          body,
          anchor_message_index: messageIndex,
          author_token: getAuthorToken(),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 404) {
          throw new Error('This link is no longer active.');
        }
        throw new Error(data?.error ?? 'Failed to post comment.');
      }
      const data = await res.json();
      setComments((prev) => [...prev, data.comment]);
    },
    [commentsEndpoint],
  );

  const onDelete = useCallback(
    async (commentId: string) => {
      if (!commentsEndpoint) return;
      setDeleteError(null);
      const res = await fetch(
        `${commentsEndpoint}/${commentId}?author_token=${getAuthorToken()}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        // A revoked link (404) or a delete attempt by someone other than the
        // author/owner (403) must not fail silently — the control did nothing
        // visible otherwise.
        const data = await res.json().catch(() => null);
        setDeleteError(data?.error ?? 'Failed to delete comment.');
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    },
    [commentsEndpoint],
  );

  const onSeek = useCallback((messageIndex: number) => {
    setSeekRequest((prev) => ({ index: messageIndex, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const seekable = hasRecording && !!recordingEndpoint && offsets.some((o) => o !== null);

  return (
    <div className="space-y-3">
      {deleteError && (
        <p className="text-[11px] text-red-400">{deleteError}</p>
      )}
      <TranscriptReview
        messages={messages}
        personaName={personaName}
        comments={comments}
        activeIndex={activeIndex}
        seekable={seekable}
        canComment={!!commentsEndpoint}
        canModerate={canModerate}
        onSeek={onSeek}
        onCreate={onCreate}
        onDelete={onDelete}
      />
      {hasRecording && recordingEndpoint && (
        <ReviewPlayer
          recordingEndpoint={recordingEndpoint}
          offsets={offsets}
          comments={comments}
          onActiveIndexChange={setActiveIndex}
          seekRequest={seekRequest}
        />
      )}
    </div>
  );
}
