const {chromium}=require('playwright-core');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let cards;
const html=`<!doctype html><style>
body{background:#111;color:#eee;font:14px sans-serif;margin:14px}._fieldGroup_test{display:flex;flex-direction:column;gap:8px;padding:14px;border:1px solid #777;margin:12px 0}._fieldLabel_test{color:#eda8cc;font-weight:bold}._fieldHelper_test{font-size:12px}._fieldTextarea_test{background:#181018;color:#eda8cc;border:1px solid #aaa;padding:8px;font:inherit;box-sizing:border-box;width:100%}.stp-card-notes{color:rgb(231, 170, 204)!important;font-size:15px!important}
</style><body><div><div><span data-spindle-mount="character_editor_tab" data-spindle-scope="character-editor:a:tab"></span></div><div class="_tabContent_test"><div class="_fieldGroup_test"><span class="_fieldLabel_test">Creator Notes</span><span class="_fieldHelper_test">Notes from the creator about how to use the character.</span><textarea class="_fieldTextarea_test">Original notes A</textarea></div></div></div><div class="_browser_test">${['a','b'].map(id=>'<div class="_card_test" data-character-id="'+id+'"><div class="_info_test"><b>Alex</b></div></div>').join('')}</div><script type="module">
import{setup}from'/frontend.js';
const api=async(path,init)=>{const response=await fetch(path,init);return response.json()};
let state={open:true,characterId:'a',activeTabId:'identity',extensions:{}},listeners=new Set(),events=new Map();
const publish=()=>{for(const fn of listeners)fn(structuredClone(state))};
window.openEditor=async(id,activeTabId='identity')=>{const card=await api('/api/v1/characters/'+id);state={open:true,characterId:id,activeTabId,extensions:structuredClone(card.extensions||{})};document.querySelector('[data-spindle-mount]').dataset.spindleScope='character-editor:'+id+':tab';publish()};
window.closeEditor=()=>{state={...state,open:false};publish()};
const editor={getState:()=>structuredClone(state),onChange(fn){listeners.add(fn);return()=>listeners.delete(fn)},updateExtensions(fn){state.extensions=fn(structuredClone(state.extensions));publish()},async flush(){await api('/api/v1/characters/'+state.characterId,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({extensions:state.extensions})});publish();events.get('CHARACTER_EDITED')?.()}};
await window.openEditor('a');
window.destroy=setup({settings:{get:async()=>null,set:async()=>{}},ui:{characterEditor:editor},dom:{addStyle(css){const node=document.createElement('style');node.textContent=css;document.head.append(node);return()=>node.remove()},inject(target,html,position){const node=document.createElement('div');node.dataset.spindleExt='shared_tag_picker';node.innerHTML=html;target.insertAdjacentElement(position,node);return node},uninject:node=>node.remove()},events:{on(k,fn){events.set(k,fn);return()=>events.delete(k)}}});
</script>`;
const server=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const url=new URL(req.url,'http://local');
  const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))};
  if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html)}
  if(url.pathname==='/frontend.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(path.join(__dirname,'../frontend.js')))}
  if(url.pathname==='/api/v1/characters/tags')return json([]);
  if(url.pathname==='/api/v1/characters')return json({data:Object.values(cards).map(({id,name})=>({id,name,tags:[]})),total:2});
  const id=url.pathname.split('/').at(-1);
  if(cards[id]){if(req.method==='PUT')Object.assign(cards[id],JSON.parse(raw));return json(cards[id])}
  res.statusCode=404;json({error:'Not found'});
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{for(const width of[390,1100]){
    cards={a:{id:'a',name:'Alex',creator_notes:'Original notes A',extensions:{unrelated:{keep:true}}},b:{id:'b',name:'Alex',creator_notes:'Original notes B',extensions:{shared_tag_picker:{other:'keep'}}}};
    const page=await browser.newPage({viewport:{width,height:860},isMobile:width===390,hasTouch:width===390});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    const field=page.getByRole('textbox',{name:'Card description',exact:true});await field.waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('.stp-card-notes[data-loading="false"]').length===2);
    const style=await page.locator('[data-stp-character-id="a"] .stp-card-notes').evaluate(node=>({font:getComputedStyle(node).fontSize,color:getComputedStyle(node).color}));
    await field.fill('First paragraph.\n\nSecond paragraph.');await page.locator('.stp-card-description-actions button').click();
    await page.waitForFunction(()=>document.querySelector('[data-stp-character-id="a"] .stp-card-notes')?.textContent==='First paragraph.\n\nSecond paragraph.');
    await page.addStyleTag({content:'.stp-card-notes{white-space:normal!important}'});
    const paragraphLayout=await page.locator('[data-stp-character-id="a"] .stp-card-notes').evaluate(node=>({space:getComputedStyle(node).whiteSpace,height:node.getBoundingClientRect().height,line:parseFloat(getComputedStyle(node).lineHeight)}));
    assert.equal(paragraphLayout.space,'pre-wrap');assert.ok(paragraphLayout.height>=paragraphLayout.line*2.9,'blank line separates the visible paragraphs');
    assert.equal(cards.a.creator_notes,'Original notes A');assert.equal(cards.a.extensions.unrelated.keep,true);
    assert.deepEqual(await page.locator('[data-stp-character-id="a"] .stp-card-notes').evaluate(node=>({font:getComputedStyle(node).fontSize,color:getComputedStyle(node).color})),style);
    assert.equal(await page.locator('[data-stp-character-id="b"] .stp-card-notes').textContent(),'Original notes B');
    await page.evaluate(()=>window.openEditor('b'));await field.fill('B description');await page.locator('.stp-card-description-actions button').click();
    await page.waitForFunction(()=>document.querySelector('[data-stp-character-id="b"] .stp-card-notes')?.textContent==='B description');
    assert.equal(cards.b.extensions.shared_tag_picker.other,'keep');
    await page.evaluate(()=>window.closeEditor());await page.waitForFunction(()=>!document.querySelector('.stp-card-description-field'));
    await page.evaluate(()=>window.openEditor('a'));await field.waitFor();assert.equal(await field.inputValue(),'First paragraph.\n\nSecond paragraph.');
    await field.fill('');await page.locator('.stp-card-description-actions button').click();
    await page.waitForFunction(()=>document.querySelector('[data-stp-character-id="a"] .stp-card-notes')?.textContent==='Original notes A');
    assert.equal(await field.evaluate(node=>node.getBoundingClientRect().right<=window.innerWidth),true);
    await page.evaluate(()=>window.destroy());assert.equal(await page.locator('.stp-card-description-field,.stp-card-extra').count(),0);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({width,identityField:true,perCharacterSave:true,creatorNotesPreserved:true,themeHooksUnchanged:true,blankFallback:true,reopen:true,cleanup:true}));
    await page.close();
  }}finally{await browser.close();server.close()}
})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
