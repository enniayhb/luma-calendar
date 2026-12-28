// A DOM-double smoke test exercises the application event wiring without a browser binary.
// It does not validate actual browser layout, touch gestures, screen-reader or CSS.
import test from "node:test";
import assert from "node:assert/strict";
const store=new Map(),handlers={},nodes=new Map();
function node(){return {innerHTML:"",textContent:"",scrollTop:0,dataset:{scale:"44"},style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},focus(){}}}
const root=node(),overlays=node(),toast=node();nodes.set("#app",root);nodes.set("#overlays",overlays);nodes.set("#toast",toast);
globalThis.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
globalThis.document={querySelector(s){if(nodes.has(s))return nodes.get(s);if(s==="#timeline-scroll"&&root.innerHTML.includes('id="timeline-scroll"'))return node();if(s==="#search-results"){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)}return null},documentElement:node(),body:node(),addEventListener:(event,fn)=>{handlers[event]=fn}};
globalThis.window={scrollY:0,scrollTo(){},addEventListener(){}};
Object.defineProperty(globalThis,"navigator",{value:{},configurable:true});globalThis.location={protocol:"http:"};
const state=()=>JSON.parse(store.get("luma-demo-v1")||"{}");
const click=(action,extra={})=>handlers.click({target:{closest:sel=>sel==="[data-action]"?{dataset:{action,...extra}}:null},preventDefault(){}});
const change=(dataset,value,type="text",checked=false,name="")=>handlers.change({target:{dataset,value,type,checked,name}});
const input=(dataset,value,id="")=>handlers.input({target:{dataset,value,id,type:"text"}});
test("UI wiring: demo, all views, tags, create/edit/delete, search, preferences",async()=>{
 await import("../app.js");
 assert.match(root.innerHTML,/Explorar con eventos de ejemplo/);
 click("start-demo");assert.match(root.innerHTML,/month-card/);
 click("view",{view:"week"});assert.match(root.innerHTML,/timeline-grid weekly/);
 click("view",{view:"day"});assert.match(root.innerHTML,/timeline-grid daily/);
 click("tab",{tab:"agenda"});assert.match(root.innerHTML,/agenda-group/);
 click("tab",{tab:"search"});input({},"coloquio","search-input");assert.match(nodes.get("#search-results").innerHTML,/Coloquio/);
 click("tab",{tab:"settings"});assert.match(root.innerHTML,/Mis calendarios/);
 click("setting",{setting:"appearance"});click("theme",{value:"dark"});assert.equal(state().prefs.theme,"dark");
 click("theme",{value:"light"});click("tab",{tab:"calendar"});click("view",{view:"month"});
 click("new");assert.match(overlays.innerHTML,/Nuevo evento/);
 input({field:"title"},"Evento QA");
 change({field:"allDay"},"","checkbox",true);
 click("priority",{value:"high"});
 click("toggle-tag",{tag:"Académico"});
 click("new-tag");input({tagInput:""},"Etiqueta única");
 change({},"once","radio",true,"tag-mode");
 click("add-tag-confirm");
 assert.match(overlays.innerHTML,/Etiqueta única/);
 click("save-event");
 let event=state().events.find(e=>e.title==="Evento QA");assert.ok(event);assert.equal(event.priority,"high");assert.ok(event.tags.includes("Etiqueta única"));assert.ok(!state().tags.includes("Etiqueta única"));assert.match(root.innerHTML,/Evento QA/);
 const occurrence=event.id+"@"+event.startDate;
 click("details",{occ:occurrence});assert.match(overlays.innerHTML,/Evento QA/);
 click("edit-event");input({field:"title"},"Evento QA editado");click("save-event");
 event=state().events.find(e=>e.title==="Evento QA editado");assert.ok(event);
 click("details",{occ:event.id+"@"+event.startDate});click("delete-event");click("confirm-sub");
 assert.ok(!state().events.find(e=>e.id===event.id));
});
