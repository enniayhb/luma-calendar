// Date-only arithmetic uses local noon to preserve calendar dates across DST.
export const pad=n=>String(n).padStart(2,"0");
export function iso(d=new Date()){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
export function date(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d,12)}
export function addDays(s,n){const d=date(s);d.setDate(d.getDate()+n);return iso(d)}
export function diffDays(a,b){const x=date(a),y=date(b);return Math.round((Date.UTC(y.getFullYear(),y.getMonth(),y.getDate())-Date.UTC(x.getFullYear(),x.getMonth(),x.getDate()))/864e5)}
export function monthStart(s){return s.slice(0,7)+"-01"}
export function monthEnd(s){const d=date(s);return iso(new Date(d.getFullYear(),d.getMonth()+1,0,12))}
export function addMonths(s,n){let d=date(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)}
export function weekStart(s,first=1){const d=date(s);return addDays(s,-((d.getDay()-first+7)%7))}
export function fmt(s,options={day:"numeric",month:"long"}){return new Intl.DateTimeFormat("es-MX",options).format(date(s))}
export const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
export function monthWeeks(s,first=1){let x=weekStart(monthStart(s),first),last=monthEnd(s),weeks=[];while(x<=last){weeks.push(Array.from({length:7},(_,i)=>addDays(x,i)));x=addDays(x,7)}return weeks}
export const minutes=t=>{const [h,m]=String(t||"00:00").split(":").map(Number);return h*60+m}
export const asTime=n=>pad(Math.floor(n/60))+":"+pad(n%60)
export const intersects=(a,b,c,d)=>a<d&&c<b;
export function uid(){return globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2)}
export const CALENDARS=[
 {id:"school",name:"Escuela",color:"#E9BCCB",icon:"graduation-cap",visible:true},
 {id:"dgtic",name:"DGTIC",color:"#BED5E8",icon:"laptop",visible:true},
 {id:"personal",name:"Personal",color:"#CEC2E4",icon:"heart",visible:true},
 {id:"service",name:"Servicio social",color:"#B9CBB6",icon:"users",visible:true},
 {id:"extra",name:"Extraordinarios",color:"#EAD2B0",icon:"book-open",visible:true},
 {id:"other",name:"Otros eventos",color:"#C9CDCF",icon:"calendar-days",visible:true}
]
export const TAGS=["Obligatorio","Opcional","Independiente","Cultural","Académico","Presencial","En línea","Entrega"];
export const ICON_CATALOG=["calendar-days","graduation-cap","book-open","notebook","laptop","users","presentation","heart","cat","coffee","plane","bike","stethoscope","party-popper","music","palette","house","briefcase-business","shopping-basket","bell","video","file-text","flag","clock"];
export const PREFS={theme:"auto",background:"#F7F5F1",pastel:65,transparency:10,glass:true,textScale:100,textSize:"normal",reducedMotion:false,mascotMotion:"full",defaultView:"month",firstDay:1,indicators:"mixed",hourStart:"08:00",hourEnd:"21:00",autoHours:false,density:"normal",agendaPeriod:"upcoming",agendaDescriptions:true,agendaPast:false,history:true,rememberSearchFilters:true,defaultReminder:"10",connected:false};
export function sampleEvents(today=iso()){
 const mon=weekStart(today),a=(n)=>addDays(mon,n);
 const build=(id,title,cal,ds,st,et,extra={})=>({id,title,calendarId:cal,startDate:ds,endDate:ds,startTime:st,endTime:et,allDay:false,priority:"normal",repeat:"none",reminders:[10],tags:[],icon:"",description:"",location:"",exceptions:[],...extra});
 return [
 build("demo-1","Seminario de investigación","school",a(0),"12:00","15:00",{location:"Salón de ejemplo",description:"Revisar los avances del proyecto y las lecturas pendientes.",tags:["Académico","Obligatorio"],icon:"book-open",repeat:"weekly"}),
 build("demo-2","Taller de tecnologías educativas","dgtic",a(1),"14:00","18:00",{location:"Sesión de ejemplo",tags:["En línea"],description:"Actividades del programa.",icon:"laptop",repeat:"weekly"}),
 build("demo-3","Coloquio","service",a(2),"09:00","10:00",{allDay:true,endDate:a(5),priority:"high",description:"Consultar el programa de actividades.",tags:["Académico"],icon:"presentation"}),
 build("demo-4","Feria del libro","other",a(0),"09:00","10:00",{allDay:true,endDate:a(3),priority:"normal",tags:["Cultural"],icon:"book-open"}),
 build("demo-5","Exposición cultural","personal",a(1),"09:00","10:00",{allDay:true,endDate:a(4),priority:"low",tags:["Cultural","Opcional"],icon:"palette"}),
 build("demo-6","Revisión de materiales","service",a(2),"10:00","12:00",{description:"Preparar materiales de difusión.",icon:"users",tags:["Entrega"]}),
 build("demo-7","Preparar extraordinario","extra",a(2),"11:00","13:00",{icon:"book-open",tags:["Obligatorio"]}),
 build("demo-8","Tiempo personal","personal",a(5),"10:00","12:00",{description:"Tiempo libre.",icon:"heart"}),
 build("demo-9","Revisión de pendientes","school",addDays(today,9),"09:00","10:00",{tags:["Académico"]}),
 build("demo-10","Encuentro académico","school",addDays(today,-21),"08:00","10:00",{tags:["Académico"],location:"Lugar de ejemplo"})
 ];
}
function durationDays(e){return Math.max(0,diffDays(e.startDate,e.endDate||e.startDate))}
function getOccurrence(e,ds){
 const key=ds, end=addDays(ds,durationDays(e));return {...e,startDate:ds,endDate:end,occurrenceKey:key,sourceId:e.id,occurrenceId:e.id+"@"+key};
}
function matchesRecurrence(e,ds){
 let gap=diffDays(e.startDate,ds);
 if(gap<0||e.until&&ds>e.until)return false;
 if(!e.repeat||e.repeat==="none")return gap===0;
 if(e.repeat==="daily")return gap%(e.interval||1)===0;
 if(e.repeat==="weekly")return gap%(7*(e.interval||1))===0;
 const x=date(e.startDate),y=date(ds);
 const monthGap=(y.getFullYear()-x.getFullYear())*12+y.getMonth()-x.getMonth();
 if(e.repeat==="monthly")return y.getDate()===x.getDate()&&monthGap%(e.interval||1)===0;
 if(e.repeat==="yearly")return y.getDate()===x.getDate()&&y.getMonth()===x.getMonth()&&(y.getFullYear()-x.getFullYear())%(e.interval||1)===0;
 return gap===0;
}
export function occurrences(events,from,to){
 const result=[];
 for(const e of events){
  if(!e.startDate||!e.endDate)continue;
  if(!e.repeat||e.repeat==="none"){if(e.startDate<=to&&e.endDate>=from)result.push(getOccurrence(e,e.startDate));continue;}
  let begin=addDays(from,-durationDays(e));if(begin<e.startDate)begin=e.startDate;
  // Date window iteration avoids scanning many years of series history.
  for(let ds=begin,count=0;ds<=to&&count<3700;ds=addDays(ds,1),count++){
   if(matchesRecurrence(e,ds)&&!e.exceptions?.includes(ds))result.push(getOccurrence(e,ds))
  }
 }
 return result.sort((a,b)=>a.startDate.localeCompare(b.startDate)||Number(b.allDay)-Number(a.allDay)||a.startTime.localeCompare(b.startTime)||a.title.localeCompare(b.title));
}
export const occursOn=(e,ds)=>e.startDate<=ds&&e.endDate>=ds;
export function sliceOnDay(e,ds){
 if(e.allDay||!occursOn(e,ds))return null;
 const start=ds===e.startDate?minutes(e.startTime):0,end=ds===e.endDate?minutes(e.endTime):1440;
 if(end<=start)return null;
 return {...e,minuteStart:start,minuteEnd:end};
}
export function assignTimedLanes(events,ds){
 const slices=events.map(e=>sliceOnDay(e,ds)).filter(Boolean).sort((a,b)=>a.minuteStart-b.minuteStart||b.minuteEnd-a.minuteEnd);
 let groups=[],g=[],end=-1;
 for(const e of slices){if(e.minuteStart>=end&&g.length){groups.push(g);g=[];end=-1;}g.push(e);end=Math.max(end,e.minuteEnd);}
 if(g.length)groups.push(g);
 return groups.flatMap(group=>{
  let ends=[];let items=group.map(e=>{let lane=ends.findIndex(end=>end<=e.minuteStart);if(lane<0)lane=ends.length;ends[lane]=e.minuteEnd;return {...e,lane};});
  return items.map(e=>({...e,laneCount:ends.length,overlap:ends.length>1}));
 });
}
export function assignAllDayLanes(events,week){
 const priority={high:3,normal:2,low:1};
 const clipped=events.filter(e=>e.allDay&&e.startDate<=week[6]&&e.endDate>=week[0]).map(e=>({...e,from:Math.max(0,diffDays(week[0],e.startDate)),to:Math.min(6,diffDays(week[0],e.endDate))})).sort((a,b)=>(priority[b.priority]||2)-(priority[a.priority]||2)||a.startDate.localeCompare(b.startDate)||b.endDate.localeCompare(a.endDate)||a.title.localeCompare(b.title));
 let lanes=[[],[],[]],overflow=Array(7).fill(0);
 for(const e of clipped){let lane=lanes.findIndex(l=>l.every(o=>o.to<e.from||o.from>e.to));if(lane===-1){for(let i=e.from;i<=e.to;i++)overflow[i]++;continue;}lanes[lane].push({...e,lane});}
 return {lanes,overflow};
}
// On the monthly grid, a one-day higher priority event must not demote
// an entire week of a longer event. Allocate lanes for each day, then join
// adjacent segments of the same event and lane.
export function assignMonthlyAllDayLanes(events,week){
 const priority={high:3,normal:2,low:1},lanes=[[],[],[]],overflow=Array(7).fill(0);
 const ordered=events.filter(e=>e.allDay).sort((a,b)=>(priority[b.priority]||2)-(priority[a.priority]||2)||a.startDate.localeCompare(b.startDate)||b.endDate.localeCompare(a.endDate)||a.title.localeCompare(b.title));
 for(let i=0;i<7;i++){const active=ordered.filter(e=>occursOn(e,week[i]));overflow[i]=Math.max(0,active.length-3);
  for(let lane=0;lane<Math.min(3,active.length);lane++){
   const e=active[lane],previous=lanes[lane].at(-1);
   if(previous&&previous.id===e.id&&previous.occurrenceId===e.occurrenceId&&previous.to===i-1)previous.to=i;
   else lanes[lane].push({...e,from:i,to:i,lane});
  }
 }
 return {lanes,overflow};
}
export function possibleDuplicate(a,b){
 return a.calendarId!==b.calendarId&&a.startDate===b.startDate&&a.endDate===b.endDate&&a.allDay===b.allDay&&
  (a.allDay||a.startTime===b.startTime&&a.endTime===b.endTime)&&norm(a.title)!==""&&norm(a.title)===norm(b.title)&&
  (!a.location||!b.location||norm(a.location)===norm(b.location));
}
export function duplicateIds(events){
 const groups=new Map(),ids=new Set();
 for(const e of events){const k=JSON.stringify([norm(e.title),e.startDate,e.endDate,e.allDay,e.allDay?"":e.startTime,e.allDay?"":e.endTime]);
  const group=groups.get(k)||[];for(const other of group)if(possibleDuplicate(e,other)){ids.add(e.occurrenceId||e.id);ids.add(other.occurrenceId||other.id);}group.push(e);groups.set(k,group);}
 return ids;
}
// Restrict conflicts to the visible period; adjacent events and all-day events are not conflicts.
export function timedConflictPairs(events,from,to){
 const endOfPeriod=(diffDays(from,to)+1)*1440;
 const spans=events.filter(e=>!e.allDay).map(e=>({
  id:e.occurrenceId||e.id,event:e,
  start:Math.max(0,diffDays(from,e.startDate)*1440+minutes(e.startTime)),
  end:Math.min(endOfPeriod,diffDays(from,e.endDate)*1440+minutes(e.endTime))
 })).filter(e=>e.end>e.start).sort((a,b)=>a.start-b.start||b.end-a.end);
 const pairs=[];let active=[];
 for(const span of spans){
  active=active.filter(e=>e.end>span.start);
  for(const other of active){
   if(other.id!==span.id)pairs.push({first:other.event,second:span.event,start:Math.max(other.start,span.start),end:Math.min(other.end,span.end),from});
  }
  active.push(span);
 }
 return pairs;
}
export function timedConflictIds(events,from,to){
 const ids=new Set();
 for(const pair of timedConflictPairs(events,from,to)){ids.add(pair.first.occurrenceId||pair.first.id);ids.add(pair.second.occurrenceId||pair.second.id)}
 return ids;
}
export function overlapWith(candidate,other){
 if(candidate.allDay||other.allDay)return false;
 const a=diffDays(candidate.startDate,candidate.endDate)*1440+minutes(candidate.endTime),start=minutes(candidate.startTime);
 const bStart=diffDays(candidate.startDate,other.startDate)*1440+minutes(other.startTime),bEnd=diffDays(candidate.startDate,other.endDate)*1440+minutes(other.endTime);
 return intersects(start,a,bStart,bEnd);
}
export function validateEvent(e){
 if(!e.title.trim())return "Escribe el nombre del evento.";
 if(!e.startDate||!e.endDate)return "Selecciona las fechas de inicio y fin.";
 if(e.endDate<e.startDate)return "La fecha final debe ser igual o posterior al inicio.";
 if(!e.allDay&&(!e.startTime||!e.endTime||e.endDate===e.startDate&&minutes(e.endTime)<=minutes(e.startTime)))return "La hora final debe ser posterior al inicio.";
 return "";
}
export const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
