import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { parseHTML } from 'linkedom';
import { createMessageNotes } from '../frontend.js';

function harness(fetchDetail, { enabled = true, defaultOpen = false, id = 'a', explicitId = '' } = {}) {
  const { document, window } = parseHTML(`<html><body><article data-component="BubbleMessage" data-part="character" ${explicitId ? `data-character-id="${explicitId}"` : ''}><div class="_headerLeft_test"><div class="_metaWrap_test"></div></div></article></body></html>`);
  globalThis.document = document;
  globalThis.getComputedStyle = () => ({ getPropertyValue: key => (key === '--ag-display-notes-enabled' ? enabled : defaultOpen) ? '1' : '' });
  const active = { characterId: id };
  let injections = 0;
  const api = createMessageNotes({ getActiveChat: () => active, dom: {
    inject(target, html) { injections++; const wrapper = document.createElement('div'); wrapper.innerHTML = html; target.append(wrapper); return wrapper; },
    uninject: wrapper => wrapper.remove(),
  } }, { fetchDetail });
  const details = () => document.querySelector('details');
  return { api, active, document, root: document.querySelector('article'), details,
    body: () => document.querySelector('.stp-message-notes-body')?.textContent,
    injections: () => injections,
    async open() { details().open = true; details().dispatchEvent(new window.Event('toggle')); await tick(); await tick(); },
    close() { details().open = false; details().dispatchEvent(new window.Event('toggle')); },
  };
}

test('opt-in only, deduplicated scans, custom description, lazy fetch and no dialog', async () => {
  let calls = 0;
  const h = harness(async id => { calls++; return { id, creator_notes:'Original', extensions:{shared_tag_picker:{card_description:'**Custom**\n\nSecond paragraph<script>bad()</script>'}} }; });
  try {
    for(let i=0;i<200;i++) h.api.scan();
    assert.equal(h.injections(),1); assert.equal(calls,0);
    assert.equal(h.details().querySelector('summary').textContent,'Synopsis');
    await h.open(); assert.equal(calls,1); assert.equal(h.body(),'Custom\n\nSecond paragraph');
    h.close(); await h.open(); assert.equal(calls,1);
    assert.equal(h.document.querySelector('dialog'),null);
  } finally { h.api.dispose(); }
  assert.equal(h.details(),null);
  const off = harness(async()=>assert.fail('disabled theme must not fetch'),{enabled:false});
  try { off.api.scan(); assert.equal(off.injections(),0); } finally {off.api.dispose();}
});

test('blank custom description falls back to Creator Notes and error can retry', async () => {
  let calls=0;
  const h=harness(async id=>{if(++calls===1) throw Error('network');return{id,creator_notes:'<p>Fallback</p>',extensions:{shared_tag_picker:{card_description:'  '}}};});
  try {h.api.scan();await h.open();assert.match(h.body(),/Could not load/);h.close();await h.open();assert.equal(h.body(),'Fallback');assert.equal(calls,2);}finally{h.api.dispose();}
});

test('chat changes and disposal reject stale same-name character responses',async()=>{
  let finish;const h=harness(()=>new Promise(resolve=>{finish=resolve}));
  h.api.scan();h.details().open=true;h.details().dispatchEvent(new h.document.defaultView.Event('toggle'));await tick();
  h.active.characterId='b';h.api.invalidate();h.api.scan();
  finish({id:'a',name:'Alex',creator_notes:'Wrong character'});await tick();await tick();
  assert.equal(h.body(),'');assert.equal(Boolean(h.details().open),false);
  h.api.dispose();assert.equal(h.details(),null);
});

test('explicit character IDs win over active character and wrong-ID payloads never render',async()=>{
  const ids=[];const h=harness(async id=>{ids.push(id);return{id:'wrong',creator_notes:'Never display'}},{explicitId:'group-speaker'});
  try{h.api.scan();await h.open();assert.deepEqual(ids,['group-speaker']);assert.match(h.body(),/Could not load/);assert.doesNotMatch(h.body(),/Never display/);}finally{h.api.dispose();}
});

test('character edits invalidate cached descriptions while keeping disclosure open',async()=>{
  let text='Before';const h=harness(async id=>({id,extensions:{shared_tag_picker:{card_description:text}}}));
  try{h.api.scan();await h.open();assert.equal(h.body(),'Before');text='After';h.api.invalidate('a');await tick();await tick();assert.equal(h.body(),'After');assert.equal(h.details().open,true);}finally{h.api.dispose();}
});

test('themes can request notes initially expanded while preserving user collapse', async()=>{
  const h=harness(async id=>({id,creator_notes:'Notes'}),{defaultOpen:true});
  try{h.api.scan();assert.equal(h.details().open,true);await h.open();assert.equal(h.body(),'Notes');h.close();h.api.scan();assert.equal(h.details().open,false);assert.equal(h.injections(),1);}finally{h.api.dispose();}
});
