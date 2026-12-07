(() => {
  'use strict';

  const legacySections = {
    '#c2': '#experiments', '#results': '#experiments', '#simulation': '#experiments',
    '#hardware': '#real-world', '#limitations': '#real-world', '#scope': '#real-world', '#discussion': '#real-world',
    '#development': '#experiments', '#demos': '#abstract', '#summary': '#abstract',
    '#faults': '#problem-setup', '#resources': '#abstract'
  };
  const routeLegacySection = () => {
    const target = legacySections[location.hash];
    if (!target) return;
    history.replaceState(null, '', target);
    document.querySelector(target)?.scrollIntoView();
  };
  routeLegacySection();
  window.addEventListener('hashchange', routeLegacySection);

  const contentsLinks = [...document.querySelectorAll('.contents nav a')];
  const sections = contentsLinks.map(link => document.querySelector(link.hash)).filter(Boolean);
  const setActiveSection = id => contentsLinks.forEach(link => {
    const active = link.hash === `#${id}`;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  let scrollQueued = false;
  const updateContents = () => {
    const active = sections.filter(section => section.getBoundingClientRect().top < innerHeight * 0.34).at(-1) || sections[0];
    if (active) setActiveSection(active.id);
    scrollQueued = false;
  };
  window.addEventListener('scroll', () => {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(updateContents); }
  }, { passive: true });
  updateContents();


  const handTabs = [...document.querySelectorAll('.embodiment-tab')];
  const selectHand = tab => {
    handTabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
  };
  handTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectHand(tab));
    tab.addEventListener('keydown', event => {
      const next = event.key === 'ArrowRight' ? (index + 1) % handTabs.length
        : event.key === 'ArrowLeft' ? (index + handTabs.length - 1) % handTabs.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? handTabs.length - 1 : null;
      if (next === null) return;
      event.preventDefault();
      selectHand(handTabs[next]);
      handTabs[next].focus();
    });
  });
  const routeHand = () => {
    const tab = handTabs.find(item => `#${item.getAttribute('aria-controls')}` === location.hash);
    if (!tab) return;
    selectHand(tab);
    document.getElementById(tab.getAttribute('aria-controls')).scrollIntoView();
  };
  routeHand();
  window.addEventListener('hashchange', routeHand);

  const rolloutGallery = document.querySelector('.simulation-showcase');
  document.querySelectorAll('[data-rollout-tabs]').forEach(tablist => {
    const rolloutTabs = [...tablist.children].filter(item => item.getAttribute('role') === 'tab');
    const selectRollout = tab => {
      rolloutTabs.forEach(item => {
        const selected = item === tab;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
      });
      document.dispatchEvent(new CustomEvent('demo-panel-change', { detail: rolloutGallery }));
    };
    rolloutTabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectRollout(tab));
      tab.addEventListener('keydown', event => {
        const next = event.key === 'ArrowRight' ? (index + 1) % rolloutTabs.length
          : event.key === 'ArrowLeft' ? (index + rolloutTabs.length - 1) % rolloutTabs.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? rolloutTabs.length - 1 : null;
        if (next === null) return;
        event.preventDefault();
        selectRollout(rolloutTabs[next]);
        rolloutTabs[next].focus({ preventScroll: true });
      });
    });
  });

  const copyCitation = document.querySelector('#copy-bibtex');
  const citationCode = document.querySelector('#bibtex-code');
  const citationStatus = document.querySelector('#bibtex-status');
  let copyReset;
  copyCitation.addEventListener('click', async () => {
    clearTimeout(copyReset);
    try {
      await navigator.clipboard.writeText(citationCode.textContent);
      copyCitation.textContent = 'Copied';
      citationStatus.textContent = 'BibTeX citation copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(citationCode);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      citationCode.closest('pre').focus();
      copyCitation.textContent = 'Selected';
      citationStatus.textContent = 'Citation selected. Use your copy command.';
    }
    copyReset = setTimeout(() => { copyCitation.textContent = 'Copy'; }, 2000);
  });

  const dialog = document.querySelector('#figure-dialog');
  const fullFigure = document.querySelector('#full-figure');
  const viewport = document.querySelector('.figure-scroll');
  let figureWidth = 1000;
  const currentFitWidth = () => {
    const padding = getComputedStyle(viewport);
    const frame = getComputedStyle(dialog);
    const width = viewport.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight);
    const height = parseFloat(frame.maxHeight) - parseFloat(frame.borderTopWidth) - parseFloat(frame.borderBottomWidth)
      - document.querySelector('.dialog-heading').getBoundingClientRect().height
      - parseFloat(padding.paddingTop) - parseFloat(padding.paddingBottom);
    const aspect = fullFigure.naturalWidth / fullFigure.naturalHeight;
    return Math.min(width, Number.isFinite(aspect) ? height * aspect : width);
  };
  const resizeFigure = (width, keepCenter = true) => {
    const previous = figureWidth;
    const x = viewport.scrollLeft + viewport.clientWidth / 2;
    const y = viewport.scrollTop + viewport.clientHeight / 2;
    figureWidth = Math.min(5000, Math.max(80, width));
    fullFigure.style.width = `${figureWidth}px`;
    if (keepCenter) requestAnimationFrame(() => {
      viewport.scrollLeft = x * figureWidth / previous - viewport.clientWidth / 2;
      viewport.scrollTop = y * figureWidth / previous - viewport.clientHeight / 2;
    });
  };
  document.querySelectorAll('[data-figure]').forEach(button => button.addEventListener('click', () => {
    fullFigure.src = button.dataset.figure;
    fullFigure.alt = button.querySelector('img')?.alt || button.dataset.title;
    document.querySelector('#figure-dialog-title').textContent = button.dataset.title;
    dialog.showModal();
    const fitWidth = currentFitWidth();
    resizeFigure(Math.max(fitWidth, Number(button.dataset.readerWidth) || fitWidth), false);
    const crop = (button.dataset.crop || '0,0,1,1').split(',').map(Number);
    const position = () => {
      viewport.scrollLeft = crop[0] * figureWidth;
      viewport.scrollTop = crop[1] * fullFigure.getBoundingClientRect().height;
    };
    if (fullFigure.complete) requestAnimationFrame(position);
    else fullFigure.onload = position;
  }));
  document.querySelector('#figure-zoom-in').addEventListener('click', () => resizeFigure(figureWidth * 1.35));
  document.querySelector('#figure-zoom-out').addEventListener('click', () => resizeFigure(figureWidth / 1.35));
  document.querySelector('#figure-fit').addEventListener('click', () => { resizeFigure(currentFitWidth(), false); viewport.scrollTo(0, 0); });
  let drag = null;
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-dragging');
    event.preventDefault();
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
    viewport.scrollTop = drag.top + drag.y - event.clientY;
  });
  const endDrag = () => { drag = null; viewport.classList.remove('is-dragging'); };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  document.querySelector('#close-figure').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
})();
