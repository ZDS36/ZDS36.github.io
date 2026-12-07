import React, { useEffect, useState } from 'react';
import './brand-arrival.css';

let hasPlayedDirectArrival = false;

/**
 * Lightweight, non-blocking direct-visit optical emblem arrival overlay.
 * Renders once when visiting a hash route directly without the root entrance.
 */
export default function BrandArrival() {
  const [visible, setVisible] = useState(() => {
    if (hasPlayedDirectArrival) return false;
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    if (document.getElementById('site-entrance')) return false;
    if (document.getElementById('root')?.hasAttribute('data-entrance')) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return false;
    hasPlayedDirectArrival = true;
    return true;
  });

  useEffect(() => {
    if (!visible) return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const dismiss = () => setVisible(false);
    const timer = window.setTimeout(dismiss, 780);
    const onKeyDown = (event) => {
      if (event.key === 'Tab' || event.key === 'Escape') dismiss();
    };
    window.addEventListener('hashchange', dismiss, { once: true });
    window.addEventListener('keydown', onKeyDown);
    reduced?.addEventListener?.('change', dismiss);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', dismiss);
      window.removeEventListener('keydown', onKeyDown);
      reduced?.removeEventListener?.('change', dismiss);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="brand-arrival" aria-hidden="true">
      <span className="brand-arrival__scan" />
      <div className="brand-arrival__emblem">
        <svg className="brand-arrival__ring" viewBox="0 0 120 120" fill="none">
          <circle cx="60" cy="60" r="54" stroke="currentColor" strokeOpacity=".28" strokeDasharray="2 7" />
          <circle cx="60" cy="60" r="40" stroke="currentColor" strokeOpacity=".16" />
        </svg>
        <svg className="brand-arrival__star" viewBox="0 0 32 32" fill="none">
          <path d="M16 2v28M2 16h28M6.1 6.1l19.8 19.8M6.1 25.9L25.9 6.1" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        <span className="brand-arrival__caption">BETWEEN STATES</span>
      </div>
    </div>
  );
}
