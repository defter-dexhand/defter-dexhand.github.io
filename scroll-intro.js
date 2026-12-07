/* Native page scrolling is the lead video's only clock. */
(() => {
  'use strict';
  const opening = document.querySelector('.scroll-opening');
  if (!opening) return;
  const stage = opening.querySelector('.intro-stage');
  const lead = opening.querySelector('#intro-video');
  const progress = opening.querySelector('#intro-progress');
  if (!stage || !lead) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
  const wide = matchMedia('(min-aspect-ratio: 1.9/1)');
  const clamp = value => Math.max(0, Math.min(1, value));
  const [numerator, denominator] = (lead.dataset.rate || '24/1').split('/').map(Number);
  const fps = numerator > 0 && denominator > 0 ? numerator / denominator : 24;
  let arrivalReady = false;
  let arrivalResolved = false;
  let scheduled = null;
  let stageVisible = false;
  let leadVisible = false;
  let leadFallback = false;
  let requestedFrame = 0;
  let askedFrame = -1;
  let seekPending = false;
  let sourceVersion = 0;
  let sourceURL = '';
  let blobURL = null;
  let sourceFetch = null;
  const initialHash = location.hash;
  const initialTarget = (() => {
    try {
      const target = document.getElementById(decodeURIComponent(initialHash.slice(1)));
      return target && !opening.contains(target) ? target : null;
    } catch { return null; }
  })();

  const enhanced = () => !reduced.matches && !leadFallback;
  function resetSeek() { seekPending = false; askedFrame = -1; }
  function seekLead() {
    if (!enhanced() || !arrivalReady || document.hidden || !leadVisible || seekPending || lead.seeking || lead.readyState < 1 || !Number.isFinite(lead.duration)) return;
    if (!lead.paused) lead.pause();
    if (requestedFrame === askedFrame) return;
    const time = Math.min(Math.max(0, lead.duration - 0.001), (requestedFrame + 0.5) / fps);
    // A frame already on screen needs no new asynchronous seek.
    if (Math.abs(lead.currentTime - time) < 0.05 / fps) { askedFrame = requestedFrame; return; }
    seekPending = true;
    askedFrame = requestedFrame;
    try { lead.currentTime = time; } catch { resetSeek(); }
  }
  lead.addEventListener('seeked', () => { seekPending = false; seekLead(); });
  lead.addEventListener('emptied', resetSeek);
  lead.addEventListener('play', () => { if (enhanced()) lead.pause(); });
  ['loadedmetadata', 'loadeddata', 'durationchange'].forEach(name => lead.addEventListener(name, schedule));

  function setPoster() {
    const source = phone.matches ? lead.dataset.phone : (wide.matches && lead.dataset.wide ? lead.dataset.wide : lead.dataset.desktop);
    if (source) lead.poster = source.replace(/\.mp4(?=\?|$)/, '.jpg');
    return source;
  }
  async function loadLead() {
    if (!arrivalReady || document.hidden || !leadVisible) return;
    const source = setPoster();
    if (!source || source === sourceURL) return;
    const version = ++sourceVersion;
    sourceURL = source;
    if (sourceFetch) sourceFetch.abort();
    const controller = new AbortController();
    sourceFetch = controller;
    lead.pause();
    resetSeek();
    try {
      // This host does not serve byte ranges. A single complete Blob is seekable
      // in either direction and avoids repeatedly fetching the MP4 while scrolling.
      const response = await fetch(source, {signal: controller.signal});
      if (!response.ok) throw new Error(`Lead video: ${response.status}`);
      const blob = await response.blob();
      if (version !== sourceVersion) return;
      const oldBlob = blobURL;
      blobURL = URL.createObjectURL(blob);
      lead.src = blobURL;
      lead.preload = 'auto';
      lead.load();
      if (oldBlob) URL.revokeObjectURL(oldBlob);
      sourceFetch = null;
      schedule();
    } catch (error) {
      if (version !== sourceVersion || error.name === 'AbortError') return;
      sourceFetch = null;
      leadFallback = true;
      lead.src = source;
      lead.load();
      setMode();
    }
  }
  lead.addEventListener('error', () => {
    if (!leadFallback) { leadFallback = true; setMode(); }
  });

  function update() {
    scheduled = null;
    const rect = opening.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const style = getComputedStyle(opening);
    const screen = Math.max(1, stage.offsetHeight);
    const played = Math.max(1, parseFloat(style.getPropertyValue('--lead-screens')) || 3) * screen;
    const scrub = enhanced() ? clamp(-rect.top / played) : 0;
    stageVisible = rect.bottom > 0 && rect.top < innerHeight && stageRect.bottom > 0 && stageRect.top < innerHeight;
    const leadRect = lead.getBoundingClientRect();
    leadVisible = leadRect.bottom > 0 && leadRect.top < innerHeight && (!enhanced() || stageVisible);
    opening.style.setProperty('--scrub-progress', String(scrub));
    if (progress) {
      progress.hidden = !enhanced();
      progress.setAttribute('aria-valuenow', String(Math.round(scrub * 100)));
    }
    loadLead();
    if (enhanced() && Number.isFinite(lead.duration) && lead.duration > 0) {
      requestedFrame = Math.round(scrub * (Math.max(1, Math.round(lead.duration * fps)) - 1));
      seekLead();
    }
    if (!leadVisible && !lead.paused) lead.pause();
  }
  function schedule() { if (scheduled === null) scheduled = requestAnimationFrame(update); }
  function setMode() {
    opening.classList.toggle('is-enhanced', enhanced());
    opening.classList.toggle('is-reduced-motion', reduced.matches);
    opening.classList.toggle('is-fallback', leadFallback);
    lead.autoplay = false;
    lead.loop = false;
    lead.controls = !enhanced();
    lead.pause();
    resetSeek();
    schedule();
  }
  addEventListener('scroll', schedule, {passive: true});
  addEventListener('resize', schedule, {passive: true});
  phone.addEventListener('change', () => { setPoster(); schedule(); });
  wide.addEventListener('change', () => { setPoster(); schedule(); });
  reduced.addEventListener('change', setMode);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lead.pause();
    else schedule();
  });
  addEventListener('pagehide', () => { arrivalReady = false; lead.pause(); });
  addEventListener('pageshow', () => { if (arrivalResolved) { arrivalReady = true; schedule(); } });
  setPoster();
  setMode();
  // Resolve a deep link after adding sticky space, before fetching the opening video.
  requestAnimationFrame(() => {
    if (initialTarget && location.hash === initialHash) initialTarget.scrollIntoView({behavior: 'instant', block: 'start'});
    requestAnimationFrame(() => { arrivalResolved = true; arrivalReady = true; schedule(); });
  });
})();
