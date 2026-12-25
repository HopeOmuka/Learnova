import type { AnalysisResult } from '../shared/engine/types.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const MODEL = process.env.LEARNOVA_AI_MODEL || 'qwen2.5:0.5b-instruct';

function compact(analysis: AnalysisResult) {
  const active = analysis.tasks.filter(t => t.task.status !== 'completed');
  return {
    summary: (analysis as any).summary,
    feasibility: analysis.schedule.feasibility,
    scheduleSummary: analysis.schedule.summary,
    topTasks: active.slice(0, 6).map(t => ({
      title: t.task.title,
      course: t.task.courseName,
      dueAt: t.task.dueAt,
      remainingHours: t.task.remainingHours,
      progress: t.task.progress,
      risk: t.risk.label,
      riskReasons: (t.risk.reasons || []).slice(0, 2),
      why: t.explanation?.headline ?? t.priority.summary,
      nextStep: t.explanation?.nextStep ?? '',
      onTimeChance: (t.explanation as any)?.confidence?.percent ?? null,
      confidenceNote: (t.explanation as any)?.confidence?.text ?? '',
    })),
    bottlenecks: (analysis.bottlenecks || []).slice(0, 3).map((b: any) => ({ start: b.startAt, end: b.endAt, deficitHours: b.deficitHours, tasks: (b.taskTitles || []).slice(0, 3) })),
    whatWouldChange: ((analysis.counterfactuals as any)?.flips || []).slice(0, 3).map((c: any) => c.statement || String(c)),
    planSteps: ((analysis as any).overview?.steps || []).slice(0, 4).map((s: any) => s.title + ': ' + (s.text || '')),
  };
}

function fallbackCoach(analysis: AnalysisResult, question: string) {
  const ctx = compact(analysis);
  const top = ctx.topTasks[0];
  const overdue = ctx.topTasks.filter((t: any) => t.risk === 'Overdue');
  const tight = ctx.topTasks.filter((t: any) => ["Won't fit", 'At risk', 'Tight'].includes(t.risk));
  const lines: string[] = [];
  lines.push('Local coach (using your real plan data).');
  if (top) {
    lines.push('Do now: ' + top.title + (top.course ? ' (' + top.course + ')' : '') + '.');
    lines.push('Why: ' + top.why);
    lines.push('Next 25 minutes: ' + (top.nextStep || 'Work on this for 25 minutes, then update your progress.'));
    if (top.onTimeChance != null) lines.push('On-time chance (from the plan): ' + top.onTimeChance + '%. ' + (top.confidenceNote || ''));
  } else {
    lines.push('No active tasks right now. Add a task or check back after new assignments.');
  }
  if (overdue.length) lines.push('Overdue: ' + overdue.map((t: any) => t.title).join(', ') + '. Turn these in or update progress first.');
  else if (tight.length) lines.push('Watch out: ' + tight.slice(0, 3).map((t: any) => t.title + ' (' + t.risk + ')').join(', ') + '.');
  if (ctx.bottlenecks[0]) {
    const b: any = ctx.bottlenecks[0];
    lines.push('Busy period: ' + (b.deficitHours ? ('about ' + b.deficitHours + 'h short') : 'crowded time') + (b.tasks && b.tasks.length ? ' (' + b.tasks.join(', ') + ')' : '') + '.');
  }
  if (ctx.whatWouldChange[0]) lines.push('What would help most: ' + ctx.whatWouldChange[0]);
  if (question.trim()) lines.push('Your question: "' + question.trim() + '" - use the next free slot for the top task, then refresh your plan after you work.');
  return { answer: lines.join('\n\n'), model: 'rule-based-fallback', source: 'local-rules' as const, contextUsed: { tasks: ctx.topTasks.length, bottlenecks: ctx.bottlenecks.length } };
}

export async function coachReply(analysis: AnalysisResult, question: string) {
  const ctx = compact(analysis);
  const prompt = [
    'You are Learnova Coach, a friendly study helper for a student.',
    'Use ONLY the plan data below. Be specific and name real tasks. No formulas. No generic motivation.',
    'Return plain text with these sections:',
    'Do now: ...',
    'Why: ...',
    'Next 25 minutes: ...',
    'Watch out: ...',
    'Student question: ' + (question || 'What should I do now?'),
    'Plan data JSON: ' + JSON.stringify(ctx),
  ].join('\n');
  try {
    const r = await fetch(OLLAMA_URL + '/api/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, prompt, stream: false, options: { temperature: 0.2, num_predict: 220 } }),
    });
    if (!r.ok) throw new Error('Ollama ' + r.status);
    const data: any = await r.json();
    const answer = String(data.response || '').trim();
    if (!answer) throw new Error('Empty model response');
    return { answer, model: MODEL, source: 'ollama' as const, contextUsed: { tasks: ctx.topTasks.length, bottlenecks: ctx.bottlenecks.length } };
  } catch {
    return fallbackCoach(analysis, question);
  }
}

export async function feedbackSuggestion(input: { studentName: string; taskTitle: string; submissionText: string; progress: number; remainingHours: number; riskLabel?: string; reason?: string }) {
  const prompt = [
    'You are a kind teacher writing a short feedback note for a student.',
    'Be specific, supportive, and practical. 2-4 sentences. No formulas.',
    'Student: ' + input.studentName,
    'Task: ' + input.taskTitle,
    'Progress: ' + input.progress + '%',
    'Remaining hours: ' + input.remainingHours,
    'Risk: ' + (input.riskLabel || 'unknown'),
    'Plan reason: ' + (input.reason || ''),
    'Submission text: ' + (input.submissionText || '(no text, maybe link only)'),
    'Write the feedback note only.',
  ].join('\n');
  try {
    const r = await fetch(OLLAMA_URL + '/api/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, prompt, stream: false, options: { temperature: 0.3, num_predict: 120 } }),
    });
    if (!r.ok) throw new Error('Ollama ' + r.status);
    const data: any = await r.json();
    const answer = String(data.response || '').trim();
    if (!answer) throw new Error('Empty');
    return { note: answer, model: MODEL, source: 'ollama' as const };
  } catch {
    const riskNote = (input.riskLabel === "Won't fit" || input.riskLabel === 'Overdue')
      ? 'Focus on the most important missing part first and submit a small update soon.'
      : 'Keep going with the next small step and update your progress after this session.';
    const note = 'Good effort on ' + input.taskTitle + ', ' + input.studentName.split(' ')[0] + '. You are at ' + Math.round(input.progress) + '% with about ' + input.remainingHours + 'h left. ' + (input.reason ? 'Plan note: ' + input.reason + ' ' : '') + riskNote;
    return { note, model: 'rule-based-fallback', source: 'local-rules' as const };
  }
}
