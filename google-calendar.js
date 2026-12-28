// Google Calendar read-only adapter. No secrets, tokens, or event contents are persisted here.
import {iso,addDays,pad,CALENDARS,ICON_CATALOG} from "./calendar.js?v=0.3.0";
export const SCOPES=[
 "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
 "https://www.googleapis.com/auth/calendar.events.readonly"
];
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
 return {id:JSON.stringify([calId,g.id]),calendarId:calId,title:g.summary||"Sin título",description:g.description||"",location:g.location||"",link:g.htmlLink||"",startDate:start.date,endDate:end.date,startTime:start.time,endTime:end.time,allDay,repeat:"none",priority:["high","normal","low"].includes(p.lumaPriority)?p.lumaPriority:"normal",tags,icon,reminders:g.reminders?.overrides?.map(r=>r.minutes).filter(Number.isFinite)||[],exceptions:[],until:"",interval:1,googleId:g.id,googleRecurringId:g.recurringEventId||null,googleEtag:g.etag||null,google:true};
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
