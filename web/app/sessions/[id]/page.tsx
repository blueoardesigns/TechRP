import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase-server';
import { createServiceRoleClient as createServiceSupabase } from '@/lib/supabase';
import { parseTranscript, type TranscriptMessage } from '@/lib/transcript';
import { ShareDialog } from './share-dialog';
import { RecordingPlayer } from './recording-player';
import { ActionsWithPlayback } from './actions-with-playback';
import { CoachNotes } from './coach-notes';
import { SessionReview } from '@/components/session-review/session-review';
import { notFound } from 'next/navigation';
import { getDisplayScore, type Assessment } from '@/lib/scoring';
import { contactModeLabel, isContactMode } from '@/lib/contact-mode';
import { SCENARIOS } from '@/lib/personas';
import { AppShell } from '@/components/app-shell';
import { SectionCard } from '@/components/ui/section-card';

async function getSession(id: string) {
  try {
    const supabase = createServiceSupabase();
    const { data, error } = await (supabase as any)
      .from('training_sessions')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

async function getPlaybookForScenario(scenarioType: string | null) {
  if (!scenarioType) return null;
  try {
    const supabase = createServiceSupabase();
    const { data } = await (supabase as any)
      .from('playbooks')
      .select('name, content')
      .eq('scenario_type', scenarioType)
      .is('coach_instance_id', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

async function getCurrentUserId(): Promise<string | null> {
  try {
    const supabaseAuth = createServerSupabase();
    const { data: { user: authUser } } = await supabaseAuth.auth.getUser();
    if (!authUser) return null;
    const svc = createServiceSupabase();
    const { data } = await (svc as any).from('users').select('id').eq('auth_user_id', authUser.id).single();
    return (data as any)?.id ?? null;
  } catch {
    return null;
  }
}

async function getSessionUser(userId: string): Promise<{ full_name: string; email: string; app_role: string } | null> {
  try {
    const svc = createServiceSupabase();
    const { data } = await (svc as any)
      .from('users')
      .select('full_name, email, app_role')
      .eq('id', userId)
      .single();
    return data ?? null;
  } catch {
    return null;
  }
}

function formatDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return 'Ongoing';
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}

function formatDateTime(d: string): string {
  return new Date(d).toLocaleString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function parseAssessment(a: string | null): Assessment | null {
  if (!a) return null;
  try { return JSON.parse(a); } catch { return null; }
}

export default async function SessionDetailPage({ params, searchParams }: { params: { id: string }; searchParams?: { back?: string } }) {
  const session = await getSession(params.id);
  if (!session) notFound();
  const playbook = await getPlaybookForScenario((session as any).persona_scenario_type ?? null);
  const currentUserId = await getCurrentUserId();
  const isOwner = !!(currentUserId && currentUserId === (session as any).user_id);
  const sessionUser = (!isOwner && (session as any).user_id)
    ? await getSessionUser((session as any).user_id)
    : null;

  const messages = parseTranscript(session.transcript);
  const assessment = parseAssessment(session.assessment);
  const personaName = (session as any).persona_name;
  const scenarioType = (session as any).persona_scenario_type;
  // A persona_scenario_type stored on an old session may no longer exist in
  // SCENARIOS (personas.ts is edited over time) — look it up defensively so a
  // stale value omits the Contact row instead of 500ing the whole page.
  const scenarioConfig = SCENARIOS.find((s) => s.type === scenarioType);

  const backHref = searchParams?.back ?? '/sessions';
  const backLabel = backHref.startsWith('/coached-teams')
    ? '← Coached Teams'
    : backHref.startsWith('/coach')
      ? '← Coach Hub'
      : '← Sessions';

  const displayScore = assessment ? getDisplayScore(assessment).score : 0;
  const band = displayScore >= 80
    ? { label: 'Strong call', color: '#30D158' }
    : displayScore >= 60
      ? { label: 'Solid, with gaps', color: '#FFD60A' }
      : { label: 'Needs work', color: '#FF453A' };
  const takeaways = assessment
    ? [
        ...(assessment.strengths ?? []).slice(0, 1).map((t: string) => ({ kind: 'Keep doing', color: 'text-score-green', text: t })),
        ...(assessment.improvements ?? []).slice(0, 2).map((t: string) => ({ kind: 'Work on', color: 'text-score-yellow', text: t })),
      ]
    : [];
  const meta = [
    scenarioConfig?.label ?? scenarioType?.replace(/_/g, ' '),
    scenarioConfig && isContactMode((session as any).contact_mode)
      ? contactModeLabel((session as any).contact_mode, scenarioConfig)
      : null,
    formatDateTime(session.started_at),
    formatDuration(session.started_at, session.ended_at),
  ].filter(Boolean).join(' · ');

  return (
    <AppShell>
      {/* Trained-by banner — only visible to managers viewing someone else's session */}
      {sessionUser && (
        <div className="px-6 py-2.5 bg-surface border-b border-line flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center shrink-0">
            <span className="text-[10px] font-bold text-violet-400">
              {(sessionUser.full_name || sessionUser.email || '?')[0].toUpperCase()}
            </span>
          </div>
          <div>
            <span className="text-xs text-muted">Trained by </span>
            <span className="text-xs font-semibold text-white">{sessionUser.full_name || sessionUser.email}</span>
            {sessionUser.full_name && (
              <span className="text-xs text-muted ml-1.5">{sessionUser.email}</span>
            )}
            <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-medium bg-surface-high text-muted uppercase tracking-wide">
              {sessionUser.app_role.replace('_', ' ')}
            </span>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1240px] px-6 pt-7 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div className="min-w-0">
            <Link href={backHref} className="text-[13px] text-muted hover:text-white transition-colors">
              {backLabel}
            </Link>
            <h1 className="mt-2 text-[28px] font-bold tracking-tight text-white">
              {personaName ? `Call with ${personaName}` : 'Session'}
            </h1>
            <p className="mt-1 text-[13px] text-muted">{meta}</p>
          </div>
          {isOwner && (
            <ShareDialog
              sessionId={params.id}
              initialToken={(session as any).share_token ?? null}
              initialMode={(session as any).share_mode === 'review' ? 'review' : 'summary'}
            />
          )}
        </div>

        <div className="flex flex-wrap items-start gap-6">
          {/* LEFT COLUMN */}
          <div className="flex-[999_1_560px] min-w-0 space-y-5">
            {assessment ? (
              <>
                {/* Hero */}
                <section className="animate-rise flex flex-wrap items-center gap-7 rounded-2xl border border-line bg-surface p-6">
                  <div
                    className="flex h-[132px] w-[132px] shrink-0 items-center justify-center rounded-full"
                    style={{ background: `conic-gradient(${band.color} ${displayScore * 3.6}deg, #242426 0)` }}
                    role="img"
                    aria-label={`Score ${displayScore} out of 100`}
                  >
                    <div className="flex h-[114px] w-[114px] flex-col items-center justify-center rounded-full bg-surface">
                      <span className="text-[44px] font-bold leading-none tracking-tight" style={{ color: band.color }}>{displayScore}</span>
                      <span className="mt-1 text-xs text-muted">out of 100</span>
                    </div>
                  </div>
                  <div className="flex-[1_1_280px] space-y-2">
                    <h2 className="text-xl font-semibold text-white">{band.label}</h2>
                    <p className="text-[15px] leading-6 text-gray-300">{assessment.summary}</p>
                    {playbook && (
                      <Link href="/playbooks" className="inline-block mt-1 rounded-full bg-surface-alt px-3 py-1 text-xs font-semibold text-gray-300 hover:text-white">
                        Playbook: {playbook.name}
                      </Link>
                    )}
                  </div>
                </section>

                {/* Top takeaways */}
                {takeaways.length > 0 && (
                  <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
                    {takeaways.map((t, i) => (
                      <div key={i} className="animate-rise rounded-2xl border border-line bg-surface p-[18px]" style={{ animationDelay: `${0.1 + i * 0.1}s` }}>
                        <p className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${t.color}`}>{t.kind}</p>
                        <p className="mt-2 text-sm leading-[21px] text-gray-100">{t.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Improvements */}
                {assessment.improvements?.length > 0 && (
                  <section className="rounded-2xl border border-line bg-surface py-2">
                    <h3 className="px-5 pt-3.5 pb-1.5 text-base font-semibold text-white">Areas to improve</h3>
                    {assessment.improvements.map((s: string, i: number) => (
                      <p key={i} className="border-t border-line px-5 py-3 text-sm leading-[21px] text-gray-100">{s}</p>
                    ))}
                  </section>
                )}

                {/* Strengths */}
                {assessment.strengths?.length > 0 && (
                  <section className="rounded-2xl border border-line bg-surface py-2">
                    <h3 className="px-5 pt-3.5 pb-1.5 text-base font-semibold text-white">Strengths</h3>
                    {assessment.strengths.map((s: string, i: number) => (
                      <p key={i} className="border-t border-line px-5 py-3 text-sm leading-[21px] text-gray-100">{s}</p>
                    ))}
                  </section>
                )}

                {/* Actions to take */}
                {assessment.actions_to_take && assessment.actions_to_take.length > 0 && (
                  <SectionCard title="Actions to take">
                    <ActionsWithPlayback
                      actions={assessment.actions_to_take}
                      personaName={personaName}
                      sessionId={params.id}
                      vapiCallId={(session as any).vapi_call_id ?? null}
                      recordingUrl={(session as any).recording_url ?? null}
                    />
                  </SectionCard>
                )}
              </>
            ) : (
              <SectionCard>
                <p className="py-6 text-center text-sm text-muted">This call hasn&apos;t been scored yet.</p>
              </SectionCard>
            )}

            <SectionCard title="Recording">
              <RecordingPlayer
                sessionId={params.id}
                vapiCallId={(session as any).vapi_call_id ?? null}
                initialUrl={(session as any).recording_url ?? null}
              />
            </SectionCard>

            <SectionCard title="Coach Notes">
              <CoachNotes sessionId={params.id} />
            </SectionCard>
          </div>

          {/* RIGHT COLUMN — sticky transcript */}
          <aside className="flex-[1_1_380px] min-w-0 lg:sticky lg:top-6">
            <section className="flex flex-col rounded-2xl border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h3 className="text-base font-semibold text-white">Transcript</h3>
                {messages.length > 0 && <span className="text-xs text-muted">{messages.length} messages</span>}
              </div>
              <div className="max-h-[calc(100vh-140px)] overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted">No transcript available.</p>
                ) : (
                  <SessionReview
                    transcript={session.transcript}
                    startedAt={session.started_at}
                    personaName={personaName}
                    hasRecording={false}
                    commentsEndpoint={
                      isOwner && (session as any).share_mode === 'review' && (session as any).share_token
                        ? `/api/share/${(session as any).share_token}/comments`
                        : undefined
                    }
                    canModerate={isOwner}
                  />
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
