import test from "node:test";
import assert from "node:assert/strict";
import {validClientId,mapCalendar,mapEvent,plainDescription,listCalendars,listEvents,readSnapshot,SCOPES,WRITE_SCOPES,canWriteCalendar,newGoogleEventId,serializeGoogleEvent,insertGoogleEvent} from "../google-calendar.js";
test("cliente OAuth web válido y permisos exclusivamente de lectura",()=>{
 assert.equal(validClientId("123-example.apps.googleusercontent.com"),true);
 assert.equal(validClientId("client-secret"),false);
 assert.ok(SCOPES.every(scope=>scope.endsWith(".readonly")));
});
test("mapea calendarios respetando color, nombre y visibilidad",()=>{
 const c=mapCalendar({id:"school",summary:"Escuela",backgroundColor:"#ff99bb",selected:true,accessRole:"owner"});
 assert.equal(c.color,"#ff99bb");assert.equal(c.icon,"graduation-cap");assert.equal(c.name,"Escuela");
 assert.equal(mapCalendar({id:"a",summary:"Personal",selected:false}).visible,false);
});
test("Google usa final exclusivo para día completo y serie expandida sin reconstrucción",()=>{
 const e=mapEvent({id:"g",summary:"Feria",start:{date:"2027-01-11"},end:{date:"2027-01-15"},recurringEventId:"parent"},"cal");
 assert.equal(e.endDate,"2027-01-14");assert.equal(e.repeat,"none");assert.equal(e.googleRecurringId,"parent");
 assert.equal(mapEvent({id:"g",status:"cancelled"},"cal"),null);
 assert.notEqual(e.id,mapEvent({id:"g",start:{date:"2027-01-11"},end:{date:"2027-01-15"}},"another").id);
});
test("paginación y refresco de snapshot: mismo id en mismo calendario no se duplica",async()=>{
 const calls=[];
 const mock=async(url,opts)=>{
  calls.push([url.toString(),opts]);const u=new URL(url);
  if(u.pathname.endsWith("calendarList"))return {ok:true,json:async()=>u.searchParams.has("pageToken")?{items:[{id:"b",summary:"Personal",accessRole:"reader"}]}:{items:[{id:"a",summary:"Escuela",accessRole:"owner",primary:true}],nextPageToken:"next"}};
  const e={id:"same",summary:"Evento",start:{date:"2027-01-02"},end:{date:"2027-01-03"}};
  return {ok:true,json:async()=>({items:[e,e]})};
 };
 const s=await readSnapshot("test_token","2027-01-01","2027-01-10",{fetcher:mock});
 assert.equal(s.events.length,2);assert.equal(s.calendars.length,2);
 assert.ok(calls.every(([_,o])=>o.method==="GET"&&o.headers.Authorization==="Bearer test_token"&&o.cache==="no-store"));
 assert.ok(calls.filter(([u])=>u.includes("/events")).every(([u])=>new URL(u).searchParams.get("singleEvents")==="true"));
 assert.equal(s.account,"Escuela");
});
test("error de un calendario produce aviso, token vencido interrumpe consulta",async()=>{
 const mock=async(url)=>({ok:!String(url).includes("/events"),status:403,json:async()=>({items:[{id:"a",summary:"Compartido",accessRole:"reader"}]})});
 const s=await readSnapshot("fake","2027-01-01","2027-01-10",{fetcher:mock});assert.deepEqual(s.warnings,["Compartido"]);
 await assert.rejects(listCalendars("fake",async()=>({ok:false,status:401})),{status:401});
});

test("creación respeta permisos, fecha inclusiva, metadatos y recurrencia",()=>{
 assert.equal(WRITE_SCOPES[1],"https://www.googleapis.com/auth/calendar.events");
 assert.equal(canWriteCalendar({accessRole:"owner"}),true);assert.equal(canWriteCalendar({accessRole:"reader"}),false);
 const id=newGoogleEventId();
 const body=serializeGoogleEvent({title:"Feria",allDay:true,startDate:"2027-01-11",endDate:"2027-01-14",repeat:"weekly",until:"2027-02-01",tags:["Cultural"],icon:"book-open",priority:"high",reminders:[30],link:"https://example.com"},id);
 assert.match(id,/^[0-9a-f]{32}$/);assert.deepEqual(body.end,{date:"2027-01-15"});assert.equal(body.recurrence[0],"RRULE:FREQ=WEEKLY;INTERVAL=1;UNTIL=20270201");assert.equal(body.extendedProperties.private.lumaTags,'["Cultural"]');assert.equal(mapEvent(body,"cal").link,"https://example.com");
});
test("creación recupera una respuesta perdida sin duplicar el evento",async()=>{
 const id="abcde12345",body={id,extendedProperties:{private:{lumaCreateId:id}}};let posts=0,gets=0;
 const mock=async(url,opts)=>{if(opts.method==="POST"){posts++;throw new Error("conexión perdida")}gets++;assert.match(String(url),new RegExp(id+"$"));return {ok:true,json:async()=>body};};
 assert.deepEqual(await insertGoogleEvent("fake","cal",body,mock),body);assert.equal(posts,1);assert.equal(gets,1);
 await assert.rejects(insertGoogleEvent("fake","cal",body,async()=>({ok:false,status:503})),{uncertain:true});
 await assert.rejects(insertGoogleEvent("fake","cal",body,async()=>({ok:false,status:403})),{status:403});
});

test("descripciones HTML se muestran como texto limpio y no como código",()=>{
 assert.equal(plainDescription('<p>A &amp; B</p><p>Encuentro<br>En línea</p>'),"A & B\nEncuentro\nEn línea");
 assert.equal(plainDescription('<script>alert(1)</script><p>Texto <b>seguro</b></p>'),"Texto seguro");
 assert.equal(plainDescription('a &lt; b &nbsp; &#x1f4c5;'),"a < b   📅");
 const e=mapEvent({id:"g",start:{date:"2027-01-11"},end:{date:"2027-01-12"},description:"<p>Descripción</p>",htmlLink:"https://calendar.google.com/event?eid=test"},"cal");
 assert.equal(e.description,"Descripción");assert.equal(e.googleLink,"https://calendar.google.com/event?eid=test");
});

test("edición Google: PATCH mínimo, instancia conservada, datos ajenos intactos",async()=>{
 const {serializeGooglePatch,patchGoogleEvent}=await import("../google-calendar.js");
 const source=mapEvent({id:"instance",recurringEventId:"parent",etag:'"1"',summary:"Original",description:"<b>Hola</b>",organizer:{self:true},attendees:[{email:"example@example.invalid"}],start:{date:"2027-02-01"},end:{date:"2027-02-03"},extendedProperties:{private:{external:"preservar"}}},"calendar@example.invalid");
 const draft={...source,title:"Modificado",tags:["Cultural"],endDate:"2027-02-04"};
 const body=serializeGooglePatch(source,draft);
 assert.deepEqual(body,{summary:"Modificado",end:{date:"2027-02-05"},extendedProperties:{private:{external:"preservar",lumaTags:'["Cultural"]'}}});
 const result=await patchGoogleEvent("fake",source.calendarId,source.googleId,source.googleEtag,body,async(url,opts)=>{
  assert.match(url.pathname,/calendar%40example.invalid\/events\/instance$/);
  assert.equal(opts.method,"PATCH");assert.equal(opts.headers["If-Match"],'"1"');assert.equal(url.searchParams.get("sendUpdates"),"all");
  assert.deepEqual(JSON.parse(opts.body),body);
  return {ok:true,json:async()=>({id:"instance",etag:'"2"'})};
 });
 assert.equal(result.id,"instance");assert.deepEqual(serializeGooglePatch(source,{...source}),{});
 assert.throws(()=>serializeGooglePatch(source,{...source,calendarId:"other"}));
 for(const raw of [{locked:true},{eventType:"birthday"},{organizer:{self:false},attendees:[{email:"guest@example.invalid"}]},{etag:null}]){
  const e=mapEvent({id:"a",etag:'"1"',start:{date:"2027-02-01"},end:{date:"2027-02-02"},...raw},"cal");
  assert.ok(e.googleMutationBlock);assert.throws(()=>serializeGooglePatch(e,{...e,title:"Cambio"}));
 }
});
test("mutaciones Google condicionales: conflicto, respuesta perdida y eliminación comprobada",async()=>{
 const {patchGoogleEvent,deleteGoogleEvent}=await import("../google-calendar.js");
 let calls=[];
 const conflict=async(url,opts)=>{calls.push(opts.method||"GET");return opts.method==="PATCH"?{ok:false,status:412}:{ok:true,json:async()=>({id:"a",etag:'"2"',summary:"Otro cambio"})}};
 await assert.rejects(patchGoogleEvent("t","cal","a",'"1"',{summary:"Nuevo"},conflict),e=>e.status===412);
 assert.deepEqual(calls,["PATCH","GET"]);
 const recovered=await patchGoogleEvent("t","cal","a",'"1"',{summary:"Nuevo"},async(url,opts)=>{
  if(opts.method==="PATCH")throw Error("network");return {ok:true,json:async()=>({id:"a",etag:'"2"',summary:"Nuevo"})};
 });
 assert.equal(recovered.summary,"Nuevo");
 assert.equal(await deleteGoogleEvent("t","cal","a",'"1"',async(url,opts)=>{
  assert.equal(opts.method,"DELETE");assert.equal(opts.headers["If-Match"],'"1"');assert.equal(url.searchParams.get("sendUpdates"),"all");assert.equal(opts.body,undefined);return {ok:true,status:204}
 }),true);
 await assert.rejects(deleteGoogleEvent("t","cal","a",'"1"',async()=>({ok:false,status:404})),e=>e.status===404);
 await assert.rejects(deleteGoogleEvent("t","cal","a","*",async()=>{throw Error("no request")}));
});

test("la serie completa solicita el recurso padre y conserva la regla y su ETag",async()=>{
 const {fetchGoogleSeries,serializeGooglePatch}=await import("../google-calendar.js");
 const raw={id:"parent-series",summary:"Clase semanal",etag:'"parent-v1"',organizer:{self:true},start:{date:"2026-12-01"},end:{date:"2026-12-02"},recurrence:["RRULE:FREQ=WEEKLY;BYDAY=TU","EXDATE;VALUE=DATE:20261215"]};
 const child={calendarId:"cal/test",googleRecurringId:"parent-series",googleId:"child-id"};
 const fetcher=async(url,opts)=>{assert.match(url.pathname,/\/calendars\/cal%2Ftest\/events\/parent-series$/);assert.equal(opts.method,"GET");return {ok:true,json:async()=>raw}};
 const parent=await fetchGoogleSeries("fake",child,fetcher);
 assert.equal(parent.googleSeriesRoot,true);assert.equal(parent.googleId,"parent-series");assert.equal(parent.googleEtag,'"parent-v1"');
 assert.deepEqual(serializeGooglePatch(parent,{...parent,title:"Clase actualizada"}),{summary:"Clase actualizada"});
 await assert.rejects(fetchGoogleSeries("fake",child,async()=>({ok:true,json:async()=>({...raw,id:"wrong"})})),/serie original/);
});

test("intervalos lejanos no se pierden ni hacen pasar los huecos por consultados",async()=>{
 const {mergeCoverage,missingCoverage,mergeSnapshotEvents}=await import("../google-calendar.js");
 const jan={from:"2027-01-01",to:"2027-01-31"},mar={from:"2027-03-01",to:"2027-03-31"};
 const ranges=mergeCoverage([jan],mar);
 assert.deepEqual(ranges,[jan,mar]);
 assert.deepEqual(missingCoverage(ranges,"2027-01-20","2027-03-04"),[{from:"2027-02-01",to:"2027-02-28"}]);
 assert.deepEqual(mergeCoverage(ranges,{from:"2027-02-01",to:"2027-02-28"}),[{from:jan.from,to:mar.to}]);
 const ev=(id,ds,cal="cal")=>({id,calendarId:cal,startDate:ds,endDate:ds});
 const old=[ev("j","2027-01-11"),ev("m","2027-03-12"),ev("denied","2027-01-11","lost")];
 const snapshot={completeCalendarIds:["cal"],events:[ev("new","2027-03-20")],calendars:[{id:"cal"}]};
 assert.deepEqual(mergeSnapshotEvents(old,snapshot,mar.from,mar.to).map(x=>x.id),["j","new"]);
});
