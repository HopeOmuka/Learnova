import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { minutesToTime, timeToMinutes, weekdays } from '../../lib/format';
import type { AvailabilitySlot } from '@shared/engine';

export function StudentAvailability() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['student-bootstrap'], queryFn: api.studentBootstrap });
  const [availDraft, setAvailDraft] = useState<AvailabilitySlot[] | null>(null);
  const [msg, setMsg] = useState('');
  const saveAvail = useMutation({
    mutationFn: (slots: AvailabilitySlot[]) => api.saveAvailability(slots),
    onSuccess: (data) => {
      qc.setQueryData(['student-bootstrap'], (old: any) => old ? { ...old, analysis: data.analysis, availability: data.availability } : old);
      setAvailDraft(null);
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
          <h1>Study availability</h1>
          <p className="muted">Tell Learnova when you can actually study. The scheduler only uses these hours.</p>
        </div>
        <div className="user-chip">{Math.round(weeklyMinutes / 60)}h per week</div>
      </section>
      {msg && <div className="notice-box">{msg} <button className="ghost-btn small" onClick={() => setMsg('')}>Dismiss</button></div>}

      <section className="panel-card">
        <div className="panel-head"><h2>Weekly availability</h2><span className="muted">Add blocks for each day you can work.</span></div>
        <div className="avail-grid">
          {availability.map((slot, idx) => (
            <div key={idx} className="avail-row">
              <select
                value={slot.weekday}
                onChange={e => { const next = [...availability]; next[idx] = { ...slot, weekday: Number(e.target.value) }; setAvailDraft(next); }}
              >
                {weekdays.map((d, i) => <option key={i} value={i}>{d}</option>)}
              </select>
              <input type="time" value={minutesToTime(slot.startMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, startMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
              <span>to</span>
              <input type="time" value={minutesToTime(slot.endMinute)} onChange={e => { const next = [...availability]; next[idx] = { ...slot, endMinute: timeToMinutes(e.target.value) }; setAvailDraft(next); }} />
              <button className="ghost-btn small" onClick={() => setAvailDraft(availability.filter((_, i) => i !== idx))}>Remove</button>
            </div>
          ))}
          {availability.length === 0 && <div className="empty">No availability yet. Add your first study block.</div>}
        </div>
        <div className="btn-row">
          <button className="ghost-btn" onClick={() => setAvailDraft([...availability, { weekday: 1, startMinute: 18 * 60, endMinute: 20 * 60 }])}>Add slot</button>
          <button className="primary-btn" disabled={saveAvail.isPending} onClick={() => saveAvail.mutate(availability)}>{saveAvail.isPending ? 'Saving…' : 'Save availability & replan'}</button>
          {availDraft && <button className="ghost-btn" onClick={() => setAvailDraft(null)}>Cancel</button>}
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head"><h2>How this affects your plan</h2></div>
        <div className="report-list">
          <div className="report-item"><strong>{Math.round(weeklyMinutes / 60)} hours available each week.</strong><span className="muted">More realistic availability produces a more trustworthy schedule.</span></div>
          <div className="report-item"><strong>Saving recalculates your priorities and sessions.</strong><span className="muted">If the plan becomes infeasible, Learnova will tell you which tasks cannot fit.</span></div>
        </div>
      </section>
    </>
  );
}
