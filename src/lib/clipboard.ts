import type { InventoryItem, ShowcaseRecipe } from '../types/inventory';

/** Plain-text version of a showcase, complete enough to paste into notes or an AI chat. */
export function workflowText(showcase: ShowcaseRecipe, items: InventoryItem[]): string {
  return [
    `# ${showcase.title}`,
    showcase.summary,
    items.length > 0 && `Stack: ${items.map((item) => item.name).join(' + ')}`,
    showcase.beforeState && `Before: ${showcase.beforeState}`,
    showcase.nowState && `Now: ${showcase.nowState}`,
    showcase.workflowSteps.length > 0 &&
      `Steps:\n${showcase.workflowSteps.map((step, i) => `${i + 1}. ${step}`).join('\n')}`,
    showcase.proofNotes && `Notes: ${showcase.proofNotes}`,
    showcase.proofUrl && `Link: ${showcase.proofUrl}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
