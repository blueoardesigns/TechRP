import { describe, it, expect } from 'vitest'
import {
  getContactModeOptions,
  getContactModeModifier,
  isContactMode,
  contactModeLabel,
} from '../lib/contact-mode'
import { getScenarioConfig } from '../lib/personas'

describe('getContactModeOptions', () => {
  // The two homeowner scenarios already encode their channel in the scenario
  // itself, so offering a channel picker there would contradict the persona.
  it('offers no options for scenarios that already fix the channel', () => {
    expect(getContactModeOptions(getScenarioConfig('homeowner_inbound'))).toEqual([])
    expect(getContactModeOptions(getScenarioConfig('homeowner_facetime'))).toEqual([])
  })

  it('offers all three modes on a technician cold-call scenario, in inspection language', () => {
    expect(getContactModeOptions(getScenarioConfig('plumber_lead'))).toEqual([
      { value: 'phone', label: 'Phone Call' },
      { value: 'cold_visit', label: 'Cold Inspection' },
      { value: 'scheduled_visit', label: 'Scheduled Inspection' },
    ])
  })

  it('uses business-development language on a bizdev cold-call scenario', () => {
    expect(getContactModeOptions(getScenarioConfig('insurance_broker'))).toEqual([
      { value: 'phone', label: 'Phone Call' },
      { value: 'cold_visit', label: 'Cold Walk-In' },
      { value: 'scheduled_visit', label: 'Scheduled Meeting' },
    ])
  })

  // A discovery meeting is scheduled by definition — "cold" would contradict
  // the persona prompt, which assumes the meeting was arranged in advance.
  it('drops the cold option on discovery scenarios', () => {
    expect(getContactModeOptions(getScenarioConfig('plumber_bd_discovery'))).toEqual([
      { value: 'phone', label: 'Phone Call' },
      { value: 'scheduled_visit', label: 'In-Person Meeting' },
    ])
  })
})

describe('getContactModeModifier', () => {
  // Phone is the pre-existing behavior; emitting anything would change every
  // call that has ever been run.
  it('adds nothing for a phone call', () => {
    expect(getContactModeModifier('phone', 'technician')).toBe('')
    expect(getContactModeModifier('phone', 'bizdev')).toBe('')
  })

  it('tells a scheduled-visit persona they arranged this on an earlier call', () => {
    const mod = getContactModeModifier('scheduled_visit', 'technician')
    expect(mod).toContain('[CONTACT MODE: SCHEDULED IN-PERSON VISIT]')
    expect(mod.toLowerCase()).toContain('spoke')
    expect(mod.toLowerCase()).toContain('vague')
  })

  it('tells a cold-visit persona the arrival is unannounced', () => {
    const mod = getContactModeModifier('cold_visit', 'bizdev')
    expect(mod).toContain('[CONTACT MODE: UNANNOUNCED IN-PERSON VISIT]')
    expect(mod.toLowerCase()).toContain('not expecting')
  })

  // The 650 persona seeds hard-code phone-flavored openers such as "gave me
  // your number". This instruction is what keeps them coherent in person
  // without editing a single seed.
  it('forbids phone references in the opening line for every in-person mode', () => {
    for (const mode of ['cold_visit', 'scheduled_visit'] as const) {
      for (const group of ['technician', 'bizdev'] as const) {
        const mod = getContactModeModifier(mode, group)
        expect(mod).toContain('[OPENING]')
        expect(mod).toContain('your number')
      }
    }
  })

  it('ends with a blank-line separator so it concatenates cleanly', () => {
    expect(getContactModeModifier('cold_visit', 'technician').endsWith('\n\n')).toBe(true)
  })
})

describe('isContactMode', () => {
  it('accepts the three valid modes', () => {
    expect(isContactMode('phone')).toBe(true)
    expect(isContactMode('cold_visit')).toBe(true)
    expect(isContactMode('scheduled_visit')).toBe(true)
  })

  it('rejects anything else, so API callers cannot inject a value', () => {
    expect(isContactMode('carrier_pigeon')).toBe(false)
    expect(isContactMode(null)).toBe(false)
    expect(isContactMode(undefined)).toBe(false)
    expect(isContactMode(3)).toBe(false)
  })
})

describe('contactModeLabel', () => {
  it('labels a stored mode for display on the session page', () => {
    expect(contactModeLabel('scheduled_visit', getScenarioConfig('plumber_lead')))
      .toBe('Scheduled Inspection')
    expect(contactModeLabel('phone', getScenarioConfig('insurance_broker_discovery')))
      .toBe('Phone Call')
  })
})
