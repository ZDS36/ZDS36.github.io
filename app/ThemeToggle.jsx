import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import './ThemeToggle.css';

const TRACK = 64;
const THUMB = 28;
const PAD = 4;
const SHUT_X = PAD;
const OPEN_X = TRACK - THUMB - PAD;
const MID_X = (SHUT_X + OPEN_X) / 2;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function stepSpring(state, target, stiffness, damping, mass, dt) {
  let remaining = dt;
  while (remaining > 0) {
    const step = Math.min(remaining, 0.004);
    const force = -stiffness * (state.value - target) - damping * state.velocity;
    const accel = force / mass;
    state.velocity += accel * step;
    state.value += state.velocity * step;
    remaining -= step;
  }
}

/** Physics-driven liquid droplet theme switch paired with the full-page circular reveal. */
export default function ThemeToggle({ stretch = 42, speed = 50 }) {
  const root = document.documentElement;
  const [dark, setDark] = useState(() => root.dataset.theme !== 'light');
  const darkRef = useRef(dark);
  const railRef = useRef(null);
  const thumbRef = useRef(null);
  const transitionRef = useRef(null);
  const gripRef = useRef(null);
  const suppressClickRef = useRef(false);
  const clearSuppressRafRef = useRef(0);

  const physicsRef = useRef({
    x: { value: dark ? OPEN_X : SHUT_X, velocity: 0 },
    vel: { value: 0, velocity: 0 },
    swell: { value: 1, velocity: 0 },
    prevDragX: dark ? OPEN_X : SHUT_X,
    held: false,
    hot: false,
    raf: 0,
    lastTime: 0,
    reduced: false,
  });

  const stretchFactor = clamp(stretch, 0, 100) / 100;
  const settleStiffness = 170 - (50 - clamp(speed, 0, 100)) * 1.1;

  const paintThumb = useCallback((x, vel, swell) => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const lengthen = 1 + Math.min(0.45, Math.abs(vel) / 340) * stretchFactor;
    const wide = lengthen * swell;
    const tall = swell / lengthen;
    thumb.style.transform = `translate3d(${x.toFixed(3)}px, 0, 0) scale(${wide.toFixed(4)}, ${tall.toFixed(4)})`;
  }, [stretchFactor]);

  const wake = useCallback(() => {
    const state = physicsRef.current;
    const targetX = darkRef.current ? OPEN_X : SHUT_X;
    if (state.reduced) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      state.lastTime = 0;
      state.x.value = targetX;
      state.x.velocity = 0;
      state.vel.value = 0;
      state.vel.velocity = 0;
      state.swell.value = 1;
      state.swell.velocity = 0;
      state.prevDragX = targetX;
      paintThumb(targetX, 0, 1);
      return;
    }
    if (state.raf) return;

    const tick = now => {
      state.raf = 0;
      if (state.reduced) {
        wake();
        return;
      }
      const dt = state.lastTime ? clamp((now - state.lastTime) / 1000, 0.001, 0.05) : 1 / 60;
      state.lastTime = now;

      const currentTargetX = darkRef.current ? OPEN_X : SHUT_X;
      const targetSwell = state.hot ? 1.045 : 1;

      if (state.held) {
        const instVel = dt > 0 ? clamp((state.x.value - state.prevDragX) / dt, -900, 900) : 0;
        state.prevDragX = state.x.value;
        stepSpring(state.vel, instVel, 380, 34, 0.6, dt);
        state.x.velocity = clamp(state.vel.value, -450, 450);
      } else {
        stepSpring(state.x, currentTargetX, settleStiffness, 21.5, 0.9, dt);
        stepSpring(state.vel, state.x.velocity, 380, 34, 0.6, dt);
        state.prevDragX = state.x.value;
      }
      stepSpring(state.swell, targetSwell, 380, 34, 0.6, dt);

      paintThumb(state.x.value, state.vel.value, state.swell.value);

      const settled = !state.held
        && Math.abs(state.x.value - currentTargetX) < 0.001
        && Math.abs(state.x.velocity) < 0.01
        && Math.abs(state.vel.value) < 0.01
        && Math.abs(state.vel.velocity) < 0.01
        && Math.abs(state.swell.value - targetSwell) < 0.0005
        && Math.abs(state.swell.velocity) < 0.005;

      if (settled) {
        state.x.value = currentTargetX;
        state.x.velocity = 0;
        state.vel.value = 0;
        state.vel.velocity = 0;
        state.swell.value = targetSwell;
        state.swell.velocity = 0;
        state.lastTime = 0;
        paintThumb(currentTargetX, 0, targetSwell);
        return;
      }

      state.raf = requestAnimationFrame(tick);
    };

    state.raf = requestAnimationFrame(tick);
  }, [paintThumb, settleStiffness]);

  useLayoutEffect(() => {
    const state = physicsRef.current;
    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    state.reduced = motionQuery?.matches ?? false;
    const initialX = darkRef.current ? OPEN_X : SHUT_X;
    state.x.value = initialX;
    state.prevDragX = initialX;
    paintThumb(initialX, 0, 1);

    const onMotionChange = () => {
      state.reduced = motionQuery?.matches ?? false;
      wake();
    };
    motionQuery?.addEventListener('change', onMotionChange);
    return () => {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
      cancelAnimationFrame(clearSuppressRafRef.current);
      motionQuery?.removeEventListener('change', onMotionChange);
      transitionRef.current?.skipTransition();
      transitionRef.current = null;
      root.classList.remove('theme-reveal');
    };
  }, [paintThumb, root, wake]);

  const commitTheme = nextDark => {
    if (nextDark === darkRef.current) return;
    const theme = nextDark ? 'dark' : 'light';
    transitionRef.current?.skipTransition();
    transitionRef.current = null;
    darkRef.current = nextDark;
    flushSync(() => setDark(nextDark));
    wake();

    const apply = () => {
      root.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--ink').trim();
      try { localStorage.setItem('between-states-theme', theme); } catch { /* Storage may be blocked. */ }
    };

    if (root.dataset.theme === theme || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.remove('theme-reveal');
      apply();
      return;
    }

    const rect = railRef.current.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(originX, root.clientWidth - originX), Math.max(originY, root.clientHeight - originY));
    root.style.setProperty('--theme-origin', `${originX}px ${originY}px`);
    root.style.setProperty('--theme-radius', `${Math.ceil(radius)}px`);
    root.classList.add('theme-reveal');

    const animation = document.startViewTransition(() => {
      if (transitionRef.current === animation) apply();
    });
    transitionRef.current = animation;
    animation.ready.catch(() => {});
    const finish = () => {
      if (transitionRef.current !== animation) return;
      root.classList.remove('theme-reveal');
      transitionRef.current = null;
    };
    animation.finished.then(finish, finish);
  };

  const localX = clientX => {
    const el = railRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const scale = rect.width / (el.offsetWidth || rect.width) || 1;
    return (clientX - rect.left) / scale;
  };

  const onPointerDown = event => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    gripRef.current = { id: event.pointerId, grab: null, moved: false };
    physicsRef.current.held = true;
    physicsRef.current.prevDragX = physicsRef.current.x.value;
    try { railRef.current?.setPointerCapture(event.pointerId); } catch { /* Pointer may not be live. */ }
    wake();
  };

  const onPointerMove = event => {
    const grip = gripRef.current;
    if (!grip || grip.id !== event.pointerId) return;
    const at = localX(event.clientX);
    if (grip.grab === null) grip.grab = at - physicsRef.current.x.value;
    const next = clamp(at - grip.grab, SHUT_X, OPEN_X);
    if (Math.abs(next - physicsRef.current.x.value) > 0.6) grip.moved = true;
    physicsRef.current.x.value = next;
    if (physicsRef.current.reduced) paintThumb(next, 0, 1);
    const past = next > MID_X;
    if (past !== darkRef.current) commitTheme(past);
  };

  const releaseGrip = event => {
    const grip = gripRef.current;
    if (!grip || grip.id !== event.pointerId) return;
    gripRef.current = null;
    try { railRef.current?.releasePointerCapture?.(event.pointerId); } catch { /* Never captured. */ }
    physicsRef.current.held = false;
    if (grip.moved) {
      suppressClickRef.current = true;
      cancelAnimationFrame(clearSuppressRafRef.current);
      clearSuppressRafRef.current = requestAnimationFrame(() => {
        suppressClickRef.current = false;
      });
    }
    wake();
  };

  const onClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    commitTheme(!darkRef.current);
  };

  const onPointerEnter = event => {
    if (event.pointerType !== 'mouse') return;
    physicsRef.current.hot = true;
    wake();
  };

  const onPointerLeave = event => {
    if (event.pointerType !== 'mouse') return;
    physicsRef.current.hot = false;
    wake();
  };

  return (
    <button
      ref={railRef}
      className="theme-toggle"
      type="button"
      role="switch"
      data-on={dark}
      aria-label="夜晚模式"
      aria-checked={dark}
      style={{ '--liq-thumb': `${THUMB}px` }}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={releaseGrip}
      onPointerCancel={releaseGrip}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <span className="theme-toggle__track" aria-hidden="true" />
      <span className="theme-toggle__blobs" aria-hidden="true">
        <span ref={thumbRef} className="theme-toggle__thumb" />
      </span>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.6 15.3A8.6 8.6 0 0 1 8.7 3.4a8.7 8.7 0 1 0 11.9 11.9Z" />
      </svg>
    </button>
  );
}
