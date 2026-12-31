// A DOM-double smoke test exercises the application event wiring without a browser binary.
// It does not validate actual browser layout, touch gestures, screen-reader or CSS.
import test from "node:test";
import assert from "node:assert/strict";
const store=new Map(),handlers={},nodes=new Map(),cssValues=new Map();
function node(){return {innerHTML:"",textContent:"",scrollTop:0,dataset:{scale:"44"},style:{setProperty(k,v){cssValues.set(k,v)}},classList:{add(){},remove(){},toggle(){}},focus(){}}}
const root=node(),overlays=node(),toast=node();nodes.set("#app",root);nodes.set("#overlays",overlays);nodes.set("#toast",toast);
globalThis.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
globalThis.document={querySelector(s){if(nodes.has(s))return nodes.get(s);if(s==="#timeline-scroll"&&root.innerHTML.includes('id="timeline-scroll"'))return node();if(s==="#search-results"){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)}return null},documentElement:node(),body:node(),addEventListener:(event,fn)=>{handlers[event]=fn}};
let osReduced=true;
globalThis.window={scrollY:0,scrollTo(x,y){this.scrollY=y},addEventListener(){},matchMedia(){return {matches:osReduced}}};
Object.defineProperty(globalThis,"navigator",{value:{},configurable:true});globalThis.location={protocol:"http:"};
const state=()=>JSON.parse(store.get("luma-demo-v1")||"{}");
const click=(action,extra={})=>handlers.click({target:{closest:sel=>sel==="[data-action]"?{dataset:{action,...extra}}:null},preventDefault(){}});
const change=(dataset,value,type="text",checked=false,name="")=>handlers.change({target:{dataset,value,type,checked,name}});
const input=(dataset,value,id="")=>handlers.input({target:{dataset,value,id,type:"text"}});
test("UI wiring: demo, all views, tags, create/edit/delete, search, preferences",async()=>{
 await import("../app.js");
 assert.match(root.innerHTML,/Organiza tus días/);assert.match(root.innerHTML,/ANNIE/);assert.match(root.innerHTML,/star-field/);click("welcome-begin");assert.match(root.innerHTML,/Explorar con eventos de ejemplo/);assert.doesNotMatch(root.innerHTML,/código libre/);
 click("start-demo");assert.match(root.innerHTML,/Tu calendario, a tu ritmo/);
 const originalEvents=JSON.stringify(state().events),originalPrefs=JSON.stringify(state().prefs);
 click("tour-choice",{key:"view",value:"Semana"});assert.match(root.innerHTML,/mini-week/);
 click("tour-next");click("tour-choice",{key:"created",value:"1"});assert.match(root.innerHTML,/No se creó ningún evento real/);
 click("tour-next");click("tour-choice",{key:"details",value:"1"});assert.match(root.innerHTML,/Detalles del evento/);
 click("tour-next");click("tour-choice",{key:"searchCal",value:"1"});assert.match(root.innerHTML,/1 resultado/);
 click("tour-next");click("tour-choice",{key:"dark",value:"1"});assert.match(root.innerHTML,/tour-dark/);click("tour-next");assert.match(root.innerHTML,/Todo listo/);click("tour-finish");
 assert.equal(state().tutorialStatus,"completed");assert.equal(JSON.stringify(state().events),originalEvents);assert.equal(JSON.stringify(state().prefs),originalPrefs);
 assert.match(root.innerHTML,/month-card/);assert.match(root.innerHTML,/screen-arrive/);
 const neutral=()=>{assert.match(root.innerHTML,/Selecciona un día/);assert.doesNotMatch(root.innerHTML,/class="day-cell[^"]*selected|class="event-card |class="event-list"/);};
 assert.match(root.innerHTML,/day-cell[^"]*selected/);
 // Header is only for month/year navigation. Reset selection, including leap months, and preserve it on cancellation.
 click("choose-day",{day:"2024-01-31"});click("pick-year");
 assert.match(overlays.innerHTML,/Ir a mes y año/);
 assert.equal((overlays.innerHTML.match(/data-action="picker-month"/g)||[]).length,12);
 assert.doesNotMatch(overlays.innerHTML,/picker-day|type="date"/);
 click("picker-year",{value:"2025"});
 assert.match(overlays.innerHTML,/data-value="2025" aria-pressed="true"/);
 click("picker-month",{value:"2"});
 neutral();assert.match(root.innerHTML,/data-day="2025-02-28"/);
 click("choose-day",{day:"2025-02-28"});click("pick-date");click("picker-year",{value:"2024"});click("close");
 assert.match(root.innerHTML,/data-day="2025-02-28"[^>]*aria-pressed="true"/);
 click("pick-date");click("picker-year",{value:"2024"});click("picker-month",{value:"1"});
 click("choose-day",{day:"2024-01-31"});click("pick-date");click("picker-month",{value:"2"});
 neutral();assert.match(root.innerHTML,/data-day="2024-02-29"/);
 click("choose-day",{day:"2024-02-29"});click("next");neutral();click("previous");neutral();click("choose-day",{day:"2024-02-29"});click("today");assert.match(root.innerHTML,/day-cell[^"]*selected/);
 const coincidentDay=state().events.find(e=>e.id==="demo-6").startDate;
 click("choose-day",{day:coincidentDay});assert.match(root.innerHTML,/2 eventos coinciden este día/);assert.match(root.innerHTML,/Horario coincidente/);assert.match(root.innerHTML,/data-action="open-conflicts"/);
 click("open-conflicts",{from:coincidentDay,to:coincidentDay});assert.match(overlays.innerHTML,/Horario compartido/);assert.match(overlays.innerHTML,/11:00 – 12:00/);assert.match(overlays.innerHTML,/Revisión de materiales/);assert.match(overlays.innerHTML,/Preparar extraordinario/);
 click("conflict-details",{occ:"demo-6@"+coincidentDay});assert.match(overlays.innerHTML,/Volver a coincidencias/);click("back-conflicts");assert.match(overlays.innerHTML,/Horario compartido/);click("close");assert.doesNotMatch(root.innerHTML,/screen-arrive/);
 click("view",{view:"week"});assert.match(root.innerHTML,/timeline-grid weekly/);assert.match(root.innerHTML,/screen-arrive/);assert.match(root.innerHTML,/2 eventos coinciden esta semana/);
 const overlapBlocks=[...root.innerHTML.matchAll(/<button class="timeline-event week-event overlap overlap-icon-only[^"]*"[^>]*>([\s\S]*?)<\/button>/g)];
 assert.equal(overlapBlocks.length,2);
 for(const block of overlapBlocks){assert.match(block[1],/<svg/);assert.doesNotMatch(block[1],/<strong|overlap-indicator/);assert.match(block[0],/aria-label="[^"]+Coincidencia de horario/);}
 assert.match(root.innerHTML,/<button class="timeline-event week-event[^>]+><span class="timeline-event-content"><strong>Seminario de investigación<\/strong>/);
 assert.match(root.innerHTML,/week-screen/);assert.doesNotMatch(root.innerHTML,/class="event-card /);click("details",{occ:"demo-7@"+coincidentDay,day:coincidentDay});assert.match(overlays.innerHTML,/Preparar extraordinario/);click("close");
 click("view",{view:"day"});assert.match(root.innerHTML,/timeline-grid daily/);assert.match(root.innerHTML,/timeline-conflict/);
 click("details",{occ:"demo-6@"+coincidentDay});assert.match(overlays.innerHTML,/Coincide con Preparar extraordinario/);click("close");
 click("tab",{tab:"agenda"});assert.match(root.innerHTML,/agenda-group/);assert.match(root.innerHTML,/screen-arrive/);change({actionChange:"agenda-period"},"week");assert.doesNotMatch(root.innerHTML,/screen-arrive/);assert.match(root.innerHTML,/Horario coincidente/);
 click("tab",{tab:"search"});input({},"coloquio","search-input");assert.match(nodes.get("#search-results").innerHTML,/Coloquio/);
 click("tab",{tab:"settings"});assert.match(root.innerHTML,/Mis calendarios/);click("setting",{setting:"tutorial"});assert.match(root.innerHTML,/Saltar tutorial/);click("tour-skip");assert.match(root.innerHTML,/Mis calendarios/);assert.equal(state().tutorialStatus,"completed");
 click("setting",{setting:"appearance"});assert.match(root.innerHTML,/screen-arrive/);click("theme",{value:"dark"});assert.doesNotMatch(root.innerHTML,/screen-arrive/);assert.equal(document.documentElement.dataset.theme,"dark");assert.notEqual(state().prefs.theme,"dark");
 click("theme",{value:"light"});assert.match(root.innerHTML,/Guardar cambios/);
 const rangeOutput=node();nodes.set('[data-pref-output="pastel"]',rangeOutput);
 handlers.input({target:{dataset:{pref:"pastel"},type:"range",value:"35"}});
 assert.equal(cssValues.get("--pastel-percent"),"35%");assert.equal(rangeOutput.textContent,"35%");
 change({pref:"pastel"},"35","range");assert.notEqual(state().prefs.pastel,35);
 handlers.input({target:{dataset:{pref:"transparency"},type:"range",value:"25"}});
 assert.equal(cssValues.get("--glass-opacity"),"75%");
 nodes.set('[data-pref="transparency"]',{dataset:{pref:"transparency"},type:"range",value:"25"});
 click("save-appearance");assert.equal(state().prefs.transparency,25);assert.match(toast.textContent,/Apariencia guardada/);
 click("settings-back");click("setting",{setting:"appearance"});
 assert.match(root.innerHTML,/data-pref-output="pastel">35%/);assert.match(root.innerHTML,/data-pref-output="transparency">25%/);
 click("tab",{tab:"calendar"});click("view",{view:"month"});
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
 let event=state().events.find(e=>e.title==="Evento QA");assert.ok(event);assert.equal(event.priority,"high");assert.ok(event.tags.includes("Etiqueta única"));assert.ok(!state().tags.includes("Etiqueta única"));click("choose-day",{day:event.startDate});assert.match(root.innerHTML,/Evento QA/);
 const occurrence=event.id+"@"+event.startDate;
 click("details",{occ:occurrence});assert.match(overlays.innerHTML,/Evento QA/);
 click("edit-event");input({field:"title"},"Evento QA editado");click("save-event");
 event=state().events.find(e=>e.title==="Evento QA editado");assert.ok(event);
 click("details",{occ:event.id+"@"+event.startDate});click("delete-event");click("confirm-sub");
 assert.ok(!state().events.find(e=>e.id===event.id));
 // A fresh module instance simulates reloading with the same browser storage.
 await import("../app.js?reload=1");
 click("tab",{tab:"settings"});click("setting",{setting:"appearance"});
 assert.match(root.innerHTML,/data-pref-output="pastel">35%/);
 assert.match(root.innerHTML,/data-pref-output="transparency">25%/);
 assert.equal(cssValues.get("--glass-opacity"),"75%");
 click("settings-back");assert.match(root.innerHTML,/screen-arrive/);
 click("setting",{setting:"accessibility"});
 change({pref:"motionMode"},"reduced","select-one");
 click("save-appearance");assert.equal(state().prefs.reducedMotion,true);
 assert.equal(document.documentElement.dataset.motion,"reduced");
 click("tab",{tab:"calendar"});assert.doesNotMatch(root.innerHTML,/screen-arrive/);
 click("tab",{tab:"settings"});click("setting",{setting:"accessibility"});
 change({pref:"motionMode"},"auto","select-one");assert.equal(document.documentElement.dataset.motion,"auto");
 assert.doesNotMatch(root.innerHTML,/screen-arrive/);
 click("preview-motion");assert.match(toast.textContent,/Activa las animaciones/);
 osReduced=false;click("preview-motion");assert.match(root.innerHTML,/screen-arrive/);
 osReduced=true;change({pref:"motionMode"},"on","select-one");assert.match(root.innerHTML,/screen-arrive/);
 click("save-appearance");assert.equal(state().prefs.motionMode,"on");
 click("tab",{tab:"calendar"});assert.match(root.innerHTML,/screen-arrive/);
 // Exercise the real-mode UI with an entirely mocked GIS and Calendar API.
 const demoCount=state().events.length,when=state().events.find(e=>e.id==="demo-6").startDate;
 let authPromise;
 globalThis.google={accounts:{oauth2:{hasGrantedAllScopes:(_r,...scopes)=>scopes.every(s=>s.endsWith(".readonly")),initTokenClient(config){return {requestAccessToken(){authPromise=config.callback({access_token:"mock_token_only",expires_in:3600})}}}}}};
 globalThis.fetch=async url=>{
  const u=new URL(url);
  const items=u.pathname.endsWith("calendarList")?[{id:"fake-calendar",summary:"Google de prueba",primary:true,selected:true,accessRole:"owner",backgroundColor:"#aabbcc"}]:[{id:"mock-event",summary:"Evento remoto simulado",start:{date:when},end:{date:when}} ,{id:"real-2",summary:"Evento remoto visible",start:{date:when},end:{date:state().events.find(e=>e.id==="demo-3").endDate}}];
  return {ok:true,json:async()=>({items})};
 };
 click("tab",{tab:"settings"});click("setting",{setting:"google"});
 assert.match(root.innerHTML,/ID de cliente OAuth/);
 nodes.set("#google-client-input",{value:"123-example.apps.googleusercontent.com",dataset:{googleClient:""}});
 click("save-google-client");click("google-authorize-read");await authPromise;
 assert.match(root.innerHTML,/Conectado · solo lectura/);
 assert.ok(state().googleMode);assert.equal(state().events.length,demoCount);
 assert.doesNotMatch(store.get("luma-demo-v1"),/mock_token_only|Evento remoto visible|fake-calendar/);
 click("choose-day",{day:when});assert.match(root.innerHTML,/Evento remoto visible/);
 assert.doesNotMatch(root.innerHTML,/data-action="new"/);
 click("details",{occ:JSON.stringify(["fake-calendar","real-2"])+"@"+when});assert.match(overlays.innerHTML,/Conexión de solo lectura/);
 assert.doesNotMatch(overlays.innerHTML,/data-action="edit-event"/);
 click("close");click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");
 assert.equal(state().googleMode,false);assert.equal(state().events.length,demoCount);assert.match(root.innerHTML,/Restablecer ejemplos/);
});

test("Android: selector nativo, una cuenta, datos privados, retroceso", async()=>{
 let authCalls=0;
 globalThis.Capacitor={
   isNativePlatform:()=>true,getPlatform:()=>"android",
   Plugins:{LumaGoogle:{authorize:async()=>{authCalls++;return {accessToken:"android_mock_token",expiresIn:2700}}}}
 };
 // Authorization must never try to initialize the web OAuth client inside the APK.
 globalThis.google=undefined;
 await import("../app.js?android=1");
 const before=state().events.length;
 click("tab",{tab:"settings"});click("setting",{setting:"google"});
 assert.match(root.innerHTML,/Seleccionar cuenta de Google/);
 assert.doesNotMatch(root.innerHTML,/ID de cliente OAuth|origen https/);
 click("google-authorize");
 await new Promise(resolve=>setTimeout(resolve,25));
 assert.equal(authCalls,1);
 assert.match(root.innerHTML,/Conectado · solo lectura/);
 assert.equal(state().events.length,before);
 assert.doesNotMatch(store.get("luma-demo-v1"),/android_mock_token|Evento remoto visible/);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");
 assert.equal(state().googleMode,false);
 assert.equal(window.lumaNativeBack(),true);
 assert.match(root.innerHTML,/Mis calendarios/);
 assert.equal(window.lumaNativeBack(),true);
 assert.match(root.innerHTML,/month-card/);
 assert.equal(window.lumaNativeBack(),false);
 // New session with a limited calendar and a readable all-day event.
 const day=state().events.find(e=>e.id==="demo-6").startDate;
 const limitedName="Calendario con disponibilidad de prueba";
 globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.pathname.endsWith("calendarList"))return {ok:true,json:async()=>({items:[
   {id:"readable",summary:"Lectura de prueba",primary:true,accessRole:"owner",backgroundColor:"#718fd6"},
   {id:"busy-only",summary:limitedName,accessRole:"freeBusyReader"}
  ]})};
  return {ok:true,json:async()=>({items:[{id:"all-day",summary:"Evento de día completo QA",start:{date:day},end:{date:new Date(new Date(day+"T12:00:00Z").getTime()+86400000).toISOString().slice(0,10)}}]})};
 };
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-authorize");
 await new Promise(resolve=>setTimeout(resolve,25));
 assert.match(root.innerHTML,/Conectado · solo lectura/);
 assert.doesNotMatch(root.innerHTML,/Consulta parcial|Calendarios con acceso limitado|Calendario con disponibilidad de prueba/);
 click("view",{view:"month"});click("choose-day",{day});
 assert.match(root.innerHTML,/class="day-cell [^"]*selected[^"]*on-range[^"]*"[^>]*data-day="[^"]+"[^>]*style="--event:#718fd6;--range-ink-light:#[0-9a-f]{6};--range-ink-dark:#[0-9a-f]{6}"/);
 assert.equal(cssValues.get("--range-selection-percent"),Math.min(100,Number(state().prefs.pastel)+30)+"%");
 assert.match(root.innerHTML,/class="day-range"/);
 assert.match(root.innerHTML,/aria-current="date"/);
 window.scrollY=230;
 handlers.touchstart({target:{closest:()=>true},touches:[{clientX:300,clientY:200}]});
 handlers.touchend({changedTouches:[{clientX:100,clientY:202}]});
 assert.equal(window.scrollY,230);
 click("previous");assert.equal(window.scrollY,230);
 handlers.touchstart({target:{closest:()=>true},touches:[{clientX:300,clientY:200}]});
 handlers.touchcancel();
 handlers.touchend({changedTouches:[{clientX:100,clientY:202}]});
 assert.equal(window.scrollY,230);
 click("tab",{tab:"agenda"});assert.doesNotMatch(root.innerHTML,/Calendarios con acceso limitado|Calendario con disponibilidad de prueba/);
 click("tab",{tab:"search"});assert.doesNotMatch(root.innerHTML,/Calendarios con acceso limitado|Consulta parcial/);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});
 assert.match(root.innerHTML,/<details class="google-diagnostics">/);
 assert.match(root.innerHTML,/Calendarios con acceso limitado/);
 assert.match(root.innerHTML,/1 calendario/);
 assert.match(root.innerHTML,/Calendario con disponibilidad de prueba \(solo disponibilidad\)/);
 click("google-disconnect");
 assert.doesNotMatch(root.innerHTML,/Calendarios con acceso limitado/);
});


test("selección sobre un evento: cápsula del mismo tamaño de la barra, sin contorno",async()=>{
 const {readFile}=await import("node:fs/promises");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 const overlay=css.match(/\.day-cell\.selected\.on-range::before\{([^}]+)\}/)?.[1];
 assert.ok(overlay);
 assert.match(overlay,/top:2px;left:2px;right:2px;height:var\(--date-range-height,31px\);border-radius:999px/);
 assert.match(overlay,/background:color-mix\(in srgb,var\(--event\) var\(--range-selection-percent\)/);
 assert.match(css,/\.date-range-layer\{[^}]*top:2px[^}]*height:var\(--date-range-height,31px\)/);
 assert.match(css,/\.dates-row\{--date-range-height:29px\}/);
 assert.match(css,/\.day-cell\.selected\.on-range \.day-num\{position:relative;background:transparent;[^}]*box-shadow:none/);
});


test("Android: permiso de escritura, destino editable y creación confirmada en Google",async()=>{
 let requestedWrite,posts=0,patches=0,deletes=0,savedEvent;
 globalThis.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{LumaGoogle:{authorize:async ({write})=>{requestedWrite=write;return {accessToken:"write_mock",expiresIn:2700,canWrite:write}}}}};
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.pathname.endsWith("calendarList"))return {ok:true,json:async()=>({items:[
   {id:"owner-cal",summary:"Personal",primary:true,accessRole:"owner"},
   {id:"read-cal",summary:"Solo consulta",accessRole:"reader"}
  ]})};
  if(opts.method==="POST"){
   posts++;assert.match(u.pathname,/owner-cal/);savedEvent={...JSON.parse(opts.body),etag:'"v1"',organizer:{self:true}};return {ok:true,json:async()=>savedEvent};
  }
  if(opts.method==="PATCH"||opts.method==="DELETE"){
   assert.match(u.pathname,new RegExp("/owner-cal/events/"+savedEvent.id+"$"));assert.equal(opts.headers["If-Match"],savedEvent.etag);
   if(opts.method==="PATCH"){patches++;savedEvent={...savedEvent,...JSON.parse(opts.body),etag:'"v2"'};return {ok:true,json:async()=>savedEvent}}
   deletes++;savedEvent=null;return {ok:true,status:204};
  }
  return {ok:true,json:async()=>({items:u.pathname.includes("owner-cal")&&savedEvent?[savedEvent]:[]})};
 };
 await import("../app.js?android=write");
 const before=state().events.length;
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-authorize");
 await new Promise(r=>setTimeout(r,25));
 assert.equal(requestedWrite,true);assert.match(root.innerHTML,/edición activa/);assert.match(root.innerHTML,/data-action="new"/);
 click("new");assert.match(overlays.innerHTML,/Personal/);assert.doesNotMatch(overlays.innerHTML,/Solo consulta/);
 input({field:"title"},"Evento nuevo real simulado");
 change({field:"allDay"},"","checkbox",true);click("priority",{value:"high"});click("toggle-tag",{tag:"Académico"});
 click("save-event");click("save-event");
 await new Promise(r=>setTimeout(r,30));
 assert.equal(posts,1);assert.equal(savedEvent.summary,"Evento nuevo real simulado");assert.equal(savedEvent.extendedProperties.private.lumaPriority,"high");click("choose-day",{day:savedEvent.start.date});assert.match(root.innerHTML,/Evento nuevo real simulado/);
 const occ=JSON.stringify(["owner-cal",savedEvent.id])+"@"+savedEvent.start.date;
 click("details",{occ});click("edit-event");input({field:"title"},"Evento editado real simulado");click("save-event");
 await new Promise(r=>setTimeout(r,30));assert.equal(patches,1);assert.equal(savedEvent.summary,"Evento editado real simulado");assert.match(root.innerHTML,/Evento editado real simulado/);
 click("details",{occ});click("delete-event");click("close-sub");assert.equal(deletes,0);click("delete-event");click("confirm-sub");
 await new Promise(r=>setTimeout(r,30));assert.equal(deletes,1);assert.equal(savedEvent,null);assert.doesNotMatch(root.innerHTML,/Evento editado real simulado/);
 assert.equal(state().events.length,before);assert.doesNotMatch(store.get("luma-demo-v1"),/write_mock|Evento nuevo real simulado/);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");
});


test("Selector de fecha según vista: mes directo, semana y día exacto con febrero bisiesto",async()=>{
 await import("../app.js?picker043");
 click("tab",{tab:"calendar"});click("view",{view:"month"});
 click("pick-date");assert.doesNotMatch(overlays.innerHTML,/picker-day-grid/);click("picker-year",{value:"2028"});click("picker-month",{value:"2"});
 assert.match(root.innerHTML,/Febrero/);
 click("view",{view:"week"});click("pick-date");
 assert.match(overlays.innerHTML,/Ir a una semana/);
 assert.equal((overlays.innerHTML.match(/data-action="picker-day"/g)||[]).length,29);
 click("picker-month",{value:"3"});assert.match(overlays.innerHTML,/data-day="2028-03-31"/);
 click("picker-day",{day:"2028-03-15"});assert.equal(overlays.innerHTML,"");assert.match(root.innerHTML,/data-day="2028-03-15"/);
 click("view",{view:"day"});click("pick-year");click("picker-month",{value:"2"});click("picker-day",{day:"2028-02-29"});
 assert.match(root.innerHTML,/Martes, 29/);
 click("pick-year");click("picker-year",{value:"2027"});assert.equal((overlays.innerHTML.match(/data-action="picker-day"/g)||[]).length,28);
 click("close");assert.match(root.innerHTML,/Martes, 29/);
});

test("Android recuerda autorización, restaura sin selector, limpia token rechazado y olvida cuenta",async()=>{
 let restored=0,interactive=0,forgot=0,rejected;
 store.set("luma-demo-v1",JSON.stringify({...state(),googleMode:true,onboarded:true,lastSeenVersion:"0.5.5"}));
 globalThis.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{LumaGoogle:{
  authorize:async()=>{interactive++;return {accessToken:"never_used",canWrite:true}},
  restore:async options=>{restored++;if(options.rejectedToken)rejected=options.rejectedToken;return {accessToken:restored===1?"old_token":"new_token",canWrite:true,expiresIn:2700}},
  forget:async()=>{forgot++}
 }}};
 globalThis.fetch=async(url,options)=>{
  if(options.headers.Authorization==="Bearer old_token")return {ok:false,status:401};
  const items=new URL(url).pathname.endsWith("calendarList")?[{id:"silent-cal",summary:"Cuenta restaurada",primary:true,accessRole:"owner"}]:[];
  return {ok:true,json:async()=>({items})};
 };
 await import("../app.js?restore043");
 await new Promise(r=>setTimeout(r,60));
 assert.equal(restored,2);assert.equal(rejected,"old_token");assert.equal(interactive,0);
 assert.match(root.innerHTML,/Conectado · edición activa/);
 assert.doesNotMatch(store.get("luma-demo-v1"),/old_token|new_token|silent-cal/);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");
 assert.equal(forgot,1);assert.equal(state().googleMode,false);
});

test("búsqueda sin texto: calendario, etiqueta, sin etiqueta, fechas, periodo y combinación",async()=>{
 store.set("luma-demo-v1",JSON.stringify({...state(),googleMode:false,onboarded:true,lastSeenVersion:"0.5.5"}));
 await import("../app.js?search051");
 click("tab",{tab:"search"});click("reset-search");
 change({actionChange:"search-tag"},"Académico");
 assert.match(root.innerHTML,/resultado/);assert.match(root.innerHTML,/Seminario de investigación/);assert.doesNotMatch(root.innerHTML,/Tiempo personal/);
 change({actionChange:"search-calendar"},"school");
 assert.match(root.innerHTML,/Seminario de investigación/);assert.doesNotMatch(root.innerHTML,/Coloquio/);
 input({},"Seminario","search-input");assert.match(nodes.get("#search-results").innerHTML,/Seminario de investigación/);assert.doesNotMatch(nodes.get("#search-results").innerHTML,/Revisión de pendientes/);
 click("reset-search");change({actionChange:"search-tag"},"__luma_no_tags__");assert.match(root.innerHTML,/Tiempo personal/);assert.doesNotMatch(root.innerHTML,/Seminario de investigación/);
 change({actionChange:"search-calendar"},"school");assert.match(root.innerHTML,/No se encontraron eventos con estos filtros/);
 click("reset-search");click("search-range");const ds=state().events.find(x=>x.id==="demo-8").startDate;
 change({actionChange:"search-start"},ds);change({actionChange:"search-end"},ds);assert.match(root.innerHTML,/Tiempo personal/);
 click("reset-search");click("search-period",{value:"past"});assert.match(root.innerHTML,/Encuentro académico/);assert.doesNotMatch(root.innerHTML,/Revisión de pendientes/);
 click("reset-search");click("search-period",{value:"all"});assert.match(root.innerHTML,/resultado/);
 click("reset-search");assert.match(root.innerHTML,/Busca por texto o combina calendarios/);
});

test("Android: caché local silenciosa, serie raíz y eliminación selectiva",async()=>{
 let getSeries=0,patches=0,deletes=0,restoreResolve;
 const day=state().events.find(x=>x.id==="demo-6").startDate;
 const end=new Date(new Date(day+"T12:00:00Z").getTime()+86400000).toISOString().slice(0,10);
 const raw={id:"parent",summary:"Serie QA",start:{date:day},end:{date:end},etag:'"parent1"',recurrence:["RRULE:FREQ=DAILY"],organizer:{self:true}};
 const instance={...raw,id:"instance",recurrence:undefined,recurringEventId:"parent",etag:'"instance1"'};
 let remote=[instance];
 globalThis.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{LumaGoogle:{authorize:async()=>({accessToken:"private_test_token",canWrite:true,expiresIn:2700}),restore:()=>new Promise(r=>{restoreResolve=r}),forget:async()=>{}}}};
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.pathname.endsWith("calendarList"))return {ok:true,json:async()=>({items:[{id:"cache-cal",summary:"Personal QA",primary:true,accessRole:"owner"}]})};
  if(u.pathname.endsWith("/events/parent")){
   if(opts.method==="PATCH"){patches++;assert.equal(opts.headers["If-Match"],raw.etag);Object.assign(raw,JSON.parse(opts.body),{etag:'"parent2"'});remote=remote.map(e=>({...e,summary:raw.summary}));return {ok:true,json:async()=>raw}}
   if(opts.method==="DELETE"){deletes++;assert.equal(opts.headers["If-Match"],raw.etag);remote=[];return {ok:true,status:204}}
   getSeries++;return {ok:true,json:async()=>raw}
  }
  return {ok:true,json:async()=>({items:remote})};
 };
 await import("../app.js?cache051");click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-authorize");await new Promise(r=>setTimeout(r,35));
 const cache=store.get("luma-google-cache-v1");assert.match(cache,/Serie QA/);assert.doesNotMatch(cache,/private_test_token/);assert.doesNotMatch(toast.textContent,/Calendarios de Google actualizados/);
 await import("../app.js?cache051restart");
 click("choose-day",{day});assert.match(root.innerHTML,/Serie QA/);assert.ok(restoreResolve);
 restoreResolve({accessToken:"private_test_token",canWrite:true,expiresIn:2700});await new Promise(r=>setTimeout(r,35));
 assert.match(root.innerHTML,/Serie QA/);assert.match(root.innerHTML,/edición activa/);
 const occ=JSON.stringify(["cache-cal","instance"])+"@"+day;
 click("details",{occ});click("edit-event");assert.match(overlays.innerHTML,/Toda la serie/);
 click("google-scope",{value:"all"});await new Promise(r=>setTimeout(r,20));assert.match(overlays.innerHTML,/Editar serie/);assert.equal(getSeries,1);
 input({field:"title"},"Serie actualizada QA");click("save-event");assert.match(overlays.innerHTML,/Guardar cambios en toda la serie/);click("confirm-sub");await new Promise(r=>setTimeout(r,30));assert.equal(patches,1);
 assert.match(root.innerHTML,/Serie actualizada QA/);
 click("details",{occ});click("delete-event");click("google-scope",{value:"all"});await new Promise(r=>setTimeout(r,25));assert.match(overlays.innerHTML,/Eliminar toda la serie/);click("close-sub");assert.equal(deletes,0);
 click("delete-event");click("google-scope",{value:"all"});await new Promise(r=>setTimeout(r,25));click("confirm-sub");await new Promise(r=>setTimeout(r,30));assert.equal(deletes,1);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");assert.equal(store.get("luma-google-cache-v1"),undefined);
});

test("Android 0.5.2: cached months remain and a delayed read cannot overwrite a new event",async()=>{
 const {iso,addDays}=await import("../calendar.js");
 const ds=iso(),future="2032-02-05",calId="rangeqa";
 const old={id:"old",summary:"Evento conservado QA",etag:'"old"',start:{date:ds},end:{date:addDays(ds,1)},organizer:{self:true}};
 let remote=[old],release,block=false,writes=0,reads=0;
 globalThis.Capacitor={isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{LumaGoogle:{authorize:async()=>({accessToken:"range_test_token",canWrite:true,expiresIn:2700}),forget:async()=>{}}}};
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);if(u.pathname.endsWith("calendarList"))return {ok:true,json:async()=>({items:[{id:calId,summary:"Calendario QA",primary:true,accessRole:"owner"}]})};
  if(opts.method==="POST"){writes++;const saved={...JSON.parse(opts.body),summary:"Creado durante consulta QA",etag:'"created"',organizer:{self:true}};remote.push(saved);return {ok:true,json:async()=>saved};}
  reads++;const from=new Date(u.searchParams.get("timeMin")),to=new Date(u.searchParams.get("timeMax"));
  const day=e=>new Date(e.start.date||e.start.dateTime);
  const items=remote.filter(e=>day(e)>=from&&day(e)<to);
  if(block){block=false;await new Promise(r=>release=r);}
  return {ok:true,json:async()=>({items})};
 };
 await import("../app.js?range052");
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-authorize");
 await new Promise(r=>setTimeout(r,30));click("choose-day",{day:ds});assert.match(root.innerHTML,/Evento conservado QA/);
 block=true;click("pick-date");click("picker-year",{value:"2032"});click("picker-month",{value:"2"});
 await new Promise(r=>setTimeout(r,25));assert.ok(release);assert.match(root.innerHTML,/Consultando fechas adicionales/);
 click("new");assert.match(overlays.innerHTML,/Nuevo evento/);
 input({field:"title"},"Creado durante consulta QA");click("save-event");await new Promise(r=>setTimeout(r,25));assert.equal(writes,1);
 // In-flight read was captured before POST and may not revert it.
 release();await new Promise(r=>setTimeout(r,45));assert.ok(reads>=3);
 let cached=JSON.parse(store.get("luma-google-cache-v1"));assert.equal(cached.ranges.length,2);
 assert.ok(cached.events.some(e=>e.title==="Evento conservado QA"));
 assert.ok(cached.events.some(e=>e.title==="Creado durante consulta QA"));
 click("today");click("choose-day",{day:ds});assert.match(root.innerHTML,/Evento conservado QA/);
 click("tab",{tab:"settings"});click("setting",{setting:"google"});click("google-disconnect");
});

test("0.5.5: contextual poses, independent mascot motion, and cleaned holiday summaries",async()=>{
 const previous=state(); const day=previous.events.find(e=>e.id==="demo-6").startDate;
 store.set("luma-demo-v1",JSON.stringify({...previous,googleMode:false,onboarded:true,lastSeenVersion:"0.5.5",prefs:{...previous.prefs,mascotMotion:"full",motionMode:"on"},events:[{id:"holiday-qa",title:"Fiesta QA",calendarId:"school",startDate:day,endDate:day,allDay:true,repeat:"none",icon:"calendar-days",description:"Celebración\nPara ocultar las celebraciones, ve a Configuración en Google Calendar > Festivos.",tags:[],exceptions:[],reminders:[]}]}));
 globalThis.Capacitor=undefined;osReduced=false;
 await import("../app.js?mascot055");
 click("tab",{tab:"settings"});click("setting",{setting:"accessibility"});
 assert.match(root.innerHTML,/Animaciones de Luma/);assert.match(root.innerHTML,/luma-star.webp/);
 change({pref:"mascotMotion"},"static","select-one");
 assert.equal(document.documentElement.dataset.mascotMotion,"static");assert.equal(state().prefs.mascotMotion,"full");
 click("save-appearance");assert.equal(state().prefs.mascotMotion,"static");
 change({pref:"mascotMotion"},"reduced","select-one");assert.equal(document.documentElement.dataset.mascotMotion,"reduced");
 click("settings-back");assert.equal(document.documentElement.dataset.mascotMotion,"static");
 click("setting",{setting:"tutorial"});assert.match(root.innerHTML,/luma-point.webp/);
 click("tour-next");assert.match(root.innerHTML,/luma-add.webp/);click("tour-next");assert.match(root.innerHTML,/luma-peek.webp/);click("tour-next");assert.match(root.innerHTML,/luma-search.webp/);click("tour-skip");
 click("tab",{tab:"calendar"});click("view",{view:"month"});click("choose-day",{day:"2039-01-01"});assert.match(root.innerHTML,/luma-rest.webp/);
 click("tab",{tab:"search"});input({},"no existe zz xx","search-input");assert.match(nodes.get("#search-results").innerHTML,/luma-search.webp/);
 click("tab",{tab:"agenda"});change({actionChange:"agenda-period"},"range");change({actionChange:"range-start"},day);change({actionChange:"range-end"},day);
 assert.match(root.innerHTML,/Fiesta QA/);assert.doesNotMatch(root.innerHTML,/Para ocultar las celebraciones/);
 assert.match(state().events[0].description,/Para ocultar las celebraciones/);
 click("details",{occ:"holiday-qa@"+day});assert.match(overlays.innerHTML,/Para ocultar las celebraciones/);click("close");
 click("tab",{tab:"calendar"});click("new");assert.match(overlays.innerHTML,/luma-add.webp/);click("cancel-form");
});
