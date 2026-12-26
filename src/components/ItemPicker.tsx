import { useState } from 'react';
import { byRelevance } from '../lib/meta';
import { useApp } from '../state/AppContext';
import { TogglePill } from './pills';

const SEARCH_THRESHOLD = 20;

/** Multi-select of inventory items as clickable pills, with a filter once the list gets long. */
export function ItemPicker({
  selected,
  onChange,
  excludeId,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
  excludeId?: string;
}) {
  const { db } = useApp();
  const [filter, setFilter] = useState('');
  const options = db.items
    .filter((item) => item.id !== excludeId)
    .filter((item) => selected.includes(item.id) || item.name.toLowerCase().includes(filter.toLowerCase()))
    .sort(byRelevance);
  return (
    <div className="space-y-2">
      {db.items.length > SEARCH_THRESHOLD && (
        <input
          className="field"
          aria-label="Filter tools"
          placeholder="Filter tools"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      )}
      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {options.map((item) => (
          <TogglePill
            key={item.id}
            type={item.type}
            selected={selected.includes(item.id)}
            onClick={() =>
              onChange(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])
            }
          >
            {item.name}
          </TogglePill>
        ))}
      </div>
    </div>
  );
}
