/* Physics Pro Quick Learn — vanilla JS; no framework, backend, or API key required. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const els = {
    track: $('ql-track'), frame: $('ql-player-frame'), position: $('ql-position'),
    prev: $('ql-prev'), next: $('ql-next'), years: $('ql-year-tabs'),
    topicPicker: $('ql-topic-picker'), topicToggle: $('ql-topic-toggle'),
    topicMenu: $('ql-topic-menu'), topicOptions: $('ql-topic-options'),
    topicClear: $('ql-topic-clear'), topicDone: $('ql-topic-done'),
    reset: $('ql-reset'), status: $('ql-status'),
    title: $('ql-current-title'), meta: $('ql-current-meta'),
    answered: $('ql-answered'), correct: $('ql-correct'),
    quizToggle: $('ql-quiz-toggle'), quizBody: $('ql-quiz-body'),
    quizCount: $('ql-quiz-count'), videoCount: $('ql-video-count'),
    videoProgress: $('ql-video-progress'),
    panelHeading: $('ql-panel-heading'), panelDescription: $('ql-panel-description')
  };
  if (!els.track) return;

  const state = {
    videos: [], catalog: [], feed: [], index: 0, year: 'all', topics: new Set(),
    recapSets: new Map(), recapSteps: new Map(), recapFinishStates: new Map(),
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

  function shuffledIndices(count) {
    const indices = Array.from({ length: count }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  }

  function recapQuestions(first, second, recapId) {
    // Choose three from each video once per session, then preserve order/answers on revisit.
    if (!state.recapSets.has(recapId)) {
      const questions = [first, second].flatMap(video => {
        const quizzes = quizzesFor(video);
        return shuffledIndices(quizzes.length).slice(0, 3).map(quizIndex => ({
          videoId: video.id, videoTitle: video.title, quizIndex,
          ...quizzes[quizIndex]
        }));
      });
      // Interleave the two videos so the recap doesn't test one video in a block.
      const middle = Math.ceil(questions.length / 2);
      const mixed = [];
      for (let i = 0; i < middle; i++) {
        if (questions[i]) mixed.push(questions[i]);
        if (questions[i + middle]) mixed.push(questions[i + middle]);
      }
      state.recapSets.set(recapId, mixed);
    }
    return state.recapSets.get(recapId);
  }

  function buildFeed() {
    const filtered = state.videos.filter(v => v.published === true && VIDEO_ID.test(v.videoId) &&
      (state.year === 'all' || v.year === state.year) &&
      (state.topics.size === 0 || state.topics.has(v.topicId)));
    const slides = [];
    filtered.forEach((video, i) => {
      slides.push({ type: 'video', id: `video:${video.id}`, video });
      if (i % 2 === 1) {
        const previous = filtered[i - 1];
        const id = `recap:${previous.id}:${video.id}`;
        slides.push({ type: 'recap', id, videos: [previous, video],
          questions: recapQuestions(previous, video, id) });
      }
    });
    return slides;
  }

  function quizStep(video) {
    const quizzes = quizzesFor(video);
    return Math.max(0, Math.min(state.quizSteps.get(video.id) || 0, Math.max(0, quizzes.length - 1)));
  }

  function quizAnswerKey(video, step) {
    return `${video.id}:${step}`;
  }

  function closeTopicMenu() {
    els.topicMenu.hidden = true;
    els.topicToggle.setAttribute('aria-expanded', 'false');
  }

  function rebuildTopicOptions() {
    const choices = state.catalog.filter(t => state.year === 'all' || t.year === state.year);
    const allowed = new Set(choices.map(t => t.id));
    for (const id of state.topics) if (!allowed.has(id)) state.topics.delete(id);
    els.topicOptions.replaceChildren();
    for (const topic of choices) {
      const label = make('label', 'ql-topic-option');
      const checkbox = make('input');
      checkbox.type = 'checkbox';
      checkbox.value = topic.id;
      checkbox.checked = state.topics.has(topic.id);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) state.topics.add(topic.id);
        else state.topics.delete(topic.id);
        applyFilters(); // OR semantics across selected topics, AND with selected year.
      });
      label.append(checkbox, make('span', '', topic.label));
      els.topicOptions.append(label);
    }
    const selected = choices.filter(t => state.topics.has(t.id));
    els.topicToggle.textContent = !selected.length ? 'All topics ▾'
      : selected.length === 1 ? `${selected[0].label} ▾`
      : `${selected.length} topics selected ▾`;
    els.topicToggle.title = selected.length ? selected.map(t => t.label).join(', ') : 'All topics';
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
    const videos = state.feed.filter(s => s.type === 'video');
    const seen = state.feed.slice(0, state.index + 1).filter(s => s.type === 'video').length;
    els.videoCount.textContent = videos.length ? `Video ${seen} of ${videos.length}` : 'No videos';
    els.videoProgress.style.width = videos.length ? `${seen / videos.length * 100}%` : '0%';
    if (!slide) {
      els.title.textContent = 'No matching videos';
      els.meta.textContent = 'Try another year or topic.';
      return;
    }
    if (slide.type === 'recap') {
      els.title.textContent = 'Quick Recap';
      els.meta.textContent = `${slide.questions.length} optional questions from ${slide.videos[0].title} and ${slide.videos[1].title}.`;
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
    node.dataset.slideType = 'video';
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

  function recapAnswerKey(recapId, step) {
    return `${recapId}:${step}`;
  }

  function fitRecapFrame() {
    if (!els.frame.classList.contains('is-recap')) return;
    const inner = els.track.querySelector('.ql-recap-inner');
    if (!inner) return;
    // Grow the outer frame to fit the question; never create an internal quiz scrollbar.
    const min = window.innerWidth <= 760 ? 500 : 460;
    els.frame.style.height = `${Math.max(min, inner.scrollHeight + 76)}px`;
  }

  function makeRecapSlide(slide) {
    const node = make('article', 'ql-slide ql-recap-slide');
    node.dataset.slideId = slide.id;
    node.dataset.slideType = 'recap';
    const inner = make('div', 'ql-recap-inner');
    const questions = slide.questions;
    const step = Math.min(state.recapSteps.get(slide.id) || 0, questions.length);
    const header = make('div', 'ql-recap-header');
    header.append(make('span', 'ql-recap-eyebrow', '✦ QUICK RECAP'),
      make('span', 'ql-recap-count', `${questions.length} OPTIONAL MCQs`));
    inner.append(header);
    const titles = make('p', 'ql-recap-source', `From: ${slide.videos[0].title} + ${slide.videos[1].title}`);
    inner.append(titles);

    if (step >= questions.length) {
      const skipped = state.recapFinishStates.get(slide.id) === 'skipped';
      inner.append(make('h2', 'ql-recap-finished-title', skipped ? 'Recap skipped' : 'Recap complete!'),
        make('p', 'ql-recap-finished-text', skipped
          ? 'You have reached the end of this feed. You can still try the recap.'
          : 'Nice work. You can continue learning or revisit any video.'));
      if (skipped) {
        const retry = make('button', 'ql-recap-back', 'Try recap questions');
        retry.type = 'button';
        retry.addEventListener('click', () => {
          state.recapSteps.set(slide.id, 0); state.recapFinishStates.delete(slide.id); render(false, 0);
        });
        inner.append(retry);
      }
      const done = make('button', 'ql-primary-button ql-recap-continue',
        state.index < state.feed.length - 1 ? 'Continue to next video →' : 'Back to first video ↺');
      done.type = 'button';
      done.addEventListener('click', () => {
        if (state.index < state.feed.length - 1) navigate(1);
        else { state.index = 0; render(false, 0); }
      });
      inner.append(done);
    } else {
      const q = questions[step];
      const key = recapAnswerKey(slide.id, step);
      const existing = state.answers.get(key);
      inner.append(make('div', 'ql-recap-step', `QUESTION ${step + 1} OF ${questions.length}`));
      const progress = make('div', 'ql-recap-progress');
      const fill = make('div', 'ql-recap-progress-fill');
      fill.style.width = `${((step + 1) / questions.length) * 100}%`;
      progress.append(fill);
      inner.append(progress, make('h2', 'ql-recap-question', q.question));
      const options = make('div', 'ql-recap-options');
      const feedback = make('div', 'ql-recap-feedback');
      feedback.hidden = true;
      const buttons = [];
      const next = make('button', 'ql-primary-button ql-recap-next',
        step === questions.length - 1 ? 'Finish recap ✓' : 'Next question →');
      next.type = 'button';
      next.disabled = !existing;
      const paint = (selected) => {
        buttons.forEach((button, i) => {
          button.disabled = true;
          button.classList.toggle('is-correct', i === q.correctIndex);
          button.classList.toggle('is-wrong', i === selected && i !== q.correctIndex);
        });
        feedback.replaceChildren(make('strong', '', selected === q.correctIndex ? '✓ Correct!' : '✕ Not quite'),
          make('span', '', q.explanation));
        feedback.hidden = false;
        next.disabled = false;
        requestAnimationFrame(fitRecapFrame);
      };
      q.options.forEach((option, i) => {
        const button = make('button', 'ql-recap-option');
        button.type = 'button';
        button.append(make('span', 'ql-option-letter', String.fromCharCode(65 + i)), make('span', '', option));
        button.addEventListener('click', () => {
          if (state.answers.has(key)) return;
          state.answers.set(key, { index: i, correct: i === q.correctIndex });
          paint(i);
          updateSidebar();
          announce(i === q.correctIndex ? 'Correct recap answer.' : 'Review the recap explanation.');
        });
        options.append(button); buttons.push(button);
      });
      inner.append(options, feedback);
      const footer = make('div', 'ql-recap-footer');
      const skip = make('button', 'ql-recap-skip', 'Skip recap →');
      skip.type = 'button';
      skip.addEventListener('click', () => {
        if (state.index < state.feed.length - 1) navigate(1);
        else { state.recapFinishStates.set(slide.id, 'skipped');
          state.recapSteps.set(slide.id, questions.length); render(false, 0); }
      });
      footer.append(skip);
      if (step > 0) {
        const back = make('button', 'ql-recap-back', '← Previous');
        back.type = 'button';
        back.addEventListener('click', () => { state.recapSteps.set(slide.id, step - 1); render(false, 0); });
        footer.append(back);
      }
      next.addEventListener('click', () => {
        if (!state.answers.has(key)) return;
        state.recapSteps.set(slide.id, step + 1);
        if (step === questions.length - 1) state.recapFinishStates.set(slide.id, 'completed');
        render(false, 0);
      });
      footer.append(next);
      inner.append(footer);
      if (existing) paint(existing.index);
    }
    node.append(inner);
    return { node };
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
    if (!slide || slide.type !== 'video') {
      els.quizCount.textContent = slide?.type === 'recap'
        ? `${slide.questions.length} recap questions · optional` : 'No questions';
      return;
    }
    const video = slide.video;
    const quizzes = quizzesFor(video);
    const completed = quizzes.filter((_, i) => state.answers.has(quizAnswerKey(video, i))).length;
    els.quizCount.textContent = `${completed} / ${quizzes.length} answered · optional`;
  }

  function updateQuizPanel() {
    const slide = state.feed[state.index];
    if (slide?.type === 'recap') {
      state.quizOpen = false;
      els.panelHeading.textContent = 'Quick Recap';
      els.panelDescription.textContent = 'Six optional questions from the previous two videos. Answer in the centre or scroll past.';
      els.quizToggle.disabled = true;
      els.quizToggle.setAttribute('aria-expanded', 'false');
      els.quizToggle.textContent = 'Recap shown in the player';
      els.quizBody.hidden = true;
      els.quizBody.replaceChildren();
      updateQuizCount();
      return;
    }
    els.panelHeading.textContent = 'Test yourself';
    const video = slide?.video;
    const quizzes = quizzesFor(video);
    els.panelDescription.textContent = `${quizzes.length} MCQs for this video. Answer while watching, or skip and keep scrolling.`;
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
    reset.addEventListener('click', () => { state.year = 'all'; state.topics.clear(); closeTopicMenu(); applyFilters(); });
    empty.append(reset); node.append(empty);
    return { node };
  }

  function render(animate = false, direction = 1) {
    const slide = state.feed[state.index];
    const old = els.track.querySelector('.ql-slide');
    const content = !slide ? makeEmptySlide()
      : slide.type === 'recap' ? makeRecapSlide(slide) : makeVideoSlide(slide);
    const node = content.node;
    const recap = slide?.type === 'recap';
    const recapTransition = recap || old?.dataset.slideType === 'recap';
    els.frame.classList.toggle('is-recap', recap);
    els.frame.style.height = ''; // Preserve 16:9 sizing for all video slides.
    updateSidebar();
    updateQuizPanel();
    if (!animate || !old || recapTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.track.replaceChildren(node);
      if (recap) requestAnimationFrame(fitRecapFrame);
      if (content.host && state.allowedYouTube) mountPlayer(content.host, content.video);
      announce(!slide ? 'No videos match your filters.' : recap
        ? `Optional recap: ${slide.questions.length} questions. Skip any time.`
        : `Video ${state.feed.slice(0, state.index + 1).filter(s => s.type === 'video').length}.`);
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
      announce(`Video ${state.feed.slice(0, state.index + 1).filter(s => s.type === 'video').length}.`);
    }, 390);
  }

  function navigate(delta) {
    if (state.transitioning || !state.feed.length) return;
    const next = state.index + delta;
    if (next < 0 || next >= state.feed.length) return;
    destroyPlayer();
    state.index = next;
    state.quizOpen = false;
    render(true, Math.sign(delta));
  }

  function attachEvents() {
    els.quizToggle.addEventListener('click', () => {
      if (state.feed[state.index]?.type !== 'video' || !quizzesFor(state.feed[state.index].video).length) return;
      state.quizOpen = !state.quizOpen;
      updateQuizPanel(); // Does not stop or restart the YouTube player.
    });
    els.prev.addEventListener('click', () => navigate(-1));
    els.next.addEventListener('click', () => navigate(1));
    els.years.addEventListener('click', event => {
      const button = event.target.closest('[data-year]');
      if (!button || !els.years.contains(button)) return;
      if (state.year === button.dataset.year) return;
      state.year = button.dataset.year;
      state.topics.clear(); // Avoid silently hiding selected topics when changing year.
      closeTopicMenu();
      applyFilters();
    });
    els.topicToggle.addEventListener('click', () => {
      const open = els.topicMenu.hidden;
      els.topicMenu.hidden = !open;
      els.topicToggle.setAttribute('aria-expanded', String(open));
    });
    els.topicDone.addEventListener('click', closeTopicMenu);
    els.topicClear.addEventListener('click', () => { state.topics.clear(); applyFilters(); });
    document.addEventListener('click', event => {
      if (!els.topicPicker.contains(event.target)) closeTopicMenu();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !els.topicMenu.hidden) {
        closeTopicMenu(); els.topicToggle.focus();
      }
    });
    els.reset.addEventListener('click', () => {
      state.year = 'all'; state.topics.clear(); closeTopicMenu(); applyFilters();
    });
    document.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) ||
          document.activeElement?.isContentEditable ||
          event.target.closest?.('#ql-topic-picker')) return;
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
    window.addEventListener('resize', () => { if (els.frame.classList.contains('is-recap')) requestAnimationFrame(fitRecapFrame); });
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
