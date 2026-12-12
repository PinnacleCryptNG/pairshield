import { Component, lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import type { ErrorInfo, FC, ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { IconClose, IconSpark } from './Icons';
import { aomiEnv, aomiPrompts, preloadAomiChat, sendAomiPrompt } from '../lib/aomi';
import type { AomiTicket } from '../lib/aomi';

const AomiChat = lazy(() => import('./AomiChat'));

class AomiBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ask-aomi]', error, info.componentStack);
  }
  render() {
    if (this.state.failed) {
      return (
        <p className="aomi-fallback" role="alert">
          Aomi could not open. Close this panel and try again.
        </p>
      );
    }
    return this.props.children;
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
  ticket?: AomiTicket;
}

export const AskAomiDrawer: FC<Props> = ({ open, onClose, ticket }) => {
  const panelRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  const reduce = useReducedMotion();
  const titleId = useId();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [showPrompts, setShowPrompts] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [seenOpen, setSeenOpen] = useState(open);
  if (open !== seenOpen) {
    setSeenOpen(open);
    if (open) {
      setBusyId(null);
      setStarted(false);
      setShowPrompts(true);
      setNote(null);
    }
  }
  const prompts = aomiPrompts(ticket);
  const config = aomiEnv();

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    const id = window.setTimeout(() => preloadAomiChat(), 1200);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = panelRef.current;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () =>
      root
        ? [...root.querySelectorAll<HTMLElement>('button, a, [href], textarea, [contenteditable="true"], [tabindex]:not([tabindex="-1"])')].filter(
            (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
          )
        : [];
    const focusTimer = window.setTimeout(() => focusable()[0]?.focus(), 30);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !root) return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = root.contains(document.activeElement);
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus();
    };
  }, [open, onClose]);

  const ask = async (id: string, text: string) => {
    if (busyId) return;
    const stage = stageRef.current;
    if (!stage) return;
    setBusyId(id);
    setNote(null);
    let sent = false;
    for (let attempt = 0; attempt < 24 && !sent && openRef.current; attempt += 1) {
      sent = await sendAomiPrompt(stage, text);
      if (!sent) await new Promise((resolve) => window.setTimeout(resolve, 150));
    }
    if (!openRef.current) return;
    setBusyId(null);
    if (sent) {
      setStarted(true);
      setShowPrompts(false);
      return;
    }
    setNote('Aomi is still opening. Try that prompt again.');
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="drawer-root ask-aomi-root">
          <motion.button
            type="button"
            aria-label="Close Ask Aomi"
            onClick={onClose}
            className="drawer-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          />
          <motion.aside
            ref={panelRef}
            className="drawer ask-aomi"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduce ? { opacity: 0 } : { x: '100%' }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 38 }}
          >
            <div className="drawer-head ask-aomi-head">
              <div className="ask-aomi-title">
                <h2 id={titleId}>Ask Aomi</h2>
                <p className="fine">Solana devnet guest chat. A wallet is only needed to sign.</p>
              </div>
              <button type="button" className="icon-btn icon-only" onClick={onClose} aria-label="Close Ask Aomi">
                <IconClose size={18} />
              </button>
            </div>

            {showPrompts ? (
              <div className="ask-aomi-prompts" role="group" aria-label="Starter prompts">
                {prompts.map((prompt) => (
                  <button
                    key={prompt.id}
                    type="button"
                    data-prompt-id={prompt.id}
                    disabled={busyId !== null}
                    aria-label={prompt.text}
                    onClick={() => void ask(prompt.id, prompt.text)}
                  >
                    {busyId === prompt.id ? 'Sending…' : prompt.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="ask-aomi-prompts ask-aomi-prompts-quiet">
                <button type="button" onClick={() => setShowPrompts(true)}>
                  <IconSpark size={15} />
                  Starter prompts
                </button>
              </div>
            )}

            {note && (
              <p className="ask-aomi-note" role="status">
                {note}
              </p>
            )}

            <div className="ask-aomi-stage" ref={stageRef}>
              <AomiBoundary>
                <Suspense fallback={<p className="aomi-fallback">Opening Aomi…</p>}>
                  <AomiChat
                    baseUrl={config.baseUrl}
                    agent={config.agent}
                    apiKey={config.apiKey}
                    rpcUrl={config.rpcUrl}
                  />
                </Suspense>
              </AomiBoundary>
            </div>
            <span className="sr-only" aria-live="polite">
              {started ? 'Message sent to Aomi.' : ''}
            </span>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
