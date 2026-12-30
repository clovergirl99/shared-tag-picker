import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

const frontend = readFileSync(new URL('../frontend.js', import.meta.url), 'utf8');
const summary = (id, extra = {}) => ({ id, name: 'Alex', tags: [], ...extra });
function card({ id, src = '', name = 'Alex', row = false } = {}) {
  return `<div class="${row ? '_row_test' : '_card_test'}"><div class="${row ? '_avatar_test' : '_imageWrap_test'}"><img src="${src}" alt="${name}"></div>${id ? `<span data-spindle-mount="character_browser_card_actions" data-spindle-scope="character-card:${id}:actions"></span>` : ''}<div class="_info_test"><span class="_name_test">${name}</span></div></div>`;
}
function deferred() {
  let resolve;
  const promise = new Promise(yes => { resolve = yes; });
  return { promise, resolve };
}
async function settle() { await tick(); await tick(); }
async function harness(characters, html, detail = id => ({ ...characters.find(item => item.id === id), creator_notes: `Notes ${id}` }), settings = {}, editor) {
  const { document, window } = parseHTML(`<html><body><div class="_browser_test">${html}</div></body></html>`);
  Object.defineProperty(document, 'baseURI', { value: 'http://lumiverse.test/' });
  window.setTimeout = setTimeout; window.clearTimeout = clearTimeout;
  const events = new Map(), requests = [];
  let observer;
  const context = {
    document, window, console, URL, queueMicrotask,
    Node: window.Node, HTMLElement: window.HTMLElement,
    HTMLDivElement: window.HTMLDivElement, HTMLInputElement: window.HTMLInputElement,
    localStorage: { getItem: () => null, setItem() {} },
    MutationObserver: class { constructor(callback) { observer = callback; } observe() {} disconnect() {} },
    fetch: async path => {
      requests.push(path);
      let body;
      if (path === '/api/v1/characters/tags') body = [...new Set(characters.flatMap(c => c.tags))].map(tag => ({tag, count: characters.filter(c => c.tags.includes(tag)).length}));
      else if (path.startsWith('/api/v1/characters?')) body = { data: characters, total: characters.length };
      else if (path.startsWith('/api/v1/characters/')) body = await detail(decodeURIComponent(path.split('/').at(-1)));
      else throw Error(`Unexpected request: ${path}`);
      return { ok: true, json: async () => body };
    },
    ctx: {
      ui: { characterEditor: editor },
      settings: { get: async key => settings[key], set: async (key, value) => { settings[key] = value; } },
      dom: {
        addStyle: () => () => {},
        inject(target, html, position) { const wrapper = document.createElement('div'); wrapper.dataset.spindleExt = 'shared_tag_picker'; wrapper.innerHTML = html; target.insertAdjacentElement(position, wrapper); return wrapper; },
        uninject: wrapper => wrapper.remove(),
      },
      events: { on(type, fn) { events.set(type, fn); return () => events.delete(type); } },
    },
  };
  const source = frontend.replace(/export\s*\{\s*setup(?:\s*,\s*createMessageNotes)?\s*\};?\s*$/, '');
  const destroy = runInNewContext(source + '\nsetup(ctx);', context);
  await settle();
  return {
    document, requests, destroy,
    window,
    notes: () => [...document.querySelectorAll('.stp-card-notes')].map(item => item.textContent),
    changed: async () => { observer(); await settle(); },
    edited: async () => { events.get('CHARACTER_EDITED')(); await settle(); },
  };
}

test('custom card descriptions reuse the notes markup and keep creator notes unchanged', async () => {
  const records = [summary('a'), summary('b')];
  const details = {
    a: { id: 'a', creator_notes: 'Original author notes', extensions: { shared_tag_picker: { card_description: '<b>My card blurb</b> **here**' } } },
    b: { id: 'b', creator_notes: 'Notes B' },
  };
  const h = await harness(records, card({id:'a'}) + card({id:'b'}), id => details[id]);
  assert.deepEqual(h.notes(), ['My card blurb here', 'Notes B']);
  assert.equal(details.a.creator_notes, 'Original author notes');
  assert.equal(h.document.querySelectorAll('.stp-card-extra .stp-card-notes').length, 2);
  h.destroy();
});

function editorFixture() {
  let state = {open:true,characterId:'a',activeTabId:'identity',extensions:{unrelated:{keep:true},shared_tag_picker:{another:'keep',card_description:'Existing blurb'}}};
  let listener, flushes = 0, failure = false;
  return {
    api: {
      getState: () => state,
      onChange(fn) { listener = fn; return () => { listener = null; }; },
      updateExtensions(fn) { state = {...state,extensions:fn(state.extensions)}; listener?.(state); },
      async flush() { flushes++; if (failure) throw new Error('Offline'); },
    },
    change(next) { state = {...state,...next}; listener?.(state); },
    state: () => state,
    flushes: () => flushes,
    fail: value => { failure=value; },
  };
}
const identityEditorHtml = '<div><div class="_tabs_test"><span data-spindle-mount="character_editor_tab" data-spindle-scope="character-editor:a:tab"></span></div><div class="_tabContent_test"><div class="_fieldGroup_test"><span class="_fieldLabel_test">Creator Notes</span><span class="_fieldHelper_test">Original helper</span><textarea class="_fieldTextarea_test">Original creator notes</textarea></div></div></div>';

test('Identity field saves only its namespaced extension field, refreshes previews and reopens', async () => {
  const editor = editorFixture();
  const records = [summary('a')];
  const h = await harness(records, identityEditorHtml+card({id:'a'}), () => ({...records[0],creator_notes:'Original creator notes',extensions:editor.state().extensions}), {}, editor.api);
  const input = h.document.querySelector('.stp-card-description-input');
  assert.equal(input.value, 'Existing blurb');
  assert.ok(input.classList.contains('_fieldTextarea_test'));
  input.value = 'My new preview';
  input.dispatchEvent(new h.window.Event('input'));
  input.dispatchEvent(new h.window.Event('blur'));
  await settle();
  assert.deepEqual(structuredClone(editor.state().extensions),{unrelated:{keep:true},shared_tag_picker:{another:'keep',card_description:'My new preview'}});
  assert.equal(h.document.querySelector('textarea:not(.stp-card-description-input)').value, 'Original creator notes');
  assert.deepEqual(h.notes(), ['My new preview']);
  assert.equal(h.document.querySelector('.stp-card-description-actions [role="status"]').textContent,'Saved');
  await h.changed(); await h.changed();
  assert.equal(h.document.querySelectorAll('.stp-card-description-input').length,1);
  editor.change({activeTabId:'core'}); await settle();
  assert.equal(h.document.querySelectorAll('.stp-card-description-input').length,0);
  editor.change({activeTabId:'identity'}); await settle();
  assert.equal(h.document.querySelector('.stp-card-description-input').value,'My new preview');
  input.value = 'stale'; // An old detached field cannot mutate the next character.
  editor.change({characterId:'b',extensions:{}}); await settle();
  input.dispatchEvent(new h.window.Event('blur')); await settle();
  assert.deepEqual(editor.state().extensions,{});
  h.destroy();
  assert.equal(h.document.querySelectorAll('.stp-card-description-field').length,0);
});

test('blank description restores Creator Notes; failed saves can be retried', async () => {
  const editor = editorFixture();
  const h = await harness([summary('a')],identityEditorHtml+card({id:'a'}),()=>({id:'a',creator_notes:'Original notes',extensions:editor.state().extensions}),{},editor.api);
  const input=h.document.querySelector('.stp-card-description-input');
  editor.fail(true);
  input.value='';input.dispatchEvent(new h.window.Event('input'));input.dispatchEvent(new h.window.Event('blur'));await settle();
  assert.match(h.document.querySelector('.stp-card-description-actions [role="status"]').textContent,/Could not save/);
  editor.fail(false);h.document.querySelector('.stp-card-description-actions button').click();await settle();
  assert.equal(h.document.querySelector('.stp-card-description-actions [role="status"]').textContent,'Saved');
  assert.deepEqual(h.notes(),['Original notes']);
  assert.ok(editor.flushes()>=2);
  h.destroy();
});

test('a pending old detail response cannot replace a newly saved card description', async () => {
  const editor=editorFixture(), pending=deferred();
  let calls=0;
  const h=await harness([summary('a')],identityEditorHtml+card({id:'a'}),()=>++calls===1?pending.promise:{id:'a',creator_notes:'Author notes',extensions:editor.state().extensions},{},editor.api);
  const input=h.document.querySelector('.stp-card-description-input');
  input.value='Newest preview';input.dispatchEvent(new h.window.Event('input'));input.dispatchEvent(new h.window.Event('blur'));await settle();
  pending.resolve({id:'a',creator_notes:'Old author notes',extensions:{}});await settle();
  assert.deepEqual(h.notes(),['Newest preview']);
  h.destroy();
});

test('same-name cards load separate creator notes by character ID', async () => {
  const h = await harness([summary('a'), summary('b')], card({ id: 'a' }) + card({ id: 'b' }));
  assert.deepEqual(h.notes(), ['Notes a', 'Notes b']);
  assert.ok(h.requests.includes('/api/v1/characters/a'));
  assert.ok(h.requests.includes('/api/v1/characters/b'));
  h.destroy();
});

function ikarusCard(id, list = false) {
  return list ? `<div class="icm-lrow" data-icm-id="${id}"><div class="icm-lbody"><div class="icm-lname">Alex</div></div></div>` : `<div class="icm-card" data-icm-id="${id}"><div class="icm-thumb"></div><div class="icm-cname">Alex</div><div class="icm-cmeta"><span class="icm-pill">Angst</span></div></div>`;
}
for (const list of [false, true]) test(`Ikarus ${list ? 'list rows' : 'cards'} use stable IDs, plain creator notes, categorized colors, and no duplicate injections`, async () => {
  const records = [summary('a', {tags: ['Yandere','Angst']}), summary('b', {tags:['Angst']})];
  const settings = {'tags:categories': [{id:'genre',name:'Genre',tags:['Angst'],color:'#aabbcc'},{id:'type',name:'Character Type',tags:['Yandere'],color:'#112233'}]};
  const h = await harness(records, `<div class="icm">${ikarusCard('a',list)}${ikarusCard('b',list)}</div>`, id => ({id,creator_notes:`<b>Notes ${id}</b> **plain**`}), settings);
  assert.deepEqual(h.notes(), ['Notes a plain','Notes b plain']);
  assert.equal(h.document.querySelector('.stp-card-tag').getAttribute('style'),'--stp-tag-color:#aabbcc');
  assert.equal(h.document.querySelectorAll('.stp-card-divider').length,1);
  await h.changed(); await h.changed();
  assert.equal(h.document.querySelectorAll('.stp-card-extra').length,2);
  h.document.querySelector('.icm').innerHTML = ikarusCard('b',list);
  await h.changed();
  assert.deepEqual(h.notes(),['Notes b plain']);
  assert.equal(h.requests.filter(path=>path==='/api/v1/characters/b').length,1,'panel repaint uses cached details');
  h.destroy();
  assert.equal(h.document.querySelectorAll('.stp-card-extra, [data-stp-replaced-tag]').length,0);
});

test('Ikarus reused card ID never accepts a late same-name creator note', async () => {
  const pending = deferred();
  const h = await harness([summary('a'),summary('b')], `<div class="icm">${ikarusCard('a')}</div>`, id=>id==='a'?pending.promise:{id,creator_notes:'Notes B'});
  h.document.querySelector('[data-icm-id]').dataset.icmId='b';
  await h.changed();
  pending.resolve({id:'a',creator_notes:'Wrong A'}); await settle();
  assert.deepEqual(h.notes(),['Notes B']);
  h.destroy();
});

test('Ikarus library survives toolbar rebuilds and settings without accumulating headers', async () => {
  const toolbar = '<div class="icm-toolbar"><input type="search" class="icm-search"></div><div class="icm-tools"></div>';
  const h = await harness([summary('a', {tags:['Angst']})], `<div class="icm">${toolbar}${ikarusCard('a')}</div>`);
  for (let i=0;i<5;i++) {
    h.document.querySelector('.icm').innerHTML=toolbar+ikarusCard('a'); await h.changed();
    assert.equal(h.document.querySelectorAll('.stp-library').length,1);
    assert.equal(h.document.querySelector('.stp-filter-tag').textContent,'Angst');
  }
  h.document.querySelector('.icm').innerHTML='<div class="icm-settingshead">Settings</div>'; await h.changed();
  assert.equal(h.document.querySelectorAll('.stp-library').length,0);
  h.document.querySelector('.icm').innerHTML=toolbar+ikarusCard('a'); await h.changed();
  assert.equal(h.document.querySelectorAll('.stp-library').length,1);
  h.destroy();
  assert.equal(h.document.querySelectorAll('.stp-library').length,0);
});

test('native and Ikarus libraries coexist and share the Hide/Show preference', async () => {
  const native='<div data-spindle-drawer-tab="characters"><div><div><button><svg class="lucide-chevron-down"></svg></button></div></div></div>';
  const ikarus='<div class="icm"><div class="icm-toolbar"><input type="search" class="icm-search"></div><div class="icm-tools"></div></div>';
  const h=await harness([summary('a',{tags:['Angst']})],native+ikarus);
  assert.equal(h.document.querySelectorAll('.stp-library').length,2);
  h.document.querySelector('.stp-toggle').click();
  assert.deepEqual([...h.document.querySelectorAll('.stp-library')].map(e=>e.dataset.hidden),['true','true']);
  await h.changed();
  assert.equal(h.document.querySelectorAll('.stp-library').length,2);
  h.destroy();
  assert.equal(h.document.querySelectorAll('.stp-library').length,0);
});

test('list rows with duplicate names resolve unique original and cropped image IDs', async () => {
  const h = await harness([
    summary('a', { image_id: 'original-a' }),
    summary('b', { image_id: 'original-b', extensions: { avatar_crop_image_id: 'crop-b' } }),
  ], card({ row: true, src: '/api/v1/images/original-a?size=sm' }) + card({ row: true, src: '/api/v1/images/crop-b?size=sm' }));
  assert.deepEqual(h.notes(), ['Notes a', 'Notes b']);
  h.destroy();
});

test('legacy character avatar URLs and explicit data-character-id identify duplicates', async () => {
  const h = await harness([summary('a'), summary('b')], card({ row: true, src: '/api/v1/characters/a/avatar?size=sm' }) + card().replace('class="_card_test"', 'class="_card_test" data-character-id="b"'));
  assert.deepEqual(h.notes(), ['Notes a', 'Notes b']);
  h.destroy();
});

test('ambiguous names and shared images never guess another card\'s notes', async () => {
  const h = await harness([summary('a', { image_id: 'shared' }), summary('b', { image_id: 'shared' })], card({ src: '/api/v1/images/shared' }) + card({ src: '/missing.png' }));
  assert.deepEqual(h.notes(), []);
  h.destroy();
});

test('an unknown explicit ID cannot fall back to a unique matching name', async () => {
  const h = await harness([summary('a')], card({ id: 'unknown' }) + card({ src: '/api/v1/characters/unknown/avatar' }));
  assert.deepEqual(h.notes(), []);
  h.destroy();
});

test('a unique legacy name still displays notes when no ID is exposed', async () => {
  const h = await harness([summary('a')], card());
  assert.deepEqual(h.notes(), ['Notes a']);
  h.destroy();
});

test('reused card elements replace old notes and ignore late results for the previous character', async () => {
  const pending = deferred();
  const h = await harness([summary('a'), summary('b')], card({ id: 'a' }), id => id === 'a' ? pending.promise : { id, creator_notes: 'Correct B notes' });
  h.document.querySelector('[data-spindle-scope]').dataset.spindleScope = 'character-card:b:actions';
  await h.changed();
  assert.deepEqual(h.notes(), ['Correct B notes']);
  pending.resolve({ id: 'a', creator_notes: 'Late A notes' }); await settle();
  assert.deepEqual(h.notes(), ['Correct B notes']);
  assert.equal(h.document.querySelectorAll('.stp-card-extra').length, 1);
  h.destroy();
});

test('a refresh prevents an old detail response from replacing newer creator notes', async () => {
  const old = deferred(); let calls = 0;
  const h = await harness([summary('a')], card({ id: 'a' }), () => ++calls === 1 ? old.promise : { id: 'a', creator_notes: 'Updated notes' });
  await h.edited();
  assert.deepEqual(h.notes(), ['Updated notes']);
  old.resolve({ id: 'a', creator_notes: 'Stale notes' }); await settle();
  assert.deepEqual(h.notes(), ['Updated notes']);
  h.destroy();
});

test('a detail response for a different ID never appears on the requested card', async () => {
  const h = await harness([summary('a')], card({ id: 'a' }), () => ({ id: 'b', creator_notes: 'Wrong card notes' }));
  assert.deepEqual(h.notes(), ['Creator notes unavailable']);
  h.destroy();
});

test('list previews strip HTML and Markdown without modifying saved creator notes', async () => {
  const original = '# Creator notes\n\n<b>Bold</b> and **strong**, *emphasis*, __bold__, _italic_, ~~old~~ and `code`.\n\n[Read more](https://example.com)\n\n<div>First line<br>Second &amp; third</div>';
  const record = summary('a', { creator_notes: original });
  const before = structuredClone(record);
  const pending = deferred();
  const h = await harness([record], card({ id: 'a' }), () => pending.promise);
  const expected = 'Creator notes\n\nBold and strong, emphasis, bold, italic, old and code.\n\nRead more\n\nFirst line\nSecond & third';
  assert.deepEqual(h.notes(), [expected], 'summary preview is plain text');
  pending.resolve({ ...record }); await settle();
  assert.deepEqual(h.notes(), [expected], 'fetched detail is plain text too');
  assert.deepEqual(record, before, 'stored notes are untouched');
  assert.equal(h.document.querySelector('.stp-card-notes').querySelector('b, a'), null);
  h.destroy();
});

for (const [name, raw, expected] of [
  ['HTML blocks and entities', '<p>Hello&nbsp;<b>world</b></p><p>Next &lt; 3</p>', 'Hello world\n\nNext < 3'],
  ['escaped HTML', '&lt;b&gt;Hello&lt;/b&gt; &amp; welcome', 'Hello & welcome'],
  ['hidden HTML content', 'Hi<script>doNotRun()</script><style>.x{color:red}</style><!-- hidden --> there', 'Hi there'],
  ['images and links', '![Portrait](https://example.com/a.png) [Website](https://example.com/path_(detail))', 'Portrait Website'],
  ['reference links', '[Website][site]\n\n[site]: https://example.com', 'Website'],
  ['lists and quotes', '> Quote\n- One\n- [x] Two\n1. Three', 'Quote\nOne\nTwo\nThree'],
  ['fenced code', '```html\n<b>Hello</b>\n```', 'Hello'],
  ['ordinary underscores and autolinks', 'snake_case and https://example.com/my_file <https://example.com>', 'snake_case and https://example.com/my_file https://example.com'],
  ['escaped punctuation', '\\*literal\\* and **bold**', '*literal* and bold'],
  ['formatting-only notes', '<b></b>\n---\n<style>hidden</style>', 'No creator notes'],
]) {
  test(`creator-note plain text: ${name}`, async () => {
    const h = await harness([summary('a')], card({ id: 'a' }), () => ({ id: 'a', creator_notes: raw }));
    assert.deepEqual(h.notes(), [expected]);
    h.destroy();
  });
}
