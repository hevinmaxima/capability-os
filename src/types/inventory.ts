export type ItemType =
  | 'skill'
  | 'paid_model'
  | 'local_llm'
  | 'agent'
  | 'video_gen'
  | 'world_3d'
  | 'media_gen';

export type DomainTag =
  | '3D & Game Dev'
  | 'Video Generation'
  | 'Coding & Apps'
  | 'Automation & Agents'
  | 'Visuals & Design'
  | 'Audio & Voice'
  | 'Research & Strategy';

export type CostTier = 'free_local' | 'free_cloud' | 'freemium' | 'paid_sub' | 'pay_per_api';

export type UnlockType = 'new_capability' | 'time_compression' | 'quality_jump';

export type ItemStatus = 'adopted' | 'testing' | 'watching' | 'superseded';

export interface InventoryItem {
  id: string;
  name: string;
  tagline: string; // Max ~90 chars, plain English
  type: ItemType;
  domains: DomainTag[];
  costTier: CostTier;
  costLabel: string; // e.g. "$0 Local", "$20/mo", "API", "Free"
  hardwareNote?: string; // e.g. "Needs 16GB RAM / 8GB VRAM" for local LLMs
  unlockDelta: {
    type: UnlockType;
    badgeText: string; // Short glanceable badge, e.g. "3 days → 15 min" or "Impossible Before"
    before: string;
    now: string;
  };
  bestForIdeas: string[];
  pairsWith: string[]; // Array of InventoryItem IDs
  skillContent?: string; // Copyable prompt, workflow steps, or MCP instructions
  sourceUrl?: string;
  status: ItemStatus;
  supersededById?: string;
  dateAdded: string; // ISO date string
  lastVerified: string; // ISO date string
}

export interface ShowcaseRecipe {
  id: string;
  title: string; // The Idea / Creation
  summary: string;
  domain: DomainTag;
  itemIds: string[]; // Linked Model + Agent + Skill IDs
  beforeState: string;
  nowState: string;
  timeSavedBadge: string; // e.g. "2 weeks → 4 hours"
  workflowSteps: string[];
  proofNotes?: string;
  proofUrl?: string;
  createdAt: string;
}

export interface InventoryDatabase {
  version: number;
  updatedAt: string;
  items: InventoryItem[];
  showcases: ShowcaseRecipe[];
}

/** What a client sends to create or edit an item; the server owns ids and timestamps. */
export type ItemDraft = Omit<InventoryItem, 'id' | 'dateAdded' | 'lastVerified'> & {
  /** Transient: the older item this one replaces. Never stored on the item itself. */
  supersedesId?: string;
};

export type ShowcaseDraft = Omit<ShowcaseRecipe, 'id' | 'createdAt'>;
