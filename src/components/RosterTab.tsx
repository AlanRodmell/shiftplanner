import { useMemo } from 'react';
import { useRoster } from '../context/RosterContext';
import { COMPETENCY_META, LEAVE_TYPES, getBandInfo } from '../lib/constants';
import { parseISODate } from '../lib/dates';
import {
  checkShiftCompatibility,
  countDailyCoreCoverage,
  getShiftByCode,
  getSortedAndFilteredStaff,
  getVisibleRosterDates,
} from '../lib/scheduler';
import { RosterToolbar } from './RosterToolbar';

interface RosterTabProps {
  onOpenCell: (staffId: string, dateStr: string) => void;
  onOpenAutoSchedule: () => void;
  onOpenCoverage: () => void;
}

export function RosterTab({
  onOpenCell,
  onOpenAutoSchedule,
  onOpenCoverage,
}: RosterTabProps) {
  const { data, uiPrefs, showToast } = useRoster();
  const isLocked = Boolean(data.lockedBlocks[uiPrefs.currentBlock]);

  const visibleDates = useMemo(
    () => getVisibleRosterDates(data.horizonStartDate, uiPrefs.currentBlock, uiPrefs.weekFilter),
    [data.horizonStartDate, uiPrefs.currentBlock, uiPrefs.weekFilter]
  );

  const visibleStaff = useMemo(
    () => getSortedAndFilteredStaff(data.staff, uiPrefs.rosterSort, uiPrefs.rosterBandFilter, true),
    [data.staff, uiPrefs.rosterSort, uiPrefs.rosterBandFilter]
  );

  const dailyCoverages = useMemo(
    () => visibleDates.map((d) => ({ dateStr: d, cov: countDailyCoreCoverage(data, d) })),
    [data, visibleDates]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <RosterToolbar
        onOpenAutoSchedule={onOpenAutoSchedule}
        onOpenCoverage={onOpenCoverage}
      />

      <div className="legend-bar" aria-label="Shift and leave legend">
        {data.shifts.map((s) => (
          <span key={s.code} className={`legend-chip shift-${s.color}`}>
            <strong>{s.code}</strong> {s.name} ({s.start}–{s.end}, {s.hours}h)
          </span>
        ))}
        {Object.values(LEAVE_TYPES).map((lt) => (
          <span key={lt.code} className={`legend-chip ${lt.toneClass}`}>
            <strong>{lt.code}</strong> {lt.name}
          </span>
        ))}
      </div>

      <div className="roster-table-wrap">
        <table className="roster-table">
          <thead>
            <tr>
              <th className="sticky-staff">Staff Member (Band / Skills)</th>
              {visibleDates.map((dStr) => {
                const dt = parseISODate(dStr);
                const dow = dt.getDay();
                const isWknd = dow === 0 || dow === 6;
                const dayLabel = dt.toLocaleDateString('en-GB', { weekday: 'short' });
                const numLabel = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                return (
                  <th key={dStr} className={isWknd ? 'weekend' : undefined}>
                    <div>{dayLabel}</div>
                    <div style={{ fontWeight: 500, fontSize: 10 }}>{numLabel}</div>
                  </th>
                );
              })}
              <th>Hrs</th>
            </tr>
          </thead>

          <tbody>
            {visibleStaff.length === 0 ? (
              <tr>
                <td colSpan={visibleDates.length + 2} style={{ padding: 28, color: '#64748b' }}>
                  No staff match the current filter.
                </td>
              </tr>
            ) : (
              visibleStaff.map((st) => {
                const band = getBandInfo(st.band);
                let visibleHours = 0;
                const cells = visibleDates.map((dStr) => {
                  const key = `${st.id}_${dStr}`;
                  const req = data.requests[key];
                  const code = data.assignments[key];
                  const dt = parseISODate(dStr);
                  const isWknd = dt.getDay() === 0 || dt.getDay() === 6;

                  if (req) {
                    const lt = LEAVE_TYPES[req.type];
                    visibleHours += lt?.hours ?? 0;
                    return { dStr, type: 'leave' as const, lt, req, isWknd };
                  }
                  if (code) {
                    const sh = getShiftByCode(data.shifts, code);
                    if (sh) {
                      visibleHours += sh.hours;
                      const compat = checkShiftCompatibility(data, st, sh, dStr, true);
                      return { dStr, type: 'shift' as const, sh, compat, isWknd };
                    }
                  }
                  return { dStr, type: 'empty' as const, isWknd };
                });

                const weeksShown = visibleDates.length / 7;
                const targetHrs = st.weeklyHours * weeksShown;
                const delta = visibleHours - targetHrs;

                return (
                  <tr key={st.id}>
                    <td className="sticky-staff">
                      <div className="staff-name-cell">
                        <span className={`band-badge ${band.toneClass}`}>{band.short}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {st.name}
                        </span>
                      </div>
                      <div className="staff-meta-cell">
                        <span>{st.weeklyHours}h/wk</span>
                        <span>•</span>
                        <span>{st.isCore ? 'Core' : 'Support'}</span>
                        {st.competencies.map((sk) => (
                          <span key={sk} className={`skill-chip ${COMPETENCY_META[sk]?.toneClass ?? ''}`}>
                            {sk}
                          </span>
                        ))}
                      </div>
                    </td>

                    {cells.map((cell) => {
                      const handleClick = () => {
                        if (isLocked) {
                          showToast(`Block ${uiPrefs.currentBlock + 1} is locked`, 'error');
                          return;
                        }
                        onOpenCell(st.id, cell.dStr);
                      };

                      if (cell.type === 'leave') {
                        return (
                          <td key={cell.dStr}>
                            <button
                              type="button"
                              className={`roster-cell-btn ${cell.lt.toneClass}`}
                              title={`${cell.lt.name}: ${cell.req.reason}`}
                              onClick={handleClick}
                            >
                              {cell.lt.code}
                            </button>
                          </td>
                        );
                      }

                      if (cell.type === 'shift') {
                        const hasErr = cell.compat.hasHardCollision;
                        const hasWarn = !hasErr && !cell.compat.valid;
                        return (
                          <td key={cell.dStr}>
                            <button
                              type="button"
                              className={`roster-cell-btn shift-${cell.sh.color} ${hasErr ? 'has-error' : hasWarn ? 'has-warn' : ''}`}
                              title={
                                cell.compat.reasons.length > 0
                                  ? `${cell.sh.name} (${cell.sh.start}–${cell.sh.end})\n${cell.compat.reasons.join('\n')}`
                                  : `${cell.sh.name} (${cell.sh.start}–${cell.sh.end})`
                              }
                              onClick={handleClick}
                            >
                              <span>{cell.sh.code}</span>
                              <span style={{ fontSize: 9, opacity: 0.8, fontWeight: 500 }}>
                                {cell.sh.hours}h
                              </span>
                              {hasErr && <span className="cell-badge error">!</span>}
                              {hasWarn && <span className="cell-badge warn">•</span>}
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={cell.dStr}>
                          <button
                            type="button"
                            className={`roster-cell-btn empty ${cell.isWknd ? 'weekend-bg' : ''}`}
                            aria-label={`Assign shift for ${st.name} on ${cell.dStr}`}
                            onClick={handleClick}
                          >
                            +
                          </button>
                        </td>
                      );
                    })}

                    <td style={{ fontWeight: 700, whiteSpace: 'nowrap', padding: '6px 8px' }}>
                      <div>{visibleHours.toFixed(1)}h</div>
                      <div
                        style={{
                          fontSize: 10,
                          color: Math.abs(delta) <= 4 ? '#059669' : '#d97706',
                        }}
                      >
                        {delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>

          <tfoot>
            <tr>
              <td className="sticky-staff">Day Core (Target)</td>
              {dailyCoverages.map(({ dateStr, cov }) => (
                <td
                  key={dateStr}
                  style={{ color: cov.dayCoreOk ? '#065f46' : '#b91c1c' }}
                >
                  {cov.dayCore}/{cov.reqDayCore}
                </td>
              ))}
              <td />
            </tr>
            <tr>
              <td className="sticky-staff">Night Core (Target)</td>
              {dailyCoverages.map(({ dateStr, cov }) => (
                <td
                  key={dateStr}
                  style={{ color: cov.nightCoreOk ? '#065f46' : '#b91c1c' }}
                >
                  {cov.nightCore}/{cov.reqNightCore}
                </td>
              ))}
              <td />
            </tr>
            <tr>
              <td className="sticky-staff">Senior Day / NIC</td>
              {dailyCoverages.map(({ dateStr, cov }) => (
                <td
                  key={dateStr}
                  style={{ color: cov.seniorDayOk ? '#065f46' : '#b45309' }}
                >
                  {cov.seniorDay} / {cov.nicDay}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
