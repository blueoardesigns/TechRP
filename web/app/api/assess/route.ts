import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { createServerSupabase, createServiceSupabase } from '@/lib/supabase-server';
import { isContactMode } from '@/lib/contact-mode';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
}

interface PersonaContext {
  name: string;
  personalityType: string;
  scenarioType: string;
  speakerLabel: string;
}

interface AssessmentRequest {
  messages: Message[];
  persona?: PersonaContext;
  playbookContent?: string | null;  // Active scenario playbook, if available
  contact_mode?: unknown;
}

export async function POST(request: NextRequest) {
  try {
    const body: AssessmentRequest = await request.json();
    const { messages, persona, playbookContent } = body;

    const channelLine = isContactMode(body.contact_mode) && body.contact_mode !== 'phone'
      ? `\nCHANNEL: This was an in-person visit, not a phone call${body.contact_mode === 'scheduled_visit' ? ' — the meeting had been scheduled by phone in advance' : ' — the rep arrived unannounced'}. Judge the opening and rapport accordingly.\n`
      : '';

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: 'Invalid messages array' },
        { status: 400 }
      );
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: 'ANTHROPIC_API_KEY is not configured' },
        { status: 500 }
      );
    }

    // Authenticate the caller. This route stays in the middleware PUBLIC_PREFIXES
    // (mobile has no cookies for the middleware to read), so it must enforce auth
    // itself. Mirrors the bearer-or-cookie pattern in /api/playbooks: mobile sends
    // an `Authorization: Bearer <access_token>` header; web uses the session cookie.
    const authHeader = request.headers.get('authorization');
    let authUser: { id: string } | null = null;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7);
      const anonClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user } } = await anonClient.auth.getUser(token);
      authUser = user;
    } else {
      const supabaseAuth = createServerSupabase();
      const { data: { user } } = await supabaseAuth.auth.getUser();
      authUser = user;
    }
    if (!authUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Resolve playbook with coach isolation if not provided by client
    let resolvedPlaybookContent = playbookContent ?? null;
    if (!resolvedPlaybookContent && persona?.scenarioType) {
      try {
        let coachInstanceId: string | null = null;
        const sb = createServiceSupabase();
        if (authUser) {
          const { data: profile } = await (sb as any)
            .from('users').select('coach_instance_id').eq('auth_user_id', authUser.id).single();
          coachInstanceId = (profile as any)?.coach_instance_id ?? null;
        }
        let playbook: any = null;
        if (coachInstanceId) {
          // Try coach's own playbook first
          const { data: coachPb } = await (sb as any)
            .from('playbooks')
            .select('content')
            .eq('scenario_type', persona.scenarioType)
            .eq('coach_instance_id', coachInstanceId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (coachPb) {
            playbook = coachPb;
          } else {
            // Fall back to global if enabled
            const { data: inst } = await (sb as any)
              .from('coach_instances').select('global_playbooks_enabled').eq('id', coachInstanceId).single();
            if ((inst as any)?.global_playbooks_enabled) {
              const { data: globalPb } = await (sb as any)
                .from('playbooks')
                .select('content')
                .eq('scenario_type', persona.scenarioType)
                .is('coach_instance_id', null)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
              playbook = globalPb;
            }
          }
        } else {
          const { data: globalPb } = await (sb as any)
            .from('playbooks')
            .select('content')
            .eq('scenario_type', persona.scenarioType)
            .is('coach_instance_id', null)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          playbook = globalPb;
        }
        if (playbook?.content) resolvedPlaybookContent = playbook.content;
      } catch (e) {
        console.error('Failed to resolve playbook for assessment:', e);
      }
    }

    // Determine speaker labels from persona or use defaults
    const techLabel = 'Rep';
    const contactLabel = persona?.speakerLabel || 'Contact';

    // Helper: strip control characters and clip to length to prevent
    // attacker-supplied transcript or persona text from breaking out of
    // delimiters or spending unbounded tokens on the assessment prompt.
    const sanitize = (s: string, max = 4000): string =>
      s.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/```/g, "''").slice(0, max);

    // Format transcript inside a fenced delimiter; sanitize each utterance.
    const transcriptText = messages
      .map((msg) => {
        const speaker = msg.role === 'user' ? techLabel : contactLabel;
        return `${speaker}: ${sanitize(String(msg.content ?? ''), 2000)}`;
      })
      .join('\n\n');

    // Build scenario-aware context with sanitized persona fields.
    const safePersonaName = persona ? sanitize(persona.name, 200) : '';
    const safePersonalityType = persona ? sanitize(persona.personalityType, 200) : '';
    const safeScenarioType = persona ? sanitize(persona.scenarioType, 100) : '';
    const safeSpeakerLabel = persona ? sanitize(persona.speakerLabel, 100) : '';

    const scenarioContext = persona
      ? `The rep is practicing a "${safePersonalityType}" scenario — talking to ${safePersonaName}, a ${safeSpeakerLabel}. Scenario type: ${safeScenarioType}.`
      : 'The rep is practicing a water damage restoration sales/service scenario.';

    // Technician scenarios: homeowner calls + plumber-referred leads (sign the job)
    // BD scenarios: referral partner outreach (earn future referrals)
    const isTechnicianScenario = persona
      ? persona.scenarioType.startsWith('homeowner') || persona.scenarioType === 'plumber_lead'
      : true;

    const primaryOutcome = isTechnicianScenario
      ? `Did the rep set this job up to sign? Would a homeowner in this situation agree to move forward with the company by the end of this call or visit?`
      : `Did the rep build a relationship that will generate referrals? How likely is this contact to send work their way in the future?`;

    const primaryCriteria = isTechnicianScenario
      ? `- Did they earn trust and move the homeowner toward a clear YES (schedule, sign, or firm next step)?
- Did they handle objections (cost, insurance, urgency) in a way that removed barriers to signing?
- Did they create urgency without being pushy — making inaction feel riskier than acting now?
- Did they close or attempt to close at the right moment?`
      : `- Did they make a memorable, positive impression that a busy referral source would remember?
- Did they give the contact a real reason to send work their way (differentiation, trust, likability)?
- Did they handle pushback (existing vendor, no time) without damaging the relationship?
- Did they land a concrete next step (lunch, follow-up, intro) that keeps the door open?`;

    const isDiscovery = persona?.scenarioType?.endsWith('_discovery') ?? false;

    const discoveryRubric = isDiscovery ? `

DISCOVERY MEETING GRADING RUBRIC (overrides standard BD criteria for this session type):
- Weight question quality heavily: did the rep ask about volume, current process, pain, ideal outcome, and decision criteria?
- Penalize one-way pitching: if the rep spent more than 30% of the call presenting without asking questions, score drops significantly
- Reward agenda-setting at the open (e.g., framing the meeting purpose before diving in)
- Reward a specific, committed next step at the close — not vague follow-up like "I'll reach out," but a defined action (tour, intro call, trial job, referral agreement draft)
- Penalize re-pitching content from a cold call without digging deeper into the prospect's situation
- A great discovery score (85+) requires demonstrated curiosity and listening, not just rapport or likability
` : '';

    // Strip HTML tags from playbook content in case it was saved as HTML by the rich-text editor
    const playbookText = resolvedPlaybookContent
      ? resolvedPlaybookContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : null;

    const playbookSection = playbookText
      ? `\n\nPLAYBOOK FOR THIS SCENARIO (use as a secondary reference — see scoring weights below):\n${playbookText}\n`
      : '';

    // Create the assessment prompt
    const assessmentPrompt = `You are an experienced sales manager grading a training call for a water damage restoration company. ${scenarioContext}${channelLine}${playbookSection}${discoveryRubric}

Here is the conversation transcript:

<transcript>
${transcriptText}
</transcript>

## Scoring Framework

Your score (1–100) must reflect these weights:

**75% — Sales Outcome**
${primaryOutcome}

${primaryCriteria}

**25% — Playbook Execution**
${resolvedPlaybookContent
  ? `How closely did the rep follow the playbook above? Use it as a helpful guide, not a rigid checklist — give credit for the intent even if the exact phrasing differed.`
  : `No playbook is loaded for this scenario. Base this 25% on general best practices: structured opener, active listening, clear value prop, and a defined close.`}

## Scoring Guide (map score to letter grade)
- **A (90–100):** Would almost certainly sign/refer. Strong close, confident objection handling.
- **B (80–89):** Likely positive outcome. Good fundamentals, minor missed opportunities.
- **C (70–79):** Uncertain outcome. Some good moments; key objections unaddressed.
- **D (60–69):** Unlikely to sign/refer. Lost control or failed to build trust.
- **F (below 60):** Damaging. Would likely cost the company the job or relationship.

## Actions to Take

Include 1–5 specific moments where the rep missed an opportunity. For each, quote what ${contactLabel} said verbatim in "ai_said", then give a specific better response in "suggested_response". Optionally tag a technique name (e.g., "Reframe to discovery", "Trial close", "Feel-felt-found").

Be encouraging but direct — like a good sales manager who wants the rep to improve.

Respond in the following JSON format (valid JSON only, no markdown):
{
  "score": <number 1-100>,
  "letter_grade": "<A|B|C|D|F>",
  "strengths": [<array of 2–4 strings>],
  "improvements": [<array of 2–4 strings>],
  "summary": "<2–3 sentence overall feedback in a sales manager voice>",
  "actions_to_take": [
    {
      "ai_said": "<verbatim quote from ${contactLabel}>",
      "suggested_response": "<what the rep could have said>",
      "technique": "<optional short tag>"
    }
  ]
}

Be specific and constructive. Reference actual moments from the conversation.`;

    // Call Claude API
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: 8000,
      messages: [
        {
          role: 'user',
          content: assessmentPrompt,
        },
      ],
    });

    // Extract text from ALL content blocks (Claude may return multiple blocks).
    // Scan each block for a valid JSON object; use the first one that parses.
    const allText = message.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { type: 'text'; text: string }).text)
      .join('\n');

    // Try to parse JSON from the response — strip markdown fences first.
    let assessment;
    try {
      const cleanedText = allText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      // Extract the first {...} JSON object in case Claude added leading/trailing prose.
      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON object found in response');
      assessment = JSON.parse(jsonMatch[0]);
    } catch (parseError) {
      console.error('Error parsing assessment JSON:', parseError);
      console.error('Response text:', allText.slice(0, 500));
      return NextResponse.json(
        { error: 'Failed to parse assessment response' },
        { status: 500 }
      );
    }

    // Validate assessment structure
    if (
      typeof assessment.score !== 'number' ||
      !Array.isArray(assessment.strengths) ||
      !Array.isArray(assessment.improvements) ||
      typeof assessment.summary !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Invalid assessment structure from API' },
        { status: 500 }
      );
    }

    // Clamp score to valid range (1–100) regardless of what the model returned.
    assessment.score = Math.max(1, Math.min(100, Math.round(assessment.score)));

    // actions_to_take is optional; normalize to array
    if (!Array.isArray(assessment.actions_to_take)) {
      assessment.actions_to_take = [];
    }

    // Match each ai_said quote to a transcript message and compute offset_seconds
    const firstTimestamp = messages.find(m => m.timestamp)?.timestamp;
    if (firstTimestamp && assessment.actions_to_take.length > 0) {
      const startMs = new Date(firstTimestamp).getTime();
      const assistantMessages = messages.filter(m => m.role === 'assistant' && m.timestamp);

      for (const action of assessment.actions_to_take) {
        if (!action.ai_said) continue;
        const quote = action.ai_said.toLowerCase().replace(/[^\w\s]/g, '');
        let bestMatch: Message | null = null;
        let bestScore = 0;

        for (const msg of assistantMessages) {
          const content = msg.content.toLowerCase().replace(/[^\w\s]/g, '');
          // Check if the quote is a substring of the message or vice versa
          if (content.includes(quote) || quote.includes(content)) {
            const score = Math.min(quote.length, content.length) / Math.max(quote.length, content.length);
            if (score > bestScore) {
              bestScore = score;
              bestMatch = msg;
            }
            continue;
          }
          // Fallback: word overlap ratio
          const quoteWords = new Set(quote.split(/\s+/));
          const contentWords = content.split(/\s+/);
          const overlap = contentWords.filter(w => quoteWords.has(w)).length;
          const score = overlap / Math.max(quoteWords.size, 1);
          if (score > bestScore && score > 0.4) {
            bestScore = score;
            bestMatch = msg;
          }
        }

        if (bestMatch?.timestamp) {
          const matchMs = new Date(bestMatch.timestamp).getTime();
          action.offset_seconds = Math.max(0, Math.round((matchMs - startMs) / 1000));
        }
      }
    }

    return NextResponse.json({ assessment });
  } catch (error: any) {
    // Surface the actual cause so the mobile client can show it in the error UI.
    // Common cases: Anthropic auth/rate-limit/model-not-found, network timeout,
    // unhandled throw in playbook resolution.
    const detail = (() => {
      if (!error) return 'Unknown error (no error object)';
      if (typeof error === 'string') return error;
      // Anthropic SDK errors expose status, error.type, error.message
      const status = (error as any)?.status ?? (error as any)?.statusCode;
      const type = (error as any)?.error?.type ?? (error as any)?.name;
      const msg = (error as any)?.error?.message ?? (error as any)?.message ?? String(error);
      return [type, status ? `(status ${status})` : '', msg].filter(Boolean).join(' ').slice(0, 600);
    })();
    console.error('Error generating assessment:', detail, error);
    return NextResponse.json(
      { error: `Failed to generate assessment: ${detail}` },
      { status: 500 }
    );
  }
}

