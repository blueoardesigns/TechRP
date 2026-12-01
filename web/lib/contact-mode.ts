// web/lib/contact-mode.ts
//
// How the rep is reaching this persona. Scenarios other than the two homeowner
// ones are channel-agnostic: the same persona can be called, dropped in on, or
// visited by appointment. The 650 persona seeds in all-personas.ts are written
// phone-first ("gave me your number"), so in-person modes replace the canned
// opening with a model-generated one and instruct the persona never to
// reference a phone. That keeps every seed usable in every mode with no data
// migration.
import type { ScenarioConfig, ScenarioGroup } from './personas';

export type ContactMode = 'phone' | 'cold_visit' | 'scheduled_visit';

export interface ContactModeOption {
  value: ContactMode;
  label: string;
}

/** Scenarios whose channel is already fixed by the scenario itself. */
const FIXED_CHANNEL_SCENARIOS = ['homeowner_inbound', 'homeowner_facetime'];

function visitLabels(group: ScenarioGroup): { cold: string; scheduled: string } {
  return group === 'technician'
    ? { cold: 'Cold Inspection', scheduled: 'Scheduled Inspection' }
    : { cold: 'Cold Walk-In', scheduled: 'Scheduled Meeting' };
}

export function getContactModeOptions(scenario: ScenarioConfig): ContactModeOption[] {
  if (FIXED_CHANNEL_SCENARIOS.includes(scenario.type)) return [];

  // A discovery meeting is scheduled by definition, so "cold" is meaningless
  // there and the remaining in-person option needs neutral wording.
  if (scenario.callType === 'discovery') {
    return [
      { value: 'phone', label: 'Phone Call' },
      { value: 'scheduled_visit', label: 'In-Person Meeting' },
    ];
  }

  const { cold, scheduled } = visitLabels(scenario.group);
  return [
    { value: 'phone', label: 'Phone Call' },
    { value: 'cold_visit', label: cold },
    { value: 'scheduled_visit', label: scheduled },
  ];
}

export function contactModeLabel(mode: ContactMode, scenario: ScenarioConfig): string {
  const match = getContactModeOptions(scenario).find(o => o.value === mode);
  return match?.label ?? 'Phone Call';
}

export function isContactMode(value: unknown): value is ContactMode {
  return value === 'phone' || value === 'cold_visit' || value === 'scheduled_visit';
}

/**
 * Never reference a phone in the opening. This is the single instruction that
 * lets phone-written persona seeds open coherently in person.
 */
const OPENING_RULE = `[OPENING] Open the conversation yourself, in character, in one or two spoken sentences appropriate to someone who has just walked up to you in person. Do NOT reference giving out your number, being given your number, calling anyone, or being called — none of that happened. React to a person physically in front of you.\n\n`;

const COLD_VISIT = (group: ScenarioGroup) =>
  `[CONTACT MODE: UNANNOUNCED IN-PERSON VISIT] This person has shown up ${group === 'technician' ? 'at your home' : 'at your place of business'} without an appointment. You were not expecting anyone and no one arranged this. Your first reaction is to whoever has just interrupted your ${group === 'technician' ? 'day' : 'workday'} — mild surprise, and a need to know who they are and why they are here before you engage.\n\n` +
  OPENING_RULE;

const SCHEDULED_VISIT = (group: ScenarioGroup) =>
  `[CONTACT MODE: SCHEDULED IN-PERSON VISIT] You spoke by phone with someone from this company earlier to arrange this ${group === 'technician' ? 'visit' : 'meeting'}, and they are now here at the agreed time. You may or may not have given that person detail about your situation on that call — you genuinely do not remember exactly what you shared. If the rep references something you supposedly told the office, go along with it vaguely ("I think that's right, yeah") rather than denying it or inventing precise specifics. You are expecting them, so you are not startled — but being expected is not the same as being sold.\n\n` +
  OPENING_RULE;

export function getContactModeModifier(mode: ContactMode, group: ScenarioGroup): string {
  if (mode === 'phone') return '';
  return mode === 'cold_visit' ? COLD_VISIT(group) : SCHEDULED_VISIT(group);
}
