import { useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface ShortcutGroup {
  title: string;
  items: Array<{ keys: string[]; description: string }>;
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'Global',
    items: [
      { keys: ['Ctrl', 'K'], description: 'Open quick search (Cmd + K on Mac)' },
      { keys: ['?'], description: 'Open this keyboard shortcuts panel' },
      { keys: ['Esc'], description: 'Close search, dialogs or this panel' },
    ],
  },
  {
    title: 'Inside quick search',
    items: [
      { keys: ['↑', '↓'], description: 'Move between results' },
      { keys: ['Enter'], description: 'Open the highlighted result' },
      { keys: ['Esc'], description: 'Close quick search' },
    ],
  },
  {
    title: 'Forms and lists',
    items: [
      { keys: ['Tab'], description: 'Move between fields and buttons' },
      { keys: ['Shift', 'Tab'], description: 'Move backwards between controls' },
      { keys: ['Enter'], description: 'Submit a form or activate a focused button' },
      { keys: ['Space'], description: 'Toggle a focused checkbox or button' },
    ],
  },
];

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * Keyboard shortcuts overlay. Opens with "?" anywhere outside text fields,
 * or via the learnova:open-shortcuts window event (used by the command palette).
 */
export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>(open);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key === '?' && !isTypingTarget(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('learnova:open-shortcuts', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('learnova:open-shortcuts', onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => closeRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="palette-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="palette-dialog shortcuts-dialog" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" ref={dialogRef}>
        <div className="palette-search">
          <i className="bi bi-keyboard" />
          <strong style={{ fontSize: '1.02rem' }}>Keyboard shortcuts</strong>
          <button ref={closeRef} type="button" className="ghost-btn small" onClick={() => setOpen(false)} aria-label="Close shortcuts">
            <i className="bi bi-x-lg" /> Close
          </button>
        </div>
        <div className="palette-results shortcuts-body">
          {GROUPS.map((group) => (
            <section key={group.title} className="shortcuts-group">
              <div className="palette-group-label">{group.title}</div>
              {group.items.map((item) => (
                <div className="shortcut-row" key={item.description}>
                  <span className="shortcut-keys">
                    {item.keys.map((k) => <kbd key={k}>{k}</kbd>)}
                  </span>
                  <span className="muted small">{item.description}</span>
                </div>
              ))}
            </section>
          ))}
          <p className="muted small" style={{ padding: '.5rem .6rem .2rem' }}>
            <i className="bi bi-info-circle" /> Learnova also works fully with mouse and touch; these shortcuts are optional speed helpers.
          </p>
        </div>
      </div>
    </div>
  );
}
