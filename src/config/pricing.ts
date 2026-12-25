/** Premium plan prices shown on the Profile screen. Billing isn't implemented yet. */
export type PlanId = 'monthly' | 'yearly';

export interface Plan {
  id: PlanId;
  name: string;
  /** Headline price, e.g. "GH₵50". */
  price: string;
  /** Line under the price. */
  detail: string;
  /** Small tag on the tile, e.g. "Save 20%". */
  tag?: string;
}

export const PLANS: Record<PlanId, Plan> = {
  monthly: {
    id: 'monthly',
    name: 'Monthly',
    price: 'GH₵50',
    detail: 'per month',
  },
  yearly: {
    id: 'yearly',
    name: 'Yearly',
    price: 'GH₵480',
    detail: 'GH₵40 / month, billed yearly',
    tag: 'Save 20%',
  },
};

export const PLAN_ORDER: PlanId[] = ['monthly', 'yearly'];

export const DEFAULT_PLAN: PlanId = 'yearly';
