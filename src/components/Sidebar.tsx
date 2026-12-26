import { Boxes, Compass, DatabaseBackup, PanelLeftClose, PanelLeftOpen, Radar, Trophy, Zap, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/meta';
import { useApp, type View } from '../state/AppContext';
import { BackupPopover } from './BackupPopover';

export const NAV: { view: View; label: string; icon: LucideIcon }[] = [
  { view: 'stack', label: 'Find My Stack', icon: Compass },
  { view: 'inventory', label: 'Inventory', icon: Boxes },
  { view: 'radar', label: 'Daily Radar', icon: Radar },
  { view: 'showcase', label: 'Showcase', icon: Trophy },
];

const COLLAPSED_KEY = 'capability-os:sidebar-collapsed';

export function Sidebar() {
  const { view, setView } = useApp();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');
  const [backupOpen, setBackupOpen] = useState(false);

  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1');
    setCollapsed(!collapsed);
  };
  // Small screens always use the icon rail.
  const text = cn('truncate', collapsed ? 'hidden' : 'hidden md:inline');
  const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors';

  return (
    <aside
      className={cn('relative flex shrink-0 flex-col border-r border-line bg-surface p-2', collapsed ? 'w-14' : 'w-14 md:w-52')}
    >
      <div className="mb-4 flex items-center gap-2.5 px-1.5 pt-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-canvas">
          <Zap size={16} fill="currentColor" aria-hidden />
        </span>
        <span className={cn(text, 'text-base font-bold')}>CapabilityOS</span>
      </div>
      <nav aria-label="Main" className="space-y-1">
        {NAV.map(({ view: target, label, icon: Icon }) => (
          <button
            key={target}
            type="button"
            title={label}
            aria-label={label}
            aria-current={target === view ? 'page' : undefined}
            onClick={() => setView(target)}
            className={cn(row, target === view ? 'bg-elevated text-fg' : 'text-muted hover:bg-elevated/60 hover:text-fg')}
          >
            <Icon size={17} className="shrink-0" aria-hidden />
            <span className={text}>{label}</span>
          </button>
        ))}
      </nav>
      <div className="mt-auto space-y-1">
        <button
          type="button"
          title="Backup and restore"
          aria-label="Backup and restore"
          aria-expanded={backupOpen}
          onClick={() => setBackupOpen(true)}
          className={cn(row, 'text-muted hover:bg-elevated/60 hover:text-fg')}
        >
          <DatabaseBackup size={17} className="shrink-0" aria-hidden />
          <span className={text}>Backup</span>
        </button>
        <button
          type="button"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={toggle}
          className={cn(row, 'hidden text-muted hover:bg-elevated/60 hover:text-fg md:flex')}
        >
          {collapsed ? <PanelLeftOpen size={17} className="shrink-0" /> : <PanelLeftClose size={17} className="shrink-0" />}
          <span className={text}>Collapse</span>
        </button>
      </div>
      {backupOpen && <BackupPopover onClose={() => setBackupOpen(false)} />}
    </aside>
  );
}
