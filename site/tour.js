// The guide drives the same buttons as manual review. A single animation frame
// loop owns every phase, and only the press phase can call a workspace action.
const guidePlay = document.querySelector('#play');
const guideControls = document.querySelector('#demo-controls');
const guideCaption = document.querySelector('#demo-caption');
const guideMotion = matchMedia('(prefers-reduced-motion: reduce)');
const guideBaseline = snapshot(0, fresh()[0]);
const guideSales = guideBaseline.rows[0];
const guideSteps = [
  {
    target: '[data-act="issues"]',
    before: state => !state.issuesOnly && state.errors === guideBaseline.errors,
    after: state => state.issuesOnly && state.selected === 0 && state.errors === guideBaseline.errors,
    cue: `Can Sales afford the ${money(eventCost)} event?`,
    result: `The ${money(eventCost)} event is pending and Sales reports ${money(guideSales.variance)} available.`,
    dwell: 1900
  },
  {
    target: '[data-act="source"][data-index="0"]',
    before: state => state.issuesOnly && !state.trace,
    after: state => state.trace && state.selected === 0,
    cue: 'Open the source cell on the Sales row.',
    result: `Sales pulls Marketing’s ${money(guideSales.budget)} budget instead of its ${money(guideSales.target)} plan.`,
    reveal: ['[data-select="0"]', '.source-trace'],
    dwell: 2350
  },
  {
    target: '[data-act="totals"]',
    before: state => !state.reconciled,
    after: state => state.reconciled && state.gap === 0,
    cue: 'Open the company totals to see how both links passed reconciliation.',
    result: `The swaps offset each other. Both totals are ${money(guideBaseline.reportBudget)}.`,
    dwell: 2100
  },
  {
    target: '[data-act="batch"]',
    before: state => state.reconciled && !state.preview,
    after: state => state.preview && !state.reconciled && state.errors === guideBaseline.errors,
    cue: 'Preview both corrections together.',
    result: `With expenses unchanged, Sales moves from ${result(guideSales.variance)} to ${result(guideSales.correct)}.`,
    reveal: ['.comparison', '[data-act="applyBatch"]'],
    dwell: 3350
  },
  {
    target: '[data-act="applyBatch"]',
    before: state => state.preview && state.errors === guideBaseline.errors,
    after: state => !state.preview && !state.issuesOnly && state.selected === 0 &&
      state.errors === 0 && state.gap === 0 && !state.approved,
    cue: 'Apply the two corrections to this disposable sample.',
    result: `Sales is already ${result(guideSales.correct)} before the event. Approval is pending.`,
    reveal: ['.impact', '.event'],
    dwell: 2350
  }
];

guideControls.innerHTML = `
  <span id="demo-status" role="status"></span>
  <button type="button" data-demo="pause">Pause</button>
  <button type="button" data-demo="next">Next</button>
  <button type="button" data-demo="practice" hidden>Try it yourself</button>
  <button type="button" data-demo="replay" hidden>Replay</button>
  <button type="button" data-demo="restart" hidden>Restart</button>
  <button type="button" data-demo="exit">Exit</button>`;
const guideStatus = guideControls.querySelector('#demo-status');
const guideButton = name => guideControls.querySelector(`[data-demo="${name}"]`);
const guidePointer = document.createElement('div');
guidePointer.setAttribute('aria-hidden', 'true');
guidePointer.id = 'demo-pointer';
Object.assign(guidePointer.style, {
  position: 'fixed', pointerEvents: 'none', zIndex: 20, top: 0, left: 0,
  width: '21px', height: '25px', opacity: 0, transformOrigin: '2px 2px'
});
guidePointer.innerHTML = `<svg width="21" height="25" viewBox="0 0 21 25" fill="none"
    style="position:relative;filter:drop-shadow(0 1px 1px #1116)">
  <path d="M2 2V19L6.6 15.2L10.2 22L13.5 20.2L9.9 13.8L16.3 13.4Z"
    fill="#191D24" stroke="white" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`;
const guideRing = document.createElement('div');
Object.assign(guideRing.style, {
  position: 'absolute', top: '-6px', left: '-6px', width: '16px', height: '16px',
  border: '1px solid #315ca8', borderRadius: '50%', opacity: 0
});
guidePointer.prepend(guideRing);
document.body.append(guidePointer);

let guideRun = null;
let guideClick = false;

function guideActivating() {
  return guideClick;
}

function guideEvent(kind, detail) {
  document.dispatchEvent(new CustomEvent(`relay:demo-${kind}`, {
    detail: {time: Math.round(performance.now()), ...detail}
  }));
}

function guideUI(run) {
  guideStatus.textContent = run.blocked ? 'Demo · interrupted' :
    run.done ? 'Demo · complete' : `Demo · step ${run.index + 1}/5`;
  guideButton('pause').textContent = run.paused ? (run.started ? 'Resume' : 'Play') : 'Pause';
  guideButton('pause').hidden = guideButton('next').hidden = run.blocked || run.done;
  guideButton('next').setAttribute('aria-disabled', String(run.single));
  guideButton('practice').hidden = guideButton('replay').hidden = !run.done;
  guideButton('restart').hidden = !run.blocked;
}

function guideMessage(text) {
  guideCaption.textContent = text;
}

function guidePosition(run, point, scale = 1, opacity = 1) {
  run.position = point;
  guidePointer.style.transform = `translate3d(${point.x - 2}px,${point.y - 2}px,0) scale(${scale})`;
  guidePointer.style.opacity = opacity;
}

function guidePhase(run, phase) {
  run.phase = phase;
  run.elapsed = 0;
}

function guideSchedule(run) {
  if (run === guideRun && !run.paused && !run.done && !run.blocked && run.frame === null) {
    run.frame = requestAnimationFrame(now => guideTick(run, now));
  }
}

function guidePause(run, reason) {
  if (!run || run.done || run.blocked || run.paused) return;
  if (run.frame !== null) cancelAnimationFrame(run.frame);
  run.frame = null;
  run.lastFrame = null;
  run.paused = true;
  run.single = false;
  guideUI(run);
  guideEvent('motion', {phase: 'pause', reason, step: run.index + 1, tip: run.position});
}

function guideBlock(run, reason) {
  guidePause(run, reason);
  run.blocked = true;
  guidePointer.style.opacity = 0;
  guideRing.style.opacity = 0;
  guideMessage('The workspace changed. Restart with a fresh sample or exit to your saved review.');
  const hadControlFocus = guideControls.contains(document.activeElement);
  guideUI(run);
  if (hadControlFocus) guideButton('restart').focus({preventScroll: true});
  guideEvent('motion', {phase: 'blocked', reason, step: run.index + 1});
}

function guideSameState(run) {
  return JSON.stringify(demoState()) === run.expected;
}

function guideViewport() {
  // Visual viewport offsets account for zoom and the mobile browser toolbar.
  const viewport = window.visualViewport;
  return {
    left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
    width: viewport?.width ?? innerWidth, height: viewport?.height ?? innerHeight
  };
}

function guideHit(target) {
  if (!target?.isConnected || target.disabled) return null;
  const rect = target.getBoundingClientRect();
  const viewport = guideViewport();
  const top = Math.max(rect.top, viewport.top);
  const bottom = Math.min(rect.bottom, viewport.top + viewport.height);
  const left = Math.max(rect.left, viewport.left);
  const right = Math.min(rect.right, viewport.left + viewport.width);
  if (bottom - top < 6 || right - left < 6) return null;
  const x = matchMedia('(pointer: coarse)').matches || viewport.width <= 600
    ? left + Math.min(14, (right - left) / 2) : (left + right) / 2;
  const y = (top + bottom) / 2;
  return target.contains(document.elementFromPoint(x, y)) ? {x, y} : null;
}

function guideGetTarget(run, step) {
  const target = document.querySelector(step.target);
  if (!target || target.disabled) {
    guideBlock(run, 'target missing');
    return null;
  }
  const tip = guideHit(target);
  if (!tip && run.ensure !== target) {
    run.ensure = target;
    target.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'});
    guideEvent('motion', {phase: 'scroll', step: run.index + 1, target: step.target});
    return null;
  }
  if (!tip) {
    guideBlock(run, 'target covered');
    return null;
  }
  run.ensure = null;
  return {target, tip};
}

function guidePath(run, point, min = 300, max = 650) {
  const from = run.position;
  const distance = Math.hypot(point.x - from.x, point.y - from.y);
  run.path = {
    from, to: point, duration: Math.min(max, Math.max(min, 260 + distance * 0.65))
  };
  run.elapsed = 0;
}

function guideTravel(run) {
  const {from, to, duration} = run.path;
  const progress = Math.min(1, run.elapsed / duration);
  const eased = progress * progress * (3 - 2 * progress);
  guidePosition(run, {
    x: from.x + (to.x - from.x) * eased,
    y: from.y + (to.y - from.y) * eased
  });
  return progress === 1;
}

function guideActivate(run, step, target, tip) {
  // Recheck immediately before activation. There is no asynchronous gap
  // between this guard and the single shared control click.
  const liveState = demoState();
  if (JSON.stringify(liveState) !== run.expected || !step.before(liveState) ||
      !target.contains(document.elementFromPoint(tip.x, tip.y)) ||
      run.activations[run.index]) {
    guideBlock(run, 'workspace moved before activation');
    return;
  }
  const bounds = target.getBoundingClientRect().toJSON();
  run.activations[run.index]++;
  guideClick = true;
  try {
    target.click();
  } finally {
    guideClick = false;
  }
  if (run !== guideRun) return;
  const state = demoState();
  guideEvent('action', {
    step: run.index + 1, target: step.target, tip, bounds,
    activations: run.activations[run.index], state
  });
  if (!step.after(state)) {
    guideBlock(run, 'unexpected result');
    return;
  }
  run.expected = JSON.stringify(state);
  guideMessage(step.result);
  run.reveal = null;
  if (run.single) guideRevealResult(run, step, true);
  guidePhase(run, 'dwell');
  if (run.single && run.index === guideSteps.length - 1 && guideMotion.matches) guideFinish(run);
  else if (run.single) guidePause(run, 'next finished');
}

function guideAdvance(run, step) {
  if (run.elapsed < step.dwell) return;
  if (run.index === guideSteps.length - 1) {
    guideFinish(run);
    return;
  }
  run.index++;
  run.path = null;
  run.ensure = null;
  guideUI(run);
  guideMessage(guideSteps[run.index].cue);
  guidePhase(run, 'travel');
}

function guideFinish(run) {
  run.done = true;
  guidePointer.style.opacity = 0;
  guideRing.style.opacity = 0;
  const hadControlFocus = guideControls.contains(document.activeElement);
  guideUI(run);
  if (hadControlFocus && document.activeElement.hidden) {
    guideButton('practice').focus({preventScroll: true});
  }
  guideEvent('motion', {phase: 'complete', step: 5});
}

function guideTick(run, now) {
  run.frame = null;
  if (run !== guideRun || run.paused || run.done || run.blocked) return;
  if (document.hidden) {
    guidePause(run, 'tab hidden');
    return;
  }
  const step = guideSteps[run.index];
  run.elapsed += run.lastFrame === null ? 0 : Math.max(0, now - run.lastFrame);
  run.lastFrame = now;
  if (run.phase === 'intro') {
    if (run.elapsed >= 1400 || run.single) guidePhase(run, 'travel');
  } else if (run.phase === 'dwell') {
    guideDwell(run, step);
  } else {
    guideApproach(run, step);
  }
  guideSchedule(run);
}

function guideDwell(run, step) {
  guideRing.style.opacity = guideMotion.matches ? 0 : Math.max(0, 1 - run.elapsed / 160);
  guideRing.style.transform = `scale(${1 + Math.min(1, run.elapsed / 160) * 0.45})`;
  if (run.elapsed >= 160) guideRevealResult(run, step, guideMotion.matches);
  if (run.index === guideSteps.length - 1) {
    if (run.elapsed >= 170 && !run.resting) {
      const view = guideViewport();
      // Rest just inside the viewport edge so the result remains unobstructed.
      const rest = {
        x: view.left + view.width - 25,
        y: Math.max(view.top + 75, Math.min(view.top + view.height - 32, run.position.y))
      };
      const dwellElapsed = run.elapsed;
      guidePath(run, rest, 300, 450);
      run.elapsed = dwellElapsed;
      run.resting = dwellElapsed;
    }
    if (run.resting) {
      const elapsed = run.elapsed;
      run.elapsed -= run.resting;
      if (!guideMotion.matches) guideTravel(run);
      const fade = guideMotion.matches ? 0 : Math.max(0, 1 - (run.elapsed - run.path.duration - 300) / 180);
      guidePointer.style.opacity = Math.min(1, fade);
      run.elapsed = elapsed;
    }
  }
  guideAdvance(run, step);
}

function guideRevealResult(run, step, instant) {
  // On a phone the inspector lives below the selected row. Reveal the
  // affected content only when it falls below the visible part of the page.
  if (!step.reveal || run.reveal === false || innerWidth > 680) return;
  if (!run.reveal) {
    const [first, last] = step.reveal.map(selector => document.querySelector(selector));
    if (!first || !last) return;
    const view = guideViewport();
    const bottom = view.top + view.height - 14;
    const captionTop = parseFloat(getComputedStyle(guideCaption).top) || 0;
    const stickyBottom = Math.max(captionTop, view.top) + guideCaption.offsetHeight + 12;
    const overflow = last.getBoundingClientRect().bottom - bottom;
    if (overflow <= 0) {
      run.reveal = false;
      return;
    }
    const available = first.getBoundingClientRect().top - stickyBottom;
    const distance = available > 0 ? Math.min(overflow, available) : 0;
    if (distance < 1) {
      run.reveal = false;
      return;
    }
    run.reveal = {from: scrollY, distance, start: run.elapsed};
    guideEvent('motion', {phase: 'reveal', step: run.index + 1, distance: Math.round(distance)});
  }
  const progress = instant ? 1 : Math.min(1, (run.elapsed - run.reveal.start) / 180);
  const eased = progress * progress * (3 - 2 * progress);
  window.scrollTo({left: scrollX, top: run.reveal.from + run.reveal.distance * eased, behavior: 'instant'});
  if (progress === 1) run.reveal = false;
}

function guideApproach(run, step) {
  const hit = guideGetTarget(run, step);
  if (!hit) return;
  const {target, tip} = hit;
  if (guideMotion.matches) {
    guidePosition(run, tip, 1, 0);
    guideActivate(run, step, target, tip);
    return;
  }
  const retargeted = !run.path || Math.hypot(tip.x - run.path.to.x, tip.y - run.path.to.y) > 1;
  if (retargeted) {
    guidePhase(run, 'travel');
    guidePath(run, tip);
    guideRing.style.opacity = 0;
    guideEvent('motion', {phase: 'travel', step: run.index + 1, from: run.position, to: tip,
      duration: run.path.duration, target: step.target});
  }
  if (run.phase === 'travel' && guideTravel(run)) guidePhase(run, 'settle');
  if (run.phase === 'settle' && run.elapsed >= 100) {
    guidePhase(run, 'press');
    guidePosition(run, tip, 0.88);
    guideRing.style.transform = '';
    guideRing.style.opacity = 1;
  }
  if (run.phase === 'press' && run.elapsed >= 70) {
    guidePosition(run, tip);
    guideActivate(run, step, target, tip);
  }
}

function guideResume(run, single = false) {
  if (run.done || run.blocked || (single && run.single)) return;
  if (!guideSameState(run)) {
    guideBlock(run, 'workspace changed');
    return;
  }
  if (single && run.phase === 'dwell') {
    // Even an explicit Next leaves the batch impact visible for three seconds.
    if (run.index !== 3 || run.elapsed >= 3000) run.elapsed = guideSteps[run.index].dwell;
  }
  run.paused = false;
  run.started = true;
  run.single = single;
  run.lastFrame = null;
  guideUI(run);
  guideSchedule(run);
}

function startDemo(opener = document.activeElement) {
  if (guideRun) return false;
  const launch = guidePlay.getBoundingClientRect();
  beginDemo();
  const paused = guideMotion.matches || document.hidden;
  const run = {
    opener, index: 0, expected: JSON.stringify(demoState()),
    phase: 'intro', elapsed: 0, lastFrame: null, frame: null, paused,
    started: !paused, single: false, done: false, blocked: false,
    path: null, ensure: null, resting: 0, activations: guideSteps.map(() => 0)
  };
  guideRun = run;
  guidePlay.hidden = true;
  guideControls.hidden = false;
  guideRing.style.opacity = 0;
  guideMessage(guideSteps[0].cue);
  guidePosition(run, {x: launch.left + 8, y: launch.bottom - 5}, 1, guideMotion.matches ? 0 : 1);
  guideUI(run);
  guideButton(paused ? 'next' : 'pause').focus({preventScroll: true});
  guideEvent('motion', {phase: 'start', step: 1, tip: run.position, paused});
  guideSchedule(run);
  return true;
}

function exitDemo({practice = false, restoreFocus = true} = {}) {
  const run = guideRun;
  if (!run) return;
  if (run.frame !== null) cancelAnimationFrame(run.frame);
  guideRun = null;
  guidePointer.style.opacity = 0;
  guideRing.style.opacity = 0;
  guideMessage('');
  guideControls.hidden = true;
  guidePlay.hidden = false;
  endDemo({practice});
  if (restoreFocus) {
    const original = run.opener;
    const fallback = practice ? document.querySelector('#app h1') : guidePlay;
    const target = !practice && original?.isConnected && original !== document.body &&
      !guideControls.contains(original) ? original : fallback;
    if (target && practice) target.tabIndex = -1;
    target?.focus({preventScroll: true});
  }
  guideEvent('motion', {phase: practice ? 'practice' : 'exit'});
}

function guideReplay() {
  const opener = guideRun.opener;
  exitDemo({restoreFocus: false});
  startDemo(opener);
}

function guideUserInput(event) {
  const run = guideRun;
  if (!run || guideClick) return;
  if (event.type === 'keydown' && event.key === 'Escape' && !demoState().modal) {
    event.preventDefault();
    event.stopImmediatePropagation();
    exitDemo();
    return;
  }
  if (event.target.closest?.('#demo-controls')) return;
  guidePause(run, 'viewer input');
}

function guideObserveInput() {
  const run = guideRun;
  if (run && !guideClick && !run.done && !run.blocked && !guideSameState(run)) {
    guideBlock(run, 'viewer changed the workspace');
  }
}

guidePlay.addEventListener('click', () => {
  if (!guidePlay.hidden) startDemo();
});
document.querySelector('#invite-play')?.addEventListener('click', () => {
  if (!guidePlay.hidden) guidePlay.click();
});
document.addEventListener('relay:demo-motion', event => {
  if (event.detail?.phase === 'start' || event.detail?.phase === 'exit' || event.detail?.phase === 'practice') {
    document.querySelector('#invite')?.classList.add('is-dismissed');
  }
});
guideControls.addEventListener('click', event => {
  const run = guideRun;
  const control = event.target.closest('[data-demo]');
  // Ignore synthetic follow-up clicks on controls that Replay/Restart just hid.
  // Otherwise el.click(); el.click() would exit+start twice in one turn.
  if (!run || !control || control.hidden) return;
  switch (control.dataset.demo) {
    case 'pause':
      if (run.paused) guideResume(run);
      else guidePause(run, 'pause button');
      break;
    case 'next': guideResume(run, true); break;
    case 'exit': exitDemo(); break;
    case 'practice': exitDemo({practice: true}); break;
    case 'replay':
    case 'restart': guideReplay(); break;
  }
});
for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'beforeinput', 'click', 'change']) {
  document.addEventListener(type, guideUserInput, {capture: true, passive: type !== 'keydown'});
}
// app.js binds its delegated handlers first. These listeners see the state
// after the viewer's action. A microtask in capture can run before bubbling.
document.addEventListener('click', guideObserveInput);
document.addEventListener('change', guideObserveInput);
document.addEventListener('focusin', event => {
  if (event.target.closest('#app, #modal, nav')) guideUserInput(event);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) guidePause(guideRun, 'tab hidden');
});
guideMotion.addEventListener('change', () => {
  if (guideMotion.matches) {
    guidePointer.style.opacity = 0;
    guideRing.style.opacity = 0;
    guidePause(guideRun, 'reduced motion enabled');
  }
});
const demoPath = location.pathname.replace(/\/+$/, '') || '/';
if (document.documentElement.hasAttribute('data-autodemo') ||
    new URLSearchParams(location.search).get('demo') === '1' ||
    demoPath === '/demo') startDemo();
