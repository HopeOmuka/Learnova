import type { AnalysisResult } from '../shared/engine/types.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const MODEL = process.env.LEARNOVA_AI_MODEL || 'qwen2.5:0.5b-instruct';

function fallbackCoach(analysis: AnalysisResult, question: string) {
  const top = analysis.tasks.filter(t => t.task.status !== 'completed')[0];
  const overdue = analysis.tasks.filter(t => t.risk.level === 'overdue');
  const tight = analysis.tasks.filter(t => ['critical', 'high'].includes(t.risk.level));
  const lines: string[] = [];
  lines.push('Local coach (rule-based fallback, no AI model running).');
  if (top) lines.push('Start with: ' + top.task.title + '. ' + (top.explanation?.headline ?? top.priority.summary));
  if (overdue.length) lines.push('Overdue: ' + overdue.slice(0, 3).map(t => t.task.title).join(', ') + '. Turn them in or update progress first.');
  else if (tight.length) lines.push('Needs attention: ' + tight.slice(0, 3).map(t => t.task.title).join(', ') + '.');
  lines.push('Plan status: ' + analysis.schedule.summary);
  if (analysis.uncertainty?.plan?.advice) lines.push(String(analysis.uncertainty.plan.advice));
  if (question.trim()) lines.push('Your question: "' + question.trim() + '". Answer: focus on the top task, use your next free study slot, and update progress after you work so the plan recalculates.');
  return { answer: lines.join('\n\n'), model: 'rule-based-fallback', source: 'local-rules' as const };
}

export async function coachReply(analysis: AnalysisResult, question: string) {
  const top = analysis.tasks.filter(t => t.task.status !== 'completed').slice(0, 5).map(t => ({
    title: t.task.title,
    due: t.task.dueAt,
    remainingHours: t.task.remainingHours,
    risk: t.risk.label,
    reason: t.explanation?.headline ?? t.priority.summary,
    nextStep: t.explanation?.nextStep ?? '',
  }));
  const prompt = 'You are Learnova Coach, a friendly school study helper. Be short, clear, and practical. Do not mention formulas.\n'
    + 'Student question: ' + (question || 'What should I do now?') + '\n'
    + 'Plan status: ' + analysis.schedule.summary + '\n'
    + 'Top tasks JSON: ' + JSON.stringify(top) + '\n'
    + 'Give: 1) what to do now 2) why 3) one small next step.';
  try {
    const r = await fetch(OLLAMA_URL + '/api/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, prompt, stream: false, options: { temperature: 0.2, num_predict: 180 } }),
    });
    if (!r.ok) throw new Error('Ollama ' + r.status);
    const data: any = await r.json();
    const answer = String(data.response || '').trim();
    if (!answer) throw new Error('Empty model response');
    return { answer, model: MODEL, source: 'ollama' as const };
  } catch {
    return fallbackCoach(analysis, question);
  }
}
