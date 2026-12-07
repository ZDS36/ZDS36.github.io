const CARD_SELECTOR = '.featured-work, .work-card, .moment-card, .contact-panel > a';
const TILT_SELECTOR = '.featured-work, .work-card';
const MAGNET_SELECTOR = '.arrow-link, .contact-button, .app-download__button, .private-message__submit, .film-html-link';
const REVEAL_SELECTOR = [
  '.moment',
  '.film-story',
  '.film-stills figure',
  '.app-features article',
  '.app-guide li',
  '.about-facts > div'
].join(', ');

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function resetCardVars(card) {
  card.style.removeProperty('--mx');
  card.style.removeProperty('--my');
  card.style.removeProperty('--tilt-x');
  card.style.removeProperty('--tilt-y');
}

function resetTiltVars(card) {
  card.style.removeProperty('--tilt-x');
  card.style.removeProperty('--tilt-y');
}

function resetMagnetVars(control) {
  control.style.removeProperty('--mag-x');
  control.style.removeProperty('--mag-y');
}

function resetTimelineProximity(indexEl) {
  indexEl.querySelectorAll('button').forEach((button) => {
    button.style.removeProperty('--prox');
  });
}

/**
 * Keeps the nearest visible `.time-tree__month` highlighted on `.timeline-index`.
 */
export function syncActiveTimelineMonth(main) {
  if (!main) return;
  const indexEl = main.querySelector('.timeline-index');
  if (!indexEl) return;
  const months = main.querySelectorAll('.time-tree__month');
  if (!months.length) return;

  const mainRect = main.getBoundingClientRect();
  const anchor = mainRect.top + Math.min(180, mainRect.height * 0.28);
  let activeId = months[0].id;
  for (const month of months) {
    const rect = month.getBoundingClientRect();
    if (rect.top <= anchor) activeId = month.id;
    else break;
  }

  indexEl.querySelectorAll('button[data-month-id]').forEach((button) => {
    const active = button.dataset.monthId === activeId;
    if (button.dataset.active !== String(active)) {
      button.dataset.active = String(active);
    }
  });

  const moments = main.querySelectorAll('.moment');
  if (moments.length) {
    const momentAnchor = mainRect.top + Math.min(260, mainRect.height * 0.42);
    let activeMoment = moments[0];
    for (const item of moments) {
      if (item.getBoundingClientRect().top <= momentAnchor) activeMoment = item;
      else break;
    }
    moments.forEach((item) => {
      const active = item === activeMoment;
      if (item.dataset.active !== String(active)) {
        item.dataset.active = String(active);
      }
    });
  }
}

/**
 * Observes below-the-fold editorial elements inside the active view of `main` and pulls
 * them into focus as they scroll into the viewport. Above-the-fold nodes stay crisp.
 */
export function observeScrollReveals(main, activePage) {
  if (!main) return () => {};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const revealImmediately = (node) => {
    node.classList.remove('is-scroll-pending');
    node.classList.add('is-scroll-revealed');
  };

  // Never leave any stale pending blur on inactive views or already-visible nodes.
  main.querySelectorAll('.is-scroll-pending').forEach((node) => {
    node.classList.remove('is-scroll-pending');
    node.classList.add('is-scroll-revealed');
  });

  if (reducedMotion.matches || typeof IntersectionObserver !== 'function') {
    main.querySelectorAll('.is-scroll-pending, .is-scroll-revealed').forEach((node) => {
      node.classList.remove('is-scroll-pending', 'is-scroll-revealed');
    });
    return () => {};
  }

  const scope = (activePage && main.querySelector(`[data-view="${activePage}"]:not([hidden])`)) || main;
  const mainRect = main.getBoundingClientRect();
  const targets = [...scope.querySelectorAll(REVEAL_SELECTOR)].filter((el) => {
    if (el.closest('[hidden]')) return false;
    if (el.classList.contains('is-scroll-revealed')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.height === 0 && rect.width === 0) return false;
    return rect.top > mainRect.bottom + 120;
  });

  if (!targets.length) return () => {};

  for (const el of targets) {
    el.classList.add('is-scroll-pending');
  }

  const revealVisible = () => {
    const viewBottom = main.getBoundingClientRect().bottom + 140;
    for (const el of targets) {
      if (!el.classList.contains('is-scroll-pending')) continue;
      if (el.getBoundingClientRect().top <= viewBottom) {
        revealImmediately(el);
        observer.unobserve(el);
      }
    }
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        revealImmediately(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { root: main, threshold: 0.01, rootMargin: '0px 0px 140px 0px' }
  );

  for (const el of targets) {
    observer.observe(el);
  }

  const onScroll = () => requestAnimationFrame(revealVisible);
  const onMotionChange = () => {
    if (!reducedMotion.matches) return;
    observer.disconnect();
    main.querySelectorAll('.is-scroll-pending, .is-scroll-revealed').forEach((node) => {
      node.classList.remove('is-scroll-pending', 'is-scroll-revealed');
    });
  };
  main.addEventListener('scroll', onScroll, { passive: true });
  reducedMotion.addEventListener('change', onMotionChange);

  return () => {
    observer.disconnect();
    main.removeEventListener('scroll', onScroll);
    reducedMotion.removeEventListener('change', onMotionChange);
  };
}

/**
 * Attaches lightweight editorial specular sheen, restrained tilt, magnetic controls,
 * and timeline proximity physics within `shell`.
 */
export function attachEditorialMotion(shell, main) {
  if (!shell || !main) return () => {};
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  let hoveredCard = null;
  let hoveredCardRect = null;
  let hoveredMagnet = null;
  let hoveredMagnetRect = null;
  let hoveredTimeline = null;
  let hoveredTimelineButtons = null;
  let rectCacheDirty = true;
  let rafId = 0;
  let springRaf = 0;
  let pendingClientX = 0;
  let pendingClientY = 0;
  let pendingTarget = null;
  let px = 0;
  let py = 0;
  let targetPx = 0;
  let targetPy = 0;
  let starRot = 0;
  let targetStar = 0;
  let brandSymbol = null;
  let homeTitleDot = null;
  let homeIntro = null;
  let featuredWork = null;
  let ambientWord = null;

  const canAnimatePointer = () => !reducedMotion.matches && finePointer.matches && !document.hidden;

  const getLeaf = (cached, selector) => (cached && cached.isConnected ? cached : shell.querySelector(selector));

  const applySpatialVars = () => {
    const rot = `${starRot.toFixed(2)}deg`;
    brandSymbol = getLeaf(brandSymbol, '.brand__symbol');
    homeTitleDot = getLeaf(homeTitleDot, '.home__title-dot');
    if (brandSymbol) brandSymbol.style.rotate = rot;
    if (homeTitleDot) homeTitleDot.style.rotate = rot;

    if (shell.dataset.page === 'top' && !shell.classList.contains('is-focal-flight')) {
      homeIntro = getLeaf(homeIntro, '.home__intro');
      featuredWork = getLeaf(featuredWork, '.home .featured-work');
      ambientWord = getLeaf(ambientWord, '.ambient__word');
      if (homeIntro) homeIntro.style.translate = `${(px * 4).toFixed(2)}px ${(py * 3).toFixed(2)}px`;
      if (featuredWork) featuredWork.style.translate = `${(px * 7).toFixed(2)}px ${(py * 5).toFixed(2)}px`;
      if (ambientWord) ambientWord.style.translate = `${(px * -10).toFixed(2)}px ${(py * -8).toFixed(2)}px`;
    }
  };

  const clearSpatialVars = () => {
    if (springRaf) {
      cancelAnimationFrame(springRaf);
      springRaf = 0;
    }
    px = py = targetPx = targetPy = starRot = targetStar = 0;
    if (brandSymbol) brandSymbol.style.removeProperty('rotate');
    if (homeTitleDot) homeTitleDot.style.removeProperty('rotate');
    if (homeIntro) homeIntro.style.removeProperty('translate');
    if (featuredWork) featuredWork.style.removeProperty('translate');
    if (ambientWord) ambientWord.style.removeProperty('translate');
  };

  const tickSpring = () => {
    springRaf = 0;
    if (!canAnimatePointer()) {
      clearSpatialVars();
      return;
    }
    px += (targetPx - px) * 0.14;
    py += (targetPy - py) * 0.14;
    starRot += (targetStar - starRot) * 0.16;
    applySpatialVars();
    if (Math.abs(targetPx - px) > 0.002 || Math.abs(targetPy - py) > 0.002 || Math.abs(targetStar - starRot) > 0.03
      || Math.abs(px) > 0.002 || Math.abs(py) > 0.002 || Math.abs(starRot) > 0.03) {
      springRaf = requestAnimationFrame(tickSpring);
    } else if (targetPx === 0 && targetPy === 0 && targetStar === 0) {
      clearSpatialVars();
    }
  };

  const scheduleSpring = () => {
    if (!springRaf && canAnimatePointer()) {
      springRaf = requestAnimationFrame(tickSpring);
    }
  };

  const clearAllPointerState = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (hoveredCard) {
      resetCardVars(hoveredCard);
      hoveredCard = null;
      hoveredCardRect = null;
    }
    if (hoveredMagnet) {
      resetMagnetVars(hoveredMagnet);
      hoveredMagnet = null;
      hoveredMagnetRect = null;
    }
    if (hoveredTimeline) {
      resetTimelineProximity(hoveredTimeline);
      hoveredTimeline = null;
      hoveredTimelineButtons = null;
    }
    targetPx = 0;
    targetPy = 0;
    targetStar = 0;
    clearSpatialVars();
  };

  const applyPointerFrame = () => {
    rafId = 0;
    if (!canAnimatePointer() || !pendingTarget) {
      clearAllPointerState();
      return;
    }

    const target = pendingTarget;
    const x = pendingClientX;
    const y = pendingClientY;

    const card = target.closest?.(CARD_SELECTOR) || null;
    if (hoveredCard && hoveredCard !== card) {
      resetCardVars(hoveredCard);
      hoveredCardRect = null;
    }
    if (card !== hoveredCard || rectCacheDirty) {
      hoveredCard = card;
      hoveredCardRect = card ? card.getBoundingClientRect() : null;
    }
    if (card && hoveredCardRect && hoveredCardRect.width > 0 && hoveredCardRect.height > 0) {
      const nx = clamp((x - hoveredCardRect.left) / hoveredCardRect.width, 0, 1);
      const ny = clamp((y - hoveredCardRect.top) / hoveredCardRect.height, 0, 1);
      card.style.setProperty('--mx', `${(nx * 100).toFixed(2)}%`);
      card.style.setProperty('--my', `${(ny * 100).toFixed(2)}%`);
      if (card.matches(TILT_SELECTOR)) {
        const tiltX = ((nx - 0.5) * 3.6).toFixed(3);
        const tiltY = ((0.5 - ny) * 3.6).toFixed(3);
        card.style.setProperty('--tilt-x', `${clamp(Number(tiltX), -1.8, 1.8)}deg`);
        card.style.setProperty('--tilt-y', `${clamp(Number(tiltY), -1.8, 1.8)}deg`);
      }
    }

    const magnet = target.closest?.(MAGNET_SELECTOR) || null;
    if (hoveredMagnet && hoveredMagnet !== magnet) {
      resetMagnetVars(hoveredMagnet);
      hoveredMagnetRect = null;
    }
    if (magnet !== hoveredMagnet || rectCacheDirty) {
      hoveredMagnet = magnet;
      hoveredMagnetRect = magnet && !magnet.disabled && !magnet.matches(':disabled') ? magnet.getBoundingClientRect() : null;
    }
    if (magnet && hoveredMagnetRect && hoveredMagnetRect.width > 0 && hoveredMagnetRect.height > 0) {
      const dx = clamp((x - (hoveredMagnetRect.left + hoveredMagnetRect.width / 2)) * 0.2, -4.5, 4.5);
      const dy = clamp((y - (hoveredMagnetRect.top + hoveredMagnetRect.height / 2)) * 0.2, -4.5, 4.5);
      magnet.style.setProperty('--mag-x', `${dx.toFixed(2)}px`);
      magnet.style.setProperty('--mag-y', `${dy.toFixed(2)}px`);
    }

    const timeline = target.closest?.('.timeline-index') || null;
    if (hoveredTimeline && hoveredTimeline !== timeline) {
      resetTimelineProximity(hoveredTimeline);
      hoveredTimelineButtons = null;
    }
    if (timeline !== hoveredTimeline || rectCacheDirty) {
      hoveredTimeline = timeline;
      hoveredTimelineButtons = timeline
        ? [...timeline.querySelectorAll('button')].map((button) => {
            const rect = button.getBoundingClientRect();
            return { button, centerY: rect.top + rect.height / 2 };
          })
        : null;
    }
    if (hoveredTimelineButtons) {
      for (const { button, centerY } of hoveredTimelineButtons) {
        const dist = Math.abs(y - centerY);
        const ratio = dist < 96 ? (1 - dist / 96) ** 2 : 0;
        if (ratio > 0.01) button.style.setProperty('--prox', ratio.toFixed(3));
        else button.style.removeProperty('--prox');
      }
    }
    rectCacheDirty = false;
  };

  const onPointerMove = (event) => {
    if (event.pointerType !== 'mouse' || !canAnimatePointer()) return;
    pendingClientX = event.clientX;
    pendingClientY = event.clientY;
    pendingTarget = event.target;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const nx = clamp((event.clientX / width - 0.5) * 2, -1, 1);
    const ny = clamp((event.clientY / height - 0.5) * 2, -1, 1);
    const onHome = shell.dataset.page === 'top' && !shell.classList.contains('is-focal-flight');
    targetPx = onHome ? nx : 0;
    targetPy = onHome ? ny : 0;
    targetStar = clamp(nx * 12, -12, 12);
    scheduleSpring();
    if (!rafId) rafId = requestAnimationFrame(applyPointerFrame);
  };

  const onPointerLeave = () => {
    targetPx = 0;
    targetPy = 0;
    targetStar = 0;
    clearAllPointerState();
  };

  const onPointerDownOrClick = (event) => {
    // Clear 3D tilt and parallax before click handlers measure shared artwork bounds.
    clearSpatialVars();
    const tiltCard = event.target?.closest?.(TILT_SELECTOR);
    if (tiltCard) resetTiltVars(tiltCard);
    if (hoveredCard && hoveredCard.matches(TILT_SELECTOR)) resetTiltVars(hoveredCard);
    const magnet = event.target?.closest?.(MAGNET_SELECTOR);
    if (magnet) resetMagnetVars(magnet);
    if (hoveredMagnet) resetMagnetVars(hoveredMagnet);
  };

  const onCapabilityChange = () => {
    if (!canAnimatePointer()) {
      clearAllPointerState();
    }
    if (reducedMotion.matches) {
      main.querySelectorAll('.is-scroll-pending, .is-scroll-revealed').forEach((node) => {
        node.classList.remove('is-scroll-pending', 'is-scroll-revealed');
      });
    }
  };

  const invalidateRects = () => {
    rectCacheDirty = true;
  };

  shell.addEventListener('pointermove', onPointerMove, { passive: true });
  shell.addEventListener('pointerleave', onPointerLeave, { passive: true });
  shell.addEventListener('pointerdown', onPointerDownOrClick, { capture: true, passive: true });
  shell.addEventListener('click', onPointerDownOrClick, { capture: true, passive: true });
  main.addEventListener('scroll', invalidateRects, { passive: true });
  window.addEventListener('resize', invalidateRects, { passive: true });
  document.addEventListener('visibilitychange', onCapabilityChange);
  reducedMotion.addEventListener('change', onCapabilityChange);
  finePointer.addEventListener('change', onCapabilityChange);

  return () => {
    clearAllPointerState();
    shell.removeEventListener('pointermove', onPointerMove);
    shell.removeEventListener('pointerleave', onPointerLeave);
    shell.removeEventListener('pointerdown', onPointerDownOrClick, { capture: true });
    shell.removeEventListener('click', onPointerDownOrClick, { capture: true });
    main.removeEventListener('scroll', invalidateRects);
    window.removeEventListener('resize', invalidateRects);
    document.removeEventListener('visibilitychange', onCapabilityChange);
    reducedMotion.removeEventListener('change', onCapabilityChange);
    finePointer.removeEventListener('change', onCapabilityChange);
  };
}
