import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useMemo } from 'react';
import { useRoster } from '../context/RosterContext';
import { BAND_OPTIONS, COMPETENCY_LIST } from '../lib/constants';
import { addDaysISO } from '../lib/dates';
import { countDailyCoreCoverage, scanBlockCollisions } from '../lib/scheduler';
import type { RosterSort, WeekFilter } from '../types/roster';

interface RosterToolbarProps {
  onOpenAutoSchedule: () => void;
  onOpenCoverage: () => void;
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

  return (
    <section className="toolbar" aria-label="Roster controls">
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

        <select
          id="select-week-filter"
          className="select"
          value={uiPrefs.weekFilter}
          aria-label="Filter visible week"
          onChange={(e) => updateUiPrefs({ weekFilter: e.target.value as WeekFilter })}
        >
          <option value="all">All 4 Weeks (28d)</option>
          <option value="0">Week 1</option>
          <option value="1">Week 2</option>
          <option value="2">Week 3</option>
          <option value="3">Week 4</option>
        </select>

        <input
          type="date"
          id="input-horizon-start"
          className="input"
          value={data.horizonStartDate}
          aria-label="Horizon start date"
          onChange={(e) => updateHorizonStartDate(e.target.value)}
        />

        <select
          id="select-roster-sort"
          className="select"
          value={uiPrefs.rosterSort}
          aria-label="Sort staff"
          onChange={(e) => updateUiPrefs({ rosterSort: e.target.value as RosterSort })}
        >
          <option value="BAND_DESC">Sort: Band (High→Low)</option>
          <option value="BAND_ASC">Sort: Band (Low→High)</option>
          <option value="NAME_ASC">Sort: Name (A→Z)</option>
          <option value="HOURS_DESC">Sort: Hours (High→Low)</option>
          <option value="CORE_FIRST">Sort: Core First</option>
        </select>

        <select
          id="select-band-filter"
          className="select"
          value={uiPrefs.rosterBandFilter}
          aria-label="Filter staff"
          onChange={(e) => updateUiPrefs({ rosterBandFilter: e.target.value })}
        >
          <option value="ALL">All Staff</option>
          <option value="SENIOR">Senior Only (B6+)</option>
          {BAND_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
          {COMPETENCY_LIST.map((sk) => (
            <option key={sk} value={`SKILL_${sk}`}>
              Skill: {sk}
            </option>
          ))}
        </select>
      </div>

      <div className="toolbar-group">
        {stats.shortfall === 0 ? (
          <span className="pill pill-ok">
            <CheckCircle2 size={13} /> 28/28 Core Covered
          </span>
        ) : (
          <span className="pill pill-warn">
            <AlertTriangle size={13} /> {stats.coveredDays}/28 Covered ({stats.shortfall} gap)
          </span>
        )}

        {stats.hardCount > 0 ? (
          <span className="pill pill-error">
            <ShieldAlert size={13} /> {stats.hardCount} Rest/Collision
          </span>
        ) : stats.warnCount > 0 ? (
          <span className="pill pill-warn">
            <AlertTriangle size={13} /> {stats.warnCount} Flex Override
          </span>
        ) : (
          <span className="pill pill-ok">
            <ShieldCheck size={13} /> 0 Collisions
          </span>
        )}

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
