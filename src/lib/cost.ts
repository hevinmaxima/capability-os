import type { CostTier } from '../types/inventory';

/** Usable without paying: runs locally, is free in the cloud, or has a free tier. */
export const isFree = (tier: CostTier) => tier === 'free_local' || tier === 'free_cloud' || tier === 'freemium';

export const DEFAULT_COST_LABEL: Record<CostTier, string> = {
  free_local: '$0 Local',
  free_cloud: 'Free',
  freemium: 'Free Tier',
  paid_sub: 'Paid',
  pay_per_api: 'API',
};

export const COST_TIER_NAMES: Record<CostTier, string> = {
  free_local: '$0 Local',
  free_cloud: 'Free (cloud)',
  freemium: 'Free tier',
  paid_sub: 'Paid subscription',
  pay_per_api: 'Pay per API use',
};
