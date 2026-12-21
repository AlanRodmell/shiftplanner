import { useRef } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar,
  CalendarCheck,
  Clock,
  Download,
  FileSpreadsheet,
  Hospital,
  RotateCcw,
  Upload,
  Users,
} from 'lucide-react';
import { useRoster } from '../context/RosterContext';
import { exportJsonBackup, exportToExcelWorkbook } from '../lib/exports';
import type { TabId } from '../types/roster';

interface HeaderProps {
  onOpenFirebase: () => void;
  onOpenIcs: () => void;
}

const NAV_TABS: { id: TabId; label: string; icon: typeof Calendar }[] = [
  { id: 'roster', label: 'Roster Grid', icon: Calendar },
  { id: 'staff', label: 'Staff & Flex', icon: Users },
  { id: 'swaps', label: 'Swaps & Bank', icon: ArrowLeftRight },
  { id: 'requests', label: 'Leave & Sickness', icon: CalendarCheck },
  { id: 'shifts', label: 'Shift Patterns', icon: Clock },
  { id: 'reports', label: 'Compliance & Audit', icon: BarChart3 },
];

export function Header({ onOpenFirebase, onOpenIcs }: HeaderProps) {
  const {
    data,
    uiPrefs,
    firebaseStatus,
    updateUiPrefs,
    importBackupJson,
    resetDemoLocal,
    openConfirm,
    showToast,
  } = useRoster();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      importBackupJson(String(ev.target?.result ?? ''));
      // Allow re-selecting the same filename later.
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  const dotClass = firebaseStatus.connected
    ? 'connected'
    : firebaseStatus.lastError
      ? 'error'
      : firebaseStatus.initialized
        ? 'ready'
        : '';

  const cloudLabel = firebaseStatus.connected
    ? firebaseStatus.syncing
      ? 'Syncing…'
      : `Cloud (${firebaseStatus.workspaceId})`
    : firebaseStatus.initialized
      ? 'Cloud Ready (Sign In)'
      : 'Local Mode';

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Hospital size={22} />
          </div>
          <div>
            <h1>MediRoster</h1>
            <p>Hospital Shift Planning • WTD Rest &amp; Collision Engine • Cloud Sync</p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            id="btn-cloud-sync"
            className="cloud-pill"
            onClick={onOpenFirebase}
          >
            <span className={`status-dot ${dotClass}`} />
            <span>{cloudLabel}</span>
          </button>

          <button
            type="button"
            id="btn-export-excel"
            className="btn btn-header"
            onClick={() => {
              exportToExcelWorkbook(data);
              showToast('Exported multi-sheet Excel workbook', 'success');
            }}
          >
            <FileSpreadsheet size={14} /> Excel
          </button>

          <button type="button" id="btn-export-ics" className="btn btn-header" onClick={onOpenIcs}>
            <Calendar size={14} /> .ICS
          </button>

          <button
            type="button"
            id="btn-export-json"
            className="btn btn-header"
            title="Download JSON backup"
            onClick={() => {
              exportJsonBackup(data);
              showToast('Downloaded JSON backup', 'success');
            }}
          >
            <Download size={14} /> Backup
          </button>

          <button
            type="button"
            id="btn-import-json"
            className="btn btn-header"
            title="Import JSON backup"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Restore
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportChange}
          />

          <button
            type="button"
            id="btn-reset-demo"
            className="btn btn-header"
            title="Reset local view to demo hospital data"
            onClick={() =>
              openConfirm({
                title: 'Reset Local Demo Data?',
                message: firebaseStatus.connected
                  ? 'This resets only your local view to default demo data. Your shared cloud workspace will NOT be overwritten unless you explicitly push from Cloud Sync.'
                  : 'This restores the default hospital team, competencies, and regenerates an 8-week roster.',
                confirmLabel: 'Reset Demo',
                danger: true,
                onConfirm: resetDemoLocal,
              })
            }
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <nav className="nav-bar" aria-label="Main sections">
        <div className="nav-inner">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = uiPrefs.activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                id={`nav-tab-${tab.id}`}
                className={`nav-tab ${active ? 'active' : ''}`}
                onClick={() => updateUiPrefs({ activeTab: tab.id })}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
