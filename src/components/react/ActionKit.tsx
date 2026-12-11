import { useState } from 'react';
import Icon from './Icon';
import { track } from '../../lib/forms';

export function CopyBox({ label, text, id }: { label: string; text: string; id: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      track('copy_script', { id });
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard blocked: text stays selectable */
    }
  }
  return (
    <div className="copybox">
      <div className="copybox__bar">
        <span className="copybox__label">{label}</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={copy} aria-live="polite">
          <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="copybox__text">{text}</pre>
    </div>
  );
}

export function EmailDraft({ subject, body, id }: { subject: string; body: string; id: string }) {
  const href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="copybox">
      <div className="copybox__bar">
        <span className="copybox__label">Subject: {subject}</span>
      </div>
      <pre className="copybox__text">{body}</pre>
      <div className="copybox__foot">
        <CopyInline text={`${subject}\n\n${body}`} id={id} />
        <a className="btn btn--ghost btn--sm" href={href} onClick={() => track('email_draft_open', { id })}>
          <Icon name="mail" size={15} /> Open in my email app
        </a>
      </div>
      <p className="copybox__hint">
        Most offices prefer their official web contact form. Paste this text into the form linked on each lawmaker’s card.
      </p>
    </div>
  );
}

function CopyInline({ text, id }: { text: string; id: string }) {
  const [c, setC] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setC(true);
          track('copy_email', { id });
          setTimeout(() => setC(false), 2200);
        } catch {
          /* ignore */
        }
      }}
    >
      <Icon name={c ? 'check' : 'copy'} size={15} /> {c ? 'Copied' : 'Copy email text'}
    </button>
  );
}

export function ShareBar({ url, text, id }: { url: string; text: string; id: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  return (
    <div className="sharebar">
      {canShare && (
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => {
            track('share', { id, via: 'native' });
            navigator.share({ title: text, text, url }).catch(() => {});
          }}
        >
          <Icon name="share" size={15} /> Share
        </button>
      )}
      <a className="btn btn--ghost btn--sm" href={`https://x.com/intent/post?text=${t}&url=${u}`} target="_blank" rel="noopener" onClick={() => track('share', { id, via: 'x' })}>
        X
      </a>
      <a className="btn btn--ghost btn--sm" href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener" onClick={() => track('share', { id, via: 'facebook' })}>
        Facebook
      </a>
      <a className="btn btn--ghost btn--sm" href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener" onClick={() => track('share', { id, via: 'linkedin' })}>
        LinkedIn
      </a>
      <a className="btn btn--ghost btn--sm" href={`mailto:?subject=${t}&body=${t}%0A%0A${u}`} onClick={() => track('share', { id, via: 'email' })}>
        Email
      </a>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* ignore */
          }
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Link copied' : 'Copy link'}
      </button>
    </div>
  );
}
