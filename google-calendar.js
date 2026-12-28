// Google Calendar adapter: read and explicitly create events. No secrets, tokens, or event contents are persisted here.
import {iso,addDays,pad,CALENDARS,ICON_CATALOG} from "./calendar.js?v=0.4.2";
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
 return {id:JSON.stringify([calId,g.id]),calendarId:calId,title:g.summary||"Sin título",description:plainDescription(g.description),location:g.location||"",link:p.lumaLink||g.htmlLink||"",googleLink:g.htmlLink||"",startDate:start.date,endDate:end.date,startTime:start.time,endTime:end.time,allDay,repeat:"none",priority:["high","normal","low"].includes(p.lumaPriority)?p.lumaPriority:"normal",tags,icon,reminders:g.reminders?.overrides?.map(r=>r.minutes).filter(Number.isFinite)||[],exceptions:[],until:"",interval:1,googleId:g.id,googleRecurringId:g.recurringEventId||null,googleEtag:g.etag||null,google:true};
}
export async function readSnapshot(token,from,to,{fetcher=fetch,custom={}}={}){
 const raw=await listCalendars(token,fetcher);
 const calendars=raw.filter(c=>!c.deleted&&c.id&&["owner","writer","reader","freeBusyReader"].includes(c.accessRole)).map(c=>mapCalendar(c,custom[c.id]||{}));
 // Query sequentially to keep mobile usage modest. A calendar-level denial is shown, never silently treated as complete.
 const events=new Map(),warnings=[];
 for(const c of calendars){
  if(c.accessRole==="freeBusyReader"){warnings.push(c.name+" (solo disponibilidad)");continue;}
  try{
   for(const rawEvent of await listEvents(token,c.id,from,to,fetcher)){
    const e=mapEvent(rawEvent,c.id);if(e)events.set(e.id,e);
   }
  }catch(e){
   if(e.status===403||e.status===404){warnings.push(c.name);continue}
   throw e;
  }
 }
 return {calendars,events:[...events.values()],warnings,account:calendars.find(c=>c.primary)?.name||"Cuenta de Google",accountId:calendars.find(c=>c.primary)?.id||null,from,to};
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
  if(res.status!==409&&res.status<500&&res.status!==408&&res.status!==429)throw new GoogleCalendarError(res.status,res.status===401?"Tu autorización venció. Descarta el formulario y vuelve a conectar Google.":res.status===403?"Google no permite crear en este calendario. Revisa el permiso de escritura.":res.status===404?"El calendario ya no está disponible.": "Google rechazó el evento ("+res.status+"). Revisa los datos.");
  failure=res.status;
 }catch(e){if(e instanceof GoogleCalendarError)throw e;failure=0;}
 try{
  const existing=await request(path+"/"+encodeURIComponent(body.id),token,{},fetcher);
  if(existing.id===body.id&&existing.status!=="cancelled"&&existing.extendedProperties?.private?.lumaCreateId===body.id)return existing;
 }catch{}
 const error=new GoogleCalendarError(failure,"No pudimos confirmar si Google guardó el evento. Reintenta con el mismo identificador para evitar duplicados.");
 error.uncertain=true;throw error;
}
