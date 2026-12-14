const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

class Element {
  constructor(id = '') {
    this.id = id; this.value = ''; this.textContent = ''; this.innerHTML = '';
    this.dataset = {}; this.handlers = {}; this.attributes = {}; this.style = {};
    this.classList = {
      values: new Set(),
      add: c => this.classList.values.add(c),
      remove: c => this.classList.values.delete(c),
      contains: c => this.classList.values.has(c),
      toggle: (c, force) => {
        const on = force === undefined ? !this.classList.values.has(c) : force;
        on ? this.classList.values.add(c) : this.classList.values.delete(c);
        return on;
      },
    };
  }
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); }
  dispatch(type, event = {}) {
    for (const fn of this.handlers[type] || []) fn({ preventDefault() {}, target: this, ...event });
  }
  showModal() { this.open = true; }
  close() { this.open = false; }
  querySelector(selector) { return selector === 'span' ? (this.span ||= new Element()) : null; }
  focus() {}
  reset() { this.value = ''; }
}

function makeApp(saved = new Map()) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const elements = Object.fromEntries(ids.map(key => [key, new Element(key)]));
  const navItems = [...html.matchAll(/<button class="nav-item([^\"]*)" data-view="([^"]+)"/g)].map(m => {
    const el = new Element(); el.dataset.view = m[2]; return el;
  });
  const viewTabs = [...html.matchAll(/<button class="view-tab([^\"]*)" data-tab="([^"]+)"/g)].map(m => {
    const el = new Element(); el.dataset.tab = m[2]; return el;
  });
  const closeButtons = [...html.matchAll(/<button[^>]*data-close(?:[ =]|>)/g)].map(() => new Element());
  const categoryCloseButtons = [...html.matchAll(/<button[^>]*data-category-close(?:[ =]|>)/g)].map(() => new Element());
  const docHandlers = {};
  const document = {
    body: new Element(), activeElement: { tagName: 'BODY' },
    getElementById: key => elements[key],
    querySelector: selector => selector === '.task-list' ? elements['task-list'] : null,
    querySelectorAll: selector => ({
      '.nav-item': navItems, '.view-tab': viewTabs,
      '[data-close]': closeButtons, '[data-category-close]': categoryCloseButtons,
    })[selector] || [],
    addEventListener: (type, fn) => { (docHandlers[type] ||= []).push(fn); },
  };
  elements['status-filter'].value = 'all'; elements['category-filter'].value = 'all'; elements['priority-filter'].value = 'all';
  elements['task-priority'].value = 'medium'; elements['task-category'].value = 'Work';
  const localStorage = {
    getItem: k => saved.has(k) ? saved.get(k) : null,
    setItem: (k, v) => saved.set(k, String(v)),
  };
  const context = { document, localStorage, console, Date, Math, String, JSON, setTimeout: () => 1, clearTimeout() {}, innerWidth: 1024,
    crypto: { randomUUID: () => 'task-id-1' } };
  vm.runInNewContext(appSource, context, { filename: 'app.js' });
  return { elements, navItems, viewTabs, saved };
}

test('creates, completes, edits, deletes, and persists a task', () => {
  const app = makeApp(); const e = app.elements;
  assert.equal(e['pending-count'].textContent, 0);
  e['new-task'].dispatch('click');
  e['task-title'].value = 'Prepare launch'; e['task-notes'].value = 'Review checklist';
  e['task-category'].value = 'Work'; e['task-priority'].value = 'high'; e['task-deadline'].value = '2026-12-20';
  e['task-form'].dispatch('submit');
  let tasks = JSON.parse(app.saved.get('daymark.tasks.v1'));
  assert.equal(tasks.length, 1); assert.equal(tasks[0].title, 'Prepare launch'); assert.equal(tasks[0].priority, 'high');
  assert.match(e['task-list'].innerHTML, /Prepare launch/); assert.equal(e['pending-count'].textContent, 1);

  const row = { dataset: { id: tasks[0].id } };
  const checkTarget = { closest: selector => selector === '.task-row' ? row : selector === '.task-check' ? {} : null };
  e['task-list'].dispatch('click', { target: checkTarget });
  assert.equal(JSON.parse(app.saved.get('daymark.tasks.v1'))[0].completed, true);
  assert.equal(e['completed-count'].textContent, 1);

  const editTarget = { closest: selector => selector === '.task-row' ? row : selector === '.edit-task' ? {} : null };
  e['task-list'].dispatch('click', { target: editTarget });
  assert.equal(e['task-title'].value, 'Prepare launch');
  e['task-title'].value = 'Launch checklist'; e['task-form'].dispatch('submit');
  tasks = JSON.parse(app.saved.get('daymark.tasks.v1'));
  assert.equal(tasks[0].title, 'Launch checklist'); assert.equal(tasks[0].completed, true);

  const deleteTarget = { closest: selector => selector === '.task-row' ? row : selector === '.delete-task' ? {} : null };
  e['task-list'].dispatch('click', { target: deleteTarget });
  assert.equal(JSON.parse(app.saved.get('daymark.tasks.v1')).length, 0);
  assert.equal(e['completed-count'].textContent, 0);
});

test('creates categories and filters tasks by search text', () => {
  const app = makeApp(); const e = app.elements;
  e['add-category'].dispatch('click'); e['category-name'].value = 'Side project'; e['category-form'].dispatch('submit');
  assert.ok(JSON.parse(app.saved.get('daymark.categories.v1')).includes('Side project'));
  e['new-task'].dispatch('click'); e['task-title'].value = 'Sketch a landing page'; e['task-category'].value = 'Side project'; e['task-form'].dispatch('submit');
  assert.equal(e['visible-count'].textContent, 1);
  e['search'].value = 'no match'; e['search'].dispatch('input');
  assert.equal(e['visible-count'].textContent, 0);
  assert.equal(e['empty-title'].textContent, 'No tasks found');
});

test('shows overdue tasks in dashboard and overdue filter', () => {
  const stored = new Map([['daymark.tasks.v1', JSON.stringify([{ id:'late', title:'Past due', category:'Work', priority:'medium', deadline:'2000-01-01', completed:false }])]]);
  const app = makeApp(stored), e = app.elements;
  assert.equal(e['overdue-count'].textContent, 1);
  e['status-filter'].value = 'overdue'; e['status-filter'].dispatch('change');
  assert.match(e['task-list'].innerHTML, /Past due/);
});

