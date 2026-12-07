import test,{after,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {compile} from './compile-fixture.mjs';
const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://qa.invalid/',pretendToBeVisual:true});
for(const k of ['window','document','navigator','Element','HTMLElement','HTMLInputElement','HTMLButtonElement','Node','MutationObserver','getComputedStyle']) Object.defineProperty(globalThis,k,{value:dom.window[k],configurable:true});
// jsdom has no geometry; only scrollIntoView is shimmed, never filtering, routing, or input.
HTMLElement.prototype.scrollIntoView=()=>{};
const React=(await import('react')).default;
const {render,cleanup,screen,within,waitFor}=await import('@testing-library/react');
const userEvent=(await import('@testing-library/user-event')).default;
const compiled=await compile(Boolean(process.env.MODEL_SELECT_BUNDLE));
const {ModelSelect,en}=process.env.MODEL_SELECT_BUNDLE ? (await import('./load-bundle.mjs')).load(process.env.MODEL_SELECT_BUNDLE,compiled.primitives) : compiled;
let ModelIconLabel;
if (process.env.MODEL_ICON_CLIENT) {
 const {readFileSync}=await import('node:fs');
 const {runInNewContext}=await import('node:vm');
 const slot='conversation.input.model.label';
 const slots={inject(name,fn){assert.equal(name,slot);fn();},register({name},component){assert.equal(name,slot);ModelIconLabel=component;}};
 const loader={load({id,factory}){assert.equal(id,'@local/dsh-composer-model-icons');const plugin=factory(id=>{assert.equal(id,'react');return React;});assert.deepEqual(Array.from(plugin.inject),['slots','locale']);plugin.apply({slots,locale:{resolveText:x=>typeof x==='string'?x:x.zh??x.en}});}};
 runInNewContext(readFileSync(process.env.MODEL_ICON_CLIENT,'utf8'),{window:{__ModuleLoader__:loader}});
 assert.equal(typeof ModelIconLabel,'function');
}
afterEach(cleanup);after(()=>dom.window.close());
const levels={defaultEffort:'low',efforts:[{id:'low',name:'Low'},{id:'high',name:'High'}]};
const m=(id,name,reasoning)=>({id,name,...(reasoning?{reasoning}:{})});
const A={id:'qa-group-a',name:'Alpha provider',models:[m('same/id','Shared Model',levels),m('quartz','Quartz')]};
const B={id:'qa-group-b',name:'Beta provider',models:[m('same/id','Shared Model',levels),m('onyx','Onyx')]};
const C={id:'qa-group-c',name:'Gamma provider',models:[m('jade','Jade'),m('ruby','Ruby')]};
const current={provider:B.id,model:'same/id',reasoningEffort:'low'};
const t=(key,vars={})=>(en[key]??key).replace(/\{(\w+)\}/g,(_,k)=>vars[k]);
function mount({groups=[A,B,C],selected=current}={}){
 let state={groups,current:selected,pending:null,status:'ready',error:null,failures:[]},calls=[],loads=0;
 const listeners=new Set();
 const props={locked:false,available:true,t,resolveText:x=>x,renderSlot:(slot,owner,opts)=>slot==='conversation.input.model.label'&&ModelIconLabel?React.createElement(ModelIconLabel,owner):opts?.fallback??null,directory:{getSnapshot:()=>state,subscribe:(fn)=>{listeners.add(fn);return()=>listeners.delete(fn)}},load:()=>{loads++},select:async selection=>{calls.push(selection);state={...state,current:selection};for(const fn of listeners)fn();return {ok:true}}};
 render(React.createElement(ModelSelect,props));const user=userEvent.setup({document});const trigger=screen.getByRole('button',{name:/Select model/i});
 return {user,trigger,calls,async open(){await user.click(trigger);assert.ok(loads>0);},async models(){await this.open();if(selected)await user.click(screen.getByRole('menuitem',{name:/^Model\b/}));}};
}
const header=p=>screen.getByRole('menuitem',{name:new RegExp(p.name)});
const panel=p=>{const h=header(p);const el=document.getElementById(h.getAttribute('aria-controls'));assert.ok(el);return el;};
const rows=p=>within(panel(p)).queryAllByRole('menuitemradio');
const headerStates=()=>[A,B,C].map(p=>header(p).getAttribute('aria-expanded'));
function activeTarget(box){const key=box.getAttribute('aria-activedescendant');return key?document.getElementById(key):null;}
function route(row){let el=row.querySelector('[data-model-id]');return [el.dataset.providerId,el.dataset.modelId];}
test('active provider only by default; headers toggle independently and report visible row count',async()=>{
 const h=mount();await h.models();assert.deepEqual(headerStates(),['false','true','false']);assert.deepEqual([rows(A).length,rows(B).length,rows(C).length],[0,2,0]);assert.equal(rows(B)[0].getAttribute('aria-checked'),'true');await h.user.click(header(A));await h.user.click(header(B));assert.deepEqual(headerStates(),['true','false','false']);assert.deepEqual(rows(A).map(route),[[A.id,'same/id'],[A.id,'quartz']]);assert.deepEqual(h.calls,[]);
});
test('real fuzzy matching across closed providers; unmatched providers hidden; clear restores prior folds and focus',async()=>{
 const h=mount();await h.models();await h.user.click(header(B));await h.user.click(header(C));const box=screen.getByRole('searchbox');await h.user.type(box,'sHm');assert.equal(rows(A).length,1);assert.equal(rows(B).length,1);assert.ok(header(A).disabled&&header(B).disabled);assert.equal(screen.queryByRole('menuitem',{name:/Gamma provider/}),null);await h.user.click(screen.getByRole('button',{name:'Clear search'}));assert.equal(box.value,'');assert.equal(document.activeElement,box);assert.deepEqual(headerStates(),['false','false','true']);assert.deepEqual(h.calls,[]);
});
test('duplicate display names and identical model IDs submit the clicked provider; reopening follows the new selection',async()=>{
 const h=mount();await h.models();await h.user.click(header(A));assert.deepEqual(screen.getAllByRole('menuitemradio',{name:'Shared Model'}).map(route),[[A.id,'same/id'],[B.id,'same/id']]);await h.user.click(within(panel(A)).getByRole('menuitemradio',{name:'Shared Model'}));await waitFor(()=>assert.equal(h.trigger.getAttribute('aria-expanded'),'false'));assert.deepEqual(h.calls,[{provider:A.id,model:'same/id'}]);assert.equal(document.activeElement,h.trigger);await h.models();assert.deepEqual(headerStates(),['true','false','false']);
});
for(const key of ['Enter','Tab'])test(`search keyboard arrows cycle duplicate matches; ${key} sends highlighted route`,async()=>{
 const h=mount({selected:{provider:C.id,model:'jade'}});await h.models();let box=screen.getByRole('searchbox');assert.equal(document.activeElement,box);await h.user.type(box,'shared');assert.deepEqual(route(activeTarget(box)),[A.id,'same/id']);await h.user.keyboard('{ArrowUp}');assert.deepEqual(route(activeTarget(box)),[B.id,'same/id']);await h.user.keyboard('{ArrowDown}{ArrowDown}');assert.deepEqual(route(activeTarget(box)),[B.id,'same/id']);await h.user.keyboard(`{${key}}`);assert.deepEqual(h.calls,[{provider:B.id,model:'same/id'}]);assert.equal(document.activeElement,h.trigger);
});
test('Escape and Shift+Tab backtrack from search then close without submitting',async()=>{
 const h=mount();await h.models();await h.user.keyboard('{Escape}');assert.equal(document.activeElement,screen.getByRole('menuitem',{name:/^Model\b/}));await h.user.keyboard('{Shift>}{Tab}{/Shift}');assert.equal(h.trigger.getAttribute('aria-expanded'),'false');assert.equal(document.activeElement,h.trigger);assert.deepEqual(h.calls,[]);
});
test('no current model: all groups closed; Tab enters first header; arrows/Enter expand another header and commit its first row',async()=>{
 const h=mount({selected:null});await h.models();assert.deepEqual(headerStates(),['false','false','false']);await h.user.keyboard('{Tab}');assert.equal(document.activeElement,header(A));await h.user.keyboard('{ArrowDown}{Enter}');assert.equal(header(B).getAttribute('aria-expanded'),'true');await h.user.keyboard('{ArrowDown}');assert.deepEqual(route(document.activeElement),[B.id,'same/id']);await h.user.keyboard('{Enter}');assert.deepEqual(h.calls,[{provider:B.id,model:'same/id'}]);
});
test('large catalogue: keyboard alone opens root, leaves empty search for a closed header, expands with Space, selects exact duplicate',async()=>{
 const h=mount();await h.user.tab();assert.equal(document.activeElement,h.trigger);await h.user.keyboard('{Enter}{ArrowDown}{Enter}');assert.equal(document.activeElement,screen.getByRole('searchbox'));await h.user.keyboard('{ArrowDown}');assert.equal(document.activeElement,header(A));await h.user.keyboard(' ');assert.equal(header(A).getAttribute('aria-expanded'),'true');await h.user.keyboard('{ArrowDown}{Enter}');assert.deepEqual(h.calls,[{provider:A.id,model:'same/id'}]);
});
test('small catalogue (4 rows): no search; keyboard can fold an open group, enter a closed group and route correctly',async()=>{
 const h=mount({groups:[A,B]});await h.models();assert.equal(screen.queryByRole('searchbox'),null);assert.equal(document.activeElement,rows(B)[0]);await h.user.keyboard('{ArrowUp}{Enter}');assert.equal(header(B).getAttribute('aria-expanded'),'false');await h.user.keyboard('{ArrowUp}{Enter}');assert.equal(header(A).getAttribute('aria-expanded'),'true');await h.user.keyboard('{ArrowDown}{Enter}');assert.deepEqual(h.calls,[{provider:A.id,model:'same/id'}]);
});
test('zero search hits cannot submit; clear via button returns normal selection',async()=>{
 const h=mount();await h.models();let box=screen.getByRole('searchbox');await h.user.type(box,'zzzz');assert.equal(screen.getByRole('status').textContent,'No matching models.');assert.equal(activeTarget(box),null);await h.user.keyboard('{ArrowDown}{Enter}{Tab}');assert.equal(h.trigger.getAttribute('aria-expanded'),'true');assert.deepEqual(h.calls,[]);await h.user.click(screen.getByRole('button',{name:'Clear search'}));assert.deepEqual(route(activeTarget(box)),[B.id,'same/id']);
});
test('icon plugin decorates trigger, current value and rows without changing localized badge order or routing',{skip:!ModelIconLabel},async()=>{
 const brand=(element)=>element.querySelector('[data-composer-model-brand]')?.dataset.composerModelBrand;
 const sample={id:'trae',name:'Trae',models:[{id:'proxy/minimax-m4-max',name:'MiniMax M4 Max',badge:{text:{en:'Free',zh:'\u514d\u8d39'},tone:'success'}},{id:'z.ai/glm5.3-flash',name:'GLM5.3 Flash'},m('vendor-unknown','Unknown'),m('openai/opaque-123','Claude 4')]};
 const h=mount({groups:[sample,B,C],selected:{provider:sample.id,model:sample.models[0].id}});
 assert.equal(brand(h.trigger),'minimax');assert.equal(h.trigger.querySelector('[data-composer-model-brand]').getAttribute('aria-hidden'),'true');
 assert.match(h.trigger.textContent,/\u514d\u8d39 MiniMax M4 Max/);
 await h.open();const menuRow=screen.getByRole('menuitem',{name:/^Model\b/});assert.equal(brand(menuRow),'minimax');
 assert.match(menuRow.textContent,/MiniMax M4 Max \u514d\u8d39/);
 await h.user.click(menuRow);
 assert.deepEqual(rows(sample).map(brand),['minimax','zhipu','unknown','anthropic']);
 await h.user.click(rows(sample)[1]);
 assert.deepEqual(h.calls,[{provider:sample.id,model:'z.ai/glm5.3-flash'}]);assert.equal(brand(h.trigger),'zhipu');
});
test('effort pane uses exact route, checked level and keyboard selection; trigger updates',async()=>{
 const h=mount();await h.open();await h.user.click(screen.getByRole('menuitem',{name:/^Effort/}));const low=screen.getByRole('menuitemradio',{name:'Low'});assert.equal(low.getAttribute('aria-checked'),'true');assert.equal(document.activeElement,low);await h.user.keyboard('{ArrowDown}');assert.equal(document.activeElement,screen.getByRole('menuitemradio',{name:'High'}));await h.user.keyboard('{Enter}');assert.deepEqual(h.calls,[{provider:B.id,model:'same/id',reasoningEffort:'high'}]);assert.match(h.trigger.textContent,/High/);
});
