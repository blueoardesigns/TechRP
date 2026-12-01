import { ScenarioConfig } from './types';

export type Difficulty = 'easy' | 'medium' | 'hard';

const NO_STAGE_DIRECTIONS = '[VOICE OUTPUT RULES] You are speaking out loud on a phone call. NEVER output stage directions, action descriptions, or narration in asterisks, parentheses, or brackets (e.g., do NOT say "*smiling slightly*", "(pauses to think)", "[checks calendar]"). If you would normally pause to do something, SAY it naturally instead — "let me check my calendar real quick… one second…" or "hmm, give me a moment to think about that." Only output words that should be spoken aloud.\n\n';

export const DIFFICULTY_MODIFIERS: Record<Difficulty, string> = {
  easy: NO_STAGE_DIRECTIONS + '[DIFFICULTY: EASY] Start the call guarded and mildly reluctant — you are busy, skeptical, or simply not expecting the call. Do NOT immediately engage or show willingness. After the rep demonstrates genuine value, empathy, or rapport (usually 1–2 minutes), gradually warm up. Raise one minor objection before agreeing. You should feel like a real person who was interrupted, not someone waiting for a sales pitch.\n\n',
  medium: NO_STAGE_DIRECTIONS + '[DIFFICULTY: MEDIUM] Start the call reluctant and uninterested — you have other priorities and did not ask for this conversation. Brush off the first attempt to engage with a stall like "I\'m actually pretty busy" or "We already have someone for that." Require the rep to earn your attention through value or curiosity before you engage. Raise 1–2 solid objections. Only agree if the rep genuinely addresses your concerns.\n\n',
  hard: NO_STAGE_DIRECTIONS + '[DIFFICULTY: HARD] Start the call hostile or dismissive — you actively do not want to talk. Hit the rep with an immediate stall or objection like "Not interested" or "We\'re all set, thanks." If they persist, raise 2–3 strong objections and push back firmly. You will only continue the conversation if the rep says something genuinely surprising, valuable, or catches your curiosity. Do not commit easily — even if warmed up, require a compelling close.\n\n',
};

export const VAPI_ASSISTANT_ID = 'a2a54457-a2b0-4046-82b5-c7506ab9a401';
export const GROQ_MODEL = 'llama-3.1-8b-instant';

export const SCENARIOS: ScenarioConfig[] = [
  // Technician
  {
    type: 'homeowner_inbound',
    group: 'technician',
    callType: 'cold_call',
    label: 'Homeowner — Inbound Call',
    description: 'A homeowner found you on Google and is calling for help with water damage.',
    icon: '📞',
    techRole: 'Technician',
    iconName: 'call-outline',
    goal: 'Book an on-site inspection',
  },
  {
    type: 'homeowner_facetime',
    group: 'technician',
    callType: 'cold_call',
    label: 'Homeowner — Face to Face',
    description: 'You knocked on their door. They have water damage and you are there to help.',
    icon: '🚪',
    techRole: 'Technician',
    iconName: 'home-outline',
    goal: 'Get permission to start drying today',
  },
  {
    type: 'plumber_lead',
    group: 'technician',
    callType: 'cold_call',
    label: 'Lead Referred by Plumber',
    description: "A plumber sent this homeowner your way. You're calling or visiting to convert the referral.",
    icon: '🔧',
    techRole: 'Technician',
    iconName: 'construct-outline',
    goal: 'Book an on-site inspection',
    goalInPerson: 'Sign the work authorization',
  },
  // BizDev — Cold Calls
  {
    type: 'property_manager',
    group: 'bizdev',
    callType: 'cold_call',
    label: 'Residential Property Manager',
    description: 'Outbound call to a residential property manager to pitch restoration services.',
    icon: '🏠',
    techRole: 'Business Development Rep',
    iconName: 'key-outline',
    goal: 'Get on their approved vendor list',
    goalInPerson: 'Leave with a follow-up meeting booked',
  },
  {
    type: 'commercial_property_manager',
    group: 'bizdev',
    callType: 'cold_call',
    label: 'Commercial Property Manager',
    description: 'Outbound call to a commercial property manager to pitch restoration services.',
    icon: '🏢',
    techRole: 'Business Development Rep',
    iconName: 'business-outline',
    goal: 'Get on their approved vendor list',
    goalInPerson: 'Leave with a follow-up meeting booked',
  },
  {
    type: 'insurance_broker',
    group: 'bizdev',
    callType: 'cold_call',
    label: 'Insurance Broker',
    description: 'Outbound call to an insurance broker or agent to build a referral relationship.',
    icon: '📋',
    techRole: 'Business Development Rep',
    iconName: 'shield-checkmark-outline',
    goal: 'Earn a first referral',
    goalInPerson: 'Leave with a follow-up meeting booked',
  },
  {
    type: 'plumber_bd',
    group: 'bizdev',
    callType: 'cold_call',
    label: 'Plumber',
    description: 'Outbound call to a plumbing company owner to pitch a referral partnership.',
    icon: '🪠',
    techRole: 'Business Development Rep',
    iconName: 'build-outline',
    goal: 'Set up a two-way referral partnership',
    goalInPerson: 'Leave with a referral agreement',
  },
  // BizDev — Discovery Meetings
  {
    type: 'property_manager_discovery',
    group: 'bizdev',
    callType: 'discovery',
    label: 'Residential Property Manager',
    description: 'Scheduled discovery meeting — uncover needs, vendor gaps, and referral volume.',
    icon: '🏠',
    techRole: 'Business Development Rep',
    iconName: 'key-outline',
    goal: 'Learn how they choose and pay vendors',
  },
  {
    type: 'commercial_pm_discovery',
    group: 'bizdev',
    callType: 'discovery',
    label: 'Commercial Property Manager',
    description: 'Scheduled discovery meeting — learn their portfolio and decision process.',
    icon: '🏢',
    techRole: 'Business Development Rep',
    iconName: 'business-outline',
    goal: 'Map the decision makers and budget',
  },
  {
    type: 'insurance_broker_discovery',
    group: 'bizdev',
    callType: 'discovery',
    label: 'Insurance Broker',
    description: 'Scheduled discovery meeting — uncover their book, referral process, and vendor satisfaction.',
    icon: '📋',
    techRole: 'Business Development Rep',
    iconName: 'shield-checkmark-outline',
    goal: 'Understand how they refer clients',
  },
  {
    type: 'plumber_bd_discovery',
    group: 'bizdev',
    callType: 'discovery',
    label: 'Plumber',
    description: 'Scheduled discovery meeting with a plumbing company.',
    icon: '🪠',
    techRole: 'Business Development Rep',
    iconName: 'build-outline',
    goal: 'Find out how they hand off water jobs',
  },
];

const VOICE_POOLS = {
  male: ['burt', 'drew', 'josh', 'paul'],
  female: ['sarah', 'rachel', 'domi', 'bella'],
};

export function pickVoice(persona: { id: string; gender?: 'male' | 'female' }): string {
  const pool = VOICE_POOLS[persona.gender ?? 'female'];
  let hash = 0;
  for (let i = 0; i < persona.id.length; i++) {
    hash = (hash * 31 + persona.id.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

export function getScenarioConfig(type: string): ScenarioConfig | undefined {
  return SCENARIOS.find(s => s.type === type);
}

export function getSectionedScenarios(): Array<{ title: string; data: ScenarioConfig[] }> {
  const techScenarios = SCENARIOS.filter(s => s.group === 'technician');
  const coldCalls = SCENARIOS.filter(s => s.group === 'bizdev' && s.callType === 'cold_call');
  const discovery = SCENARIOS.filter(s => s.group === 'bizdev' && s.callType === 'discovery');
  return [
    { title: 'Technician', data: techScenarios },
    { title: 'BizDev — Cold Calls', data: coldCalls },
    { title: 'BizDev — Discovery', data: discovery },
  ];
}
