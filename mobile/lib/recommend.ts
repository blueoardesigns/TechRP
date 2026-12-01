import { supabase } from './supabase';
import { getDisplayScore } from './scoring';

export interface Recommendation {
  scenarioType: string;
  /** First improvement from the weakest recent session — the thing to practice. */
  headline: string;
  score: number;
}

export interface RecentSessionRow {
  persona_scenario_type: string | null;
  started_at: string;
  assessment: unknown;
}

const WINDOW_DAYS = 14;

/**
 * Deterministic "what to practice next": the user's lowest-scoring graded
 * session in the last 14 days. Weakest recent call = biggest coaching payoff,
 * and a rule (not the model) keeps it predictable for reps and managers.
 */
export function pickRecommendation(rows: RecentSessionRow[], now: Date = new Date()): Recommendation | null {
  const cutoff = now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000;
  let best: Recommendation | null = null;
  for (const row of rows) {
    if (!row.persona_scenario_type) continue;
    if (new Date(row.started_at).getTime() < cutoff) continue;
    const raw = row.assessment;
    const parsed = raw
      ? (typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw)
      : null;
    if (!parsed) continue;
    const { score } = getDisplayScore(parsed as { score?: number });
    const headline = (parsed as { improvements?: string[] }).improvements?.[0];
    if (score <= 0 || !headline) continue;
    if (!best || score < best.score) {
      best = { scenarioType: row.persona_scenario_type, headline, score };
    }
  }
  return best;
}

/** Best-effort: returns null on any error so the card simply doesn't render. */
export async function fetchRecommendation(profileId: string): Promise<Recommendation | null> {
  try {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser?.id) return null;
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('training_sessions')
      .select('persona_scenario_type, started_at, assessment')
      .or(`user_id.eq.${authUser.id},user_id.eq.${profileId}`)
      .gte('started_at', since);
    if (error) return null;
    return pickRecommendation((data ?? []) as RecentSessionRow[]);
  } catch {
    return null;
  }
}
