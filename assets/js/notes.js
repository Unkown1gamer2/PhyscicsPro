/* Physics Pro Notes V10
 * Scoped, dependency-free library and lesson reader.
 * The host website's header/footer, theme and global JS are intentionally untouched.
 */
const NOTES_BUILD = 'v10';
const NOTES_IMAGE_ROOT = 'assets/images/notes/';
const NOTES_ROOT = 'assets/data/notes/';
const NOTES_INDEX = 'topics.json';
const NOTES_LESSON_PAGE = 'notes-lesson.html';
const NOTES_LIBRARY_PAGE = 'notes.html';
const $ = (selector, root = document) => root.querySelector(selector);
const $all = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function node(tag, className = '', text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function svgIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const paths = {
    chevron: ['m6 9 6 6 6-6'],
    back: ['m15 18-6-6 6-6', 'M20 12H9'],
    contents: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    clock: ['M12 6v6l4 2', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0'],
    info: ['M12 16v-4', 'M12 8h.01', 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0']
  };
  for (const d of paths[name] || []) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

async function readJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Cannot load ${path} (HTTP ${response.status}).`);
  return response.json();
}

function showError(target, message, includeServerHint = false) {
  const box = node('div', 'pp-notes-empty');
  box.append(node('p', '', message));
  if (includeServerHint) box.append(node('p', '', 'Use your development server, not file://, and check that the data files are present.'));
  if (target.id === 'lesson-shell') {
    const link = node('a', '', 'Back to Notes Library');
    link.href = NOTES_LIBRARY_PAGE;
    box.append(link);
  }
  target.replaceChildren(box);
}

const normalise = value => String(value ?? '').trim().toLocaleLowerCase();
const includesQuery = (values, query) => values.some(value => normalise(value).includes(query));
const yearLabel = year => year === '1' ? 'YEAR 1' : year === '2' ? 'YEAR 2' : 'OPTIONAL MODULE';

function getTopicGroups(registry) {
  const groups = Array.isArray(registry.topics) ? [...registry.topics] : [];
  // Support an older registry or new topics added through future lesson batches.
  for (const lesson of registry.lessons || []) {
    if (groups.some(group => lesson.topicId === group.id || normalise(group.title) === normalise(lesson.topic))) continue;
    groups.push({
      id: lesson.topicId || normalise(lesson.topic).replace(/[^a-z0-9]+/g, '-'),
      title: lesson.topic,
      year: lesson.year,
      section: String(lesson.spec || '').split('.').slice(0, 2).join('.'),
      description: ''
    });
  }
  return groups;
}

function belongsToTopic(lesson, group) {
  return lesson.topicId ? lesson.topicId === group.id : normalise(lesson.topic) === normalise(group.title);
}

function buildLessonCard(lesson) {
  const card = node('a', 'pp-notes-topic');
  card.href = `${NOTES_LESSON_PAGE}?id=${encodeURIComponent(lesson.id)}`;
  card.append(
    node('span', 'pp-notes-topic__meta', `AQA ${lesson.spec} · ${yearLabel(lesson.year)}`),
    node('span', 'pp-notes-topic__title', lesson.title),
    node('span', 'pp-notes-topic__desc', lesson.description)
  );
  const footer = node('span', 'pp-notes-topic__footer');
  footer.append(node('span', '', lesson.estimatedMinutes ? `${lesson.estimatedMinutes} min read` : 'Study notes'));
  footer.append(node('strong', '', 'Read notes →'));
  card.append(footer);
  return card;
}

function buildTopicAccordion(group, lessons, isOpen, onToggle) {
  const details = node('details', 'pp-notes-accordion' + (lessons.length ? ' pp-notes-accordion--ready' : ''));
  const heading = node('summary');
  const sectionCode = node('span', 'pp-notes-accordion__number', group.section || '•');
  const titleArea = node('span', 'pp-notes-accordion__body');
  titleArea.append(
    node('span', 'pp-notes-accordion__meta', `${yearLabel(group.year)} · AQA ${group.section || ''}`),
    node('span', 'pp-notes-accordion__title', group.title)
  );
  if (group.description) titleArea.append(node('span', 'pp-notes-accordion__desc', group.description));
  const side = node('span', 'pp-notes-accordion__side');
  side.append(node('span', 'pp-notes-accordion__badge', lessons.length ? `${lessons.length} ${lessons.length === 1 ? 'lesson' : 'lessons'}` : 'In development'));
  const chevron = svgIcon('chevron');
  chevron.classList.add('pp-notes-chevron');
  side.append(chevron);
  heading.append(sectionCode, titleArea, side);
  const panel = node('div', 'pp-notes-accordion__panel');
  if (lessons.length) {
    const grid = node('div', 'pp-notes-lesson-grid');
    lessons.forEach(lesson => grid.append(buildLessonCard(lesson)));
    panel.append(grid);
  } else {
    const waiting = node('div', 'pp-notes-coming-soon');
    waiting.append(svgIcon('info'));
    const text = node('div');
    text.append(node('strong', '', 'Lessons in development'),
      node('p', '', 'This topic is part of the syllabus. Its lesson content has not been published yet.'));
    waiting.append(text);
    panel.append(waiting);
  }
  details.append(heading, panel);
  details.open = isOpen;
  details.addEventListener('toggle', () => onToggle(details.open));
  return details;
}

function initLibrary(registry) {
  const list = $('#notes-list');
  const counter = $('#notes-count');
  const search = $('#notes-search');
  const groups = getTopicGroups(registry);
  const published = (registry.lessons || []).filter(lesson => lesson.status === 'published');
  const lessonsByTopic = new Map(groups.map(group => [group.id, []]));
  for (const lesson of published) {
    const topic = groups.find(group => belongsToTopic(lesson, group));
    if (topic) lessonsByTopic.get(topic.id).push(lesson);
  }
  for (const items of lessonsByTopic.values()) items.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const expanded = new Map();
  let filter = 'all';

  const closeAllAccordions = () => {
    expanded.clear();
  };

  let returnState = null;
  try {
    const rawReturnState = sessionStorage.getItem('physicsProNotesReturn');
    if (rawReturnState && document.referrer && document.referrer.includes('notes-lesson.html')) {
      returnState = JSON.parse(rawReturnState);
    }
  } catch (error) {
    returnState = null;
  }

  if (returnState) {
    filter = ['1', '2', 'option'].includes(returnState.filter) ? returnState.filter : 'all';
    $all('[data-notes-filter]').forEach(button => {
      const active = button.dataset.notesFilter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  sessionStorage.removeItem('physicsProNotesReturn');

  const render = () => {
    const query = normalise(search.value);
    const fragment = document.createDocumentFragment();
    let matchedLessonCount = 0;
    let matchedGroupCount = 0;
    for (const group of groups) {
      if (filter !== 'all' && group.year !== filter) continue;
      const groupMatches = query !== '' && includesQuery([group.title, group.description, group.section, yearLabel(group.year)], query);
      const candidates = lessonsByTopic.get(group.id) || [];
      const lessons = query
        ? candidates.filter(lesson => groupMatches || includesQuery([lesson.title, lesson.topic, lesson.spec, lesson.description, ...(lesson.tags || []), ...(lesson.keywords || [])], query))
        : candidates;
      // Show unpopulated topics when browsing, but never fake a lesson card.
      if (query && !groupMatches && !lessons.length) continue;
      matchedGroupCount++;
      matchedLessonCount += lessons.length;
      const initialOpen = returnState && returnState.topicId === group.id;
      if (returnState && returnState.topicId === group.id) returnState = null;
      fragment.append(buildTopicAccordion(group, lessons, initialOpen, value => {
        if (!query) expanded.set(group.id, value);
      }));
    }
    counter.textContent = `${matchedLessonCount} ${matchedLessonCount === 1 ? 'lesson' : 'lessons'} · ${matchedGroupCount} ${matchedGroupCount === 1 ? 'topic' : 'topics'}`;
    if (!matchedGroupCount) {
      fragment.append(node('p', 'pp-notes-empty', 'No matching topics or published lessons. Try a different search or filter.'));
    }
    list.replaceChildren(fragment);
  };

  search.addEventListener('input', () => {
    closeAllAccordions();
    returnState = null;
    render();
  });
  // Fast search access without hijacking typing in other fields.
  document.addEventListener('keydown', event => {
    const tag = document.activeElement?.tagName;
    const isEditable = ['INPUT','TEXTAREA','SELECT'].includes(tag) || document.activeElement?.isContentEditable;
    if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey && !isEditable) {
      event.preventDefault();
      search.focus();
    } else if (event.key === 'Escape' && document.activeElement === search && search.value) {
      search.value = '';
      closeAllAccordions();
      returnState = null;
      render();
    }
  });
  $all('[data-notes-filter]').forEach(button => {
    button.addEventListener('click', () => {
      filter = button.dataset.notesFilter;
      closeAllAccordions();
      returnState = null;
      $all('[data-notes-filter]').forEach(other => {
        const active = button === other;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', String(active));
      });
      render();
    });
  });
  render();
}

function buildBlock(block) {
  let element;
  switch (block.type) {
    case 'paragraph': return node('p', '', block.text);
    case 'subheading': return node('h3', '', block.text);
    case 'numbered': {
      element = node('ol');
      (block.items || []).forEach(value => element.append(node('li', '', value)));
      return element;
    }
    case 'definition': {
      element = node('div', 'pp-lesson-definition');
      element.append(node('strong', '', block.term || 'Definition'), node('p', '', block.text));
      return element;
    }
    case 'divider': return node('hr', 'pp-lesson-divider');
    case 'bullets': {
      element = node('ul');
      (block.items || []).forEach(value => element.append(node('li', '', value)));
      return element;
    }
    case 'equation': {
      element = node('div', 'pp-lesson-equation');
      if (block.label) element.append(node('small', '', block.label));
      element.append(node('div', '', `\\[${block.latex}\\]`));
      return element;
    }
    case 'figure': {
      element = node('figure', 'pp-lesson-figure');
      const img = node('img');
      const imageFile = String(block.src || '');
      if (!imageFile.startsWith(NOTES_IMAGE_ROOT) || !/^[a-z0-9_-]+\.svg$/i.test(imageFile.slice(NOTES_IMAGE_ROOT.length))) {
        return node('p', 'pp-notes-empty', 'Diagram unavailable: invalid image reference.');
      }
      img.src = imageFile;
      img.alt = block.alt || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = block.width || 760;
      img.height = block.height || 360;
      element.append(img, node('figcaption', '', block.caption));
      return element;
    }
    case 'callout': {
      element = node('aside', 'pp-lesson-callout');
      element.append(node('strong', '', block.title), node('p', '', block.text));
      return element;
    }
    case 'table': {
      const wrapper = node('div', 'pp-lesson-compare-wrap');
      element = node('table', 'pp-lesson-compare');
      const headRow = node('tr');
      (block.headers || []).forEach(value => headRow.append(node('th', '', value)));
      const thead = node('thead'); thead.append(headRow); element.append(thead);
      const tbody = node('tbody');
      (block.rows || []).forEach(row => {
        const tr = node('tr');
        row.forEach(value => tr.append(node('td', '', value)));
        tbody.append(tr);
      });
      element.append(tbody); wrapper.append(element);
      return wrapper;
    }
    case 'example': {
      element = node('div', 'pp-lesson-example');
      element.append(node('h3', '', block.title), node('p', '', block.problem));
      const ol = node('ol');
      (block.steps || []).forEach(step => {
        const li = node('li');
        li.append(node('strong', '', step.title), node('span', '', step.detail));
        ol.append(li);
      });
      element.append(ol, node('p', 'pp-lesson-example__answer', `Answer: ${block.answer}`), node('p', '', block.meaning));
      return element;
    }
    default: return node('p', '', `Unsupported notes block: ${block.type}`);
  }
}

function renderLesson(data) {
  const shell = $('#lesson-shell');
  document.title = `Physics Pro | ${data.title}`;
  const header = node('header', 'pp-lesson-heading');
  const topline = node('div', 'pp-lesson-topline');
  const back = node('a', 'pp-lesson-back');
  back.href = NOTES_LIBRARY_PAGE;
  back.append(svgIcon('back'), node('span', '', 'All notes'));
  topline.append(back);
  if (data.readingMinutes) topline.append(node('span', 'pp-lesson-readtime', `${data.readingMinutes} min read`));
  const intro = node('div', 'pp-lesson-intro');
  intro.append(node('p', 'pp-notes-eyebrow', `AQA ${data.spec} · ${yearLabel(data.year)} · ${String(data.topic).toUpperCase()}`),
    node('h1', '', data.title), node('p', '', data.subtitle), node('div', 'pp-lesson-intro-rule'));
  header.append(topline, intro);

  const progress = node('div', 'pp-lesson-progress');
  progress.setAttribute('aria-hidden', 'true');
  const progressFill = node('div', 'pp-lesson-progress__fill');
  progress.append(progressFill);
  const toolbar = node('div', 'pp-lesson-tools');
  const toggle = node('button', 'pp-lesson-contents-toggle');
  toggle.type = 'button';
  toggle.id = 'contents-toggle';
  toggle.setAttribute('aria-controls', 'lesson-sidebar');
  toggle.append(svgIcon('contents'), node('span', 'pp-lesson-contents-toggle__label'));
  toolbar.append(toggle);

  const layout = node('div', 'pp-lesson-layout');
  const article = node('article', 'pp-lesson-article');
  const sidebar = node('aside', 'pp-lesson-sidebar');
  sidebar.id = 'lesson-sidebar';
  sidebar.setAttribute('aria-label', 'On this page');
  sidebar.append(node('h2', '', 'ON THIS PAGE'));
  const tocNav = node('nav');
  tocNav.setAttribute('aria-label', 'Lesson sections');
  sidebar.append(tocNav);
  const links = [];

  for (const section of data.sections || []) {
    const anchor = node('a', '', section.title);
    anchor.href = `#${encodeURIComponent(section.id)}`;
    tocNav.append(anchor);
    links.push(anchor);
    const sectionElement = node('section', 'pp-lesson-section');
    const sectionHeading = node('h2', '', section.title);
    sectionHeading.id = section.id;
    sectionElement.append(sectionHeading);
    (section.blocks || []).forEach(block => sectionElement.append(buildBlock(block)));
    article.append(sectionElement);
  }

  if (data.reviewStatus || (data.sources || []).length) {
    const source = node('p', 'pp-lesson-source', data.reviewStatus ? `${data.reviewStatus}. ` : '');
    if ((data.sources || []).length) source.append(document.createTextNode('Specification references: '));
    (data.sources || []).forEach((entry, index) => {
      if (index) source.append(document.createTextNode(' · '));
      const link = node('a', '', entry.name);
      link.href = entry.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      source.append(link);
    });
    article.append(source);
  }

  const finishWrap = node('div', 'pp-lesson-finish');
  const finishButton = node('button', 'pp-lesson-finish__button');
  finishButton.type = 'button';
  finishButton.textContent = 'Finish lesson';
  finishButton.addEventListener('click', () => {
    try {
      sessionStorage.setItem('physicsProNotesReturn', JSON.stringify({
        filter: data.year,
        topicId: data.topicId
      }));
    } catch (error) {
      console.warn('Could not save Notes return state:', error);
    }
    window.location.href = NOTES_LIBRARY_PAGE;
  });
  finishWrap.append(finishButton);
  article.append(finishWrap);

  const initialExpanded = !window.matchMedia?.('(max-width: 900px)').matches;
  function updateContents(expanded) {
    sidebar.hidden = !expanded;
    layout.classList.toggle('is-contents-collapsed', !expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    $('.pp-lesson-contents-toggle__label', toggle).textContent = expanded ? 'Hide contents' : 'Show contents';
  }
  toggle.addEventListener('click', () => updateContents(sidebar.hidden));
  const breakpoint = window.matchMedia?.('(max-width: 900px)');
  breakpoint?.addEventListener?.('change', event => updateContents(!event.matches));
  layout.append(article, sidebar);
  shell.replaceChildren(progress, header, toolbar, layout);
  let progressPending = false;
  const measureProgress = () => {
    progressPending = false;
    const top = window.scrollY || document.documentElement.scrollTop || 0;
    const start = article.getBoundingClientRect().top + top - 140;
    const end = article.getBoundingClientRect().bottom + top - window.innerHeight * .55;
    const ratio = end > start ? Math.max(0, Math.min(1, (top - start) / (end - start))) : 1;
    progressFill.style.transform = `scaleX(${ratio})`;
  };
  const requestProgress = () => {
    if (!progressPending) { progressPending = true; requestAnimationFrame(measureProgress); }
  };
  window.addEventListener('scroll', requestProgress, { passive: true });
  window.addEventListener('resize', requestProgress, { passive: true });
  requestProgress();
  updateContents(initialExpanded);

  const markCurrent = active => {
    links.forEach(link => {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  if (links.length) markCurrent(links[0]);
  links.forEach(link => {
    link.addEventListener('click', () => {
      markCurrent(link);
      // Mobile contents behave like an expandable dropdown above the lesson.
      if (window.matchMedia?.('(max-width: 900px)').matches) updateContents(false);
    });
  });
  if ('IntersectionObserver' in window && links.length) {
    const linkById = new Map(links.map(link => [decodeURIComponent(link.hash.slice(1)), link]));
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible.length) markCurrent(linkById.get(visible[0].target.id));
    }, { rootMargin: '-145px 0px -65% 0px', threshold: 0 });
    $all('.pp-lesson-section h2', article).forEach(heading => observer.observe(heading));
  }
  tryTypeset();
}

function tryTypeset() {
  const root = $('#lesson-shell');
  if (root && window.MathJax?.typesetPromise) {
    window.MathJax.typesetPromise([root]).catch(error => console.error('Notes MathJax:', error));
  }
}
document.addEventListener('pp-mathjax-ready', tryTypeset);

async function init() {
  const target = $('#notes-list') || $('#lesson-shell');
  if (!target) return;
  try {
    const registry = await readJson(`${NOTES_ROOT}${NOTES_INDEX}`);
    if (!Array.isArray(registry.lessons)) throw new Error('Invalid Notes lesson registry.');
    if ($('#notes-list')) initLibrary(registry);
    if ($('#lesson-shell')) {
      const id = new URLSearchParams(window.location.search).get('id');
      const lesson = registry.lessons.find(item => item.id === id && item.status === 'published');
      if (!lesson) throw new Error('This lesson is not published or could not be found.');
      if (!/^[a-z0-9_-]+\.json$/i.test(lesson.file)) throw new Error('The lesson file name is invalid.');
      const lessonData = await readJson(NOTES_ROOT + lesson.file);
      if (lessonData.id !== lesson.id || !Array.isArray(lessonData.sections)) {
        throw new Error('Lesson data does not match its index entry.');
      }
      renderLesson(lessonData);
    }
  } catch (error) {
    console.error('Physics Pro Notes:', error);
    showError(target, error.message, /load|fetch|registry/i.test(error.message));
  }
}
init();
