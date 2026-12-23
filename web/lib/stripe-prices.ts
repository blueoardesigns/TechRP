import { type PlanId, type AddonPriceKey } from './plans'

// Populated by running POST /api/stripe/seed once after deploy.
// Copy the returned priceIds object here.
export const STRIPE_PRICE_IDS: Partial<Record<PlanId | AddonPriceKey, string>> = {
  individual_starter:          'price_1TMzu4C19S7odKA8NqXYynsW',
  individual_growth:           'price_1TMzu5C19S7odKA8namaQ8yO',
  individual_pro:              'price_1TMzu5C19S7odKA8db1BKRwK',
  co_std_t1:                   'price_1TMzu7C19S7odKA8TmCFDxf8',
  co_std_t2:                   'price_1UiFTIC19S7odKA80Hz76v3K',
  co_std_t3:                   'price_1UiFTJC19S7odKA8A1eoIUbx',
  co_std_t4:                   'price_1UiFTKC19S7odKA8LL9i5v31',
  co_pro_t1:                   'price_1TMzu9C19S7odKA8uVHGUPh8',
  co_pro_t2:                   'price_1UiFTKC19S7odKA8IHtPyFgP',
  co_pro_t3:                   'price_1UiFTLC19S7odKA8xrIE4nam',
  co_pro_t4:                   'price_1UiFTMC19S7odKA8FNCCjr40',
  addon_hr_individual_starter: 'price_1TMzuCC19S7odKA8CD3YR07u',
  addon_hr_individual_growth:  'price_1UiFTMC19S7odKA86n9xg7EO',
  addon_hr_individual_pro:     'price_1UiFTNC19S7odKA8Cw8BnUxp',
  addon_hr_co_t1:              'price_1UiFTOC19S7odKA8Ne6jCtOW',
  addon_hr_co_t2:              'price_1UiFTOC19S7odKA8Ar9qW2P1',
  addon_hr_co_t3:              'price_1UiFTPC19S7odKA8JZFB4nWM',
  addon_hr_co_t4:              'price_1UiFTPC19S7odKA8xfaUXW7r',
}

export function getPriceId(planKey: PlanId | AddonPriceKey): string {
  const id = STRIPE_PRICE_IDS[planKey]
  if (!id) throw new Error(`No Stripe price ID found for plan key: ${planKey}`)
  return id
}
