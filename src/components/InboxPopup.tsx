"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** "Check your inbox" pop-up, shown once per browser right after a successful signup (validated by Jeremy, 2026-12-14). */
const SEEN = "hm_inbox_popup_seen";

export function shouldShowInboxPopup(): boolean {
  try {
    if (localStorage.getItem(SEEN)) return false;
    localStorage.setItem(SEEN, "1");
  } catch {}
  return true;
}

export default function InboxPopup({ onClose }: { onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ok.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  // on <body>: a moving parent (scroll effects) would otherwise hold the fixed overlay inside it
  return createPortal(
    <div className="inbox-pop" role="dialog" aria-modal="true" aria-labelledby="inbox-pop-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="inbox-pop__card">
        <img className="inbox-pop__icon" src="/brand/hybridman-icon-512.png" alt="" width={56} height={56} />
        <h2 id="inbox-pop-title" className="inbox-pop__title">
          Check your <span className="inbox-pop__grad">inbox</span>
        </h2>
        <p>We just sent you an email.</p>
        <p>Open it to start getting the newsletter.</p>
        <p className="inbox-pop__hint">Not there? Check Promotions or Spam.</p>
        <div className="inbox-pop__actions">
          <a className="inbox-pop__btn inbox-pop__btn--lime" href="https://mail.google.com/mail/u/0/#inbox" target="_blank" rel="noopener noreferrer" onClick={onClose}>
            Open Gmail
          </a>
          <button ref={ok} type="button" className="inbox-pop__btn inbox-pop__btn--dark" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
