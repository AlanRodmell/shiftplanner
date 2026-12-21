import { useState } from 'react';
import { Header } from './components/Header';
import {
  AutoScheduleModal,
  CellAssignModal,
  ConfirmModal,
  CoverageRulesModal,
  FirebaseModal,
  IcsExportModal,
  StaffEditorModal,
} from './components/Modals';
import { CoverageGapsTab } from './components/CoverageGapsTab';
import { ReportsTab } from './components/ReportsTab';
import { RequestsTab } from './components/RequestsTab';
import { RosterTab } from './components/RosterTab';
import { ShiftsTab } from './components/ShiftsTab';
import { StaffTab } from './components/StaffTab';
import { SwapsBankTab } from './components/SwapsBankTab';
import { ToastContainer } from './components/ToastContainer';
import { RosterProvider, useRoster } from './context/RosterContext';

function AppShell() {
  const { uiPrefs } = useRoster();
  const [cellCtx, setCellCtx] = useState<{ staffId: string; dateStr: string } | null>(null);
  const [staffModalId, setStaffModalId] = useState<string | null | undefined>(undefined);
  const [showAutoModal, setShowAutoModal] = useState(false);
  const [showCoverageModal, setShowCoverageModal] = useState(false);
  const [showFirebaseModal, setShowFirebaseModal] = useState(false);
  const [showIcsModal, setShowIcsModal] = useState(false);

  return (
    <div className="app-shell">
      <Header
        onOpenFirebase={() => setShowFirebaseModal(true)}
        onOpenIcs={() => setShowIcsModal(true)}
      />

      <main className="main-content">
        {uiPrefs.activeTab === 'roster' && (
          <RosterTab
            onOpenCell={(staffId, dateStr) => setCellCtx({ staffId, dateStr })}
            onOpenAutoSchedule={() => setShowAutoModal(true)}
            onOpenCoverage={() => setShowCoverageModal(true)}
          />
        )}
        {uiPrefs.activeTab === 'gaps' && (
          <CoverageGapsTab onOpenCell={(staffId, dateStr) => setCellCtx({ staffId, dateStr })} />
        )}
        {uiPrefs.activeTab === 'staff' && (
          <StaffTab onOpenStaffModal={(id) => setStaffModalId(id ?? null)} />
        )}
        {uiPrefs.activeTab === 'swaps' && <SwapsBankTab />}
        {uiPrefs.activeTab === 'requests' && <RequestsTab />}
        {uiPrefs.activeTab === 'shifts' && <ShiftsTab />}
        {uiPrefs.activeTab === 'reports' && <ReportsTab />}
      </main>

      {cellCtx && (
        <CellAssignModal
          staffId={cellCtx.staffId}
          dateStr={cellCtx.dateStr}
          onClose={() => setCellCtx(null)}
        />
      )}
      {staffModalId !== undefined && (
        <StaffEditorModal
          staffId={staffModalId ?? undefined}
          onClose={() => setStaffModalId(undefined)}
        />
      )}
      {showAutoModal && <AutoScheduleModal onClose={() => setShowAutoModal(false)} />}
      {showCoverageModal && <CoverageRulesModal onClose={() => setShowCoverageModal(false)} />}
      {showFirebaseModal && <FirebaseModal onClose={() => setShowFirebaseModal(false)} />}
      {showIcsModal && <IcsExportModal onClose={() => setShowIcsModal(false)} />}
      <ConfirmModal />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <RosterProvider>
      <AppShell />
    </RosterProvider>
  );
}
