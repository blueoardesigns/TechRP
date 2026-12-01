jest.mock('../lib/supabase', () => ({ supabase: {} }));
import { pickRecommendation } from '../lib/recommend';

const NOW = new Date('2026-11-30T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86400000).toISOString();
const row = (type: string, score: number, days: number, improvements: string[] = ['Ask before you quote']) => ({
  persona_scenario_type: type,
  started_at: daysAgo(days),
  assessment: { score, improvements },
});

describe('pickRecommendation', () => {
  it('recommends the weakest recent scenario, because that is where practice pays off most', () => {
    const rec = pickRecommendation([row('a', 90, 1), row('b', 55, 2, ['Name the insurance step']), row('c', 70, 3)], NOW);
    expect(rec).toEqual({ scenarioType: 'b', headline: 'Name the insurance step', score: 55 });
  });

  it('ignores sessions older than 14 days so stale weaknesses do not nag the rep', () => {
    const rec = pickRecommendation([row('old', 20, 20), row('recent', 75, 1)], NOW);
    expect(rec?.scenarioType).toBe('recent');
  });

  it('returns null with no graded recent sessions, so new reps see no empty card', () => {
    expect(pickRecommendation([], NOW)).toBeNull();
    expect(pickRecommendation([row('a', 0, 1)], NOW)).toBeNull();
    expect(pickRecommendation([row('a', 50, 1, [])], NOW)).toBeNull();
  });

  it('accepts assessments stored as JSON strings', () => {
    const rec = pickRecommendation([{ persona_scenario_type: 'a', started_at: daysAgo(1), assessment: JSON.stringify({ score: 6, improvements: ['Recap next steps'] }) }], NOW);
    expect(rec).toEqual({ scenarioType: 'a', headline: 'Recap next steps', score: 60 });
  });
});
