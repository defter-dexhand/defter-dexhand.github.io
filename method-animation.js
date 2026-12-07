(async () => {
  'use strict';
  const figure = document.querySelector('#method-pipeline');
  const canvas = figure?.querySelector('.figure-crop');
  if (!canvas) return;
  // The paper SVG remains the no-script/network fallback and enlarged view.
  canvas.classList.add('pipeline-loading');
  let diagram;
  try {
    const response = await fetch('assets/web-figures-20261206/overview-animated.svg', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Method figure unavailable');
    const documentSVG = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    if (documentSVG.querySelector('parsererror')) throw new Error('Invalid method figure');
    diagram = document.importNode(documentSVG.documentElement, true);
    if (diagram.querySelectorAll('[data-pipeline-part]').length !== 48) throw new Error('Incomplete method figure');
  } catch (_) {
    canvas.classList.remove('pipeline-loading');
    return;
  }
  // Keep the paper's glyph/clip IDs local to this inline instance.
  const ids = new Map([...diagram.querySelectorAll('[id]')].map(el => [el.id, `method-${el.id}`]));
  diagram.querySelectorAll('*').forEach(el => {
    [...el.attributes].forEach(attr => {
      let value = attr.value;
      if (attr.name === 'id') value = ids.get(value);
      else {
        value = value.replace(/url\(#([^)]*)\)/g, (match, id) => ids.has(id) ? `url(#${ids.get(id)})` : match);
        if (attr.localName === 'href' && value.startsWith('#') && ids.has(value.slice(1))) value = `#${ids.get(value.slice(1))}`;
      }
      if (value !== attr.value) el.setAttributeNS(attr.namespaceURI, attr.name, value);
    });
  });
  diagram.setAttribute('class', 'pipeline-diagram');
  diagram.setAttribute('aria-hidden', 'true');
  diagram.setAttribute('focusable', 'false');
  const parts = new Map();
  diagram.querySelectorAll('[data-pipeline-part]').forEach(el => {
    const name = el.dataset.pipelinePart;
    if (!parts.has(name)) parts.set(name, []);
    parts.get(name).push(el);
    el.setAttribute('opacity', '0');
  });
  // Explanatory timing, not measured training durations. A and B receive the same
  // diagnostics in parallel; B updates sampling, not the QP solver.
  const playbackRate = 2;
  const stages = [
    { label: 'Human demonstration → Intact reference', duration: 3400,
      context: {}, nodes: [['human', 0, .16], ['intact', .52, .72]],
      edges: [['initialization', .2, .5]] },
    { label: 'Agents A & B → Reference & sampling', duration: 6500,
      context: { human: .28, intact: 1, initialization: .28 },
      nodes: [['agentA', .02, .15], ['agentB', .02, .15], ['qp', .31, .41], ['adapted', .54, .67], ['policy', .84, .98]],
      edges: [['intactFlow', .17, .31], ['agentAFlow', .17, .31], ['referenceFlow', .41, .54], ['agentBFlow', .17, .67], ['drawFlow', .7, .84]] },
    { label: 'Shared policy → Training rollouts', duration: 3400,
      context: { human: .25, intact: .25, initialization: .25, intactFlow: .25, qp: .3, referenceFlow: .3, adapted: .4, drawFlow: .4, policy: 1, agentA: .5, agentB: .5, agentAFlow: .35, agentBFlow: .35 },
      nodes: [['rollout', .42, .66]], edges: [['rolloutFlow', .06, .42]] },
    { label: 'Rollout diagnostics → Agents A & B', duration: 4500,
      context: { human: .25, intact: .25, initialization: .25, intactFlow: .25, qp: .25, referenceFlow: .25, adapted: .25, drawFlow: .25, policy: .35, rolloutFlow: .35, rollout: 1, agentA: .5, agentB: .5, agentAFlow: .35, agentBFlow: .35 },
      nodes: [['agentA', .7, .86], ['agentB', .43, .59]],
      edges: [['diagnosticsFlow', .04, .2], ['feedbackA', .2, .7], ['feedbackB', .2, .43]] },
    { label: 'Reference & sampling updates → Shared policy', duration: 5400,
      context: { human: .25, intact: .25, initialization: .25, intactFlow: .25, qp: .25, referenceFlow: .25, adapted: .25, drawFlow: .25, policy: .25, rolloutFlow: .25, rollout: .3, diagnosticsFlow: .3, feedbackA: .4, feedbackB: .4, agentA: 1, agentB: 1, agentAFlow: .35, agentBFlow: .35 },
      nodes: [['qp', .25, .36], ['adapted', .51, .65], ['policy', .83, .96]],
      edges: [['agentAFlow', .04, .25], ['referenceFlow', .36, .51], ['agentBFlow', .04, .6], ['drawFlow', .66, .83]] }
  ];
  // Final 1200-wide figure coordinates avoid nested-scaling dash artifacts.
  const wires = {
    initialization: 'M145.33 199.97H185.01',
    intactFlow: 'M317.41 199.97H378.89',
    referenceFlow: 'M491.80 199.97H537.01',
    drawFlow: 'M674.34 199.97H796.75',
    rolloutFlow: 'M909.66 199.97H1032.31',
    diagnosticsFlow: 'M1134.75548 118.58621V60.45323',
    feedbackA: 'M1134.75548 60.45323V20.90547C1134.75548 18.34655 1132.68116 16.27216 1130.12218 16.27216H534.80597C532.24700 16.27216 530.17264 18.34655 530.17264 20.90547V28.94190',
    feedbackB: 'M1134.75548 60.45323H1075.57944',
    agentAFlow: 'M438.32256 86.03174V142.41744',
    agentBFlow: 'M785.95767 60.45323H753.38593C750.82694 60.45323 748.75262 62.52759 748.75262 65.08656V192.64439'
  };
  const ns = 'http://www.w3.org/2000/svg';
  const svgElement = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  // Initial programs exist before the first rollouts (Method:69–87,104–115).
  // Do not show an LLM(C,I) / LLM(f,I) update before diagnostics reach that agent.
  // The untouched paper formula returns when feedback arrives and in static view.
  const agentPrograms = [
    ['agentA', 'Initial retargeting cost', 239.092480308],
    ['agentB', 'Initial sampling rule', 409.109476645]
  ].map(([name, label, x]) => {
    const fragments = parts.get(name);
    const formula = fragments.flatMap(group => [...group.querySelectorAll('use')]);
    const initial = svgElement('text', { x, y: 34, 'font-size': 8, 'text-anchor': 'middle', class: 'web-label', fill: '#20232b', 'data-initial-program': name });
    initial.textContent = label;
    fragments[0].append(initial);
    return { name, formula, initial };
  });
  const traces = svgElement('g', { class: 'pipeline-traces' });
  const paths = new Map();
  Object.entries(wires).forEach(([id, d]) => {
    const group = svgElement('g', { class: `flow-${id}`, opacity: 0 });
    const path = svgElement('path', { d, class: 'flow-path', pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 });
    const dot = svgElement('circle', { r: 3.5, class: 'flow-dot' });
    group.append(path, dot);
    traces.append(group);
    paths.set(id, { group, path, dot });
  });
  diagram.append(traces);
  canvas.append(diagram);
  paths.forEach(item => { item.length = item.path.getTotalLength(); });
  const toolbar = document.createElement('div');
  toolbar.className = 'pipeline-toolbar';
  toolbar.innerHTML = '<span class="pipeline-stage"></span><div class="pipeline-controls" role="group" aria-label="Method animation controls"><button type="button" data-action="toggle">Pause</button><button type="button" data-action="step" aria-label="Show next method step">Step</button><button type="button" data-action="replay" aria-label="Replay method animation">Replay</button></div>';
  figure.querySelector('.figure-panels').after(toolbar);
  const stageLabel = toolbar.querySelector('.pipeline-stage');
  const toggle = toolbar.querySelector('[data-action="toggle"]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reducedMotion.matches;
  let visible = false;
  let stage = playing ? 0 : -1;
  let elapsed = 0;
  let frame = null;
  let previousTime = null;
  let previousOpacities = {};
  let renderedOpacities = {};
  let feedbackReceived = false;
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => 1 - (1 - clamp(n)) ** 3;
  const updateControls = () => {
    toggle.textContent = playing ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} method animation`);
    stageLabel.textContent = stage < 0 ? 'DEFTer self-improvement loop' : stages[stage].label;
    figure.dataset.animationStage = String(stage);
    figure.dataset.animationPlaying = String(playing);
  };
  const draw = () => {
    paths.forEach(({ group }) => group.setAttribute('opacity', '0'));
    const state = {};
    const offsets = {};
    parts.forEach((_, name) => { state[name] = stage < 0 ? 1 : 0; });
    state.title = 1;
    state.legend = stage < 0 ? 1 : .8;
    const progress = stage < 0 ? 0 : clamp(elapsed / stages[stage].duration);
    if (stage >= 0) {
      const current = stages[stage];
      Object.assign(state, current.context);
      current.nodes.forEach(([id, start, end]) => {
        const arrival = ease((progress - start) / (end - start));
        const base = current.context[id] || 0;
        state[id] = base + (1 - base) * arrival;
        // The actual image, label, and formula move together on arrival.
        offsets[id] = progress < start ? 0 : 8 * (1 - arrival);
      });
      current.edges.forEach(([id, start, end]) => {
        if (progress < start) return;
        const fraction = clamp((progress - start) / (end - start));
        const item = paths.get(id);
        if (fraction < 1) {
          item.group.setAttribute('opacity', '1');
          item.path.setAttribute('stroke-dashoffset', String(1 - fraction));
          const point = item.path.getPointAtLength(fraction * item.length);
          item.dot.setAttribute('cx', point.x);
          item.dot.setAttribute('cy', point.y);
        } else state[id] = 1; // Original arrowhead and annotation arrive together.
      });
    }
    const blend = stage < 0 ? 1 : ease(elapsed / 240);
    parts.forEach((fragments, name) => {
      const opacity = (previousOpacities[name] ?? state[name]) * (1 - blend) + state[name] * blend;
      renderedOpacities[name] = opacity;
      fragments.forEach(el => {
        el.setAttribute('opacity', opacity.toFixed(4));
        el.setAttribute('transform', `translate(${-(offsets[name] || 0)} 0)`);
      });
    });
    agentPrograms.forEach(({ name, formula, initial }) => {
      const arrival = name === 'agentA' ? .7 : .43;
      const update = stage < 0 || feedbackReceived || stage === 4 ? 1
        : stage === 3 ? ease((progress - arrival) / .12) : 0;
      formula.forEach(glyph => glyph.setAttribute('opacity', update.toFixed(4)));
      initial.setAttribute('opacity', (1 - update).toFixed(4));
    });
  };
  const nextStage = () => stage < 0 ? 0 : stage === stages.length - 1 ? 2 : stage + 1;
  const shouldAnimate = () => playing && visible && !document.hidden;
  const stopFrame = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    previousTime = null;
  };
  const tick = now => {
    frame = null;
    if (!shouldAnimate()) { previousTime = null; return; }
    if (previousTime !== null) elapsed += Math.min(now - previousTime, 100) * playbackRate;
    previousTime = now;
    if (elapsed >= stages[stage].duration) {
      previousOpacities = { ...renderedOpacities };
      if (stage === 3) feedbackReceived = true;
      elapsed = 0;
      stage = nextStage();
      updateControls();
    }
    draw();
    frame = requestAnimationFrame(tick);
  };
  const schedule = () => {
    if (!shouldAnimate()) stopFrame();
    else if (frame === null) frame = requestAnimationFrame(tick);
  };
  toggle.addEventListener('click', () => {
    playing = !playing;
    if (playing && stage < 0) { stage = 0; elapsed = 0; previousOpacities = {}; feedbackReceived = false; }
    updateControls(); draw(); schedule();
  });
  toolbar.querySelector('[data-action="step"]').addEventListener('click', () => {
    playing = false;
    stage = nextStage();
    if (stage === 3 || stage === 4) feedbackReceived = true;
    elapsed = stages[stage].duration;
    previousOpacities = {};
    updateControls(); draw(); schedule();
  });
  toolbar.querySelector('[data-action="replay"]').addEventListener('click', () => {
    stage = 0; previousTime = null; previousOpacities = {}; feedbackReceived = false;
    playing = !reducedMotion.matches;
    elapsed = playing ? 0 : stages[0].duration;
    updateControls(); draw(); schedule();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      playing = false; stage = -1; elapsed = 0; previousOpacities = {}; feedbackReceived = false;
      updateControls(); draw(); schedule();
    }
  });
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      schedule();
    }, { threshold: .15 }).observe(canvas);
  } else visible = true;
  updateControls(); draw();
  canvas.classList.add('pipeline-ready');
  canvas.classList.remove('pipeline-loading');
  figure.dataset.animationVersion = 'causal-reveal';
  schedule();
})();
