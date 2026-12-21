import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  Minimize2,
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoster } from '../context/RosterContext';
import { BAND_OPTIONS, COMPETENCY_LIST, LEAVE_TYPES } from '../lib/constants';
import { addDaysISO } from '../lib/dates';
import { countDailyCoreCoverage, scanBlockCollisions } from '../lib/scheduler';
import type { RosterSort, WeekFilter } from '../types/roster';

interface RosterToolbarProps {
  onOpenAutoSchedule: () => void;
  onOpenCoverage: () => void;
}

const FOCUS_SEQUENCE_1W: WeekFilter[] = ['0', '1', '2', '3'];
const FOCUS_SEQUENCE_2W: WeekFilter[] = ['0-1', '2-3'];

function getFocusLabel(weekFilter: WeekFilter): string {
  if (weekFilter === 'all') return '4 weeks';
  if (weekFilter === '0-1') return 'Weeks 1–2';
  if (weekFilter === '2-3') return 'Weeks 3–4';
  return `Week ${Number(weekFilter) + 1}`;
}

export function RosterToolbar({ onOpenAutoSchedule, onOpenCoverage }: RosterToolbarProps) {
  const {
    data,
    uiPrefs,
    updateUiPrefs,
    toggleBlockLock,
    updateHorizonStartDate,
    clearCurrentBlock,
    openConfirm,
  } = useRoster();

  const [openMenu, setOpenMenu] = useState<'filter' | 'key' | null>(null);
  const toolbarRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openMenu]);

  const isLocked = Boolean(data.lockedBlocks[uiPrefs.currentBlock]);

  const stats = useMemo(() => {
    const blockStart = addDaysISO(data.horizonStartDate, uiPrefs.currentBlock * 28);
    let coveredDays = 0;
    for (let i = 0; i < 28; i++) {
      if (countDailyCoreCoverage(data, addDaysISO(blockStart, i)).allOk) coveredDays++;
    }
    const issues = scanBlockCollisions(data, uiPrefs.currentBlock);
    const hardCount = issues.filter((x) => x.severity === 'error').length;
    const warnCount = issues.filter((x) => x.severity === 'warn').length;
    return { coveredDays, shortfall: 28 - coveredDays, hardCount, warnCount };
  }, [data, uiPrefs.currentBlock]);

  const activeFilterCount =
    (uiPrefs.rosterSort !== 'BAND_DESC' ? 1 : 0) +
    (uiPrefs.rosterBandFilter !== 'ALL' ? 1 : 0);

  const stepFocus = (dir: -1 | 1) => {
    const { currentBlock, weekFilter } = uiPrefs;
    if (weekFilter === 'all') {
      const nextBlock = Math.max(0, Math.min(2, currentBlock + dir));
      updateUiPrefs({ currentBlock: nextBlock });
      return;
    }
    const seq = weekFilter === '0-1' || weekFilter === '2-3' ? FOCUS_SEQUENCE_2W : FOCUS_SEQUENCE_1W;
    const idx = seq.indexOf(weekFilter);
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < seq.length) {
      updateUiPrefs({ weekFilter: seq[nextIdx] });
    } else if (dir === 1 && currentBlock < 2) {
      updateUiPrefs({ currentBlock: currentBlock + 1, weekFilter: seq[0] });
    } else if (dir === -1 && currentBlock > 0) {
      updateUiPrefs({ currentBlock: currentBlock - 1, weekFilter: seq[seq.length - 1] });
    }
  };

  const canStepPrev =
    uiPrefs.currentBlock > 0 ||
    (uiPrefs.weekFilter !== 'all' && uiPrefs.weekFilter !== '0' && uiPrefs.weekFilter !== '0-1');
  const canStepNext =
    uiPrefs.currentBlock < 2 ||
    (uiPrefs.weekFilter !== 'all' && uiPrefs.weekFilter !== '3' && uiPrefs.weekFilter !== '2-3');

  const focusMode: '1w' | '2w' | '4w' =
    uiPrefs.weekFilter === 'all'
      ? '4w'
      : uiPrefs.weekFilter === '0-1' || uiPrefs.weekFilter === '2-3'
        ? '2w'
        : '1w';

  return (
    <section ref={toolbarRef} className="toolbar" aria-label="Roster controls">
      <div className="toolbar-group">
        <div className="segmented" role="tablist" aria-label="4-week blocks">
          {[0, 1, 2].map((b) => (
            <button
              key={b}
              type="button"
              id={`btn-block-${b}`}
              className={`seg-btn ${uiPrefs.currentBlock === b ? 'active' : ''}`}
              onClick={() => updateUiPrefs({ currentBlock: b })}
            >
              Block {b + 1} {data.lockedBlocks[b] ? '🔒' : ''}
            </button>
          ))}
        </div>

        <div className="segmented" role="group" aria-label="Focus period">
          <button
            type="button"
            className={`seg-btn ${focusMode === '1w' ? 'active' : ''}`}
            onClick={() => updateUiPrefs({ weekFilter: '0' })}
          >
            1 wk
          </button>
          <button
            type="button"
            className={`seg-btn ${focusMode === '2w' ? 'active' : ''}`}
            onClick={() => updateUiPrefs({ weekFilter: '0-1' })}
          >
            2 wks
          </button>
          <button
            type="button"
            className={`seg-btn ${focusMode === '4w' ? 'active' : ''}`}
            onClick={() => updateUiPrefs({ weekFilter: 'all' })}
          >
            4 wks
          </button>
        </div>

        <div className="focus-stepper" aria-label="Step period">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!canStepPrev}
            aria-label="Previous period"
            onClick={() => stepFocus(-1)}
          >
            <ChevronLeft size={13} />
          </button>
          <span className="focus-label">{getFocusLabel(uiPrefs.weekFilter)}</span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!canStepNext}
            aria-label="Next period"
            onClick={() => stepFocus(1)}
          >
            <ChevronRight size={13} />
          </button>
        </div>

        <div className="popover-anchor">
          <button
            type="button"
            id="btn-roster-filter"
            className={`btn ${activeFilterCount > 0 ? 'btn-active' : ''}`}
            aria-expanded={openMenu === 'filter'}
            onClick={() => setOpenMenu(openMenu === 'filter' ? null : 'filter')}
          >
            <SlidersHorizontal size={13} />
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            <ChevronDown size={12} />
          </button>

          {openMenu === 'filter' && (
            <div className="popover-menu" style={{ width: 270, left: 0 }}>
              <div className="popover-section">
                <label className="label" htmlFor="select-roster-sort">Sort team</label>
                <select
                  id="select-roster-sort"
                  className="select"
                  style={{ width: '100%' }}
                  value={uiPrefs.rosterSort}
                  onChange={(e) => updateUiPrefs({ rosterSort: e.target.value as RosterSort })}
                >
                  <option value="BAND_DESC">Band (High → Low)</option>
                  <option value="BAND_ASC">Band (Low → High)</option>
                  <option value="NAME_ASC">Name (A → Z)</option>
                  <option value="HOURS_DESC">Hours (High → Low)</option>
                  <option value="CORE_FIRST">Core team first</option>
                </select>
              </div>

              <div className="popover-section">
                <label className="label" htmlFor="select-band-filter">Show</label>
                <select
                  id="select-band-filter"
                  className="select"
                  style={{ width: '100%' }}
                  value={uiPrefs.rosterBandFilter}
                  onChange={(e) => updateUiPrefs({ rosterBandFilter: e.target.value })}
                >
                  <option value="ALL">Everyone</option>
                  <option value="SENIOR">Senior only (B6+)</option>
                  {BAND_OPTIONS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  {COMPETENCY_LIST.map((sk) => (
                    <option key={sk} value={`SKILL_${sk}`}>Skill: {sk}</option>
                  ))}
                </select>
              </div>

              <div className="popover-section">
                <label className="label" htmlFor="input-horizon-start">Roster start date</label>
                <input
                  type="date"
                  id="input-horizon-start"
                  className="input"
                  style={{ width: '100%' }}
                  value={data.horizonStartDate}
                  onChange={(e) => updateHorizonStartDate(e.target.value)}
                />
              </div>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ width: '100%' }}
                  onClick={() => updateUiPrefs({ rosterSort: 'BAND_DESC', rosterBandFilter: 'ALL' })}
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>

        <div className="popover-anchor">
          <button
            type="button"
            id="btn-roster-key"
            className="btn"
            aria-expanded={openMenu === 'key'}
            onClick={() => setOpenMenu(openMenu === 'key' ? null : 'key')}
          >
            <Info size={13} />
            Key
            <ChevronDown size={12} />
          </button>

          {openMenu === 'key' && (
            <div className="popover-menu" style={{ width: 290, left: 0 }}>
              <div className="label" style={{ marginBottom: 4 }}>Shifts</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 10 }}>
                {data.shifts.map((s) => (
                  <div key={s.code} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span className={`legend-chip shift-${s.color}`} style={{ padding: '2px 8px', minWidth: 38, justifyContent: 'center' }}>
                      <strong>{s.code}</strong>
                    </span>
                    <span style={{ color: '#0f172a', fontWeight: 600 }}>{s.name}</span>
                    <span style={{ color: '#64748b', fontSize: 11, marginLeft: 'auto' }}>
                      {s.start}–{s.end}
                    </span>
                  </div>
                ))}
              </div>
              <div className="popover-divider" />
              <div className="label" style={{ marginBottom: 4 }}>Leave &amp; Alerts</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {Object.values(LEAVE_TYPES).map((lt) => (
                  <span key={lt.code} className={`legend-chip ${lt.toneClass}`}>
                    <strong>{lt.code}</strong> {lt.name}
                  </span>
                ))}
                <span className="legend-chip urgent-legend-chip">
                  <strong>!</strong> Urgent request
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="toolbar-group">
        {!uiPrefs.focusMode && (
          <>
            {stats.shortfall === 0 ? (
              <span className="pill pill-ok">
                <CheckCircle2 size={13} /> All 28 days covered
              </span>
            ) : (
              <button
                type="button"
                className="pill pill-warn"
                style={{ cursor: 'pointer' }}
                title="Review uncovered periods in Gaps tab"
                onClick={() => updateUiPrefs({ activeTab: 'gaps' })}
              >
                <AlertTriangle size={13} /> {stats.shortfall} {stats.shortfall === 1 ? 'day' : 'days'} short
              </button>
            )}

            {stats.hardCount > 0 ? (
              <span className="pill pill-error">
                <ShieldAlert size={13} /> {stats.hardCount} {stats.hardCount === 1 ? 'clash' : 'clashes'}
              </span>
            ) : stats.warnCount > 0 ? (
              <span className="pill pill-warn">
                <AlertTriangle size={13} /> {stats.warnCount} flex {stats.warnCount === 1 ? 'warning' : 'warnings'}
              </span>
            ) : (
              <span className="pill pill-ok">
                <ShieldCheck size={13} /> No clashes
              </span>
            )}
          </>
        )}

        <button
          type="button"
          id="btn-focus-mode"
          className={`btn ${uiPrefs.focusMode ? 'btn-active' : ''}`}
          title={uiPrefs.focusMode ? 'Show full row details and status pills' : 'Hide extra details for distraction-free editing'}
          onClick={() => updateUiPrefs({ focusMode: !uiPrefs.focusMode })}
        >
          {uiPrefs.focusMode ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          {uiPrefs.focusMode ? 'Exit Focus' : 'Focus'}
        </button>

        <button
          type="button"
          id="btn-toggle-lock"
          className={`btn ${isLocked ? 'btn-danger' : ''}`}
          onClick={() => toggleBlockLock(uiPrefs.currentBlock)}
        >
          {isLocked ? <Lock size={13} /> : <Unlock size={13} />}
          {isLocked ? 'Locked' : 'Lock Block'}
        </button>

        <button type="button" id="btn-coverage-rules" className="btn" onClick={onOpenCoverage}>
          <SlidersHorizontal size={13} /> Rules
        </button>

        <button
          type="button"
          id="btn-auto-schedule"
          className="btn btn-primary"
          disabled={isLocked}
          onClick={onOpenAutoSchedule}
        >
          <Sparkles size={13} /> Auto-Suggest
        </button>

        <button
          type="button"
          id="btn-clear-block"
          className="btn btn-danger"
          disabled={isLocked}
          title="Clear shifts in current block"
          onClick={() =>
            openConfirm({
              title: `Clear Block ${uiPrefs.currentBlock + 1}?`,
              message: 'This removes all assigned shifts in this 28-day block while keeping approved leave intact.',
              confirmLabel: 'Clear Block',
              danger: true,
              onConfirm: clearCurrentBlock,
            })
          }
        >
          <Trash2 size={13} />
        </button>
      </div>
    </section>
  );
}
