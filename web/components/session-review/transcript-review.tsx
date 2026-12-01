'use client';

// web/components/session-review/transcript-review.tsx
//
// Renders a transcript with inline, per-line comment threads. Used by both
// the public share page and the owner's session page — this component does
// no I/O of its own; all data and all comment/seek behavior arrive as props
// so the two callers can wire up whatever auth they have.
import { useState, type KeyboardEvent } from 'react';
import type { TranscriptMessage } from '@/lib/transcript';
import { COMMENT_NAME_KEY, type SessionComment } from './types';

export function TranscriptReview({
  messages,
  personaName,
  comments,
  activeIndex,
  seekable,
  canModerate,
  canComment,
  onSeek,
  onCreate,
  onDelete,
}: {
  messages: TranscriptMessage[];
  personaName: string | null;
  comments: SessionComment[];
  /** Index of the line currently playing, or -1. */
  activeIndex: number;
  /** False when the session has no recording — hides seek affordances. */
  seekable: boolean;
  /** False when there is no comments endpoint — hides the Comment buttons. */
  canComment: boolean;
  canModerate: boolean;
  onSeek: (messageIndex: number) => void;
  onCreate: (messageIndex: number, authorName: string, body: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
}) {
  const [composerIndex, setComposerIndex] = useState<number | null>(null);
  const [composerName, setComposerName] = useState('');
  const [composerBody, setComposerBody] = useState('');
  const [composerSubmitting, setComposerSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  function openComposer(i: number) {
    setComposerIndex(i);
    setComposerName(
      typeof window !== 'undefined' ? localStorage.getItem(COMMENT_NAME_KEY) ?? '' : '',
    );
    setComposerBody('');
    setComposerError(null);
  }

  function closeComposer() {
    setComposerIndex(null);
    setComposerBody('');
    setComposerError(null);
  }

  async function handleSubmit() {
    if (composerIndex === null) return;
    const name = composerName.trim();
    const body = composerBody.trim();
    if (!name || !body) return;

    setComposerSubmitting(true);
    setComposerError(null);
    try {
      localStorage.setItem(COMMENT_NAME_KEY, name);
      await onCreate(composerIndex, name, body);
      closeComposer();
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to post comment.');
    } finally {
      setComposerSubmitting(false);
    }
  }

  if (messages.length === 0) {
    return <p className="text-center py-8 text-slate-600 text-sm">No transcript available.</p>;
  }

  return (
    <div className="max-h-[480px] overflow-y-auto flex flex-col gap-3 pr-1">
      {messages.map((msg, i) => {
        const lineComments = comments.filter((c) => c.anchor_message_index === i);
        const isActive = i === activeIndex;

        return (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className="max-w-[85%] flex flex-col gap-1">
              <div className="group relative">
                <div
                  id={`msg-${i}`}
                  {...(seekable && {
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': `Seek to message ${i + 1}`,
                    onClick: () => onSeek(i),
                    onKeyDown: (e: KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSeek(i);
                      }
                    },
                  })}
                  className={[
                    'max-w-full rounded-xl px-3 py-2',
                    msg.role === 'user'
                      ? 'bg-sky-500/15 border border-sky-500/20 rounded-br-none'
                      : 'bg-slate-800 border border-white/[0.06] rounded-bl-none',
                    isActive ? 'ring-1 ring-sky-400/60' : '',
                    seekable ? 'cursor-pointer' : '',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className={`text-[9px] font-semibold ${msg.role === 'user' ? 'text-emerald-400' : 'text-sky-400'}`}>
                      {msg.role === 'user' ? 'You' : (personaName || 'Contact')}
                    </p>
                    {lineComments.length > 0 && (
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">
                        {lineComments.length}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                </div>

                {canComment && (
                  <button
                    type="button"
                    className="absolute -bottom-2 right-2 text-[9px] px-2 py-0.5 rounded-full bg-slate-700 border border-white/10 text-slate-300 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      openComposer(i);
                    }}
                  >
                    Comment
                  </button>
                )}
              </div>

              {lineComments.length > 0 && (
                <ul className="flex flex-col gap-1 px-1">
                  {lineComments.map((c) => (
                    <li key={c.id} className="text-[11px] text-slate-400 flex items-start gap-1.5">
                      <span className="flex-1">
                        <span className="font-bold text-slate-300">{c.author_name}</span>{' '}
                        {c.body}
                      </span>
                      {(c.mine || canModerate) && (
                        <button
                          type="button"
                          aria-label="Delete comment"
                          className="text-slate-500 hover:text-red-400 leading-none"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(c.id);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {composerIndex === i && (
                <div
                  className="flex flex-col gap-1.5 px-1 py-1.5 rounded-lg bg-slate-900/60 border border-white/10"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={composerName}
                    onChange={(e) => setComposerName(e.target.value)}
                    placeholder="Your name"
                    className="text-[11px] bg-slate-800 border border-white/10 rounded px-2 py-1 text-slate-200 placeholder:text-slate-600"
                  />
                  <textarea
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder="Add a comment..."
                    rows={2}
                    className="text-[11px] bg-slate-800 border border-white/10 rounded px-2 py-1 text-slate-200 placeholder:text-slate-600 resize-none"
                  />
                  {composerError && <p className="text-[10px] text-red-400">{composerError}</p>}
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      type="button"
                      className="text-[10px] text-slate-400 hover:text-slate-200"
                      onClick={closeComposer}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={composerSubmitting}
                      className="text-[10px] font-semibold px-2 py-1 rounded bg-sky-500/20 border border-sky-500/30 text-sky-300 disabled:opacity-50"
                      onClick={handleSubmit}
                    >
                      {composerSubmitting ? 'Posting...' : 'Post'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
