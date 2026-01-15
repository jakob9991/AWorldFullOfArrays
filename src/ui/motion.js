import gsap from 'gsap';

const OPEN_EASE = 'back.out(1.4)';
const CLOSE_EASE = 'power2.in';

function prepareShow(el, display, removeClass) {
  if (!el) return false;
  gsap.killTweensOf(el);
  if (removeClass) el.classList.remove(removeClass);
  if (el.classList.contains('hidden')) el.classList.remove('hidden');
  gsap.set(el, { display, pointerEvents: 'auto' });
  return true;
}

export function slideIn(el, options = {}) {
  const {
    axis = 'y',
    fromPercent = 120,
    display = 'block',
    duration = 0.3,
    ease = OPEN_EASE,
    removeClass
  } = options;

  if (!prepareShow(el, display, removeClass)) return;

  const fromVars = { autoAlpha: 0 };
  const toVars = { autoAlpha: 1, duration, ease };

  if (axis === 'x') {
    fromVars.xPercent = fromPercent;
    toVars.xPercent = 0;
  } else {
    fromVars.yPercent = fromPercent;
    toVars.yPercent = 0;
  }

  gsap.fromTo(el, fromVars, toVars);
}

export function slideOut(el, options = {}) {
  if (!el) return;

  const {
    axis = 'y',
    toPercent = 120,
    display = 'none',
    duration = 0.2,
    ease = CLOSE_EASE,
    addClass,
    addHidden = false
  } = options;

  gsap.killTweensOf(el);

  const toVars = {
    autoAlpha: 0,
    duration,
    ease,
    onComplete: () => {
      if (addClass) el.classList.add(addClass);
      if (addHidden) el.classList.add('hidden');
      gsap.set(el, { display, pointerEvents: 'none' });
    }
  };

  if (axis === 'x') {
    toVars.xPercent = toPercent;
  } else {
    toVars.yPercent = toPercent;
  }

  gsap.to(el, toVars);
}

export function fadeIn(el, options = {}) {
  const {
    display = 'block',
    duration = 0.2,
    ease = 'power2.out',
    removeClass
  } = options;

  if (!prepareShow(el, display, removeClass)) return;
  gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration, ease });
}

export function fadeOut(el, options = {}) {
  if (!el) return;

  const {
    display = 'none',
    duration = 0.2,
    ease = 'power2.in',
    addClass,
    addHidden = false,
    onComplete
  } = options;

  gsap.killTweensOf(el);
  gsap.to(el, {
    autoAlpha: 0,
    duration,
    ease,
    onComplete: () => {
      if (addClass) el.classList.add(addClass);
      if (addHidden) el.classList.add('hidden');
      gsap.set(el, { display, pointerEvents: 'none' });
      if (onComplete) onComplete();
    }
  });
}

export function modalPopIn(el, options = {}) {
  if (!el) return;
  const {
    y = 16,
    scale = 0.98,
    duration = 0.25,
    ease = 'power2.out'
  } = options;
  gsap.killTweensOf(el);
  gsap.fromTo(
    el,
    { y, scale, autoAlpha: 0 },
    { y: 0, scale: 1, autoAlpha: 1, duration, ease }
  );
}

export function modalPopOut(el, options = {}) {
  if (!el) return;
  const {
    y = 16,
    scale = 0.98,
    duration = 0.2,
    ease = 'power2.in'
  } = options;
  gsap.killTweensOf(el);
  gsap.to(el, { y, scale, autoAlpha: 0, duration, ease });
}
