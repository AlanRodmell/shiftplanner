import { Edit2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useRoster } from '../context/RosterContext';
import { COLOR_THEME_LIST, DAY_ORDER_MON_FIRST } from '../lib/constants';
import type { ShiftCategory, ShiftColor, ShiftPattern } from '../types/roster';

const EMPTY_SHIFT: ShiftPattern = {
  code: '',
  name: '',
  start: '07:00',
  end: '15:00',
  hours: 7.5,
  category: 'DAY',
  color: 'blue',
};

export function ShiftsTab() {
  const { data, saveShiftPattern, deleteShiftPattern, openConfirm } = useRoster();
  const [form, setForm] = useState<ShiftPattern>(EMPTY_SHIFT);
  const [originalCode, setOriginalCode] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = form.code.trim().toUpperCase();
    if (!cleanCode || !form.name.trim()) return;
    saveShiftPattern({ ...form, code: cleanCode, name: form.name.trim() }, originalCode || undefined);
    setForm(EMPTY_SHIFT);
    setOriginalCode('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form className="panel" onSubmit={handleSubmit}>
        <div className="panel-header">
          <h2 className="panel-title">
            {originalCode ? `Editing Shift: ${originalCode}` : 'Create / Update Shift Pattern'}
          </h2>
          {originalCode && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setForm(EMPTY_SHIFT);
                setOriginalCode('');
              }}
            >
              Cancel Edit
            </button>
          )}
        </div>
        <div className="form-row">
          <div>
            <label className="label" htmlFor="sh-code">Code</label>
            <input id="sh-code" className="input" style={{ width: '100%' }} maxLength={6} placeholder="e.g. LD" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="sh-name">Name</label>
            <input id="sh-name" className="input" style={{ width: '100%' }} placeholder="Long Day" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="sh-start">Start</label>
            <input id="sh-start" type="time" className="input" style={{ width: '100%' }} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="sh-end">End</label>
            <input id="sh-end" type="time" className="input" style={{ width: '100%' }} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="sh-hours">Paid Hrs</label>
            <input id="sh-hours" type="number" step="0.5" min="1" max="24" className="input" style={{ width: '100%' }} value={form.hours} onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })} required />
          </div>
          <div>
            <label className="label" htmlFor="sh-cat">Category</label>
            <select id="sh-cat" className="select" style={{ width: '100%' }} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ShiftCategory })}>
              <option value="DAY">DAY</option>
              <option value="NIGHT">NIGHT</option>
              <option value="SUPPORT">SUPPORT</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sh-color">Theme</label>
            <select id="sh-color" className="select" style={{ width: '100%' }} value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value as ShiftColor })}>
              {COLOR_THEME_LIST.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <button type="submit" className="btn btn-primary">
            <Plus size={14} /> {originalCode ? 'Update Pattern' : 'Save Pattern'}
          </button>
        </div>
      </form>

      <div className="grid-cards">
        {data.shifts.map((s) => (
          <div key={s.code} className="panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`legend-chip shift-${s.color}`}>
                  <strong>{s.code}</strong>
                </span>
                <strong>{s.name}</strong>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                {s.start}–{s.end} • {s.hours}h paid • {s.category}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                aria-label={`Edit ${s.code}`}
                onClick={() => {
                  setForm(s);
                  setOriginalCode(s.code);
                }}
              >
                <Edit2 size={12} />
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                aria-label={`Delete ${s.code}`}
                onClick={() =>
                  openConfirm({
                    title: `Delete Shift "${s.code}"?`,
                    message: `Assigned cells and bank shifts referencing "${s.code}" will be removed.`,
                    confirmLabel: 'Delete',
                    danger: true,
                    onConfirm: () => deleteShiftPattern(s.code),
                  })
                }
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="panel">
        <h2 className="panel-title" style={{ marginBottom: 10 }}>Configured Daily Core Coverage Targets</h2>
        <div className="grid-7">
          {DAY_ORDER_MON_FIRST.map(({ dow, label }) => {
            const rule = data.coverageRules.perDay[dow] ?? { day: data.coverageRules.minDayCore, night: data.coverageRules.minNightCore };
            return (
              <div key={dow} className="muted-box" style={{ textAlign: 'center', padding: 10 }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>{label}</div>
                <div style={{ fontSize: 11, marginTop: 4 }}>Day: <strong>{rule.day}</strong></div>
                <div style={{ fontSize: 11 }}>Night: <strong>{rule.night}</strong></div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
