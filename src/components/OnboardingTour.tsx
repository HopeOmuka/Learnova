import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TourStep {
  title: string;
  body: string;
  /** CSS selector of the element to spotlight. Omit for a centred card. */
  target?: string;
  hint?: string;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  steps: TourStep[];
  storageKey: string;
  /** Increment to replay the tour. */
  startSignal?: number;
  autoStartDelay?: number;
}

const CARD_WIDTH = 380;
const GAP = 16;

function measure(selector: string | undefined): Rect | null {
  if (!selector) return null;
  const element = document.querySelector(selector);
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return null;
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}

const CONFETTI_COLORS = ['#2563eb', '#0ea5a4', '#f59e0b', '#ef4444', '#8b5cf6', '#10b981'];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 26 }, (_, index) => ({
        dx: Math.round((Math.random() - 0.5) * 420),
        dy: Math.round(-80 - Math.random() * 220),
        rot: Math.round((Math.random() - 0.5) * 720),
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        delay: Math.round(Math.random() * 160),
        size: 6 + Math.round(Math.random() * 6),
      })),
    [],
  );
  return (
    <div className="tour-confetti" aria-hidden="true">
      {pieces.map((piece, index) => (
        <i
          key={index}
          style={{
            width: piece.size,
            height: piece.size * 0.55,
            background: piece.color,
            animationDelay: `${piece.delay}ms`,
            ['--dx' as string]: `${piece.dx}px`,
            ['--dy' as string]: `${piece.dy}px`,
            ['--rot' as string]: `${piece.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Dependency-free guided tour: a spotlight follows the target element while
 * an explanatory card steps through the interface. Keyboard accessible
 * (arrows, Escape), remembers that it was seen, and can be replayed.
 */
export function OnboardingTour({ steps, storageKey, startSignal = 0, autoStartDelay = 900 }: OnboardingTourProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [finished, setFinished] = useState(false);

  const close = useCallback(() => {
    setOpen(false);
    setFinished(false);
    try {
      localStorage.setItem(storageKey, 'seen');
    } catch {
      // Storage may be unavailable (private mode); the tour simply shows again.
    }
  }, [storageKey]);

  const start = useCallback(() => {
    setIndex(0);
    setFinished(false);
    setOpen(true);
  }, []);

  // Auto-start once per browser. The effect is written so that a re-run
  // (React StrictMode or a remount) simply re-arms the timer instead of
  // cancelling it permanently.
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(storageKey) === 'seen';
    } catch {
      seen = false;
    }
    if (seen) return;
    const timer = window.setTimeout(() => setOpen(true), autoStartDelay);
    return () => window.clearTimeout(timer);
  }, [storageKey, autoStartDelay]);

  useEffect(() => {
    if (startSignal > 0) start();
  }, [startSignal, start]);

  const step = steps[index];

  const remeasure = useCallback(() => {
    setRect(measure(step?.target));
  }, [step]);

  useEffect(() => {
    if (!open) return;
    const target = step?.target ? document.querySelector(step.target) : null;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    remeasure();
    const timer = window.setTimeout(remeasure, 420);
    window.addEventListener('resize', remeasure);
    window.addEventListener('scroll', remeasure, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', remeasure);
      window.removeEventListener('scroll', remeasure, true);
    };
  }, [open, step, remeasure]);

  const next = useCallback(() => {
    setIndex((current) => {
      if (current >= steps.length - 1) {
        setFinished(true);
        return current;
      }
      return current + 1;
    });
  }, [steps.length]);

  const previous = useCallback(() => setIndex((current) => Math.max(0, current - 1)), []);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight' || event.key === 'Enter') next();
      else if (event.key === 'ArrowLeft') previous();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, close, next, previous]);

  if (!open || !step) return null;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const cardHeightEstimate = 250;
  let cardTop = Math.max(16, (viewportHeight - cardHeightEstimate) / 2);
  let cardLeft = Math.max(16, (viewportWidth - CARD_WIDTH) / 2);
  if (rect) {
    const below = rect.top + rect.height + GAP;
    const above = rect.top - cardHeightEstimate - GAP;
    cardTop = below + cardHeightEstimate < viewportHeight - 16 ? below : Math.max(16, above);
    cardLeft = Math.min(Math.max(16, rect.left + rect.width / 2 - CARD_WIDTH / 2), viewportWidth - CARD_WIDTH - 16);
  }

  return createPortal(
    <div className="tour-root" role="dialog" aria-modal="true" aria-label={`Tour step ${index + 1} of ${steps.length}`}>
      <div className="tour-backdrop" onClick={close} />
      {rect && (
        <div
          className="tour-spotlight"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      )}
      <div
        className={`tour-card ${finished ? 'tour-card-finished' : ''}`}
        style={{ top: cardTop, left: cardLeft, width: CARD_WIDTH }}
      >
        {finished ? (
          <div className="tour-finish">
            <Confetti />
            <div className="tour-finish-badge">✓</div>
            <h3>That's the tour</h3>
            <p>You now know where the plan, the explanation and the confidence numbers live. Replay it any time from the top bar.</p>
            <button className="primary-btn" onClick={close}>Start using Learnova</button>
          </div>
        ) : (
          <>
            <div className="tour-progress" aria-hidden="true">
              {steps.map((_, dot) => (
                <i key={dot} className={dot === index ? 'active' : dot < index ? 'done' : ''} />
              ))}
            </div>
            <div className="tour-step-label">Step {index + 1} of {steps.length}</div>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
            {step.hint && <div className="tour-hint">{step.hint}</div>}
            <div className="tour-actions">
              <button className="ghost-btn small" onClick={close}>Skip</button>
              <div className="tour-actions-right">
                {index > 0 && <button className="ghost-btn small" onClick={previous}>Back</button>}
                <button className="primary-btn small" onClick={next}>
                  {index === steps.length - 1 ? 'Finish' : 'Next'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export const STUDENT_TOUR: TourStep[] = [
  {
    title: 'Welcome to Learnova',
    body: 'This is your study workspace. In under a minute, this tour shows you where your plan lives, why it recommends what it does, and how confident it is.',
  },
  {
    title: 'Move between the four pages',
    body: 'Overview is your plan. Assignments is where you update progress and turn work in. Calendar shows the week as a timetable, and Availability is where you tell Learnova when you can study.',
    target: '.topnav',
    hint: 'Everything you change here re-plans automatically.',
  },
  {
    title: 'Your plan, ranked',
    body: 'Each row is a task with its place in the queue, a priority score out of 100, a plain risk label and an on-time chance. Click any row to see its full explanation on the right.',
    target: '[data-tour="task-list"]',
  },
  {
    title: 'Why this priority?',
    body: 'The explanation uses four plain checks — Deadline pressure, Amount of work, Unlocks other work and Crowded study time — plus a time check that compares the free hours before the deadline with the work still needed. Nothing is hidden in a formula.',
    target: '[data-tour="explain"]',
  },
  {
    title: 'What would change this plan?',
    body: 'Learnova re-ranks your tasks with one small change at a time — some progress on the top task, a deadline moved a little, a dependency removed — and reports the smallest change that would swap the order. You can challenge the advice instead of just accepting it.',
    target: '[data-tour="counterfactuals"]',
  },
  {
    title: 'How confident is the plan?',
    body: 'Because estimates are never exact, Learnova replays your week 48 times with some work running long and some study time disappearing. The percentage is how often the task still finished before its deadline in those what-if weeks.',
    target: '[data-tour="uncertainty"]',
  },
  {
    title: 'Where your week goes',
    body: 'This is the timetable the plan produces. Below it, crowded stretches show where the work due is more than the free study time you have.',
    target: '[data-tour="sessions"]',
  },
];

export const TEACHER_TOUR: TourStep[] = [
  {
    title: 'Welcome to the teacher workspace',
    body: 'Everything a teacher needs: class reports, assignment management, submissions and the evidence behind the project. This short tour points them out.',
  },
  {
    title: 'Class reports first',
    body: 'The overview shows workload signals and a completion matrix for the whole class, using neutral language: "needs review", not "failing". Colour describes the work, never the person.',
    target: '[data-tour="teacher-overview"]',
  },
  {
    title: 'Create classes and assignments',
    body: 'Manage is where you create a class, enrol students and publish assignments - including prerequisites, which the student plan respects.',
    target: '[data-tour="teacher-manage"]',
  },
  {
    title: 'Review submissions',
    body: 'Students submit text here; you read it, leave supportive feedback and record a grade.',
    target: '[data-tour="teacher-submissions"]',
  },
  {
    title: 'Check the evidence',
    body: 'The evaluation page shows the actual benchmark: Learnova against earliest-deadline-first, the closed-loop term simulation, calibration and the limitation list.',
    target: '[data-tour="teacher-evaluation"]',
  },
];
