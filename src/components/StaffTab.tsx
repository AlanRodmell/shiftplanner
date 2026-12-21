import { Edit2, Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useRoster } from '../context/RosterContext';
import { COMPETENCY_META, getBandInfo } from '../lib/constants';
import { formatFlexShortSummary, getSortedAndFilteredStaff } from '../lib/scheduler';

interface StaffTabProps {
  onOpenStaffModal: (staffId?: string) => void;
}

export function StaffTab({ onOpenStaffModal }: StaffTabProps) {
  const { data, uiPrefs, deleteStaff, openConfirm } = useRoster();

  const staffList = useMemo(
    () => getSortedAndFilteredStaff(data.staff, uiPrefs.rosterSort, uiPrefs.rosterBandFilter, false),
    [data.staff, uiPrefs.rosterSort, uiPrefs.rosterBandFilter]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <h2 className="panel-title">Ward Staff Directory &amp; Flex Agreements</h2>
          <p className="panel-subtitle">
            {data.staff.length} staff members • {data.staff.filter((s) => s.isCore).length} core roster •{' '}
            {data.staff.filter((s) => getBandInfo(s.band).isSenior).length} senior (Band 6+)
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => onOpenStaffModal()}>
          <Plus size={14} /> Add Staff Member
        </button>
      </div>

      <div className="grid-cards">
        {staffList.map((st) => {
          const band = getBandInfo(st.band);
          return (
            <article key={st.id} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`band-badge ${band.toneClass}`}>{band.short}</span>
                    <strong style={{ fontSize: 14 }}>{st.name}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{st.role}</div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={`Edit ${st.name}`}
                    onClick={() => onOpenStaffModal(st.id)}
                  >
                    <Edit2 size={12} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    aria-label={`Remove ${st.name}`}
                    onClick={() =>
                      openConfirm({
                        title: `Remove ${st.name}?`,
                        message: `This removes ${st.name} and their planned shifts/requests from the roster.`,
                        confirmLabel: 'Remove',
                        danger: true,
                        onConfirm: () => deleteStaff(st.id),
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11 }}>
                <span className="pill pill-info">{st.weeklyHours}h / week</span>
                <span className={`pill ${st.isCore ? 'pill-ok' : 'pill-warn'}`}>
                  {st.isCore ? 'Core Roster' : 'Support / HCA'}
                </span>
                <span className="pill pill-info">AL: {st.annualLeaveAllowance}h</span>
              </div>

              {st.competencies.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {st.competencies.map((sk) => (
                    <span key={sk} className={`skill-chip ${COMPETENCY_META[sk]?.toneClass ?? ''}`}>
                      {sk} • {COMPETENCY_META[sk]?.label}
                    </span>
                  ))}
                </div>
              )}

              <div className="muted-box" style={{ padding: '8px 10px' }}>
                <div style={{ fontWeight: 700, fontSize: 11, color: '#0f172a' }}>
                  {formatFlexShortSummary(st.flex)} (Max {st.flex.maxConsecutive} consec)
                </div>
                {st.flex.note && <div style={{ fontSize: 11, marginTop: 2 }}>{st.flex.note}</div>}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
