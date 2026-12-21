import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calendar,
  CalendarCheck,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  Hospital,
  MoreHorizontal,
  RotateCcw,
  TriangleAlert,
  Upload,
  Users,
} from 'lucide-react';
import { useRoster } from '../context/RosterContext';
import { exportJsonBackup, exportToExcelWorkbook } from '../lib/exports';
import { scanCoverageGaps } from '../lib/scheduler';
import type { TabId } from '../types/roster';

interface HeaderProps {
  onOpenFirebase: () => void;
  onOpenIcs: () => void;
}

const NAV_TABS: { id: TabId; label: string; icon: typeof Calendar }[] = [
  { id: 'roster', label: 'Roster', icon: Calendar },
  { id: 'gaps', label: 'Gaps', icon: TriangleAlert },
  { id: 'staff', label: 'Staff', icon: Users },
  { id: 'swaps', label: 'Swaps & Bank', icon: ArrowLeftRight },
  { id: 'requests', label: 'Leave', icon: CalendarCheck },
  { id: 'shifts', label: 'Shifts', icon: Clock },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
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
  const moreRef = useRef<HTMLDivElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [moreOpen]);
  const startWk = uiPrefs.currentBlock * 4;
  const unresolvedGapCount = scanCoverageGaps(data, startWk, startWk + 3).filter(
    (g) => !g.accepted
  ).length;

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
            <p>Hospital Shift Planning</p>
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

          <div ref={moreRef} className="popover-anchor">
            <button
              type="button"
              id="btn-header-more"
              className="btn btn-header"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
            >
              <MoreHorizontal size={14} /> More <ChevronDown size={12} />
            </button>

            {moreOpen && (
              <div className="popover-menu" style={{ width: 210, right: 0 }}>
                <button
                  type="button"
                  id="btn-export-excel"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false);
                    exportToExcelWorkbook(data);
                    showToast('Exported multi-sheet Excel workbook', 'success');
                  }}
                >
                  <FileSpreadsheet size={14} /> Export Excel
                </button>
                <button
                  type="button"
                  id="btn-export-ics"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenIcs();
                  }}
                >
                  <Calendar size={14} /> Export calendar (.ics)
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  id="btn-export-json"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false);
                    exportJsonBackup(data);
                    showToast('Downloaded JSON backup', 'success');
                  }}
                >
                  <Download size={14} /> Download backup
                </button>
                <button
                  type="button"
                  id="btn-import-json"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false);
                    fileInputRef.current?.click();
                  }}
                >
                  <Upload size={14} /> Restore backup
                </button>
                <div className="popover-divider" />
                <button
                  type="button"
                  id="btn-reset-demo"
                  className="popover-item danger"
                  onClick={() => {
                    setMoreOpen(false);
                    openConfirm({
                      title: 'Reset Local Demo Data?',
                      message: firebaseStatus.connected
                        ? 'This resets only your local view to default demo data. Your shared cloud workspace will NOT be overwritten unless you explicitly push from Cloud Sync.'
                        : 'This restores the default hospital team, competencies, and regenerates an 8-week roster.',
                      confirmLabel: 'Reset Demo',
                      danger: true,
                      onConfirm: resetDemoLocal,
                    });
                  }}
                >
                  <RotateCcw size={14} /> Reset demo data
                </button>
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportChange}
          />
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
                {tab.id === 'gaps' && unresolvedGapCount > 0 && (
                  <span className="nav-badge">{unresolvedGapCount}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
