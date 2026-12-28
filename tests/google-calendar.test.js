import test from "node:test";
import assert from "node:assert/strict";
import {validClientId,mapCalendar,mapEvent,listCalendars,listEvents,readSnapshot,SCOPES} from "../google-calendar.js";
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
