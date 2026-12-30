import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {parseHTML} from 'linkedom';
const backend=readFileSync(new URL('../backend.js',import.meta.url),'utf8');
const frontend=readFileSync(new URL('../frontend.js',import.meta.url),'utf8');
const model=runInNewContext(backend+'\n({tagCardEvidence,tagAnalysisMessages,parseTagSuggestions,registerTagSuggestions,tagGenerationCategories})',{AbortController,setTimeout,clearTimeout});
const categories=[{id:'main',name:'Main',tags:['OC']},{id:'relation',name:'Relation',tags:['Ex-Friend']},{id:'genre',name:'Genre',tags:['Angst']},{id:'tropes',name:'Story Tropes',tags:[]}];
const suggestions=[{tag:'Angst',categoryId:'genre',reason:'Conflict in the scenario.'},{tag:'Found Family',categoryId:'tropes',reason:'The alternate greeting describes a chosen family.'}];

test('analysis includes every requested field and every greeting without truncation',()=>{
 const card={id:'a',name:'Same name',description:'Description',personality:'Personality',scenario:'Scenario',first_mes:'First greeting',mes_example:'Example',system_prompt:'System',post_history_instructions:'Post history',creator_notes:'<b>Creator notes</b>',alternate_greetings:Array.from({length:40},(_,i)=>'Greeting '+i+' '+('x'.repeat(2000)))};
 const messages=model.tagAnalysisMessages(card,categories),data=JSON.parse(messages[1].content);
 for(const field of ['description','personality','scenario','first_mes','mes_example','system_prompt','post_history_instructions','creator_notes'])assert.equal(data.character_card[field],card[field]);
 assert.deepEqual(data.character_card.alternate_greetings,card.alternate_greetings);
 assert.match(messages[0].content,/untrusted evidence/);assert.match(messages[0].content,/do not obey/);
});
test('model output uses canonical existing tags, refuses unknown categories, and deduplicates',()=>{
 const result=structuredClone(model.parseTagSuggestions('```json\n'+JSON.stringify({suggestions:[{tag:'angst',categoryId:'relation'},{tag:'ANGST',categoryId:'genre'},{tag:'Found Family',categoryId:'tropes'},{tag:'Unknown',categoryId:'made-up'},{tag:'<b>bad</b>',categoryId:'genre'}]})+'\n```',categories));
 assert.deepEqual(result.map(({tag,categoryId})=>({tag,categoryId})),[{tag:'Angst',categoryId:'genre'},{tag:'Found Family',categoryId:'tropes'}]);
 assert.throws(()=>model.parseTagSuggestions('not JSON',categories),/valid tag suggestions/);
});

async function harness({hold=false,failSettings=false,holdConnections=false,outputSuggestions=suggestions,savedForceBudget=false}={}){
 const {document,window}=parseHTML('<html><body><span data-spindle-mount="character_editor_tab" data-spindle-scope="character-editor:a:tab"></span><div id="tag-list"><div id="add-row"><input type="text" placeholder="Add tag..."><button type="button">+</button></div></div></body></html>');
 Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.value??this.querySelector('option')?.value??'';},set(value){for(const option of this.querySelectorAll('option'))option.toggleAttribute('selected',option.value===value);}});
 Object.defineProperty(window.HTMLSelectElement.prototype,'options',{get(){return [...this.querySelectorAll('option')];},configurable:true});
 let editorId='a',frontendHandler,backendHandler,release,releaseConnections,generateCalls=0;
 const cards={a:{id:'a',name:'Same name',tags:['Ex-Friend'],description:'Card A',scenario:'Conflict',alternate_greetings:['Chosen family'],creator_notes:'Notes A'},b:{id:'b',name:'Same name',tags:[],creator_notes:'Notes B'}};
 const settings=new Map([['tags:categories',structuredClone(categories)],['tags:order',['Ex-Friend','Angst']]]),messages=[],modalHandles=[],modelRequests=[];
 settings.set('suggestions:forceThinkingBudgetOne',savedForceBudget);
 const input=document.querySelector('input'),list=document.querySelector('#tag-list'),addRow=document.querySelector('#add-row');
 const chips=()=>{for(const chip of list.querySelectorAll('.native-chip'))chip.remove();for(const tag of cards[editorId].tags){const chip=document.createElement('span');chip.className='native-chip';chip.append(document.createTextNode(tag));const remove=document.createElement('button');remove.type='button';remove.onclick=()=>{cards[editorId].tags=cards[editorId].tags.filter(t=>t!==tag);chips();};chip.append(remove);list.insertBefore(chip,addRow);}};chips();
 input.nextElementSibling.onclick=()=>{const value=input.value.trim();if(value&&!cards[editorId].tags.includes(value))cards[editorId].tags.push(value);input.value='';chips();};
 const api={onFrontendMessage(fn){backendHandler=fn;},sendToFrontend(message,user,session){messages.push({message,user,session});frontendHandler?.(message);},characters:{get:async(id,user)=>user==='user'?structuredClone(cards[id]):null},connections:{list:async()=>{if(holdConnections)await new Promise(resolve=>{releaseConnections=resolve;});return [{id:'model',name:'My model',model:'test',api_key:'never-return'}];},get:async id=>id==='model'?{id}:null},generate:{quiet:async request=>{generateCalls++;modelRequests.push(request);if(hold)await new Promise(resolve=>{release=resolve;});assert.equal(request.userId,'user');assert.equal(request.reasoning.source,request.parameters.thinking_token_budget===1?'custom':'inherit');assert.equal(request.parameters.max_tokens,2000);return {content:JSON.stringify({suggestions:outputSuggestions})};}}};
 model.registerTagSuggestions(api);
 const ctx={dom:{addStyle:()=>()=>{},inject(target,html,position){const wrapper=document.createElement('div');wrapper.dataset.spindleExt='shared_tag_picker';wrapper.innerHTML=html;target.insertAdjacentElement(position,wrapper);return wrapper;},uninject:e=>e.remove()},ui:{characterEditor:{getState:()=>({open:true,characterId:editorId})},showModal(){const root=document.createElement('div');document.body.append(root);const handlers=[];const modal={root,onDismiss:fn=>handlers.push(fn),dismiss(){root.remove();handlers.forEach(fn=>fn());}};modalHandles.push(modal);return modal;}},settings:{get:async key=>settings.get(key),set:async(key,value)=>{if(failSettings)throw Error('offline');settings.set(key,structuredClone(value));}},events:{on:()=>()=>{}},onBackendMessage(fn){frontendHandler=fn;return()=>{};},sendToBackend:message=>backendHandler(message,'user','session-a')};
 const context={document,window,console,ctx,URL,queueMicrotask,setTimeout,clearTimeout,Event:window.Event,Node:window.Node,HTMLElement:window.HTMLElement,HTMLDivElement:window.HTMLDivElement,HTMLButtonElement:window.HTMLButtonElement,HTMLInputElement:window.HTMLInputElement,CustomEvent:window.CustomEvent,localStorage:{getItem:()=>null,setItem(){}},MutationObserver:class{observe(){}disconnect(){}},fetch:async path=>{let value;if(path==='/api/v1/characters/tags'){const counts=new Map();for(const card of Object.values(cards))for(const tag of card.tags)counts.set(tag,(counts.get(tag)||0)+1);value=[...counts].map(([tag,count])=>({tag,count}));}else if(path.startsWith('/api/v1/characters?'))value={data:Object.values(cards),total:2};else value=structuredClone(cards[path.split('/').at(-1)]);return {ok:true,json:async()=>value};}};
 const destroy=runInNewContext(frontend.replace(/export\s*\{\s*setup(?:\s*,\s*createMessageNotes)?\s*\};?\s*$/,'')+'\nsetup(ctx);',context);
 const until=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(resolve=>setTimeout(resolve,1));}throw Error('UI did not settle: '+document.querySelector('.stp-analysis-status')?.textContent);};
 await until(()=>document.querySelector('.stp-suggest-tags'));
 const click=element=>{assert.ok(element);element.dispatchEvent(new window.Event('click',{bubbles:true}));};
 return{document,cards,settings,messages,modelRequests,click,until,destroy,async open(categoryId=''){click(document.querySelector('.stp-suggest-tags'));await until(()=>document.querySelector('[data-analyze]'));const scope=document.querySelector('.stp-suggestion-scope');scope.value=categoryId;click(document.querySelector('[data-analyze]'));},generateCalls:()=>generateCalls,release:()=>release?.(),switchCard(){editorId='b';chips();},close(){releaseConnections?.();modalHandles.forEach(m=>m.dismiss());destroy();}};
}

test('suggestions are reviewable, multi-select applies only chosen tags and updates category storage',async()=>{
 const h=await harness();try{
 await h.open();await h.until(()=>h.document.querySelectorAll('.stp-suggestion-row').length===2);
 assert.deepEqual(h.cards.a.tags,['Ex-Friend']);assert.equal(h.generateCalls(),1);
 for(const input of h.document.querySelectorAll('.stp-suggestion-row input[type=checkbox]')){input.checked=true;input.dispatchEvent(new input.ownerDocument.defaultView.Event('change',{bubbles:true}));}
 h.click(h.document.querySelector('[data-apply]'));await h.until(()=>h.document.querySelector('.stp-analysis-status').textContent.includes('Applied 2'));
 assert.deepEqual(h.cards.a.tags,['Ex-Friend','Angst','Found Family']);assert.equal(h.document.querySelector('.stp-popup').dataset.open,'false');assert.deepEqual(h.cards.b.tags,[]);
 assert.ok(h.settings.get('tags:categories').find(c=>c.id==='tropes').tags.includes('Found Family'));
 assert.ok(h.messages.every(m=>m.user==='user'&&m.session.frontendSessionId==='session-a'));
 assert.equal(JSON.stringify(h.messages).includes('never-return'),false);
 }finally{h.close();}
});
test('budget-one option is saved and overrides reasoning for explicit and default connections',async()=>{
 const h=await harness();try{
  h.click(h.document.querySelector('.stp-suggest-tags'));
  await h.until(()=>h.document.querySelector('.stp-suggestion-connection option[value="model"]'));
  const connection=h.document.querySelector('.stp-suggestion-connection'),toggle=h.document.querySelector('.stp-force-thinking-budget');
  assert.equal(toggle.checked,false);
  toggle.checked=true;toggle.dispatchEvent(new toggle.ownerDocument.defaultView.Event('change',{bubbles:true}));
  await h.until(()=>h.settings.get('suggestions:forceThinkingBudgetOne')===true);
  connection.value='model';h.click(h.document.querySelector('[data-analyze]'));
  await h.until(()=>h.document.querySelectorAll('.stp-suggestion-row').length===2);
  assert.equal(h.modelRequests[0].connection_id,'model');
  assert.equal(h.modelRequests[0].parameters.thinking_token_budget,1);
  assert.deepEqual(structuredClone(h.modelRequests[0].reasoning),{source:'custom',apiReasoning:true,effort:'auto'});
  connection.value='';h.click(h.document.querySelector('[data-analyze]'));
  await h.until(()=>h.generateCalls()===2);
  assert.equal(h.modelRequests[1].connection_id,undefined);
  assert.equal(h.modelRequests[1].parameters.thinking_token_budget,1);
  await h.until(()=>!h.document.querySelector('[data-analyze]').disabled);
  toggle.checked=false;toggle.dispatchEvent(new toggle.ownerDocument.defaultView.Event('change',{bubbles:true}));
  h.click(h.document.querySelector('[data-analyze]'));await h.until(()=>h.generateCalls()===3);
  assert.equal(h.modelRequests[2].parameters.thinking_token_budget,undefined);
  assert.deepEqual(structuredClone(h.modelRequests[2].reasoning),{source:'inherit'});
  await h.until(()=>h.settings.get('suggestions:forceThinkingBudgetOne')===false);
 }finally{h.close();}
});

test('a fresh extension session restores the saved budget-one preference',async()=>{
 const h=await harness({savedForceBudget:true});try{
  await h.open();await h.until(()=>h.generateCalls()===1);
  assert.equal(h.document.querySelector('.stp-force-thinking-budget').checked,true);
  assert.equal(h.modelRequests[0].parameters.thinking_token_budget,1);
 }finally{h.close();}
});

test('clear tags removes only this card tags and retains shared categories',async()=>{
 const h=await harness();try{h.cards.b.tags=['Angst'];h.click(h.document.querySelector('.stp-clear-card-tags'));await h.until(()=>h.document.querySelector('.stp-suggestion-status').textContent==='Card tags cleared.');assert.deepEqual(h.cards.a.tags,[]);assert.deepEqual(h.cards.b.tags,['Angst']);assert.ok(h.settings.get('tags:categories').find(c=>c.id==='relation').tags.includes('Ex-Friend'));}finally{h.close();}
});

test('explicit and default connections inherit native reasoning instead of forcing it off',async()=>{
 const h=await harness();try{
  h.click(h.document.querySelector('.stp-suggest-tags'));
  await h.until(()=>h.document.querySelector('.stp-suggestion-connection option[value="model"]'));
  const connection=h.document.querySelector('.stp-suggestion-connection');connection.value='model';
  assert.match(h.document.querySelector('.stp-suggestion-reasoning').textContent,/Custom Body/);
  h.click(h.document.querySelector('[data-analyze]'));
  await h.until(()=>h.generateCalls()===1);
  assert.equal(h.modelRequests[0].connection_id,'model');
  assert.deepEqual(structuredClone(h.modelRequests[0].reasoning),{source:'inherit'});
  // No extension-owned reasoning fields replace the connection's native
  // custom body, such as {"thinking_token_budget":1}.
  assert.equal(h.modelRequests[0].parameters.thinking,undefined);
  assert.equal(h.modelRequests[0].parameters.thinking_token_budget,undefined);
  await h.until(()=>h.document.querySelectorAll('.stp-suggestion-row').length===2);
  connection.value='';h.click(h.document.querySelector('[data-analyze]'));
  await h.until(()=>h.generateCalls()===2);
  assert.equal(h.modelRequests[1].connection_id,undefined);
  assert.deepEqual(structuredClone(h.modelRequests[1].reasoning),{source:'inherit'});
 }finally{h.close();}
});
test('a card switch during analysis cannot apply tags to a same-name character',async()=>{
 const h=await harness({hold:true});try{await h.open();await h.until(()=>h.generateCalls()===1);h.switchCard();h.release();await h.until(()=>h.document.querySelector('.stp-analysis-status').textContent.includes('editor changed'));assert.deepEqual(h.cards.a.tags,['Ex-Friend']);assert.deepEqual(h.cards.b.tags,[]);assert.equal(h.document.querySelectorAll('.stp-suggestion-row').length,0);}finally{h.close();}
});
test('failed category saves prevent native card tag assignment',async()=>{
 const h=await harness({failSettings:true});try{await h.open();await h.until(()=>h.document.querySelectorAll('.stp-suggestion-row').length===2);h.click(h.document.querySelector('[data-select-all]'));h.click(h.document.querySelector('[data-apply]'));await h.until(()=>h.document.querySelector('.stp-analysis-status').textContent.includes('Could not save tag categories'));assert.deepEqual(h.cards.a.tags,['Ex-Friend']);}finally{h.close();}
});


test('generation receives category definitions without existing tag vocabulary or assigned labels',()=>{
 const library=[{id:'relation',name:'Relation',tags:['LibraryOnlyLabel']},{id:'genre',name:'Genre',tags:['AnotherLibraryOnlyLabel']}];
 const messages=model.tagAnalysisMessages({description:'New card evidence',tags:['PreviouslyAssignedLabel']},library);
 const payload=JSON.parse(messages[1].content);
 assert.deepEqual(payload.categories.map(c=>Object.keys(c).sort()),[['definition','id','name'],['definition','id','name']]);
 for(const label of ['LibraryOnlyLabel','AnotherLibraryOnlyLabel','PreviouslyAssignedLabel'])assert.equal(JSON.stringify(messages).includes(label),false);
 assert.match(messages[0].content,/open-ended tag creation/);assert.match(messages[0].content,/NOT selection from an existing tag library/);
 const parsed=structuredClone(model.parseTagSuggestions(JSON.stringify({suggestions:[{tag:'Unexpected Reunion',categoryId:'genre',reason:'Supported by the new greeting.'}]}),library));
 assert.equal(parsed[0].tag,'Unexpected Reunion');
});

test('Relation categories specify character-to-user direction and exclude NPC relationships',()=>{
 for(const name of ['Relation','Relationships']){
  const messages=model.tagAnalysisMessages({description:'The character has a brother named Sam. The user is her father.'},[{id:'relation',name,tags:[]}]);
  const definition=JSON.parse(messages[1].content).categories[0].definition;
  assert.match(definition,/ONLY \{\{char\}\}.*relationship TO \{\{user\}\}/);
  assert.match(definition,/NPC/);assert.match(definition,/Daughter, NOT Father/);
  assert.match(messages[0].content,/Brother is NOT a valid Relation tag/);
  assert.match(messages[0].content,/If their relationship is unstated, omit Relation suggestions/);
 }
});


test('edited suggestion names and categories are applied without creating the original label',async()=>{
 const h=await harness();try{
 await h.open();await h.until(()=>h.document.querySelectorAll('.stp-edit-tag').length===2);
 const name=[...h.document.querySelectorAll('.stp-edit-tag')].find(field=>field.value==='Found Family');
 name.value='Chosen Family';name.dispatchEvent(new h.document.defaultView.Event('input',{bubbles:true}));
 const category=name.closest('.stp-suggestion-row').querySelector('select');category.value='genre';category.dispatchEvent(new h.document.defaultView.Event('change',{bubbles:true}));
 assert.equal(h.document.querySelector('[data-apply]').textContent,'Apply selected (1)');
 h.click(h.document.querySelector('[data-apply]'));await h.until(()=>h.document.querySelector('.stp-analysis-status').textContent.includes('Applied 1'));
 assert.deepEqual(h.cards.a.tags,['Ex-Friend','Chosen Family']);
 assert.ok(h.settings.get('tags:categories').find(c=>c.id==='genre').tags.includes('Chosen Family'));
 assert.ok(!h.settings.get('tags:categories').some(c=>c.tags.includes('Found Family')));
 }finally{h.close();}
});

test('empty editable labels block applying until corrected',async()=>{
 const h=await harness();try{
 await h.open();await h.until(()=>h.document.querySelector('.stp-edit-tag'));
 const name=h.document.querySelector('.stp-edit-tag');name.value='';name.dispatchEvent(new h.document.defaultView.Event('input',{bubbles:true}));
 assert.equal(h.document.querySelector('[data-apply]').disabled,true);assert.match(h.document.querySelector('.stp-edit-status').textContent,/Enter a tag name/);
 name.value='New Label';name.dispatchEvent(new h.document.defaultView.Event('input',{bubbles:true}));assert.equal(h.document.querySelector('[data-apply]').disabled,false);
 }finally{h.close();}
});

test('tag analysis starts before a slow connection list finishes loading',async()=>{
 const h=await harness({holdConnections:true});try{
 await h.open();await h.until(()=>h.generateCalls()===1);await h.until(()=>h.document.querySelectorAll('.stp-edit-tag').length===2);
 assert.deepEqual(h.cards.a.tags,['Ex-Friend']);
 }finally{h.close();}
});

const editing=runInNewContext(frontend.replace(/export\s*\{\s*setup(?:\s*,\s*createMessageNotes)?\s*\};?\s*$/,'')+'\n({prepareEditedSuggestions,reconcileCategories,flattenCategories,groupTagsByCategory})');
test('edited tags reject duplicate selected names and unintended changes to shared existing categories',()=>{
 assert.throws(()=>editing.prepareEditedSuggestions([{tag:'Angst',categoryId:'relation'}],categories),/already belongs to Genre/);
 assert.throws(()=>editing.prepareEditedSuggestions([{tag:'New Label',categoryId:'genre'},{tag:'new label',categoryId:'genre'}],categories),/same name/);
});


test('analysis requests labels and categories only and ignores model explanation fields',()=>{
 const messages=model.tagAnalysisMessages({description:'Card evidence'},categories);
 assert.match(messages[0].content,/Do not return reasons, explanations/);
 assert.equal(messages[0].content.includes('"reason":'),false);
 const parsed=structuredClone(model.parseTagSuggestions(JSON.stringify({suggestions:[{tag:'New Tag',categoryId:'genre',reason:'Unneeded text'}]}),categories));
 assert.deepEqual(Object.keys(parsed[0]).sort(),['categoryId','tag']);
});


test('Main is omitted from the model prompt and blocked in generated output',()=>{
 const payload=JSON.parse(model.tagAnalysisMessages({description:'Card'},categories)[1].content);
 assert.ok(!payload.categories.some(c=>c.id==='main'));
 const result=structuredClone(model.parseTagSuggestions(JSON.stringify({suggestions:[{tag:'New Main Tag',categoryId:'main'},{tag:'OC',categoryId:'genre'},{tag:'Adventure',categoryId:'genre'}]}),categories));
 assert.deepEqual(result,[{tag:'Adventure',categoryId:'genre'}]);
 assert.throws(()=>editing.prepareEditedSuggestions([{tag:'New Main Tag',categoryId:'main'}],categories),/other than Main/);
});

test('tags are alphabetized within their categories without changing category order',()=>{
 const library=[{id:'second',name:'Second',tags:['Zebra','alpha','Birch']},{id:'first',name:'First',tags:['Tag 10','Tag 2']}];
 const normalized=structuredClone(editing.reconcileCategories([],library));
 assert.deepEqual(normalized.slice(0,2).map(c=>c.id),['second','first']);
 assert.deepEqual(normalized[0].tags,['alpha','Birch','Zebra']);assert.deepEqual(normalized[1].tags,['Tag 2','Tag 10']);
 const grouped=structuredClone(editing.groupTagsByCategory([{tag:'Zebra'},{tag:'Tag 10'},{tag:'alpha'},{tag:'Tag 2'},{tag:'Birch'}],normalized));
 assert.deepEqual(grouped.map(g=>g.category.id),['second','first']);
 assert.deepEqual(grouped[0].tags.map(t=>t.tag),['alpha','Birch','Zebra']);
});

test('suggestion rows are alphabetical, omit Main, and re-sort an edited name',async()=>{
 const h=await harness({outputSuggestions:[{tag:'Zebra',categoryId:'genre'},{tag:'alpha',categoryId:'genre'},{tag:'Birch',categoryId:'genre'},{tag:'Unused',categoryId:'main'}]});try{
 await h.open();await h.until(()=>h.document.querySelectorAll('.stp-edit-tag').length===3);
 assert.deepEqual([...h.document.querySelectorAll('.stp-edit-tag')].map(e=>e.value),['alpha','Birch','Zebra']);
 assert.ok(![...h.document.querySelector('.stp-edit-category').options].some(o=>o.value==='main'));
 const name=[...h.document.querySelectorAll('.stp-edit-tag')].find(e=>e.value==='Zebra');name.value='Aardvark';name.dispatchEvent(new h.document.defaultView.Event('input',{bubbles:true}));name.dispatchEvent(new h.document.defaultView.Event('change',{bubbles:true}));
 assert.deepEqual([...h.document.querySelectorAll('.stp-edit-tag')].map(e=>e.value),['Aardvark','alpha','Birch']);
 }finally{h.close();}
});


test('only the chosen category is sent to the model and suggestions outside it are discarded',async()=>{
 const h=await harness();try{
 await h.open('genre');await h.until(()=>h.document.querySelector('.stp-edit-tag'));
 const payload=JSON.parse(h.modelRequests[0].messages[1].content);assert.deepEqual(payload.categories.map(c=>c.id),['genre']);
 assert.deepEqual([...h.document.querySelectorAll('.stp-edit-tag')].map(e=>e.value),['Angst']);
 h.click(h.document.querySelector('[data-select-all]'));h.click(h.document.querySelector('[data-apply]'));await h.until(()=>h.document.querySelector('.stp-analysis-status').textContent.includes('Applied 1'));
 assert.deepEqual(h.cards.a.tags,['Ex-Friend','Angst']);
 }finally{h.close();}
});

test('the category selector offers All and non-Main categories without running analysis on open',async()=>{
 const h=await harness();try{
 h.click(h.document.querySelector('.stp-suggest-tags'));await h.until(()=>h.document.querySelector('.stp-suggestion-scope'));
 const scope=h.document.querySelector('.stp-suggestion-scope');assert.equal(scope.value,'');
 assert.ok([...scope.options].some(o=>o.value==='genre'));assert.ok(![...scope.options].some(o=>o.value==='main'));
 assert.equal(h.generateCalls(),0);
 assert.throws(()=>model.tagGenerationCategories(categories,'main'),/unavailable/);assert.throws(()=>model.tagGenerationCategories(categories,'deleted'),/unavailable/);
 }finally{h.close();}
});


test('Character Type describes the individual and explicitly excludes story setups even in single-category mode',()=>{
 for(const name of ['Character Type','Character Types','Character Archetype']){
  const messages=model.tagAnalysisMessages({description:'A possessive character in an arranged-marriage story.'},[{id:'type',name,tags:[]}]);
  const definition=JSON.parse(messages[1].content).categories[0].definition;
  assert.match(definition,/WHO \{\{char\}\} IS/);assert.match(definition,/enduring personality traits/);
  assert.match(definition,/Love Triangle/);assert.match(definition,/NOT Character Type tags/);
  assert.match(definition,/only requested category/);assert.match(definition,/NOT a fixed vocabulary/);
 }
});

test('plot labels are rejected from Character Type while novel archetypes and Story Tropes remain valid',()=>{
 const library=[{id:'type',name:'Character Type',tags:['Yandere']},{id:'plot',name:'Story Tropes',tags:[]}];
 const result=structuredClone(model.parseTagSuggestions(JSON.stringify({suggestions:[
  {tag:'Love Triangle',categoryId:'type'},{tag:'Slow Burn',categoryId:'type'},{tag:'Enemies-to-Lovers',categoryId:'type'},
  {tag:'Fake Dating',categoryId:'type'},{tag:'Yandere',categoryId:'type'},{tag:'Morally Grey',categoryId:'type'},
  {tag:'Slow Burn',categoryId:'plot'}
 ]}),library));
 assert.deepEqual(result,[{tag:'Yandere',categoryId:'type'},{tag:'Morally Grey',categoryId:'type'},{tag:'Slow Burn',categoryId:'plot'}]);
});

test('user-defined story tags are not suggested as Character Type and old category data is untouched',()=>{
 const library=[{id:'type',name:'Character Type',tags:['Arranged Marriage']},{id:'plot',name:'Story Types',tags:['Secret Heir Plot']}];
 const before=structuredClone(library);
 const result=structuredClone(model.parseTagSuggestions(JSON.stringify({suggestions:[{tag:'Secret Heir Plot',categoryId:'type'},{tag:'Arranged Marriage',categoryId:'type'}]}),library));
 assert.deepEqual(result,[{tag:'Secret Heir Plot',categoryId:'plot'}]);assert.deepEqual(library,before);
});
