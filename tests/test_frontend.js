/* Node-only smoke test for filtering, quiz insertion, answer gate, navigation.
   This is NOT a substitute for real browser/YouTube testing. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.resolve(__dirname, '..');
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {};
    this.dataset = {}; this.style = {}; this.attributes = {}; this.disabled = false;
    this.parent = null; this.hidden = false; this._text = ''; this.value = '';
    this.className = '';
    this.classList = {
      toggle: (name, on) => { const words = new Set(this.className.split(/\s+/).filter(Boolean));
        if (on) words.add(name); else words.delete(name); this.className = [...words].join(' '); },
      contains: name => this.className.split(/\s+/).filter(Boolean).includes(name),
      add: name => { this.className += ` ${name}`; },
      remove: name => { this.className = this.className.split(' ').filter(x => x !== name).join(' '); }
    };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent || '').join(''); }
  set innerHTML(v) { this._text = String(v); }
  append(...items) { for (const item of items) { item.parent = this; this.children.push(item); } }
  replaceChildren(...items) { this.children = []; this._text = ''; this.append(...items); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, preventDefault() {}, ...event }); }
  setAttribute(key, value) { this.attributes[key] = value; }
  getAttribute(key) { return this.attributes[key] ?? null; }
  contains(other) { return this === other || this.children.some(child => child.contains(other)); }
  get isConnected() { return true; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); }
  closest(selector) { if (selector === '[data-year]') return this.dataset.year ? this : null; return null; }
  querySelectorAll(selector) {
    const results = [];
    const matches = node => selector === '[data-year]' ? !!node.dataset.year :
      selector.startsWith('.') ? node.className.split(' ').includes(selector.slice(1)) : false;
    const walk = node => { for (const child of node.children) { if (matches(child)) results.push(child); walk(child); } };
    walk(this); return results;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  add(option) { this.append(option); }
}
const ids = ['ql-track','ql-player-frame','ql-position','ql-prev','ql-next','ql-year-tabs',
  'ql-topic-picker','ql-topic-toggle','ql-topic-menu','ql-topic-options','ql-topic-clear','ql-topic-done',
  'ql-topic-select','ql-reset','ql-status','ql-current-title','ql-current-meta','ql-answered','ql-correct',
  'ql-quiz-toggle','ql-quiz-body','ql-quiz-count','ql-video-count','ql-video-progress',
  'ql-panel-heading','ql-panel-description'];
const nodes = Object.fromEntries(ids.map(id => [id, new Element()]));
for (const year of ['all','year1','year2','options']) {
  const button = new Element('button'); button.dataset.year = year; nodes['ql-year-tabs'].append(button);
}
const document = {
  getElementById: id => nodes[id], createElement: tag => new Element(tag),
  addEventListener() {}, head: new Element('head'), activeElement: new Element('body')
};
const context = {
  document, console, Option: class extends Element { constructor(label, value) { super('option'); this.textContent = label; this.value = value; } },
  window: { matchMedia: () => ({ matches: true }), innerWidth: 1280, addEventListener() {} },
  location: { protocol: 'http:', origin: 'http://localhost:8000' },
  fetch: async file => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')) }),
  setTimeout, clearTimeout, requestAnimationFrame: fn => fn(),
};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/quick-learn.js'), 'utf8'), context);
setTimeout(() => {
  try {
    assert.equal(nodes['ql-position'].textContent, '1 / 21');
    assert.match(nodes['ql-current-title'].textContent, /SI units/);

    nodes['ql-quiz-toggle'].dispatch('click');
    assert.equal(nodes['ql-quiz-toggle'].getAttribute('aria-expanded'), 'true');
    const choices = nodes['ql-quiz-body'].querySelectorAll('.ql-quiz-option');
    assert.equal(choices.length, 4); // Each MCQ has four options; the panel has five sequential MCQs.
    choices[0].dispatch('click');
    assert.equal(nodes['ql-answered'].textContent, '1');

    nodes['ql-quiz-toggle'].dispatch('click');
    assert.equal(nodes['ql-quiz-toggle'].getAttribute('aria-expanded'), 'false');

    nodes['ql-next'].dispatch('click');
    assert.equal(nodes['ql-position'].textContent, '2 / 21', 'Next Video works without an unanswered recap');
    nodes['ql-next'].dispatch('click');
    assert.equal(nodes['ql-position'].textContent, '3 / 21', 'The first recap follows each pair of videos');

    const year2 = nodes['ql-year-tabs'].children.find(b => b.dataset.year === 'year2');
    nodes['ql-year-tabs'].dispatch('click', { target: year2 });
    assert.equal(nodes['ql-position'].textContent, '1 / 6', 'Year 2 has 4 videos and 2 recaps');
    nodes['ql-reset'].dispatch('click');
    assert.equal(nodes['ql-position'].textContent, '1 / 21');
    console.log('PASS: V5 21-slide feed, optional 5-MCQ panel, skip navigation, recaps and filters');
  } catch (error) { console.error(error); process.exitCode = 1; }
}, 30);
