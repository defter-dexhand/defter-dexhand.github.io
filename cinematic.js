(() => {
  'use strict';
  const intro = document.querySelector('.cinematic-intro');
  const contents = document.querySelector('.contents');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const states = new Map();
  const pauseAutomatically = (video, state) => {
    if (video.paused) return;
    state.automaticPause = true;
    video.pause();
  };
  const maybePlay = (video, state) => {
    if (state.visible && !video.closest('[hidden]') && !document.hidden && !state.userPaused && !state.loading) {
      video.play().catch(() => {});
    }
  };
  const updateVisibility = (video, state, visible) => {
    state.visible = visible && !video.closest('[hidden]');
    if (state.visible) {
      if (video.dataset.src && !video.hasAttribute('src')) video.src = video.dataset.src;
      maybePlay(video, state);
    } else pauseAutomatically(video, state);
  };
  document.querySelectorAll('video:not([data-scroll-managed])').forEach(video => {
    video.muted = true;
    const state = { visible: false, userPaused: reduced.matches, automaticPause: false, loading: false };
    states.set(video, state);
    video.addEventListener('pause', () => {
      if (!state.automaticPause && state.visible && !document.hidden && !state.loading) state.userPaused = true;
      state.automaticPause = false;
    });
    video.addEventListener('play', () => {
      state.userPaused = false;
    });
    new IntersectionObserver(entries => {
      updateVisibility(video, state, entries[0].isIntersecting);
    }, { threshold: 0.15 }).observe(video);
  });
  document.addEventListener('demo-panel-change', event => {
    event.detail?.querySelectorAll('video').forEach(video => {
      const state = states.get(video);
      if (!state) return;
      const rect = video.getBoundingClientRect();
      const width = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
      const height = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
      const visible = rect.width > 0 && rect.height > 0 && width * height / (rect.width * rect.height) >= 0.15;
      updateVisibility(video, state, visible);
    });
  });
  document.querySelectorAll('.demo-card').forEach(card => {
    const video = card.querySelector('video');
    const state = states.get(video);
    const media = card.querySelector('.card-media');
    const play = card.querySelector('.card-play');
    const fullscreen = card.querySelector('.card-fullscreen');
    const seek = card.querySelector('.card-seek');
    let seekBlobUrl = null;
    let syncSeek = () => {};
    if (!video || !state || !play || !media) return;
    video.controls = false;
    card.classList.add('controls-ready');
    const syncPlay = () => {
      play.textContent = video.paused ? '▶' : 'Ⅱ';
      play.setAttribute('aria-label', video.paused ? 'Play video' : 'Pause video');
    };
    video.addEventListener('play', syncPlay);
    video.addEventListener('pause', syncPlay);
    syncPlay();
    if (seek) {
      const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
      syncSeek = () => {
        const ready = !state.loading && Number.isFinite(video.duration) && video.duration > 0 && video.readyState > 0;
        seek.disabled = !ready;
        seek.value = ready ? String(100 * video.currentTime / video.duration) : '0';
        seek.setAttribute('aria-valuetext', ready ? `${clock(video.currentTime)} / ${clock(video.duration)}` : 'Not loaded');
      };
      ['loadedmetadata', 'durationchange', 'timeupdate', 'emptied'].forEach(event => video.addEventListener(event, syncSeek));
      seek.addEventListener('input', async () => {
        if (seek.disabled || state.loading) return;
        const target = Number(seek.value) * video.duration / 100;
        if (video.seekable.length && video.seekable.end(video.seekable.length - 1) >= target) {
          video.currentTime = target;
          return;
        }
        // Some static hosts omit byte-range support; a local Blob remains seekable.
        state.loading = true;
        pauseAutomatically(video, state);
        seek.disabled = true;
        try {
          const response = await fetch(video.dataset.src);
          if (!response.ok) throw new Error('Video download failed');
          const blob = await response.blob();
          if (seekBlobUrl) URL.revokeObjectURL(seekBlobUrl);
          seekBlobUrl = URL.createObjectURL(blob);
          video.addEventListener('loadedmetadata', () => {
            video.currentTime = Math.min(target, video.duration);
            state.loading = false;
            state.automaticPause = false;
            syncSeek();
            maybePlay(video, state);
          }, { once: true });
          video.src = seekBlobUrl;
          video.load();
        } catch {
          state.loading = false;
          state.automaticPause = false;
          syncSeek();
          maybePlay(video, state);
        }
      });
      syncSeek();
    }
    play.addEventListener('click', () => {
      state.userPaused = !video.paused;
      if (state.loading) return;
      if (video.paused) {
        if (!video.hasAttribute('src')) video.src = video.dataset.src;
        video.play().catch(syncPlay);
      } else video.pause();
    });
    fullscreen.addEventListener('click', () => {
      if (document.fullscreenElement === media) document.exitFullscreen().catch(() => {});
      else if (media.requestFullscreen) media.requestFullscreen().catch(() => {});
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
      fullscreen.setAttribute('aria-label', document.fullscreenElement === media ? 'Exit enlarged video' : 'Enlarge video');
    });

  });

  document.addEventListener('visibilitychange', () => states.forEach((state, video) => {
    if (document.hidden) pauseAutomatically(video, state);
    else maybePlay(video, state);
  }));
  reduced.addEventListener('change', () => {
    if (reduced.matches) states.forEach((state, video) => {
      state.userPaused = true;
      pauseAutomatically(video, state);
    });
  });
  new IntersectionObserver(entries => {
    contents.classList.toggle('is-visible', !entries[0].isIntersecting);
  }).observe(intro);
})();
