import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { submitForm, track, type FormKind } from '../../../lib/forms';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback: (t: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'flexible' | 'compact';
          appearance?: 'always' | 'execute' | 'interaction-only';
        },
      ) => string;
      reset: (id?: string) => void;
    };
  }
}

interface Props {
  kind: FormKind;
  endpoint?: string;
  turnstileSiteKey?: string;
  submitLabel: string;
  source?: string;
  tone?: 'light' | 'dark';
  className?: string;
  /** Shown under the thank-you message, e.g. a suggested next step. */
  next?: ReactNode;
  children: ReactNode;
}

/**
 * Shared wrapper for every public form: honeypot, optional Turnstile,
 * honest disabled state when no backend is configured, and an
 * aria-live status line.
 */
export default function FormShell({
  kind,
  endpoint,
  turnstileSiteKey,
  submitLabel,
  source,
  tone = 'light',
  className,
  next,
  children,
}: Props) {
  const [state, setState] = useState<'idle' | 'waiting' | 'sending' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState('');
  const tsRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const doneRef = useRef<HTMLDivElement>(null);
  const statusId = useId();
  const live = Boolean(endpoint);

  useEffect(() => {
    if (!live || !turnstileSiteKey || !tsRef.current) return;
    const mount = () => {
      if (window.turnstile && tsRef.current && !tsRef.current.dataset.mounted) {
        tsRef.current.dataset.mounted = '1';
        widgetId.current = window.turnstile.render(tsRef.current, {
          sitekey: turnstileSiteKey,
          callback: (t: string) => {
            setToken(t);
            setState((s) => (s === 'waiting' ? 'idle' : s));
          },
          // Match the form, and only show the widget when a visitor actually has to click it.
          theme: tone === 'dark' ? 'dark' : 'light',
          size: 'flexible',
          appearance: 'interaction-only',
          'expired-callback': () => setToken(''),
          'error-callback': () => setToken(''),
        });
      }
    };
    if (window.turnstile) return mount();
    const id = 'cf-turnstile-script';
    if (!document.getElementById(id)) {
      const s = document.createElement('script');
      s.id = id;
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      document.head.appendChild(s);
    }
    const t = setInterval(() => window.turnstile && (mount(), clearInterval(t)), 200);
    return () => clearInterval(t);
  }, [live, turnstileSiteKey, tone]);

  // The form (and the button that had focus) is replaced by the thank-you message, so move
  // focus there. Keyboard and screen reader users land on the confirmation, not the page top.
  useEffect(() => {
    if (state === 'done') doneRef.current?.focus();
  }, [state]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;
    if (turnstileSiteKey && !token) {
      setState('waiting');
      setMessage('One moment: we’re checking that you’re human. Please try again in a second.');
      return;
    }
    // Checkbox groups (like "I am a...") send every ticked value, not just the last one.
    const fd = new FormData(form);
    const data: Record<string, unknown> = {};
    for (const key of new Set(fd.keys())) {
      const all = fd.getAll(key).map(String);
      data[key] = all.length > 1 || key === 'roles' ? all : all[0];
    }
    data.source = source ?? kind;
    if (token) data.turnstileToken = token;
    setState('sending');
    const res = await submitForm(endpoint, kind, data);
    setMessage(res.message);
    setState(res.ok ? 'done' : 'error');
    if (res.ok) {
      track('form_submit', { kind, source: source ?? kind });
      form.reset();
    } else if (window.turnstile && widgetId.current) {
      // A Turnstile token works once, so get a fresh one before the next try.
      window.turnstile.reset(widgetId.current);
      setToken('');
    }
  }

  if (state === 'done') {
    return (
      <div ref={doneRef} tabIndex={-1} className={`form-done form-done--${tone}`} role="status">
        <strong>Thank you.</strong> {message}
        {next}
      </div>
    );
  }

  return (
    <form className={`osai-form osai-form--${tone} ${className ?? ''}`} onSubmit={onSubmit} noValidate={false} aria-describedby={statusId}>
      <fieldset disabled={!live || state === 'sending'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {children}
        {/* Honeypot: real people never see or fill this. */}
        <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
          <label>
            Leave this empty
            <input type="text" name="website_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {live && turnstileSiteKey && <div ref={tsRef} className="osai-form__turnstile" />}
        <div className="osai-form__actions">
          <button className={`btn ${tone === 'dark' ? 'btn--light' : ''}`} type="submit">
            {state === 'sending' ? 'Sending…' : submitLabel}
          </button>
        </div>
      </fieldset>
      <p id={statusId} className={`osai-form__status ${state === 'error' ? 'is-error' : ''}`} aria-live="polite">
        {!live ? 'Online forms are being connected and are not accepting submissions yet.' : state === 'error' || state === 'waiting' ? message : ''}
      </p>
    </form>
  );
}
