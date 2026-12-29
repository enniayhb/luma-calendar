// Google Calendar adapter: read and explicitly mutate authorized events. No secrets, tokens, or event contents are persisted here.
import {iso,addDays,pad,CALENDARS,ICON_CATALOG} from "./calendar.js?v=0.5.2";
export const SCOPES=[
 "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
 "https://www.googleapis.com/auth/calendar.events.readonly"
];
export const WRITE_SCOPES=[SCOPES[0],"https://www.googleapis.com/auth/calendar.events"];
export const canWriteCalendar=c=>!!c&&["owner","writer"].includes(c.accessRole);
export const newGoogleEventId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
export const validClientId=s=>typeof s==="string"&&/^[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(s.trim());
const api="https://www.googleapis.com/calendar/v3";
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export class GoogleCalendarError extends Error{
 constructor(status,message){super(message);this.status=status}
}
async function request(path,token,params={},fetcher=fetch){
 const url=new URL(api+path);
 for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null)url.searchParams.set(k,String(v));
 const res=await fetcher(url,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},cache:"no-store"});
 if(!res.ok){
  const status=res.status;
  throw new GoogleCalendarError(status,status===401?"La autorización de Google venció. Vuelve a conectar tu cuenta.":status===403?"Google no permitió esta consulta. Revisa los permisos y que Calendar API esté habilitada.":status===429?"Google limitó temporalmente las consultas. Intenta más tarde.":"No se pudo consultar Google Calendar (error "+status+").");
 }
 return res.json();
}
async function paged(path,token,params,fetcher){
 const items=[];let pageToken;const seen=new Set();
 do{
  const result=await request(path,token,{...params,pageToken},fetcher);items.push(...(result.items||[]));
  pageToken=result.nextPageToken;
  if(pageToken&&seen.has(pageToken))throw new Error("Google devolvió una paginación repetida.");
  if(pageToken)seen.add(pageToken);
 }while(pageToken);
 return items;
}
export async function listCalendars(token,fetcher=fetch){
 return paged("/users/me/calendarList",token,{maxResults:250,showHidden:false},fetcher);
}
export async function listEvents(token,calId,from,to,fetcher=fetch){
 // Use local-device midnight and exclusive next-day upper bound. Google expands recurring series.
 const midnight=ds=>new Date(ds+"T00:00:00").toISOString();
 return paged("/calendars/"+encodeURIComponent(calId)+"/events",token,{
  timeMin:midnight(from),timeMax:midnight(addDays(to,1)),singleEvents:true,showDeleted:false,orderBy:"startTime",maxResults:2500
 },fetcher);
}
export function mapCalendar(g,custom={}){
 const title=g.summaryOverride||g.summary||"Calendario";
 const n=normalize(title);
 const preset=CALENDARS.find(c=>n===normalize(c.name))||
  (n.includes("dgtic")||n.includes("getic")?CALENDARS[1]:n.includes("escuela")||n.includes("universidad")?CALENDARS[0]:n.includes("servicio social")?CALENDARS[3]:n.includes("extraordinario")?CALENDARS[4]:n.includes("personal")?CALENDARS[2]:null);
 return {id:g.id,name:title,color:custom.color||g.backgroundColor||preset?.color||CALENDARS[5].color,icon:custom.icon||preset?.icon||"calendar-days",visible:custom.visible??(g.selected!==false&&!g.hidden),accessRole:g.accessRole,primary:!!g.primary,timeZone:g.timeZone,google:true};
}
function localDateTime(value){
 const d=new Date(value);
 if(Number.isNaN(+d))return null;
 return {date:iso(d),time:pad(d.getHours())+":"+pad(d.getMinutes())};
}
// Google returns HTML descriptions. Convert markup to display text without
// attaching any untrusted elements, image URLs, or scripts to the document.
export function plainDescription(value){
 const named={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",ndash:"–",mdash:"—",hellip:"…"};
 return String(value??"").replace(/<!--[\s\S]*?-->/g,"")
  .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
  .replace(/<\s*br\s*\/?\s*>|<\/\s*(?:p|div|li|h[1-6]|tr|blockquote)\s*>/gi,"\n")
  .replace(/<\s*li(?:\s[^>]*)?>/gi,"• ")
  .replace(/<\/?[a-z][a-z0-9:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\s*\/?>/gi,"")
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(whole,key)=>{
    const k=key.toLowerCase();if(k[0]!=="#")return named[k]??whole;
    const n=k.startsWith("#x")?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
    return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):whole;
  }).replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
export function mapEvent(g,calId){
 if(!g?.id||g.status==="cancelled"||!g.start||!g.end)return null;
 const allDay=!!g.start.date;
 let start,end;
 if(allDay&&g.end.date){start={date:g.start.date,time:"00:00"};end={date:addDays(g.end.date,-1),time:"23:59"};}
 else{start=localDateTime(g.start.dateTime);end=localDateTime(g.end.dateTime);}
 if(!start||!end||end.date<start.date)return null;
 const p=g.extendedProperties?.private||{};
 let tags=[];try{const x=JSON.parse(p.lumaTags||"[]");if(Array.isArray(x))tags=x.filter(t=>typeof t==="string").slice(0,50)}catch{}
 const icon=ICON_CATALOG.includes(p.lumaIcon)?p.lumaIcon:"";
 const guests=(g.attendees?.length||0)>0||!!g.attendeesOmitted;
 const organizerHere=g.organizer?(g.organizer.self===true||g.organizer.email===calId):!guests;
 const mutationBlock=g.locked?"Google ha bloqueado este evento.":g.eventType&&g.eventType!=="default"?"Este tipo de evento se gestiona desde Google Calendar.":!organizerHere?"La invitación pertenece a otro organizador.":!g.etag?"Actualiza el calendario para obtener la versión del evento.":"";

 return {id:JSON.stringify([calId,g.id]),calendarId:calId,title:g.summary||"Sin título",description:plainDescription(g.description),location:g.location||"",link:p.lumaLink||"",googleLink:g.htmlLink||"",startDate:start.date,endDate:end.date,startTime:start.time,endTime:end.time,allDay,repeat:"none",priority:["high","normal","low"].includes(p.lumaPriority)?p.lumaPriority:"normal",tags,icon,reminders:g.reminders?.overrides?.map(r=>r.minutes).filter(Number.isFinite)||[],exceptions:[],until:"",interval:1,googleId:g.id,googleRecurringId:g.recurringEventId||null,googleEtag:g.etag||null,googleMutationBlock:mutationBlock,googleGuests:guests,googlePrivate:{...p},googleStartZone:g.start.timeZone||null,googleEndZone:g.end.timeZone||null,google:true};
}
// Fetch the parent resource (not an expanded occurrence) to safely edit an entire series.
export async function fetchGoogleSeries(token,instance,fetcher=fetch){
 if(!instance?.googleRecurringId||!instance.calendarId)throw new Error("No se encontró la serie recurrente.");
 const raw=await request(eventPath(instance.calendarId,instance.googleRecurringId),token,{},fetcher);
 if(raw.id!==instance.googleRecurringId||raw.recurringEventId||!Array.isArray(raw.recurrence)||!raw.recurrence.length)throw new Error("Google no devolvió la serie original.");
 const parent=mapEvent(raw,instance.calendarId);
 if(!parent||parent.googleMutationBlock||!parent.googleEtag)throw new Error(parent?.googleMutationBlock||"La serie ya no está disponible.");
 return {...parent,googleSeriesRoot:true};
}
export async function readSnapshot(token,from,to,{fetcher=fetch,custom={}}={}){
 const raw=await listCalendars(token,fetcher);
 const calendars=raw.filter(c=>!c.deleted&&c.id&&["owner","writer","reader","freeBusyReader"].includes(c.accessRole)).map(c=>mapCalendar(c,custom[c.id]||{}));
 // Query sequentially to keep mobile usage modest. A calendar-level denial is shown, never silently treated as complete.
 const events=new Map(),warnings=[],completeCalendarIds=[];
 for(const c of calendars){
  if(c.accessRole==="freeBusyReader"){warnings.push(c.name+" (solo disponibilidad)");continue;}
  try{
   for(const rawEvent of await listEvents(token,c.id,from,to,fetcher)){
    const e=mapEvent(rawEvent,c.id);if(e)events.set(e.id,e);
   }
   completeCalendarIds.push(c.id);
  }catch(e){
   if(e.status===403||e.status===404){warnings.push(c.name);continue}
   throw e;
  }
 }
 return {calendars,events:[...events.values()],warnings,completeCalendarIds,account:calendars.find(c=>c.primary)?.name||"Cuenta de Google",accountId:calendars.find(c=>c.primary)?.id||null,from,to};
}

// Coverage is a union of disjoint inclusive date windows, never an envelope
// that falsely claims the gap between distant months has been downloaded.
export function mergeCoverage(ranges,added){
 const sorted=[...ranges,added].filter(r=>r?.from&&r?.to&&r.from<=r.to).sort((a,b)=>a.from.localeCompare(b.from)),out=[];
 for(const r of sorted){const last=out.at(-1);if(last&&r.from<=addDays(last.to,1)){if(r.to>last.to)last.to=r.to;}else out.push({...r});}
 return out;
}
export function missingCoverage(ranges,from,to){
 const gaps=[];let cursor=from;
 for(const r of ranges){if(r.to<cursor)continue;if(r.from>to)break;
  if(r.from>cursor)gaps.push({from:cursor,to:addDays(r.from,-1)<to?addDays(r.from,-1):to});
  if(r.to>=cursor)cursor=addDays(r.to,1);if(cursor>to)break;
 }
 if(cursor<=to)gaps.push({from:cursor,to});return gaps;
}
export function mergeSnapshotEvents(previous,snapshot,from,to){
 // Calendar list is authoritative for access; a newly denied calendar must
 // not retain stale private event details. Replace only the queried window.
 const readable=new Set(snapshot.completeCalendarIds??snapshot.calendars.filter(c=>c.accessRole!=="freeBusyReader").map(c=>c.id));
 const merged=new Map(previous.filter(e=>readable.has(e.calendarId)&&!(e.startDate<=to&&e.endDate>=from)).map(e=>[e.id,e]));
 for(const e of snapshot.events)merged.set(e.id,e);
 return [...merged.values()];
}

// Keep the same Google event ID on every retry; never blindly add a second event.
export function serializeGoogleEvent(d,id){
 if(!/^[a-v0-9]{5,1024}$/.test(id))throw new Error("Identificador de evento inválido.");
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||"")&&!Number.isNaN(+new Date(s+"T00:00:00"))&&iso(new Date(s+"T00:00:00"))===s;
 if(!d.title?.trim()||!validDate(d.startDate)||!validDate(d.endDate)||d.endDate<d.startDate)throw new Error("Revisa el nombre y las fechas del evento.");
 const tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
 const stamp=(ds,t)=>{if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t||""))throw new Error("Revisa las horas del evento.");return new Date(ds+"T"+t+":00").toISOString()};
 const start=d.allDay?{date:d.startDate}:{dateTime:stamp(d.startDate,d.startTime),timeZone:tz};
 const end=d.allDay?{date:addDays(d.endDate,1)}:{dateTime:stamp(d.endDate,d.endTime),timeZone:tz};
 if(!d.allDay&&end.dateTime<=start.dateTime)throw new Error("La hora final debe ser posterior al inicio.");
 const priv={lumaCreateId:id,lumaTags:JSON.stringify([...new Set(d.tags||[])]),lumaIcon:d.icon||"",lumaPriority:d.priority||"normal",lumaLink:d.link||""};
 if((d.tags||[]).length>50||Object.values(priv).some(v=>new TextEncoder().encode(v).length>1024))throw new Error("Las etiquetas o el enlace son demasiado largos para Google Calendar.");
 const reminders=[...new Set(d.reminders||[])];
 if(reminders.length>5||reminders.some(n=>!Number.isInteger(n)||n<0||n>40320))throw new Error("Google Calendar admite hasta cinco recordatorios válidos.");
 const body={id,summary:d.title.trim(),description:d.description||"",location:d.location||"",start,end,extendedProperties:{private:priv},reminders:{useDefault:false,overrides:reminders.map(minutes=>({method:"popup",minutes}))}};
 if(d.repeat&&d.repeat!=="none"){
  const freq={daily:"DAILY",weekly:"WEEKLY",monthly:"MONTHLY",yearly:"YEARLY"}[d.repeat];
  const interval=Number(d.interval||1);
  if(!freq||!Number.isInteger(interval)||interval<1)throw new Error("Revisa la frecuencia de repetición.");
  let rule="RRULE:FREQ="+freq+";INTERVAL="+interval;
  if(d.until){if(!validDate(d.until)||d.until<d.startDate)throw new Error("La repetición debe terminar después del inicio.");rule+=";UNTIL="+(d.allDay?d.until.replace(/-/g,""):new Date(d.until+"T23:59:59").toISOString().replace(/[-:]/g,"").replace(".000Z","Z"));}
  body.recurrence=[rule];
 }
 return body;
}
export async function insertGoogleEvent(token,calId,body,fetcher=fetch){
 const path="/calendars/"+encodeURIComponent(calId)+"/events";
 let failure;
 try{
  const res=await fetcher(new URL(api+path),{method:"POST",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
  if(res.ok){const result=await res.json();if(result.id===body.id&&result.status!=="cancelled")return result;throw new Error("Respuesta inesperada");}
  if(res.status!==409&&res.status<500&&res.status!==408&&res.status!==429)throw new GoogleCalendarError(res.status,res.status===401?"Tu autorización venció.":res.status===403?"Google no permite crear en este calendario. Revisa el permiso de escritura.":res.status===404?"El calendario ya no está disponible.": "Google rechazó el evento ("+res.status+"). Revisa los datos.");
  failure=res.status;
 }catch(e){if(e instanceof GoogleCalendarError)throw e;failure=0;}
 try{
  const existing=await request(path+"/"+encodeURIComponent(body.id),token,{},fetcher);
  if(existing.id===body.id&&existing.status!=="cancelled"&&existing.extendedProperties?.private?.lumaCreateId===body.id)return existing;
 }catch{}
 const error=new GoogleCalendarError(failure,"No pudimos confirmar si Google guardó el evento. Reintenta con el mismo identificador para evitar duplicados.");
 error.uncertain=true;throw error;
}


// Edit only the attributes the person changed. Other Google fields (conference,
// guests, attachments, colors, original recurrence, and private/shared metadata)
// remain on the server. An instance ID is never replaced by its parent ID.
export function serializeGooglePatch(source,draft){
 if(!source?.googleId||!source.googleEtag||source.googleMutationBlock)throw new Error("Este evento no se puede modificar desde Luma.");
 if(draft.calendarId!==source.calendarId)throw new Error("El calendario original no puede cambiarse al editar.");
 const raw=serializeGoogleEvent({...draft,repeat:"none"},"lumaedit");
 const patch={},changed=k=>JSON.stringify(source[k]??null)!==JSON.stringify(draft[k]??null);
 if(source.title!==draft.title)patch.summary=raw.summary;
 if(changed("location"))patch.location=raw.location;
 if(changed("description"))patch.description=raw.description.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
 const startChanged=["allDay","startDate","startTime"].some(changed);
 const endChanged=["allDay","endDate","endTime"].some(changed);
 if(startChanged)patch.start=raw.start;
 if(endChanged)patch.end=raw.end;
 // Preserve zone labels and untouched endpoints.
 if(!draft.allDay&&!source.allDay){
  if(patch.start&&source.googleStartZone)patch.start.timeZone=source.googleStartZone;
  if(patch.end&&source.googleEndZone)patch.end.timeZone=source.googleEndZone;
 }
 const meta={tags:"lumaTags",icon:"lumaIcon",priority:"lumaPriority",link:"lumaLink"};
 const privateChanges={};
 for(const [field,key] of Object.entries(meta))if(changed(field))privateChanges[key]=raw.extendedProperties.private[key];
 if(Object.keys(privateChanges).length)patch.extendedProperties={private:{...source.googlePrivate,...privateChanges}};
 if(changed("reminders"))patch.reminders=raw.reminders;
 return patch;
}

const eventPath=(calId,eventId)=>"/calendars/"+encodeURIComponent(calId)+"/events/"+encodeURIComponent(eventId);
function mutationError(status){
 return new GoogleCalendarError(status,status===401?"Tu autorización venció.":
  status===412?"Este evento cambió en Google. Cierra esta ficha, actualiza el calendario y revisa los cambios antes de volver a editar.":
  status===403?"Google no permite modificar este evento. Revisa los permisos del calendario.":
  status===404||status===410?"El evento ya no está disponible. Actualiza tu calendario.":
  status===429?"Google limitó temporalmente las solicitudes. Intenta más tarde.":
  "Google no pudo completar el cambio ("+status+").");
}
function exactVersion(etag){
 if(typeof etag!=="string"||!etag||etag==="*")throw new Error("Actualiza el calendario para comprobar la versión de este evento.");
}
function uncertainMutation(status){
 const e=new GoogleCalendarError(status,"No pudimos confirmar el cambio en Google. Comprueba el calendario o vuelve a intentar la misma operación.");
 e.uncertain=true;return e;
}
// Compare supplied fields only. Google may normalize dates to offset timestamps
// and descriptions to HTML. Never treat an unrelated version as ours.
function patchMatches(actual,patch){
 for(const [key,val] of Object.entries(patch)){
  const got=actual[key];
  if(key==="description"){if(plainDescription(got)!==plainDescription(val))return false;}
  else if(key==="start"||key==="end"){
   if(val.date){if(got?.date!==val.date)return false;}
   else if(!got?.dateTime||+new Date(got.dateTime)!==+new Date(val.dateTime))return false;
  }else if(key==="extendedProperties"){
   for(const [k,v] of Object.entries(val.private||{}))if(got?.private?.[k]!==v)return false;
  }else if(key==="reminders"){
   if(!!got?.useDefault!==!!val.useDefault)return false;
   const canonical=a=>(a||[]).map(r=>r.method+":"+r.minutes).sort().join(",");
   if(canonical(got?.overrides)!==canonical(val.overrides))return false;
  }else if((got??"")!==val)return false;
 }
 return true;
}
export async function patchGoogleEvent(token,calId,eventId,etag,body,fetcher=fetch){
 exactVersion(etag);
 if(!eventId||!Object.keys(body).length)throw new Error("No hay cambios que guardar.");
 const path=eventPath(calId,eventId),url=new URL(api+path);
 // If the event has guests, Google should notify them. The interface warns
 // and confirms before sending this operation.
 url.searchParams.set("sendUpdates","all");
 let failure=0;
 try{
  const res=await fetcher(url,{method:"PATCH",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json","If-Match":etag},body:JSON.stringify(body),cache:"no-store"});
  if(res.ok){
   const event=await res.json();
   if(event?.id===eventId&&event.status!=="cancelled")return event;
   throw new Error("Respuesta inesperada");
  }
  failure=res.status;
  if(failure!==412&&failure!==408&&failure!==429&&failure<500)throw mutationError(failure);
 }catch(e){if(e instanceof GoogleCalendarError)throw e;failure=0;}
 // A lost reply or a retry after a lost reply must not overwrite a newer
 // revision. Read back the exact resource before reporting success.
 try{
  const current=await request(path,token,{},fetcher);
  if(current.id===eventId&&current.status!=="cancelled"&&patchMatches(current,body))return current;
  if(current.etag&&current.etag!==etag)throw mutationError(412);
 }catch(e){
  if(e.status===412)throw e;
  if(e.status===404||e.status===410)throw mutationError(e.status);
 }
 if(failure===412)throw mutationError(412);
 throw uncertainMutation(failure);
}
export async function deleteGoogleEvent(token,calId,eventId,etag,fetcher=fetch){
 exactVersion(etag);
 if(!eventId)throw new Error("No se identificó el evento.");
 const path=eventPath(calId,eventId),url=new URL(api+path);
 url.searchParams.set("sendUpdates","all");
 let failure=0;
 try{
  const res=await fetcher(url,{method:"DELETE",headers:{Authorization:"Bearer "+token,"If-Match":etag,Accept:"application/json"},cache:"no-store"});
  if(res.ok||res.status===410)return true;
  failure=res.status;
  if(failure!==412&&failure!==408&&failure!==429&&failure<500)throw mutationError(failure);
 }catch(e){if(e instanceof GoogleCalendarError)throw e;failure=0;}
 try{
  const current=await request(path,token,{},fetcher);
  if(current.id===eventId&&current.status==="cancelled")return true;
  if(current.etag&&current.etag!==etag)throw mutationError(412);
 }catch(e){
  if(e.status===410)return true;
  if(e.status===412)throw e;
  // A 404 may also be a permission change. Do not claim an unconfirmed delete.
 }
 if(failure===412)throw mutationError(412);
 throw uncertainMutation(failure);
}
