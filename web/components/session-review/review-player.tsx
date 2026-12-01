'use client';

// web/components/session-review/review-player.tsx
//
// Owns the <audio> element and all time state: fetching the recording URL,
// tracking playback position against transcript offsets, auto-scrolling the
// transcript to the active line, and reacting to seek requests from clicks
// on a transcript line. Kept separate from session-review.tsx so the
// container can own data fetching while this stays focused on the DOM/audio
// side effects.
import { useEffect, useRef, useState } from 'react';
import type { SessionComment } from './types';

export function ReviewPlayer({
  recordingEndpoint,
  offsets,
  comments,
  onActiveIndexChange,
  seekRequest,
}: {
  /** POST endpoint that returns { recordingUrl }. */
  recordingEndpoint: string;
  /** offsets[i] is the start second of message i, or null when unsynced. */
  offsets: (number | null)[];
  comments: SessionComment[];
  onActiveIndexChange: (index: number) => void;
  /** Incrementing counter + target index; changing it triggers a seek. */
  seekRequest: { index: number; nonce: number } | null;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const activeIndexRef = useRef(-1);
  const [activeIndex, setActiveIndex] = useState(-1);
  const lastManualScrollRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    fetch(recordingEndpoint, { method: 'POST' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.recordingUrl) {
          setUrl(d.recordingUrl);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [recordingEndpoint]);

  // Suspend auto-scroll for 4s after a manual wheel/touch scroll, so we don't
  // fight the listener's own scrolling.
  useEffect(() => {
    function markManualScroll() {
      lastManualScrollRef.current = Date.now();
    }
    window.addEventListener('wheel', markManualScroll, { passive: true });
    window.addEventListener('touchmove', markManualScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', markManualScroll);
      window.removeEventListener('touchmove', markManualScroll);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    function handleTimeUpdate() {
      const currentTime = audio!.currentTime;
      let active = -1;
      for (let i = 0; i < offsets.length; i++) {
        const offset = offsets[i];
        if (offset !== null && offset <= currentTime) {
          active = i;
        }
      }
      if (active !== activeIndexRef.current) {
        activeIndexRef.current = active;
        setActiveIndex(active);
        onActiveIndexChange(active);
        if (active >= 0 && Date.now() - lastManualScrollRef.current > 4000) {
          document.getElementById(`msg-${active}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }
    }

    audio.addEventListener('timeupdate', handleTimeUpdate);
    return () => audio.removeEventListener('timeupdate', handleTimeUpdate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offsets, onActiveIndexChange, url]);

  useEffect(() => {
    if (!seekRequest) return;
    const audio = audioRef.current;
    if (!audio) return;
    const target = offsets[seekRequest.index];
    if (target === null || target === undefined) return;
    audio.currentTime = target;
    audio.play().catch(() => {});
    // Resume auto-scroll immediately on the next seek.
    lastManualScrollRef.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest?.nonce]);

  const activeComments = comments.filter((c) => c.anchor_message_index === activeIndex);

  return (
    <div className="sticky bottom-4 bg-slate-900/95 backdrop-blur border border-white/10 rounded-xl p-4 space-y-3">
      {activeComments.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {activeComments.map((c) => (
            <li key={c.id} className="text-[11px] text-slate-400">
              <span className="font-bold text-slate-300">{c.author_name}</span> {c.body}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest">Recording</p>
      {loading && <p className="text-sm text-slate-500 animate-pulse">Fetching recording…</p>}
      {!loading && url && (
        <audio
          ref={audioRef}
          controls
          className="w-full rounded-lg [color-scheme:dark]"
          style={{ colorScheme: 'dark' }}
        >
          <source src={url} type="audio/mpeg" />
          <source src={url} type="audio/wav" />
        </audio>
      )}
      {!loading && !url && (
        <p className="text-sm text-slate-500">
          {error ? 'Recording unavailable (may have expired).' : 'No recording available.'}
        </p>
      )}
    </div>
  );
}
