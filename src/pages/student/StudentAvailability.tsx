import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { InfoHint } from '../../components/InfoHint';
import { minutesToTime, timeToMinutes, weekdays } from '../../lib/format';
import type { AvailabilitySlot } from '@shared/engine';

export function StudentAvailability() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [availDraft, setAvailDraft] = useState<AvailabilitySlot[] | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const saveAvail = useMutation({
    mutationFn: (slots: AvailabilitySlot[]) => api.saveAvailability(slots),
    onSuccess: (data) => {
      qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis, availability: data.availability } : old);
      setAvailDraft(null);
      setEditIndex(null);
      setMsg('Availability saved and plan refreshed.');
    },
    onError: (e: any) => setMsg(e.message),
  });

  if (q.isLoading) return <div className="loading-screen"><div className="spinner" /> Loading availability…</div>;
  if (q.error || !q.data) return <div className="panel-card">Could not load availability. <button className="ghost-btn" onClick={() => q.refetch()}>Retry</button></div>;

  const availability = availDraft ?? q.data.availability ?? [];
  const weeklyMinutes = availability.reduce((sum, slot) => sum + Math.max(0, slot.endMinute - slot.startMinute), 0);

  return (
    <>
      <section className="page-intro">
        <div>
          <h1><i className="bi bi-clock" /> Study availability</h1>
          <p className="muted">Tell Learnova when you can actually study. Your plan only uses these hours.</p>
        </div>
        <div className="user-chip">
          <i className="bi bi-calendar-week" /> {Math.round(weeklyMinutes / 60)}h per week
          <InfoHint align="right" tip="The total study time your weekly blocks add up to. The planner cannot schedule more work than this." />
        </div>
      </section>
      {msg && <div className="notice-box"><span><i className="bi bi-info-circle" /> {msg}</span> <button className="ghost-btn small" onClick={() => setMsg('')}><i className="bi bi-x-lg" /> Dismiss</button></div>}

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-calendar-week" /> Weekly availability</h2><span className="muted">Add blocks for each day you can work.</span></div>
        <div className="avail-grid stagger">
          {availability.map((slot, idx) => (
            <div key={idx} className={`avail-row ${editIndex === idx ? 'editing' : 'viewing'}`}>
              {editIndex === idx ? (
                <>
                  <select
                    value={slot.weekday}
                    onChange={e => { const next = [...availability]; next[idx] = { ...slot, weekday: Number(e.target.value) }; setAvailDraft(next); }}
                  >
                    {weekdays.map((d, i) => <option key={i} value={i}>{d}</option>)}
                  </select>
                  <input type="time" value={minutesToTime(slot.startMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, startMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
                  <span>to</span>
                  <input type="time" value={minutesToTime(slot.endMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, endMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
                  <button className="ghost-btn small" onClick={() => setEditIndex(null)}><i className="bi bi-check2" /> Done</button>
                </>
              ) : (
                <>
                  <span className="avail-day"><i className="bi bi-calendar-day" /> {weekdays[slot.weekday]}</span>
                  <span className="avail-time">{minutesToTime(slot.startMinute)} – {minutesToTime(slot.endMinute)}</span>
                  <span className="avail-hours">{((slot.endMinute - slot.startMinute) / 60).toFixed(1)}h</span>
                  <button className="ghost-btn small" onClick={() => setEditIndex(idx)}><i className="bi bi-pencil" /> Edit</button>
                  <button className="ghost-btn small" onClick={() => { setAvailDraft(availability.filter((_, i) => i !== idx)); setEditIndex(null); }}><i className="bi bi-trash3" /> Remove</button>
                </>
              )}
            </div>
          ))}
          {availability.length === 0 && <div className="empty"><i className="bi bi-calendar-plus" /> No availability yet. Add your first study block.</div>}
        </div>
        <div className="btn-row">
          <button className="ghost-btn" onClick={() => { const next = [...availability, { weekday: 1, startMinute: 18 * 60, endMinute: 20 * 60 }]; setAvailDraft(next); setEditIndex(next.length - 1); }}><i className="bi bi-plus-lg" /> Add slot</button>
          <button className="primary-btn" disabled={saveAvail.isPending} onClick={() => saveAvail.mutate(availability)}><i className="bi bi-check2" /> {saveAvail.isPending ? 'Saving…' : 'Save availability & replan'}</button>
          {availDraft && <button className="ghost-btn" onClick={() => setAvailDraft(null)}><i className="bi bi-x-lg" /> Cancel</button>}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2><i className="bi bi-graph-up" /> How this affects your plan</h2></div>
        <div className="report-list">
          <div className="report-item"><strong><i className="bi bi-calendar-check" /> {Math.round(weeklyMinutes / 60)} hours of free study time each week.</strong><span className="muted">This is the time Learnova is allowed to plan into. It can never book more study time than you add here.</span></div>
          <div className="report-item"><strong><i className="bi bi-arrow-repeat" /> Saving re-checks every deadline and rebuilds your plan.</strong><span className="muted">If some work stops fitting before its deadline, it shows up under Warnings on the Calendar page and the affected tasks are marked in your overview.</span></div>
        </div>
      </section>
    </>
  );
}
