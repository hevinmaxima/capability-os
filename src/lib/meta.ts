import {
  Bot,
  Box,
  Brain,
  Code2,
  Cpu,
  Film,
  AudioLines,
  Palette,
  Search,
  Sparkles,
  Wand2,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { DomainTag, InventoryItem, ItemStatus, ItemType, UnlockType } from '../types/inventory';

interface TypeMeta {
  label: string;
  short: string;
  /** The identity colour, used for icons, borders and tints. */
  hex: string;
  /** A lighter step of the same hue, readable as small text on dark surfaces. */
  text: string;
  icon: LucideIcon;
}

export const TYPE_META: Record<ItemType, TypeMeta> = {
  skill: { label: 'Skill', short: 'Skill', hex: '#10B981', text: '#6EE7B7', icon: Sparkles },
  paid_model: { label: 'Paid Model', short: 'Paid AI', hex: '#8B5CF6', text: '#C4B5FD', icon: Brain },
  local_llm: { label: 'Local LLM', short: 'Local', hex: '#06B6D4', text: '#67E8F9', icon: Cpu },
  agent: { label: 'Agent', short: 'Agent', hex: '#F59E0B', text: '#FCD34D', icon: Bot },
  video_gen: { label: 'Video', short: 'Video', hex: '#F43F5E', text: '#FDA4AF', icon: Film },
  world_3d: { label: '3D World', short: '3D', hex: '#F97316', text: '#FDBA74', icon: Box },
  media_gen: { label: 'Media', short: 'Media', hex: '#3B82F6', text: '#93C5FD', icon: Wand2 },
};
export const ITEM_TYPES = Object.keys(TYPE_META) as ItemType[];

export const DOMAIN_META: Record<DomainTag, { short: string; icon: LucideIcon }> = {
  'Video Generation': { short: 'Video', icon: Film },
  '3D & Game Dev': { short: '3D World', icon: Box },
  'Coding & Apps': { short: 'Coding', icon: Code2 },
  'Automation & Agents': { short: 'Automation', icon: Workflow },
  'Visuals & Design': { short: 'Visuals', icon: Palette },
  'Audio & Voice': { short: 'Audio', icon: AudioLines },
  'Research & Strategy': { short: 'Research', icon: Search },
};
export const DOMAINS = Object.keys(DOMAIN_META) as DomainTag[];

export const STATUS_META: Record<ItemStatus, { label: string; dot: string }> = {
  adopted: { label: 'Adopted', dot: '#22C55E' },
  testing: { label: 'Testing', dot: '#3B82F6' },
  watching: { label: 'Watching', dot: '#71717A' },
  superseded: { label: 'Superseded', dot: '#3F3F46' },
};
export const STATUSES = Object.keys(STATUS_META) as ItemStatus[];

export const UNLOCK_META: Record<UnlockType, { label: string; symbol: string; className: string }> = {
  new_capability: {
    label: 'Impossible Before',
    symbol: '✨',
    className: 'border-amber-400/50 bg-amber-400/15 text-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.22)]',
  },
  time_compression: {
    label: 'Time Compression',
    symbol: '⚡',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  quality_jump: {
    label: 'Quality Jump',
    symbol: '▲',
    className: 'border-violet-500/40 bg-violet-500/10 text-violet-300',
  },
};
export const UNLOCK_TYPES = Object.keys(UNLOCK_META) as UnlockType[];

export function unlockText(unlock: InventoryItem['unlockDelta']): string {
  return unlock.type === 'new_capability' ? 'Impossible Before' : unlock.badgeText;
}

/** Active tools first, then newest first. */
export function byRelevance(a: InventoryItem, b: InventoryItem): number {
  const retired = Number(a.status === 'superseded') - Number(b.status === 'superseded');
  return retired || b.dateAdded.localeCompare(a.dateAdded) || a.name.localeCompare(b.name);
}

export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
