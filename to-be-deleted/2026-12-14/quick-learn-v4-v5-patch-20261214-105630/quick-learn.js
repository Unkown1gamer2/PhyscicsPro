/* Physics Pro Quick Learn — vanilla JS; no framework, backend, or API key required. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const els = {
    track: $('ql-track'), frame: $('ql-player-frame'), position: $('ql-position'),
    prev: $('ql-prev'), next: $('ql-next'), years: $('ql-year-tabs'),
    topic: $('ql-topic-select'), reset: $('ql-reset'), status: $('ql-status'),
    title: $('ql-current-title'), meta: $('ql-current-meta'),
    answered: $('ql-answered'), correct: $('ql-correct'),
    quizToggle: $('ql-quiz-toggle'), quizBody: $('ql-quiz-body'),
    quizCount: $('ql-quiz-count'), videoCount: $('ql-video-count'),
    videoProgress: $('ql-video-progress')
  };
  if (!els.track) return;

  const state = {
    videos: [], catalog: [], feed: [], index: 0, year: 'all', topic: 'all',
    allowedYouTube: false, muted: false, player: null, playerToken: 0,
    transitioning: false, answers: new Map(), quizSteps: new Map(), quizOpen: false, ytPromise: null, wheelAt: 0
  };
  const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
  const safeText = (value) => typeof value === 'string' ? value : '';
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  };
  const urlFor = (video) => `https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`;
  const formatDuration = (sec) => Number.isFinite(Number(sec)) ? `${Math.floor(Number(sec)/60)}:${String(Math.floor(Number(sec)%60)).padStart(2, '0')}` : 'Short lesson';
  const announce = (message) => { els.status.textContent = message; };

  function quizzesFor(video) {
    return Array.isArray(video?.quizzes) && video.quizzes.length
      ? video.quizzes : video?.quiz ? [video.quiz] : [];
  }

  function buildFeed() {
    // The feed is VIDEOS ONLY. MCQs live in an optional right-hand panel.
    return state.videos.filter(v => v.published === true && VIDEO_ID.test(v.videoId) &&
      (state.year === 'all' || v.year === state.year) &&
      (state.topic === 'all' || v.topicId === state.topic))
      .map(video => ({ type: 'video', id: `video:${video.id}`, video }));
  }

  function quizStep(video) {
    const quizzes = quizzesFor(video);
    return Math.max(0, Math.min(state.quizSteps.get(video.id) || 0, Math.max(0, quizzes.length - 1)));
  }

  function quizAnswerKey(video, step) {
    return `${video.id}:${step}`;
  }

  function rebuildTopicOptions() {
    const choices = state.catalog.filter(t => state.year === 'all' || t.year === state.year);
    if (state.topic !== 'all' && !choices.some(t => t.id === state.topic)) state.topic = 'all';
    els.topic.replaceChildren();
    els.topic.add(new Option('All topics', 'all'));
    for (const topic of choices) els.topic.add(new Option(topic.label, topic.id));
    els.topic.value = state.topic;
  }

  function applyFilters() {
    destroyPlayer();
    state.playerToken += 1;
    state.transitioning = false;
    state.quizOpen = false;
    state.feed = buildFeed();
    state.index = 0;
    for (const button of els.years.querySelectorAll('[data-year]')) {
      const active = button.dataset.year === state.year;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', String(active));
    }
    rebuildTopicOptions();
    render(false, 0);
  }

  function updateSidebar() {
    const slide = state.feed[state.index];
    els.position.textContent = state.feed.length ? `${state.index + 1} / ${state.feed.length}` : '0 / 0';
    els.prev.disabled = state.transitioning || state.index === 0;
    els.next.disabled = state.transitioning || state.index >= state.feed.length - 1;
    const results = [...state.answers.values()];
    els.answered.textContent = String(results.length);
    els.correct.textContent = String(results.filter(r => r.correct).length);
    els.videoCount.textContent = state.feed.length
      ? `Video ${state.index + 1} of ${state.feed.length}` : 'No videos';
    els.videoProgress.style.width = state.feed.length
      ? `${(state.index + 1) / state.feed.length * 100}%` : '0%';
    if (!slide) {
      els.title.textContent = 'No matching videos';
      els.meta.textContent = 'Try another year or topic.';
      return;
    }
    const v = slide.video;
    els.title.textContent = v.title;
    const topic = state.catalog.find(t => t.id === v.topicId);
    const year = v.year === 'year1' ? 'Year 1' : v.year === 'year2' ? 'Year 2' : 'Option';
    els.meta.textContent = `${year} · ${topic?.label || 'Physics'} · ${v.creator || 'YouTube'} · ${formatDuration(v.durationSec)}`;
  }

  function destroyPlayer() {
    state.playerToken += 1;
    if (state.player) {
      try { state.player.stopVideo?.(); } catch (_) { /* player may already be gone */ }
      try { state.player.destroy?.(); } catch (_) { /* safe teardown */ }
      state.player = null;
    }
  }

  function loadYouTubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (state.ytPromise) return state.ytPromise;
    state.ytPromise = new Promise((resolve, reject) => {
      const prior = window.onYouTubeIframeAPIReady;
      const timer = window.setTimeout(() => reject(new Error('YouTube did not load. Check your connection or blockers.')), 12000);
      window.onYouTubeIframeAPIReady = () => {
        try { if (typeof prior === 'function') prior(); } catch (_) { /* isolate other handlers */ }
        window.clearTimeout(timer);
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('YouTube Player API unavailable.'));
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => { window.clearTimeout(timer); reject(new Error('YouTube script was blocked.')); };
      document.head.appendChild(script);
    }).catch(error => { state.ytPromise = null; throw error; });
    return state.ytPromise;
  }

  function fallbackPlayer(host, video, message) {
    if (!host.isConnected) return;
    host.replaceChildren();
    const block = make('div', 'ql-player-error');
    block.append(make('strong', '', 'Video unavailable here'), make('p', '', message));
    const link = make('a', 'ql-plain-link', 'Watch on YouTube');
    link.href = urlFor(video);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    block.append(link);
    host.append(block);
  }

  async function mountPlayer(host, video) {
    if (!state.allowedYouTube || !host.isConnected) return;
    const token = ++state.playerToken;
    host.replaceChildren(make('div', 'ql-loading', 'Connecting to YouTube…'));
    try {
      const YT = await loadYouTubeAPI();
      if (token !== state.playerToken || !host.isConnected) return;
      host.replaceChildren();
      const slot = make('div', 'ql-youtube-slot');
      slot.style.width = '100%';
      slot.style.height = '100%';
      host.append(slot);
      const vars = {
        autoplay: 1, mute: state.muted ? 1 : 0, playsinline: 1, controls: 1,
        rel: 0, enablejsapi: 1, start: Math.max(0, Number(video.startSec) || 0)
      };
      if (Number(video.endSec) > Number(video.startSec)) vars.end = Number(video.endSec);
      if (location.protocol.startsWith('http')) vars.origin = location.origin;
      const player = new YT.Player(slot, {
        host: 'https://www.youtube-nocookie.com',
        videoId: video.videoId,
        playerVars: vars,
        events: {
          onReady(event) {
            if (token !== state.playerToken) { try { event.target.destroy(); } catch (_) {} return; }
            // Respect the user's sound choice. Never force mute on every new video.
            // Browsers may block unmuted autoplay; their own Play button still works.
            try {
              if (state.muted) event.target.mute();
              else event.target.unMute();
              event.target.playVideo();
            } catch (_) { announce('Press Play on the YouTube player to start with sound.'); }
            updateSoundButton();
          },
          onStateChange(event) {
            if (token !== state.playerToken) return;
            if (event.data === YT.PlayerState.ENDED) {
              announce('Video finished. Use the down arrow to continue.');
            }
          },
          onAutoplayBlocked() {
            if (token !== state.playerToken) return;
            announce('Your browser blocked autoplay with sound. Press Play in the YouTube player.');
          },
          onError(event) {
            if (token !== state.playerToken) return;
            fallbackPlayer(host, video, `YouTube could not play this video (error ${event.data}).`);
          }
        }
      });
      state.player = player;
    } catch (error) {
      if (token === state.playerToken) fallbackPlayer(host, video, error.message);
    }
  }

  function updateSoundButton() {
    const button = els.track.querySelector('.ql-sound');
    if (button) {
      button.textContent = state.muted ? '🔇 Unmute' : '🔊 Mute';
      button.setAttribute('aria-label', state.muted ? 'Unmute video' : 'Mute video');
    }
  }

  function makeVideoSlide(slide) {
    const v = slide.video;
    const node = make('article', 'ql-slide ql-video-slide');
    node.dataset.slideId = slide.id;
    const label = make('div', 'ql-video-badge', `${v.sourceType === 'youtube-short' ? '▶ YouTube Short' : '▶ Short video lesson'} · ${v.spec || 'AQA Physics'}`);
    const playerWrap = make('div', `ql-video-player ${v.portrait ? 'is-portrait' : 'is-landscape'}`);
    const host = make('div', 'ql-player-host');
    playerWrap.append(host);
    const details = make('div', 'ql-video-details');
    details.append(make('h2', '', v.title), make('p', '', `${v.creator || 'YouTube'} · ${formatDuration(v.durationSec)}`));
    node.append(label, playerWrap, details);

    if (!state.allowedYouTube) {
      const prompt = make('div', 'ql-player-consent');
      prompt.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m8 5 11 7-11 7V5Z"/><circle cx="12" cy="12" r="10"/></svg>';
      prompt.append(make('strong', '', 'Ready to learn?'), make('p', '', 'Enable YouTube playback to watch the clips. YouTube may use cookies or similar technologies.'));
      const allow = make('button', 'ql-primary-button', 'Load YouTube videos');
      allow.type = 'button';
      allow.addEventListener('click', () => {
        state.allowedYouTube = true;
        render(false, 0); // Rebuild the slide with a sound control and mount the player.
        announce('YouTube playback enabled for this page.');
      });
      prompt.append(allow);
      const source = make('a', 'ql-plain-link', 'Open source on YouTube');
      source.href = urlFor(v); source.target = '_blank'; source.rel = 'noopener noreferrer';
      prompt.append(source);
      host.append(prompt);
    } else {
      const sound = make('button', 'ql-sound', state.muted ? '🔇 Unmute' : '🔊 Mute');
      sound.type = 'button';
      sound.addEventListener('click', () => {
        if (!state.player) return;
        try {
          if (state.muted) { state.player.unMute(); state.player.playVideo(); state.muted = false; }
          else { state.player.mute(); state.muted = true; }
          updateSoundButton();
        } catch (_) { announce('Use the player controls to change sound.'); }
      });
      node.append(sound);
    }
    return { node, host, video: v };
  }

  function makeQuizContent(video) {
    const quizzes = quizzesFor(video);
    const step = quizStep(video);
    const quiz = quizzes[step];
    const answerKey = quizAnswerKey(video, step);
    const node = make('div', 'ql-quiz-content');
    const header = make('div', 'ql-quiz-top');
    header.append(make('span', 'ql-quiz-label', 'QUICK CHECK'),
      make('span', '', `QUESTION ${step + 1} / ${quizzes.length}`));
    node.append(header, make('h3', 'ql-quiz-question', quiz.question));
    const options = make('div', 'ql-quiz-options');
    const feedback = make('div', 'ql-quiz-feedback');
    feedback.hidden = true;
    const existing = state.answers.get(answerKey);
    const buttons = [];
    const nextQuestion = make('button', 'ql-primary-button',
      step < quizzes.length - 1 ? 'Next question →' : 'Finish quiz ✓');
    nextQuestion.type = 'button';
    nextQuestion.disabled = !existing;
    nextQuestion.addEventListener('click', () => {
      if (!state.answers.has(answerKey)) return;
      if (step < quizzes.length - 1) state.quizSteps.set(video.id, step + 1);
      else state.quizOpen = false;
      updateQuizPanel(); // Never navigate away from the video.
    });
    const paintAnswer = (selected) => {
      buttons.forEach((button, index) => {
        button.disabled = true;
        button.classList.toggle('is-correct', index === quiz.correctIndex);
        button.classList.toggle('is-wrong', index === selected && index !== quiz.correctIndex);
      });
      feedback.replaceChildren(make('strong', '', selected === quiz.correctIndex ? '✓ Correct!' : '✕ Not quite'),
        make('span', '', quiz.explanation));
      feedback.hidden = false;
      nextQuestion.disabled = false;
    };
    const answer = (index) => {
      if (state.answers.has(answerKey)) return;
      state.answers.set(answerKey, { index, correct: index === quiz.correctIndex });
      paintAnswer(index);
      updateSidebar();
      updateQuizCount();
      announce(index === quiz.correctIndex ? 'Correct! Read the explanation.' : 'Not quite. Read the explanation.');
    };
    quiz.options.forEach((option, index) => {
      const button = make('button', 'ql-quiz-option');
      button.type = 'button';
      button.append(make('span', 'ql-option-letter', String.fromCharCode(65 + index)),
        make('span', '', option));
      button.addEventListener('click', () => answer(index));
      options.append(button); buttons.push(button);
    });
    const footer = make('div', 'ql-quiz-footer');
    if (step > 0) {
      const back = make('button', 'ql-quiz-back', '← Previous');
      back.type = 'button';
      back.addEventListener('click', () => { state.quizSteps.set(video.id, step - 1); updateQuizPanel(); });
      footer.append(back);
    }
    footer.append(nextQuestion);
    node.append(options, feedback, footer);
    if (existing) paintAnswer(existing.index);
    return node;
  }

  function updateQuizCount() {
    const slide = state.feed[state.index];
    const video = slide?.video;
    const quizzes = quizzesFor(video);
    const completed = quizzes.filter((_, i) => state.answers.has(quizAnswerKey(video, i))).length;
    els.quizCount.textContent = `${completed} / ${quizzes.length} answered · optional`;
  }

  function updateQuizPanel() {
    const video = state.feed[state.index]?.video;
    const quizzes = quizzesFor(video);
    const available = quizzes.length > 0;
    els.quizToggle.disabled = !available;
    els.quizToggle.setAttribute('aria-expanded', String(available && state.quizOpen));
    updateQuizCount();
    if (!available) {
      els.quizToggle.textContent = 'No questions for this video';
      els.quizBody.hidden = true;
      els.quizBody.replaceChildren();
      return;
    }
    const completed = quizzes.every((_, i) => state.answers.has(quizAnswerKey(video, i)));
    els.quizToggle.textContent = state.quizOpen ? 'Close questions ↑'
      : completed ? 'Review questions →' : `Test yourself · ${quizzes.length} MCQs →`;
    els.quizBody.hidden = !state.quizOpen;
    els.quizBody.replaceChildren();
    if (state.quizOpen) els.quizBody.append(makeQuizContent(video));
  }

  function makeEmptySlide() {
    const node = make('article', 'ql-slide');
    const empty = make('div', 'ql-empty');
    empty.append(make('h2', '', 'No videos in this filter yet'),
      make('p', '', 'Try All or another topic. New clips can be added through the importer.'));
    const reset = make('button', 'ql-primary-button', 'Show all videos');
    reset.addEventListener('click', () => { state.year = 'all'; state.topic = 'all'; applyFilters(); });
    empty.append(reset); node.append(empty);
    return { node };
  }

  function render(animate = false, direction = 1) {
    const slide = state.feed[state.index];
    const old = els.track.querySelector('.ql-slide');
    const content = !slide ? makeEmptySlide() : makeVideoSlide(slide);
    const node = content.node;
    updateSidebar();
    updateQuizPanel();
    if (!animate || !old || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.track.replaceChildren(node);
      if (content.host && state.allowedYouTube) mountPlayer(content.host, content.video);
      announce(slide ? `Video ${state.index + 1} of ${state.feed.length}.` : 'No videos match your filters.');
      return;
    }
    state.transitioning = true;
    updateSidebar();
    node.style.transform = `translateY(${direction * 100}%)`;
    els.track.append(node);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      old.classList.add('is-leaving'); node.classList.add('is-entering');
      old.style.transform = `translateY(${-direction * 100}%)`;
      node.style.transform = 'translateY(0)';
    }));
    window.setTimeout(() => {
      if (old.isConnected) old.remove();
      node.classList.remove('is-entering');
      node.style.transform = '';
      state.transitioning = false;
      updateSidebar();
      if (content.host && state.allowedYouTube) mountPlayer(content.host, content.video);
      announce(slide ? `Video ${state.index + 1} of ${state.feed.length}.` : 'No videos match your filters.');
    }, 390);
  }

  function navigate(delta) {
    if (state.transitioning || !state.feed.length) return;
    const next = state.index + delta;
    if (next < 0 || next >= state.feed.length) return;
    destroyPlayer();
    state.index = next;
    state.quizOpen = false; // Quiz is optional; never block video-to-video navigation.
    render(true, Math.sign(delta));
  }

  function attachEvents() {
    els.quizToggle.addEventListener('click', () => {
      if (!state.feed[state.index] || !quizzesFor(state.feed[state.index].video).length) return;
      state.quizOpen = !state.quizOpen;
      updateQuizPanel(); // Does not stop or restart the YouTube player.
    });
    els.prev.addEventListener('click', () => navigate(-1));
    els.next.addEventListener('click', () => navigate(1));
    els.years.addEventListener('click', event => {
      const button = event.target.closest('[data-year]');
      if (!button || !els.years.contains(button)) return;
      state.year = button.dataset.year;
      state.topic = 'all';
      applyFilters();
    });
    els.topic.addEventListener('change', () => { state.topic = els.topic.value; applyFilters(); });
    els.reset.addEventListener('click', () => { state.year = 'all'; state.topic = 'all'; applyFilters(); });
    document.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) ||
          document.activeElement?.isContentEditable) return;
      if (event.key === 'ArrowDown') { event.preventDefault(); navigate(1); }
      if (event.key === 'ArrowUp') { event.preventDefault(); navigate(-1); }
    });
    els.frame.addEventListener('wheel', event => {
      if (Math.abs(event.deltaY) < 12 || Date.now() - state.wheelAt < 720) return;
      // Wheel events over YouTube's iframe may not reach the parent; arrows always work.
      event.preventDefault();
      state.wheelAt = Date.now();
      navigate(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    let start = null;
    els.frame.addEventListener('touchstart', event => {
      if (event.touches.length === 1) start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    els.frame.addEventListener('touchend', event => {
      if (!start || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - start.x;
      const dy = event.changedTouches[0].clientY - start.y;
      start = null;
      if (Math.abs(dy) > 55 && Math.abs(dy) > Math.abs(dx) * 1.25) navigate(dy < 0 ? 1 : -1);
    }, { passive: true });
  }

  async function init() {
    attachEvents();
    try {
      const [videosResponse, catalogResponse] = await Promise.all([
        fetch('assets/data/quick-learn/videos.json', { cache: 'no-cache' }),
        fetch('assets/data/quick-learn/catalog.json', { cache: 'no-cache' })
      ]);
      if (!videosResponse.ok || !catalogResponse.ok) throw new Error('Could not load the feed JSON files.');
      const videosData = await videosResponse.json();
      const catalogData = await catalogResponse.json();
      if (!Array.isArray(videosData.videos) || !Array.isArray(catalogData.topics)) throw new Error('Invalid feed JSON format.');
      state.videos = videosData.videos;
      state.catalog = catalogData.topics;
      applyFilters();
    } catch (error) {
      els.track.replaceChildren(make('div', 'ql-loading', 'Could not load Quick Learn. Use a local server and check the JSON paths.'));
      announce(error.message);
      els.title.textContent = 'Feed unavailable';
      els.meta.textContent = 'Check the browser console and file paths.';
      console.error('[Physics Pro Quick Learn]', error);
    }
  }
  init();
})();
