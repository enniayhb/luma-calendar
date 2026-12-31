import {ICONS} from "./assets/icons.js";
import {iso,date,addDays,addMonths,diffDays,monthStart,monthEnd,weekStart,monthWeeks,fmt,cap,minutes,asTime,uid,CALENDARS,TAGS,ICON_CATALOG,PREFS,sampleEvents,occurrences,occursOn,sliceOnDay,assignTimedLanes,assignAllDayLanes,assignMonthlyAllDayLanes,duplicateIds,possibleDuplicate,timedConflictIds,timedConflictPairs,overlapWith,validateEvent,norm} from "./calendar.js?v=0.5.5";

import {SCOPES,WRITE_SCOPES,canWriteCalendar,newGoogleEventId,serializeGoogleEvent,serializeGooglePatch,insertGoogleEvent,patchGoogleEvent,deleteGoogleEvent,mapEvent,validClientId,readSnapshot,fetchGoogleSeries,mergeCoverage,missingCoverage,mergeSnapshotEvents} from "./google-calendar.js?v=0.5.5";

const nativeAndroid=globalThis.Capacitor?.isNativePlatform?.()===true&&globalThis.Capacitor?.getPlatform?.()==="android";
const nativeGoogle=()=>globalThis.Capacitor?.Plugins?.LumaGoogle;
const root=document.querySelector("#app"),overlays=document.querySelector("#overlays");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeColor=s=>/^#[0-9a-f]{6}$/i.test(s||"")?s:"#C9CDCF";
const icon=(name,cls="")=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS["calendar-days"]}</svg>`;
const btn=(action,body,extra="",cls="icon-button",label="")=>`<button type="button" class="${cls}" data-action="${action}" ${extra} ${label?`aria-label="${esc(label)}"`:""}>${body}</button>`;
function choiceButton(kind,key,title,choices,selected,disabled=false){
 const current=choices.find(c=>String(c[0])===String(selected))||choices[0];
 const short=kind==="actionChange"&&key==="search-calendar"&&selected==="all"?"Calendarios":kind==="actionChange"&&key==="search-tag"&&!selected?"Etiquetas":current?.[1]||title;
 return `<button type="button" class="choice-trigger" data-action="choose-list" data-kind="${esc(kind)}" data-key="${esc(key)}" data-title="${esc(title)}" data-choices="${esc(JSON.stringify(choices))}" data-selected="${esc(selected)}" aria-haspopup="dialog" aria-label="${esc(title+": "+(current?.[1]||""))}" ${disabled?"disabled":""}><span>${esc(short)}</span>${icon("chevron-down")}</button>`;
}
const clone=x=>JSON.parse(JSON.stringify(x));
const STORAGE="luma-demo-v1", VERSION="0.5.5";
function readStorage(){try{return JSON.parse(localStorage.getItem(STORAGE))||{}}catch{return {}}}
const saved=readStorage(),today=()=>iso();
const demoData={events:Array.isArray(saved.events)?saved.events:sampleEvents(today()),calendars:Array.isArray(saved.calendars)?saved.calendars:clone(CALENDARS),tags:Array.isArray(saved.tags)?saved.tags:[...TAGS],prefs:{...PREFS,...(saved.prefs||{})},recent:Array.isArray(saved.recent)?saved.recent:[],onboarded:!!saved.onboarded,lastSeenVersion:saved.lastSeenVersion||"",tutorialStatus:["pending","completed","skipped","existing"].includes(saved.tutorialStatus)?saved.tutorialStatus:(saved.onboarded||saved.googleMode?"existing":"pending")};
const GOOGLE_CACHE="luma-google-cache-v1";
function loadGoogleCache(){
 if(!nativeAndroid||!saved.googleMode)return null;
 try{const c=JSON.parse(localStorage.getItem(GOOGLE_CACHE));return c&&c.accountId&&Array.isArray(c.events)&&Array.isArray(c.calendars)&&c.range?.from&&c.range?.to&&Number.isFinite(c.lastSync)?c:null}catch{return null}
}
const cachedGoogle=loadGoogleCache();
const googleData={events:cachedGoogle?.events||[],calendars:cachedGoogle?.calendars||[],tags:demoData.tags,prefs:demoData.prefs,recent:[],onboarded:true};
let data=saved.googleMode?googleData:demoData;
if(saved.googleMode)demoData.onboarded=true;
const googleSession={clientId:validClientId(saved.googleClientId)?saved.googleClientId:"",clientInput:validClientId(saved.googleClientId)?saved.googleClientId:"",token:null,canWrite:false,expires:0,loadingIdentity:false,authorizing:false,identityError:"",busy:false,error:"",warnings:cachedGoogle?.warnings||[],range:cachedGoogle?.range||null,ranges:cachedGoogle?.ranges||[cachedGoogle?.range].filter(Boolean),revision:0,pendingRefresh:false,lastSync:cachedGoogle?.lastSync||null,account:cachedGoogle?.account||"",accountId:cachedGoogle?.accountId||null,customCalendars:cachedGoogle?.customCalendars||{},generation:0,restoring:false,restoreBlocked:false,rejectedToken:null};
const inGoogle=()=>data===googleData;
function clearGoogleCache(){try{localStorage.removeItem(GOOGLE_CACHE)}catch{}}
function persistGoogleCache(){
 if(!nativeAndroid||!inGoogle()||!googleSession.accountId||!googleSession.range)return;
 const g=googleSession;
 try{localStorage.setItem(GOOGLE_CACHE,JSON.stringify({accountId:g.accountId,account:g.account,events:googleData.events,calendars:googleData.calendars,range:g.range,ranges:g.ranges,lastSync:g.lastSync,warnings:g.warnings,customCalendars:g.customCalendars}))}catch{/* keep current data in memory if the device cannot retain a cache */}
}
const isAuthorized=()=>!!googleSession.token&&Date.now()<googleSession.expires;
const writableCalendars=()=>inGoogle()?data.calendars.filter(canWriteCalendar):data.calendars;
const canCreateGoogle=()=>isAuthorized()&&googleSession.canWrite&&writableCalendars().length>0;
const googleEditBlock=e=>!googleSession.canWrite?"Conexión de solo lectura.":!canWriteCalendar(data.calendars.find(c=>c.id===e?.calendarId))?"Calendario de solo lectura.":!e?.googleId||!e.googleEtag?"Actualiza el calendario para obtener la versión del evento.":e.googleMutationBlock||"";
const googleEditMode=()=>inGoogle()&&!!state.source;
function persist(){try{localStorage.setItem(STORAGE,JSON.stringify({...demoData,prefs:{...demoData.prefs,...(state.prefBackup||{})},googleMode:inGoogle(),googleClientId:googleSession.clientId}));return true}catch{notify("No se pudieron guardar los cambios en el dispositivo.");return false}}
// Honor an existing explicit reduced-motion choice. Otherwise enable the transitions Ennia requested.
data.prefs.motionMode=["on","auto","reduced"].includes(saved.prefs?.motionMode)?saved.prefs.motionMode:(saved.prefs?.reducedMotion?"reduced":"on");
const motionEnabled=()=>data.prefs.motionMode==="on"||(data.prefs.motionMode==="auto"&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
data.prefs.mascotMotion=["full","reduced","static"].includes(saved.prefs?.mascotMotion)?saved.prefs.mascotMotion:"full";
const mascotMotion=()=>!motionEnabled()||window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches?"static":data.prefs.mascotMotion;
data.prefs.textScale=Number(saved.prefs?.textScale)||({small:95,normal:100,large:115}[saved.prefs?.textSize]||100);
const state={showNews:demoData.onboarded&&demoData.lastSeenVersion!==VERSION,welcomeStep:0,tutorial:null,prefBackup:null,conflictContext:null,tab:"calendar",view:data.prefs.defaultView,day:today(),monthDay:data.prefs.defaultView==="month"?today():null,selected:null,settings:null,modal:null,sub:null,draft:null,source:null,originalDraft:null,filterCalendars:null,filterTags:[],agendaPeriod:data.prefs.agendaPeriod,agendaDays:60,rangeStart:today(),rangeEnd:addDays(today(),30),search:"",searchPeriod:"all",searchCalendar:"all",searchTag:"",searchEngaged:false,searchLimit:50,searchRange:false,searchStart:addDays(today(),-365),searchEnd:addDays(today(),365),lastTimelineKey:null,pending:null,tagInput:"",tagMode:"once",error:""};
let occCache=new Map(),toastTimer;
const getCal=id=>data.calendars.find(c=>c.id===id)||data.calendars[0]||CALENDARS[0];
function getOccs(from,to,filtered=true){const ev=filtered?data.events.filter(e=>getCal(e.calendarId).visible!==false&&(!state.filterCalendars||state.filterCalendars.includes(e.calendarId))&&(!state.filterTags.length||state.filterTags.every(t=>e.tags?.includes(t)))):data.events;const all=occurrences(ev,from,to);all.forEach(e=>occCache.set(e.occurrenceId,e));return all}
const getOcc=id=>occCache.get(id)||null;
const colorStyle=e=>`--event:${safeColor(getCal(e.calendarId).color)}`;
const pastelPercent=()=>Math.min(90,Math.max(25,+data.prefs.pastel||65));
const rangeSelectionPercent=()=>Math.min(100,pastelPercent()+30);
function rangeSelectionStyle(e){
 const color=safeColor(getCal(e.calendarId).color);
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const weight=rangeSelectionPercent()/100;
 const luminance=values=>values.map(c=>{const v=c/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}).reduce((a,c,i)=>a+c*[0.2126,0.7152,0.0722][i],0);
 const ink=(surface,w=weight)=>{
  const mix=rgb(color).map((c,i)=>(c*.85+rgb("#513644")[i]*.15)*w+rgb(surface)[i]*(1-w));
  const l=luminance(mix),dark=luminance(rgb("#232128"));
  return (l+0.05)/(dark+0.05)>=1.05/(l+0.05)?"#232128":"#ffffff";
 };
 return `${colorStyle(e)};--range-ink-light:${ink("#ffffff")};--range-ink-dark:${ink("#302e35",Math.min(0.88,(pastelPercent()*.58+22)/100))}`;
}
const eIcon=e=>e.icon||getCal(e.calendarId).icon||"calendar-days";
const isSelected=e=>state.selected===e.occurrenceId;
const weekday=ds=>cap(fmt(ds,{weekday:"long"}));
const rangeText=e=>e.startDate===e.endDate?fmt(e.startDate,{day:"numeric",month:"short"}):fmt(e.startDate,{day:"numeric",month:"short"})+" – "+fmt(e.endDate,{day:"numeric",month:"short"});
const timing=e=>e.allDay?(e.startDate===e.endDate?"Todo el día":rangeText(e)+" · Todo el día"):(e.startDate===e.endDate?e.startTime+" – "+e.endTime:rangeText(e)+" · "+e.startTime+" – "+e.endTime);
const duration=e=>{if(e.allDay){let d=diffDays(e.startDate,e.endDate)+1;return d===1?"1 día":d+" días"}const m=diffDays(e.startDate,e.endDate)*1440+minutes(e.endTime)-minutes(e.startTime);return (m>=60?Math.floor(m/60)+" h":"")+(m%60?" "+m%60+" min":"")};
let nativeThemeKey="";
function applyTheme(){
 document.documentElement.dataset.theme=data.prefs.theme;
 document.documentElement.style.setProperty("--light-bg",safeColor(data.prefs.background));
 document.documentElement.style.setProperty("--pastel-percent",pastelPercent()+"%");
 document.documentElement.style.setProperty("--range-selection-percent",rangeSelectionPercent()+"%");
 document.documentElement.style.setProperty("--glass-opacity",(100-Math.min(100,Math.max(0,Number(data.prefs.transparency)||0)))+"%");
 document.documentElement.dataset.textsize=data.prefs.textSize;
 document.documentElement.style.setProperty("--text-scale",Math.min(140,Math.max(85,Number(data.prefs.textScale)||100))/100);
 document.documentElement.dataset.glass=data.prefs.glass===false?"off":"on";
 document.documentElement.dataset.animateStars=motionEnabled()?"on":"off";
 document.documentElement.dataset.motion=data.prefs.motionMode;
 document.documentElement.dataset.mascotMotion=mascotMotion();
 const dark=data.prefs.theme==="dark"||(data.prefs.theme==="auto"&&window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
 document.documentElement.dataset.resolvedTheme=dark?"dark":"light";
 const color=dark?"#242329":safeColor(data.prefs.background),key=(dark?"dark":"light")+color;
 if(nativeAndroid&&key!==nativeThemeKey){nativeThemeKey=key;void nativeGoogle()?.setAppearance?.({dark:!!dark,color})?.catch(()=>{nativeThemeKey="";});}

}
function notify(msg,{celebrate=false}={}){const n=document.querySelector("#toast");n.textContent=msg;n.dataset.celebrate=celebrate?"yes":"no";n.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>{n.classList.remove("show");n.dataset.celebrate="no"},3200)}
function googleStatus(){
 if(!inGoogle())return "Sin conectar · demostración";
 if(googleSession.restoring)return googleSession.lastSync?"Recuperando sesión · datos guardados":"Recuperando sesión de Google…";
 if(googleSession.busy&&!googleSession.lastSync)return "Consultando Google Calendar…";
 if(!isAuthorized())return googleSession.lastSync?"Sesión vencida · datos de la última consulta":"Conecta tu cuenta";
 if(googleSession.error)return "No se pudo actualizar";
 return googleSession.lastSync?(googleSession.canWrite?"Conectado · edición activa":"Conectado · solo lectura"):"Conectado";
}
function googleDiagnostics(){
 const warnings=googleSession.warnings;
 if(!inGoogle()||!warnings.length)return "";
 const count=warnings.length;
 return `<div class="setting-group google-panel"><details class="google-diagnostics"><summary><span class="setting-icon" style="--event:#E8E0F0">${icon("info")}</span><span class="google-diagnostics-heading"><strong>Calendarios con acceso limitado</strong><small>${count} ${count===1?"calendario":"calendarios"}</small></span>${icon("chevron-down","google-diagnostics-chevron")}</summary><div class="google-diagnostics-content"><p>Google no permite consultar los detalles de los eventos de estos calendarios. Luma seguirá mostrando los calendarios a los que sí tiene acceso.</p><ul>${warnings.map(w=>`<li>${esc(w)}</li>`).join("")}</ul></div></details></div>`;
}
function googlePanel(){
 const g=googleSession,live=inGoogle(),ready=!!globalThis.google?.accounts?.oauth2;
 const details=live&&g.lastSync?`<p><strong>${esc(g.account)}</strong><br>${data.calendars.length} calendarios · ${data.events.length} eventos<br><small>Última consulta: ${esc(new Date(g.lastSync).toLocaleString("es-MX"))}</small></p>${g.range?`<small>Fechas guardadas: ${g.ranges.length===1?esc(fmt(g.range.from)+" – "+fmt(g.range.to)):g.ranges.length+" intervalos consultados"}</small>`:""}`:"";
 const disabled=g.authorizing||g.restoring||g.busy||(!nativeAndroid&&(!g.clientId||!ready))?"disabled":"";
 const clientField=!nativeAndroid&&!isAuthorized()?`<label class="form-field">ID de cliente OAuth de Google<input id="google-client-input" autocomplete="off" spellcheck="false" data-google-client value="${esc(g.clientInput)}" placeholder="…apps.googleusercontent.com"></label><button class="outline-btn full" data-action="save-google-client">Guardar ID de cliente</button><small>Usa el cliente web con origen https://enniayhb.github.io. No introduzcas secretos ni contraseñas.</small>`:"";
 const connect=!isAuthorized()?`${nativeAndroid&&live&&!g.restoreBlocked?`<button class="outline-btn full" data-action="google-resume" ${disabled}>Reintentar conexión</button>`:""}<button class="primary full" data-action="google-authorize" ${disabled}>${icon("cloud")} ${g.restoring?"Recuperando sesión…":g.authorizing?"Autorizando…":nativeAndroid?"Seleccionar cuenta de Google":"Autorizar cuenta"}</button><small>Google solicitará permisos para consultar, crear, editar y eliminar eventos.</small><button class="quiet-btn full" data-action="google-authorize-read" ${disabled}>Conectar solo para lectura</button>`:`<button class="primary full" data-action="google-refresh" ${g.busy||g.restoring?"disabled":""}>${icon("refresh-cw")} Actualizar calendarios</button>${!g.canWrite?`<button class="outline-btn full" data-action="google-authorize" ${disabled}>Habilitar edición de eventos</button>`:!writableCalendars().length?'<small>No hay calendarios con permiso de escritura.</small>':""}`;
 return `<div class="setting-group google-panel"><div class="setting-block"><strong>${esc(googleStatus())}</strong><p>Consulta y, con tu autorización, crea, edita y elimina eventos en Google Calendar. Los ejemplos se mantienen separados.</p>${details}${g.error?`<div class="inline-error">${esc(g.error)}</div>`:""}${g.identityError?`<div class="inline-error">${esc(g.identityError)}</div>`:""}${clientField}${connect}${live?`<button class="quiet-btn full" data-action="google-disconnect" ${g.authorizing?"disabled":""}>Desconectar cuenta</button>`:""}</div></div>`;
}
function loadIdentity(){
 if(nativeAndroid)return;
 const g=googleSession;
 if(!g.clientId||globalThis.google?.accounts?.oauth2||g.loadingIdentity)return;
 g.loadingIdentity=true;g.identityError="";
 const script=document.createElement("script");script.src="https://accounts.google.com/gsi/client";script.async=true;script.defer=true;
 const done=error=>{g.loadingIdentity=false;g.identityError=error;script.onerror=null;script.onload=null;
  if(state.modal==="google")renderOverlays();else if(state.tab==="settings"&&state.settings==="google")render();
 };
 script.onload=()=>done(globalThis.google?.accounts?.oauth2?"":"Google Identity no se inicializó. Intenta en Chrome.");
 script.onerror=()=>{script.remove();done("No se pudo cargar Google Identity. Revisa tu conexión e intenta guardar el ID de nuevo.")};
 document.head.appendChild(script);
}
function saveGoogleClient(){
 const input=document.querySelector("#google-client-input");const value=(input?.value||googleSession.clientInput).trim();
 if(!validClientId(value)){googleSession.identityError="Introduce el ID de cliente OAuth de aplicación web, terminado en apps.googleusercontent.com.";if(state.modal==="google")renderOverlays();else render();return}
 googleSession.clientId=value;googleSession.clientInput=value;googleSession.identityError="";persist();loadIdentity();
 if(state.modal==="google")renderOverlays();else render();notify("ID de cliente guardado.");
}
function redrawGoogle(){
 if(state.modal==="google")renderOverlays();else render({sync:true});
}
async function acceptGoogleToken(generation,token,expiresIn,canWrite=false){
 const g=googleSession;
 if(generation!==g.generation)return;
 g.restoreBlocked=false;g.rejectedToken=null;g.token=token;g.canWrite=canWrite;g.expires=Date.now()+Math.max(0,(Number(expiresIn)||3600)-30)*1000;
 // Switch only after consent, with no previous account data or mixed demo events.
 clearGoogleCache();googleData.events=[];googleData.calendars=[];googleData.recent=[];g.range=null;g.ranges=[];g.pendingRefresh=false;g.lastSync=null;g.account="";g.accountId=null;g.customCalendars={};g.warnings=[];g.error="";
 data=googleData;demoData.onboarded=true;demoData.lastSeenVersion=VERSION;state.showNews=false;state.tab="calendar";state.settings=null;state.modal=null;state.sub=null;state.selected=null;state.day=today();state.monthDay=state.view==="month"?today():null;state.filterCalendars=null;state.filterTags=[];resetSearch();persist();
 if(demoData.tutorialStatus==="pending")beginTutorial(true);
 await refreshGoogle(true);
}
async function authorizeNative(write=true){
 const g=googleSession;
 if(g.authorizing||g.restoring||g.busy)return;
 const bridge=nativeGoogle();
 if(!bridge?.authorize){g.error="La integración de Google para Android no está disponible en esta compilación.";redrawGoogle();return;}
 const generation=++g.generation;g.authorizing=true;g.error="";redrawGoogle();
 try{
  const result=await bridge.authorize({write});
  if(generation!==g.generation)return;
  if(!result?.accessToken)throw new Error("Google no devolvió una autorización válida.");
  await acceptGoogleToken(generation,result.accessToken,result.expiresIn,result.canWrite===true);
 }catch(error){
  if(generation===g.generation)g.error=error?.message||"No se pudo autorizar Google desde Android.";
 }finally{
  if(generation===g.generation){g.authorizing=false;redrawGoogle();}
 }
}
// Silent native reauthorization never opens an account chooser. It preserves
// the current date, filters, cached in-memory events and any open editor.
async function restoreNativeSession({redraw=true}={}){
 const g=googleSession;
 if(!nativeAndroid||!inGoogle()||g.authorizing||g.restoring||g.restoreBlocked||!nativeGoogle()?.restore)return false;
 const generation=g.generation;g.restoring=true;g.error="";
 if(redraw)redrawGoogle();
 try{
  const result=await nativeGoogle().restore(g.rejectedToken?{rejectedToken:g.rejectedToken}:{});
  if(generation!==g.generation||!inGoogle())return false;
  if(result?.needsAuthorization||!result?.accessToken){
   g.token=null;g.restoreBlocked=true;g.error="Vuelve a seleccionar tu cuenta de Google para conectar Luma.";
   return false;
  }
  g.token=result.accessToken;g.canWrite=result.canWrite===true;
  g.expires=Date.now()+Math.max(0,(Number(result.expiresIn)||2700)-30)*1000;
  g.rejectedToken=null;g.error="";return true;
 }catch{
  if(generation===g.generation)g.error="No se pudo recuperar la sesión. Comprueba tu conexión y vuelve a intentar.";
  return false;
 }finally{
  if(generation===g.generation){g.restoring=false;if(redraw)redrawGoogle();}
 }
}
async function resumeGoogle({force=false}={}){
 const g=googleSession;
 if(!inGoogle()||g.busy||g.authorizing||g.restoring||state.modal||state.googleSaving)return;
 if(!isAuthorized()&&!await restoreNativeSession())return;
 if(force||!g.lastSync||Date.now()-g.lastSync>120000)await refreshGoogle(!g.lastSync);
}
function authorizeGoogle(write=true){
 if(nativeAndroid){void authorizeNative(write);return;}
 const g=googleSession,oauth=globalThis.google?.accounts?.oauth2;
 if(!g.clientId||!oauth){notify("Guarda el ID de cliente y espera a que cargue Google.");return}
 const generation=++g.generation;
 try{
  const client=oauth.initTokenClient({client_id:g.clientId,scope:(write?WRITE_SCOPES:SCOPES).join(" "),include_granted_scopes:false,
   callback:async r=>{
    if(generation!==g.generation)return;
    if(r.error||!r.access_token||!(oauth.hasGrantedAllScopes(r,...SCOPES)||oauth.hasGrantedAllScopes(r,...WRITE_SCOPES))){g.error="No se concedieron todos los permisos de lectura. Puedes volver a intentarlo.";redrawGoogle();return}
    await acceptGoogleToken(generation,r.access_token,r.expires_in,oauth.hasGrantedAllScopes(r,...WRITE_SCOPES));
   },
   error_callback:()=>{if(generation!==g.generation)return;g.error="No se abrió la autorización. Abre Luma directamente en Chrome y permite la ventana de Google.";redrawGoogle();}
  });
  client.requestAccessToken({prompt:"select_account"});
 }catch{g.error="No fue posible iniciar la autorización de Google. Comprueba el ID y el origen autorizado.";redrawGoogle();}
}
function requestedGoogleRange(){
 if(state.tab==="agenda")return agendaWindow();
 if(state.tab==="search")return state.searchRange?[state.searchStart,state.searchEnd]:[addDays(today(),-365),addDays(today(),365)];
 const w=monthWeeks(state.day,+data.prefs.firstDay);return [w[0][0],w.at(-1)[6]];
}
function coversGoogleRange(from,to){return !missingCoverage(googleSession.ranges,from,to).length}
function coverageNote(from,to){
 if(!inGoogle()||coversGoogleRange(from,to))return "";
 const message=googleSession.error?"No se pudo consultar todo el periodo. Se muestran los datos guardados.":!isAuthorized()&&!googleSession.restoring?"Conecta Google para consultar el resto del periodo.":"Consultando fechas adicionales…";
 return `<p class="coverage-note" role="status">${icon(googleSession.error?"cloud-off":"cloud")} ${esc(message)}</p>`;
}
async function refreshGoogle(initial=false,retried=false){
 const g=googleSession;
 if(!inGoogle())return;
 if(g.busy||g.restoring||state.googleSaving){g.pendingRefresh=true;return}
 if(!isAuthorized()){
  if(nativeAndroid){if(!await restoreNativeSession())return;}
  else{g.token=null;g.error="Vuelve a autorizar Google para actualizar.";render();return}
 }
 if(g.busy||state.googleSaving){g.pendingRefresh=true;return}
 const generation=g.generation,token=g.token,revision=g.revision,[start,end]=requestedGoogleRange();
 // Retain previous date windows; load a padded missing window or refresh
 // the current screen only. A distant year never expands the entire gap.
 const gap=missingCoverage(g.ranges,start,end)[0];
 const from=initial?addDays(today(),-365):gap?addDays(gap.from,-31):start;
 const to=initial?addDays(today(),365):gap?addDays(gap.to,31):end;
 g.pendingRefresh=false;g.busy=true;g.error="";refreshStatus();
 try{
  const snapshot=await readSnapshot(token,from,to,{custom:g.customCalendars});
  if(generation!==g.generation||!inGoogle())return;
  // A read started before a write must never resurrect or overwrite that write.
  if(revision!==g.revision||state.googleSaving){g.pendingRefresh=true;return}
  if(g.accountId&&snapshot.accountId!==g.accountId){clearGoogleCache();g.customCalendars={};googleData.events=[];g.ranges=[];resetSearch();state.filterCalendars=null;state.filterTags=[];}
  googleData.events=mergeSnapshotEvents(googleData.events,snapshot,from,to);googleData.calendars=snapshot.calendars.map(c=>({...c,...g.customCalendars[c.id]}));
  g.ranges=mergeCoverage(g.ranges,{from,to});g.range={from:g.ranges[0].from,to:g.ranges.at(-1).to};g.account=snapshot.account;g.accountId=snapshot.accountId;g.warnings=snapshot.warnings;g.lastSync=Date.now();
  state.filterCalendars=state.filterCalendars?.filter(id=>data.calendars.some(c=>c.id===id))??null;
  if(state.searchCalendar!=="all"&&!data.calendars.some(c=>c.id===state.searchCalendar))state.searchCalendar="all";
  persistGoogleCache();
 }catch(error){
  if(generation!==g.generation||!inGoogle())return;
  g.error=error?.status?error.message:"No se pudo consultar Google Calendar. Revisa tu conexión.";
  if(error?.status===401){
   g.rejectedToken=token;g.token=null;
   if(nativeAndroid&&!retried&&!g.authorizing){
    g.busy=false;
    if(await restoreNativeSession({redraw:false})){await refreshGoogle(initial,true);return;}
   }
  }
 }finally{if(generation===g.generation&&inGoogle()){g.busy=false;render({sync:true})}}
}
function maybeRefreshGoogle(){
 const g=googleSession;
 if(!inGoogle()||g.busy||g.restoring||g.authorizing||g.error||state.modal||state.sub||state.googleSaving||state.tab==="settings")return;
 if(!isAuthorized()){if(nativeAndroid)queueMicrotask(()=>resumeGoogle());return;}
 const [from,to]=requestedGoogleRange();
 if(g.pendingRefresh||!coversGoogleRange(from,to))queueMicrotask(()=>refreshGoogle());
}
function setCalendarPreference(id,key,value){
 const cal=getCal(id);cal[key]=value;
 if(inGoogle()){googleSession.customCalendars[id]={...(googleSession.customCalendars[id]||{}),[key]:value};persistGoogleCache()}else persist();
}
function disconnectGoogle(){
 const g=googleSession;g.generation++;g.authorizing=false;g.restoring=false;g.restoreBlocked=false;g.rejectedToken=null;g.token=null;g.canWrite=false;g.expires=0;g.busy=false;g.error="";g.warnings=[];g.range=null;g.ranges=[];g.pendingRefresh=false;g.lastSync=null;g.account="";g.accountId=null;g.customCalendars={};clearGoogleCache();
 if(nativeAndroid)void nativeGoogle()?.forget?.().catch(()=>{});
 googleData.events=[];googleData.calendars=[];googleData.recent=[];data=demoData;state.modal=null;state.sub=null;state.selected=null;state.monthDay=null;state.filterCalendars=null;state.filterTags=[];resetSearch();state.settings="google";state.tab="settings";persist();render();notify("Cuenta desconectada de Luma.");
}
function refreshStatus(){
 const status=root.querySelector?.(".demo-status");
 if(status)status.outerHTML=modeStatus();
 // Settings contains a second copy of the status.
 if(state.tab==="settings"&&state.settings==="google"&&!state.modal&&!state.sub)render({sync:true});
}
function modeStatus(){
 if(!inGoogle())return '<div class="demo-status"><span class="demo-dot"></span> Demostración local</div>';
 const g=googleSession,status=googleStatus(),good=isAuthorized()&&g.canWrite&&!g.error&&!g.restoring;
 return `<div class="demo-status google-status"><button type="button" data-action="google-settings" class="google-status-button ${g.busy?"syncing":""}" aria-label="${esc(status)}" aria-busy="${g.busy}" title="${esc(status)}">${(g.busy||g.restoring)?mascot("sync-mascot","cloud"):icon(isAuthorized()?"cloud-check":"cloud-off")}${good?"":esc(status)}</button></div>`;
}
function dock(){
 const tabs=[["calendar","calendar-days","Calendario"],["agenda","notebook","Agenda"],["search","search","Buscar"],["settings","settings","Ajustes"]];
 return `<nav class="dock" aria-label="Navegación principal">${tabs.map(([id,ic,n])=>`<button type="button" data-action="tab" data-tab="${id}" class="dock-item ${state.tab===id?"active":""} ${id}" aria-current="${state.tab===id?"page":"false"}">${icon(ic)}<span>${n}</span></button>`).join("")}</nav>`
}
function starField(){return `<div class="star-field" aria-hidden="true">${Array.from({length:22},(_,i)=>`<i style="--x:${(i*37+13)%97}%;--y:${(i*53+11)%96}%;--size:${2+i%4}px;--delay:-${(i*13)%33}s;--speed:${18+i%7*3}s"></i>`).join("")}</div>`}
const MASCOT_POSES=new Set(["point","add","search","rest","star","peek","cloud"]);
const mascot=(cls="",pose="neutral")=>`<img class="luma-mascot ${cls}" data-pose="${MASCOT_POSES.has(pose)?pose:"neutral"}" src="./assets/luma-${MASCOT_POSES.has(pose)?pose:"mascot"}.webp" alt="" aria-hidden="true" draggable="false">`;
const signature=()=>`<div class="luma-signature"><span>Hecha con cariño por <strong>ANNIE</strong></span><img src="./assets/luma-symbol.svg" alt=""></div>`;
function welcome(){return `<main class="welcome bruma">${starField()}<div class="welcome-inner luma-welcome"><div class="luma-wordmark">luma.</div>${mascot("welcome-mascot","peek")}<div><h1>Bienvenido a Luma</h1><p class="welcome-intro">Organiza tus días a tu ritmo.</p></div><div class="welcome-actions">${state.welcomeStep?'<button class="primary" data-action="connect-google">Conectar con Google</button><button class="quiet-btn" data-action="start-demo">Explorar con eventos de ejemplo</button>':'<button class="primary" data-action="welcome-begin">Comenzar</button>'}</div>${signature()}</div></main>`}
function whatsNew(){return `<main class="news-screen"><section class="news-hero bruma">${starField()}<div class="news-hero-inner">${mascot("news-mascot","star")}<h1>Novedades de Luma</h1><span class="version-pill">${VERSION}</span></div></section><section class="news-body"><div class="news-row"><span class="setting-icon" style="--event:#E8D5ED">${icon("notebook")}</span><div><strong>Luma toma vida</strong><p>Nuevas poses y pequeños gestos en la bienvenida, el tutorial y los momentos del día.</p></div></div><div class="news-row"><span class="setting-icon" style="--event:#C5D9EB">${icon("clock")}</span><div><strong>Una navegación más cómoda</strong><p>El dock se oculta al escribir. El inicio y los estados vacíos son más suaves.</p></div></div><div class="news-row"><span class="setting-icon" style="--event:#C8DCC7">${icon("palette")}</span><div><strong>Personaliza cada detalle</strong><p>Vistas previas junto a los controles y animaciones de Luma ajustables en Accesibilidad.</p></div></div><button class="primary full" data-action="news-continue">Continuar</button>${signature()}</section></main>`}
const tutorialSteps=[
 ["calendar-days","Tu calendario, a tu ritmo","Toca una fecha para ver sus eventos. Desliza o usa las flechas para cambiar de mes; elige Mes, Semana o Día para ver más detalles."],
 ["plus","Organiza tus eventos","Con + puedes crear un evento, elegir su calendario, hora, icono y etiquetas. Guarda solo cuando todo esté listo."],
 ["notebook","Tu agenda personal","Las fechas se alternan para que puedas recorrer tus compromisos. Toca una tarjeta para ver los detalles; los avisos de coincidencia te muestran los eventos que se traslapan."],
 ["search","Encuentra lo que necesitas","Escribe un texto o combina calendarios, etiquetas y fechas. No necesitas escribir nada para usar los filtros."],
 ["settings","Haz que Luma sea tuya","En Ajustes puedes conectar Google Calendar, cambiar el tema, los colores, el tamaño de texto y el cristal del dock. Prueba los cambios antes de guardarlos."]
];
function beginTutorial(first=false){
 state.tutorial={step:0,first,day:12,view:"Mes",month:0,cal:"Escuela",tag:false,icon:"book-open",created:false,details:false,searchCal:false,searchTag:false,searchDate:false,glass:10,dark:false};
 render({reset:true});
}
function endTutorial(status){
 const t=state.tutorial;if(!t)return;
 state.tutorial=null;
 if(t.first||demoData.tutorialStatus==="pending"){demoData.tutorialStatus=status;persist();}
 render({reset:true,animate:true});
}
function tutorialPreview(t){
 const card=(title,meta,ic="book-open",color="#E9BCCB")=>`<div class="tour-event" style="--event:${color}"><div><small>${meta}</small><strong>${title}</strong></div>${icon(ic)}</div>`;
 const action=(key,value,label,selected=false)=>`<button type="button" class="tour-chip${selected?" active":""}" data-action="tour-choice" data-key="${key}" data-value="${value}" aria-pressed="${selected}" ${key==="icon"?`aria-label="${value==="heart"?"Corazón":"Libro"}"`:""}>${label}</button>`;
 if(t.step===0){
  const ds=addMonths(monthStart(today()),t.month),days=monthWeeks(ds,+data.prefs.firstDay).flat();
  return `<div class="tour-example"><div class="tour-month-heading">${btn("tour-month",icon("chevron-left"),'data-value="-1"',"tour-icon","Mes anterior")}<strong>${esc(cap(fmt(ds,{month:"long",year:"numeric"})))}</strong>${btn("tour-month",icon("chevron-right"),'data-value="1"',"tour-icon","Mes siguiente")}</div><div class="tour-options">${["Mes","Semana","Día"].map(v=>action("view",v,v,t.view===v)).join("")}</div>${t.view==="Mes"?`<div class="tour-days">${days.map(d=>`<button type="button" data-action="tour-choice" data-key="day" data-value="${date(d).getDate()}" ${d.slice(0,7)!==ds.slice(0,7)?"disabled":""} aria-pressed="${d.slice(0,7)===ds.slice(0,7)&&date(d).getDate()===t.day}" class="${d.slice(0,7)===ds.slice(0,7)&&date(d).getDate()===t.day?"active":""}">${date(d).getDate()}</button>`).join("")}</div>`: `<div class="tour-timeline ${t.view==="Semana"?"mini-week":""}"><div class="tour-hour">09:00</div><div class="tour-hour">10:00</div><div class="tour-hour">11:00</div><div class="tour-slot">${icon("book-open")} Lectura</div></div>`}<div class="tour-example-foot"><strong>Día ${t.day}</strong>${btn("tour-choice",icon("plus"),'data-key="create" data-value="1"',"tour-add","Practicar crear un evento")}</div>${card("Lectura de ejemplo","10:00 – 11:00")}</div>`;
 }
 if(t.step===1)return `<div class="tour-example"><div class="tour-example-foot"><strong>Nuevo evento</strong><span class="setting-icon" style="--event:#E9BCCB">${icon(t.icon)}</span></div><div class="tour-field">Lectura de ejemplo</div><small>Calendario</small><div class="tour-options">${["Escuela","Personal"].map(v=>action("cal",v,v,t.cal===v)).join("")}</div><small>Hora e icono</small><div class="tour-options"><span class="tour-field">10:00 AM – 11:00 AM</span>${action("icon","book-open",icon("book-open"),t.icon==="book-open")}${action("icon","heart",icon("heart"),t.icon==="heart")}</div><small>Etiqueta</small><div class="tour-options">${action("tag","1","Académico",t.tag)}</div><button type="button" class="primary full" data-action="tour-choice" data-key="created" data-value="1">${t.created?"Práctica guardada":"Practicar guardar"}</button>${t.created?'<p class="tour-feedback" role="status">¡Listo! No se creó ningún evento real.</p>':""}</div>`;
 if(t.step===2)return `<div class="tour-example"><div class="tour-agenda"><span>12</span><button class="tour-card-button" data-action="tour-choice" data-key="details" data-value="1">${card("Lectura de ejemplo","10:00 – 11:00")}</button></div><div class="tour-agenda reverse"><span>13</span><button class="tour-card-button" data-action="tour-choice" data-key="details" data-value="1">${card("Reunión de ejemplo","16:00 – 17:00","users","#B9CBB6")}</button></div>${t.details?'<div class="tour-detail"><strong>Detalles del evento</strong><p>Consulta su calendario, hora, lugar y etiquetas al tocarlo.</p></div>':'<small>Toca una tarjeta de ejemplo.</small>'}</div>`;
 if(t.step===3)return `<div class="tour-example"><div class="tour-field">${icon("search")} Buscar un evento</div><div class="tour-options">${action("searchCal","1","Escuela",t.searchCal)}${action("searchTag","1","Académico",t.searchTag)}${action("searchDate","1","Fechas",t.searchDate)}</div><small>${t.searchCal||t.searchTag||t.searchDate?"1 resultado":"2 resultados"} de ejemplo</small>${card("Lectura de ejemplo","Escuela · Académico")}${t.searchCal||t.searchTag||t.searchDate?"":card("Tiempo personal","Personal","heart","#CEC2E4")}</div>`;
 return `<div class="tour-example tour-appearance ${t.dark?"tour-dark":""}"><small>Tema</small><div class="tour-options">${action("dark","0","Claro",!t.dark)}${action("dark","1","Oscuro",t.dark)}</div><small>Transparencia del dock</small><label class="tour-range"><input data-tour-range type="range" min="0" max="100" step="5" value="${t.glass}" aria-label="Transparencia de práctica"><output id="tour-glass-value">${t.glass}%</output></label><div class="tour-glass-preview" id="tour-glass-preview" style="--tour-opacity:${100-t.glass}%"><div class="tour-glass-colors"><i></i><i></i><i></i></div><div class="tour-mini-dock">${["calendar-days","notebook","search","settings"].map(ic=>icon(ic)).join("")}</div></div><small>Esta vista de práctica no cambia tu apariencia.</small></div>`;
}
function tutorialScreen(){
 const t=state.tutorial;
 if(t.step===tutorialSteps.length)return `<main class="tour-screen tour-finish bruma">${starField()}<div class="tour-finish-inner">${mascot("welcome-mascot","star")}<h1 tabindex="-1">Todo listo.</h1><p>Ahora tus días tienen un pequeño espacio propio.</p><button class="primary full" data-action="tour-finish">Entrar a Luma</button>${signature()}</div></main>`;
 const [ic,title,desc]=tutorialSteps[t.step];
 return `<main class="tour-screen"><header class="tour-header"><span class="luma-wordmark">luma.</span><button class="quiet-btn" data-action="tour-skip">Saltar tutorial</button></header><div class="tour-progress" aria-label="Paso ${t.step+1} de ${tutorialSteps.length}">${tutorialSteps.map((_,i)=>`<i class="${i<=t.step?"active":""}"></i>`).join("")}</div><section class="tour-content"><div class="tour-intro"><span class="setting-icon" style="--event:#E8D0E1">${icon(ic)}</span>${mascot("tour-mascot",["point","add","peek","search","star"][t.step])}</div><h1 tabindex="-1">${title}</h1><p>${desc}</p><small class="tour-practice-label">Practica con ejemplos</small>${tutorialPreview(t)}</section><footer class="tour-footer">${t.step?'<button class="outline-btn" data-action="tour-back">Atrás</button>':""}<button class="primary" data-action="tour-next">${t.step===tutorialSteps.length-1?"Finalizar":"Siguiente"}</button></footer></main>`;
}
function tutorialAction(a,b){
 const t=state.tutorial;if(!t)return;
 if(a==="tour-skip"){endTutorial("skipped");return}
 if(a==="tour-finish"){endTutorial("completed");return}
 if(a==="tour-next"){t.step=Math.min(tutorialSteps.length,t.step+1);render({reset:true});root.querySelector?.(".tour-content h1,.tour-finish h1")?.focus?.({preventScroll:true});return}
 if(a==="tour-back"){t.step=Math.max(0,t.step-1);render({reset:true});root.querySelector?.(".tour-content h1")?.focus?.({preventScroll:true});return}
 if(a==="tour-month"){t.month+=Number(b.dataset.value);t.day=1;render();return}
 if(a==="tour-choice"){
  const k=b.dataset.key,v=b.dataset.value;
  if(k==="create"){t.step=1;render({reset:true});return}
  if(k==="day")t.day=Number(v);
  else if(["view","cal","icon"].includes(k))t[k]=v;
  else if(k==="dark")t.dark=v==="1";
  else if(["tag","created","details","searchCal","searchTag","searchDate"].includes(k))t[k]=!t[k];
  render();
 }
}
function header(title,small="",actions="",clickDate=false){const pickerLabel=state.view==="month"?"Elegir mes y año":state.view==="week"?"Elegir semana por fecha":"Elegir fecha";return `<header class="page-header"><div class="heading">${small?(clickDate?btn("pick-year",esc(small),"","eyebrow eyebrow-button",pickerLabel):`<p class="eyebrow">${esc(small)}</p>`):""}<h1>${clickDate?btn("pick-date",esc(title)+icon("chevron-down"),"","title-button",pickerLabel):esc(title)}</h1></div><div class="header-actions">${actions}</div></header>`}
function navigation(){return `<div class="period-nav">${btn("previous",icon("chevron-left"),"","nav-arrow","Periodo anterior")}<div class="segments" role="group" aria-label="Vista de calendario">${[["month","Mes"],["week","Semana"],["day","Día"]].map(([v,n])=>`<button data-action="view" data-view="${v}" class="${state.view===v?"active":""}">${n}</button>`).join("")}</div>${btn("next",icon("chevron-right"),"","nav-arrow","Periodo siguiente")}</div>`}
function filterButton(){const active=state.filterCalendars!==null||state.filterTags.length>0;return btn("filters",icon("list-filter")+(active?'<i class="filter-dot"></i>':""),"","icon-button",state.tab==="search"?"Filtros generales de calendario y agenda":"Filtrar eventos")}
const todayButton=()=>btn("today","Hoy","","outline-btn","Ir a hoy");
function conflictNotice(ids,period,from,to){
 const count=ids.size;
 return count?`<button type="button" class="conflict-notice conflict-button" data-action="open-conflicts" data-from="${esc(from)}" data-to="${esc(to)}" aria-haspopup="dialog">${icon("clock-alert")}<span><strong>Coincidencia de horario</strong><small>${count} eventos coinciden${period?" "+period:""}. Toca para ver cuáles.</small></span>${icon("chevron-right","conflict-chevron")}</button>`:"";
}
function agendaSummary(description){
 // Only omit Google's standard holiday-management help from the summary; retain source data.
 const raw=String(description||"");
 const help=raw.search(/(?:para ocultar (?:las |los )?(?:celebraciones|festivos|días festivos)|to hide (?:celebrations|holidays))[\s\S]{0,240}google calendar/i);
 const desc=help>=0?raw.slice(0,help).replace(/^\s*(?:celebración|celebration)\s*[.·:–-]?\s*$/i,"").trim():raw;
 const text=desc.split(/\n/).map(x=>x.trim()).filter(x=>x&&!/^(?:fuente|aprobado por|proceso por internet|https?:\/\/)/i.test(x)).join(" ").replace(/https?:\/\/[^\s]+/g,"").trim();
 return text.length>155?text.slice(0,152).replace(/\s+\S*$/,"")+"…":text;
}
function eventCard(e,{desc=false,compact=false,dateLabel="",full=false,ongoing=false,conflict=false,duplicate=false}={}){
 const summary=desc?agendaSummary(e.description):"";
 return `<button type="button" class="event-card ${compact?"compact":""} ${isSelected(e)?"selected":""}" style="${colorStyle(e)}" data-action="details" data-occ="${esc(e.occurrenceId)}"><div class="event-copy"><span class="event-meta">${esc(dateLabel?dateLabel+" · "+(e.allDay?"Todo el día":e.startTime+" – "+e.endTime):timing(e))}${ongoing?" · En curso":""}</span>${duplicate?`<span class="event-duplicate">${icon("info")} Posible duplicado</span>`:""}${conflict?`<span class="event-conflict">${icon("clock-alert")} Horario coincidente</span>`:""}<strong>${esc(e.title)}</strong>${e.location?`<span class="event-location">${esc(e.location)}</span>`:""}${summary?`<span class="event-description">${esc(summary)}</span>`:""}${full?`<span class="event-description">${esc(duration(e))} · ${esc(getCal(e.calendarId).name)}${(e.repeat!=="none"||e.googleRecurringId)?" · Recurrente":""}</span>`:""}</div><span class="event-icon">${icon(eIcon(e))}</span></button>`
}
function renderMonth(){
 const weeks=monthWeeks(state.day,+data.prefs.firstDay),from=weeks[0][0],to=weeks.at(-1)[6],events=getOccs(from,to),first=+data.prefs.firstDay;
 const dayNames=Array.from({length:7},(_,i)=>["D","L","M","X","J","V","S"][(i+first)%7]);
 let html=`<div class="month-card"><div class="weekdays">${dayNames.map(n=>`<span>${n}</span>`).join("")}</div>`;
 for(const wk of weeks){
  const mixed=data.prefs.indicators==="mixed",lanes=mixed?assignMonthlyAllDayLanes(events,wk):{lanes:[[],[],[]],overflow:Array(7).fill(0)};
  const tracks=[2,1].filter(i=>lanes.lanes[i].length);
  html+='<div class="month-week">';
  for(const lane of tracks){html+=`<div class="range-track lane-${lane}">${lanes.lanes[lane].map(e=>`<span class="range-line" aria-hidden="true" style="--start:${e.from};--length:${e.to-e.from+1};${colorStyle(e)}" title="${esc(e.title)}"></span>`).join("")}</div>`}
  html+=`<div class="dates-row"><div class="date-range-layer">${lanes.lanes[0].map(e=>`<span class="day-range" style="--start:${e.from};--length:${e.to-e.from+1};${colorStyle(e)}" title="${esc(e.title)}"></span>`).join("")}</div>`;
  wk.forEach((ds,i)=>{
    const all=events.filter(e=>occursOn(e,ds)),dots=(mixed?all.filter(e=>!e.allDay):all),overflow=Math.max(0,dots.length-3)+lanes.overflow[i];
    const colors=dots.slice(0,3).map(e=>`<i style="${colorStyle(e)}"></i>`).join("");
    const onRange=mixed&&lanes.lanes[0].find(e=>i>=e.from&&i<=e.to);
    html+=`<button class="day-cell ${ds.slice(0,7)!==state.day.slice(0,7)?"outside":""} ${ds===state.monthDay?"selected":""} ${ds===today()?"today":""} ${onRange?"on-range":""}" data-action="choose-day" data-day="${ds}"${onRange?` style="${rangeSelectionStyle(onRange)}"`:""} aria-label="${esc(fmt(ds,{weekday:"long",day:"numeric",month:"long",year:"numeric"}))}, ${all.length} eventos" aria-pressed="${ds===state.monthDay}"${ds===today()? ' aria-current="date"':""}><span class="day-num">${date(ds).getDate()}</span><span class="dots">${colors}${overflow?`<small>+${overflow}</small>`:""}</span></button>`
  });html+="</div></div>"
 }
 html+="</div>"+coverageNote(from,to);if(!state.monthDay)return html+`<div class="section-heading"><div><h2>Selecciona un día</h2><p>Toca una fecha para ver sus eventos.</p></div>${newButton()}</div>`;const dayEvents=events.filter(e=>occursOn(e,state.day)),conflicts=timedConflictIds(dayEvents,state.day,state.day),duplicates=duplicateIds(dayEvents);
 return html+`<div class="section-heading"><div><h2>${weekday(state.day)}, ${fmt(state.day)}</h2><p>${dayEvents.length} ${dayEvents.length===1?"evento":"eventos"}</p></div>${newButton()}</div>${conflictNotice(conflicts,"este día",state.day,state.day)}<div class="event-list">${dayEvents.length?dayEvents.map(e=>eventCard(e,{conflict:conflicts.has(e.occurrenceId),duplicate:duplicates.has(e.occurrenceId)})).join(""):empty("calendar-check",inGoogle()&&!coversGoogleRange(state.day,state.day)?"Aún no se ha consultado este día.":"No hay eventos para este día.")}</div>`
}
function newButton(){if(inGoogle()&&!canCreateGoogle())return "";return btn("new",icon("plus"),"","create-btn","Crear evento")}
function empty(ic,txt){
 const rest=ic==="calendar-check"&&txt.startsWith("No hay eventos"),search=ic==="search-x"&&txt.startsWith("No se encontraron");
 return `<div class="empty ${rest||search?"empty-luma":""} ${search?"empty-search-luma":""}">${rest?mascot("empty-mascot","rest"):search?mascot("empty-mascot","search"):icon(ic)}<p>${esc(txt)}</p>${rest?'<small>Un día para ir a tu ritmo.</small>':""}</div>`;
}
function timeline(){
 const week=state.view==="week",days=week?Array.from({length:7},(_,i)=>addDays(weekStart(state.day,+data.prefs.firstDay),i)):[state.day],events=getOccs(days[0],days.at(-1)),rowH={compact:31,normal:44,wide:60}[data.prefs.density]||44,px=rowH/60,now=new Date(),todayStr=today();
 const conflicts=timedConflictIds(events,days[0],days.at(-1));
 const weekHead=week?`<div class="timeline-header"><span></span>${days.map(ds=>`<button data-action="week-day" data-day="${ds}" class="${ds===state.day?"selected":""}"><span>${fmt(ds,{weekday:"short"}).replace(".","")}</span><b>${date(ds).getDate()}</b></button>`).join("")}</div>`:"";
 const allDay=week?renderWeekAllDay(events,days):`<div class="all-day-list">${events.filter(e=>e.allDay&&occursOn(e,state.day)).map(e=>`<button data-action="details" data-occ="${esc(e.occurrenceId)}" style="${colorStyle(e)}" class="all-day-pill">${icon(eIcon(e))}<span>${esc(e.title)}</span><small>Todo el día</small></button>`).join("")}</div>`;
 const ticks=Array.from({length:24},(_,n)=>`<div style="height:${rowH}px" class="time-tick">${String(n).padStart(2,"0")}:00</div>`).join("");
 const cols=days.map(ds=>{
  const slices=assignTimedLanes(events,ds);
  let cells="";
  if(!week){
   // Merge busy periods to label meaningful free intervals in the usual hours.
   const s0=minutes(data.prefs.hourStart),e0=minutes(data.prefs.hourEnd);
   const sorted=slices.slice().sort((a,b)=>a.minuteStart-b.minuteStart),gaps=[];let t=s0;
   for(const s of sorted){if(s.minuteEnd<=s0)continue;if(s.minuteStart>=e0)break;if(s.minuteStart-t>=60)gaps.push([t,Math.min(s.minuteStart,e0)]);t=Math.max(t,s.minuteEnd);}
   if(e0-t>=60)gaps.push([t,e0]);
   cells+=gaps.filter(([a,b])=>b>a).map(([a,b])=>`<div class="free-gap" style="top:${a*px}px;height:${(b-a)*px}px">${Math.floor((b-a)/60)} h${(b-a)%60?" "+(b-a)%60+" min":""} libres</div>`).join("")
  }
  cells+=slices.map(e=>{
   let width=100/e.laneCount,left=width*e.lane,height=Math.max(12,(e.minuteEnd-e.minuteStart)*px),iconOnly=(week&&(e.overlap||height<38))||(!week&&(height<58||e.laneCount>2));
   const segmentTime=(e.minuteStart===0&&ds!==e.startDate?"00:00":asTime(e.minuteStart))+" – "+(e.minuteEnd===1440?"24:00":asTime(e.minuteEnd));
   return `<button class="timeline-event ${week?"week-event":"day-event"} ${e.overlap?"overlap":""} ${iconOnly?"overlap-icon-only":""} ${isSelected(e)?"chosen":""}" data-action="details" data-day="${ds}" data-occ="${esc(e.occurrenceId)}" style="top:${e.minuteStart*px}px;height:${height}px;left:calc(${left}% + 2px);width:calc(${width}% - 4px);${colorStyle(e)}" aria-label="${esc(e.title+" "+timing(e)+(e.overlap?" · Coincidencia de horario":""))}"><span class="timeline-event-content">${iconOnly?icon(eIcon(e)):week?(`<strong>${esc(e.title)}</strong>${height>31?icon(eIcon(e)):""}`):`<span class="timeline-event-copy"><small>${esc(segmentTime)}</small>${e.overlap?`<span class="timeline-conflict">${icon("clock-alert")} Coincide</span>`:""}<strong>${esc(e.title)}</strong>${height>65&&e.location?`<span>${esc(e.location)}</span>`:""}</span>${height>37?icon(eIcon(e)):""}`}</span></button>`
  }).join("");
  if(ds===todayStr){cells+=`<div class="now-line" style="top:${(now.getHours()*60+now.getMinutes())*px}px"></div>`}
  return `<div class="timeline-column" data-day="${ds}" style="--hour:${rowH}px;height:${rowH*24}px">${cells}</div>`
 }).join("");
 return `${coverageNote(days[0],days.at(-1))}${conflictNotice(conflicts,week?"esta semana":"este día",days[0],days.at(-1))}<div class="timeline-card">${weekHead}${allDay}<div class="timeline-scroll" id="timeline-scroll" style="--hours:${rowH}px" data-scale="${rowH}"><div class="timeline-grid ${week?"weekly":"daily"}"><div class="time-axis">${ticks}</div>${cols}</div></div><div class="timeline-scroll-hint">${icon("chevron-down")} Desliza para recorrer las horas</div></div>`
}
function positionTimelineLabels(tl){
 if(!tl?.querySelectorAll)return;
 const viewport=tl.getBoundingClientRect();
 for(const event of tl.querySelectorAll(".timeline-event")){
  const box=event.getBoundingClientRect(),top=Math.max(box.top,viewport.top+2),bottom=Math.min(box.bottom,viewport.bottom-2),h=bottom-top;
  if(h<=0)continue;
  event.style.setProperty("--event-label-top",((top+bottom)/2-box.top)+"px");
  event.style.setProperty("--event-label-height",Math.max(1,h-4)+"px");
  event.classList.toggle("visible-icon-only",h<50||box.width<34);
 }
}
let timelineFrame=0;
function queueTimelineLabels(tl){
 if(typeof requestAnimationFrame!=="function"){positionTimelineLabels(tl);return}
 cancelAnimationFrame(timelineFrame);timelineFrame=requestAnimationFrame(()=>positionTimelineLabels(tl));
}
function timelineInitialMinute(){
 const fallback=minutes(data.prefs.hourStart);
 if(!data.prefs.autoHours)return fallback;
 const from=state.view==="week"?weekStart(state.day,+data.prefs.firstDay):state.day,to=state.view==="week"?addDays(from,6):from,events=getOccs(from,to);
 const first=[];
 for(let ds=from;ds<=to;ds=addDays(ds,1))for(const e of events){const part=sliceOnDay(e,ds);if(part)first.push(part.minuteStart)}
 return first.length?Math.min(...first):fallback;
}
function renderWeekAllDay(events,days){
 let all=assignAllDayLanes(events,days);
 let html=all.lanes.map((lane,i)=>lane.length?`<div class="week-all-row">${lane.map(e=>`<button data-action="details" data-day="${days[e.from]}" data-occ="${esc(e.occurrenceId)}" class="week-all-bar" style="--start:${e.from};--length:${e.to-e.from+1};${colorStyle(e)}" title="${esc(e.title)}">${esc(e.title)}</button>`).join("")}</div>`:"").join("");
 return html?`<div class="week-all"><span>${icon("sun")}</span><div>${html}${all.overflow.some(Boolean)?`<small>+ eventos de día completo: consulta la fecha</small>`:""}</div></div>`:""
}
function renderCalendar(){
 let title,small;const yr=fmt(state.day,{year:"numeric"});
 if(state.view==="month"){title=cap(fmt(state.day,{month:"long"}));small=yr;}
 else if(state.view==="week"){let a=weekStart(state.day,+data.prefs.firstDay),b=addDays(a,6);const cross=a.slice(0,7)!==b.slice(0,7);title=fmt(a,{day:"numeric",...(cross?{month:"short"}:{})})+" – "+fmt(b,{day:"numeric",...(cross?{month:"short"}:{})});small=cross?(a.slice(0,4)===b.slice(0,4)?a.slice(0,4):a.slice(0,4)+" – "+b.slice(0,4)):cap(fmt(a,{month:"long",year:"numeric"}));}
 else{title=weekday(state.day)+", "+fmt(state.day,{day:"numeric"});small=cap(fmt(state.day,{month:"long",year:"numeric"}));}
 return header(title,small,filterButton()+todayButton()+(state.view!=="month"?newButton():""),true)+navigation()+`<section class="calendar-view" id="calendar-view">${state.view==="month"?renderMonth():timeline()}</section>`
}
function agendaWindow(){
 const t=today();switch(state.agendaPeriod){
 case "week":return [weekStart(t,+data.prefs.firstDay),addDays(weekStart(t,+data.prefs.firstDay),6)];case "month":return [monthStart(t),monthEnd(t)];case "past":return [addDays(t,-state.agendaDays),addDays(t,-1)];case "range":return [state.rangeStart,state.rangeEnd];default:return [data.prefs.agendaPast?addDays(t,-14):t,addDays(t,state.agendaDays)];}
}
function renderAgenda(){
 let [from,to]=agendaWindow(),ev=getOccs(from,to),groups=new Map(),conflicts=timedConflictIds(ev,from,to),duplicates=duplicateIds(ev);
 for(const e of ev){let d=e.startDate<from?from:e.startDate;if(!groups.has(d))groups.set(d,[]);groups.get(d).push(e);}
 const pp=[["upcoming","Próximos eventos"],["week","Esta semana"],["month","Este mes"],["past","Eventos pasados"],["range","Intervalo personalizado"]];
 let html=header("Mi agenda","",filterButton()+todayButton())+`<div class="agenda-controls"><div class="agenda-select">${choiceButton("actionChange","agenda-period","Periodo de agenda",pp,state.agendaPeriod)}</div>${state.agendaPeriod==="range"?`<div class="two-cols"><label>Desde${temporalButton("actionChange","range-start","Desde",state.rangeStart,"date")}</label><label>Hasta${temporalButton("actionChange","range-end","Hasta",state.rangeEnd,"date")}</label></div>`:""}</div>`;
 html+=coverageNote(from,to)+conflictNotice(conflicts,"en este periodo",from,to);
 let lastMonth="",idx=0;
 for(const [ds,list] of groups){
  if(ds.slice(0,7)!==lastMonth){lastMonth=ds.slice(0,7);html+=`<h2 class="agenda-month">${cap(fmt(ds,{month:"long",year:"numeric"}))}</h2>`}
  html+=`<div class="agenda-group ${idx++%2?"reverse":""}"><div class="agenda-date"><small>${fmt(ds,{weekday:"short"}).replace(".","").toUpperCase()}</small><strong>${date(ds).getDate()}</strong></div><div class="agenda-events">${list.map(e=>eventCard(e,{desc:data.prefs.agendaDescriptions,ongoing:e.startDate<from&&e.endDate>=from,conflict:conflicts.has(e.occurrenceId),duplicate:duplicates.has(e.occurrenceId)})).join("")}</div></div>`
 }
 if(!groups.size)html+=empty("calendar-check",inGoogle()&&!coversGoogleRange(from,to)?"Aún no se ha consultado todo el periodo.":"No hay eventos en este periodo.");
 if(["upcoming","past"].includes(state.agendaPeriod))html+=`<button class="quiet-btn load-more" data-action="more-agenda">Mostrar más eventos ${icon("chevron-down")}</button>`;
 return html
}
const UNTAGGED="__luma_no_tags__";
function resetSearch(){
 Object.assign(state,{search:"",searchPeriod:"all",searchCalendar:"all",searchTag:"",searchRange:false,searchEngaged:false,searchLimit:50,searchStart:addDays(today(),-365),searchEnd:addDays(today(),365)});
}
const hasSearchFilters=()=>state.searchPeriod!=="all"||state.searchCalendar!=="all"||!!state.searchTag||state.searchRange||state.filterCalendars!==null||state.filterTags.length>0;
function searchResults(){
 const t=today(),start=state.searchRange?state.searchStart:addDays(t,-365),end=state.searchRange?state.searchEnd:addDays(t,365);
 let list=getOccs(start,end,false).filter(e=>getCal(e.calendarId).visible!==false&&(!state.filterCalendars||state.filterCalendars.includes(e.calendarId))&&(!state.filterTags.length||state.filterTags.every(t=>e.tags?.includes(t))));
 list=list.filter(e=>(state.searchPeriod==="all"||(state.searchPeriod==="future"?e.endDate>=t:e.endDate<t))&&(state.searchCalendar==="all"||e.calendarId===state.searchCalendar)&&(!state.searchTag||(state.searchTag===UNTAGGED?!e.tags?.length:e.tags?.includes(state.searchTag))));
 const q=norm(state.search).trim();
 if(q)list=list.filter(e=>norm([e.title,e.location,e.description,getCal(e.calendarId).name,...(e.tags||[])].join(" ")).includes(q));
 if(!q&&!hasSearchFilters()&&!state.searchEngaged)return `<div class="search-empty"><h3>${data.recent.length?"Búsquedas recientes":"Buscar en tus eventos"}</h3>${data.recent.map(t=>`<button class="recent-search" data-action="recent" data-query="${esc(t)}">${icon("clock")} ${esc(t)}${icon("chevron-right")}</button>`).join("")}${data.recent.length?btn("clear-history","Borrar historial","","quiet-btn small"):""}<p class="muted">Busca por texto o combina calendarios, etiquetas y fechas, incluso sin escribir.</p></div>`;
 const incomplete=inGoogle()&&!coversGoogleRange(start,end),duplicates=duplicateIds(list);
 return `${coverageNote(start,end)}<p class="result-count">${list.length} ${list.length===1?"resultado":"resultados"}${incomplete?" disponibles":""}</p><div class="event-list search-results">${list.length?list.slice(0,state.searchLimit).map(e=>eventCard(e,{compact:true,dateLabel:rangeText(e)+" "+date(e.startDate).getFullYear(),duplicate:duplicates.has(e.occurrenceId)})).join(""):empty("search-x",incomplete?"Aún no hay resultados en las fechas consultadas.":"No se encontraron eventos con estos filtros.")}${list.length>state.searchLimit?btn("more-search","Mostrar más eventos "+icon("chevron-down"),"","quiet-btn load-more"):""}</div>`
}
function searchActiveFilters(){
 const chips=[];
 if(state.filterCalendars!==null)chips.push(["global-cal","Calendarios generales ("+state.filterCalendars.length+")"]);
 if(state.filterTags.length)for(const tag of state.filterTags)chips.push(["global-tag",tag]);
 if(state.searchCalendar!=="all")chips.push(["search-cal",getCal(state.searchCalendar).name]);
 if(state.searchTag)chips.push(["search-tag",state.searchTag===UNTAGGED?"Sin etiqueta":state.searchTag]);
 if(state.searchRange)chips.push(["search-dates","Fechas"]);
 if(state.searchPeriod!=="all")chips.push(["search-period",state.searchPeriod==="future"?"Próximos":"Pasados"]);
 return chips.length?`<div class="active-filters" aria-label="Filtros activos">${chips.map(([k,v])=>`<button class="chip selected" data-action="remove-search-filter" data-key="${esc(k)}" data-value="${esc(v)}" aria-label="Quitar filtro ${esc(v)}">${esc(v)}${icon("x")}</button>`).join("")}</div>`:"";
}
function renderSearch(){
 return header("Buscar","",filterButton())+`<div class="searchbar">${icon("search")}<input type="search" id="search-input" autocomplete="off" spellcheck="true" autocorrect="on" autocapitalize="sentences" enterkeyhint="search" aria-label="Buscar eventos" placeholder="Buscar un evento..." value="${esc(state.search)}">${btn("clear-search",icon("x"),"","icon-button","Borrar texto")}</div><div class="segments search-segments">${[["all","Todos"],["future","Próximos"],["past","Pasados"]].map(([v,n])=>`<button class="${state.searchPeriod===v?"active":""}" data-action="search-period" data-value="${v}">${n}</button>`).join("")}</div><div class="search-filters">${choiceButton("actionChange","search-calendar","Calendario",[["all","Todos los calendarios"],...data.calendars.map(c=>[c.id,c.name,c.color])],state.searchCalendar)}${choiceButton("actionChange","search-tag","Etiqueta",[["","Todas las etiquetas"],[UNTAGGED,"Sin etiqueta"],...allTags().map(t=>[t,t])],state.searchTag)}${btn("search-range",icon("calendar-range")+(state.searchRange?" Rango activo":" Fechas"),"","outline-btn")}</div>${state.searchRange?`<div class="two-cols"><label>Desde${temporalButton("actionChange","search-start","Desde",state.searchStart,"date")}</label><label>Hasta${temporalButton("actionChange","search-end","Hasta",state.searchEnd,"date")}</label></div>`:""}${searchActiveFilters()}<div class="search-reset-row" id="search-reset-row" ${state.search.trim()||hasSearchFilters()||state.searchEngaged?"":"hidden"}>${btn("reset-search",icon("x")+" Limpiar búsqueda y filtros","","quiet-btn small")}</div><div id="search-results" aria-live="polite">${searchResults()}</div>`
}
function allTags(){return [...new Set([...data.tags,...data.events.flatMap(e=>e.tags||[])])].sort((a,b)=>a.localeCompare(b,"es"))}
const settingsRows=[
 ["appearance","palette","Apariencia","Tema, colores y efectos visuales","#E8E0F0"],
 ["calendars","layers","Mis calendarios","Colores, iconos y visibilidad","#F0E4D2"],
 ["tags","tags","Mis etiquetas","Gestionar etiquetas reutilizables","#E8E0F0"],
 ["accessibility","type","Accesibilidad","Tamaño de texto y movimiento","#EDE7E1"],
 ["calendar","calendar-days","Calendario","Mes, semana, día e indicadores","#F0DDE4"],
 ["agenda","notebook","Agenda","Periodo y tarjetas","#DCE7D9"],
 ["search","search","Buscar","Historial y preferencias","#DEE9F2"],
 ["reminders","bell","Recordatorios","Preferencias de nuevos eventos","#F0E4D2"],
 ["tutorial","notebook","Cómo usar Luma","Repetir la visita guiada","#DCE7D9"],
 ["about","info","Acerca de Luma","Versión y almacenamiento","#EDE7E1"]
];
const settingRow=([key,ic,n,desc,c])=>`<button class="setting-row" data-action="setting" data-setting="${key}"><span class="setting-icon" style="--event:${c}">${icon(ic)}</span><span><strong>${n}</strong><small>${desc}</small></span>${icon("chevron-right","chevron")}</button>`
const settingGroup=(title,rows)=>`<div class="settings-label">${title}</div><div class="setting-group">${rows.map(settingRow).join("")}</div>`
function prefSelect(key,name,opts,desc=""){return `<label class="pref-field"><span><strong>${name}</strong>${desc?`<small>${desc}</small>`:""}</span>${choiceButton("pref",key,name,opts,String(data.prefs[key]))}</label>`}
function toggle(key,name,desc=""){return `<label class="pref-field toggle-field"><span><strong>${name}</strong>${desc?`<small>${desc}</small>`:""}</span><input type="checkbox" class="toggle" data-pref="${key}" ${data.prefs[key]?"checked":""}></label>`}
function settingHeader(title){return `<header class="page-header"><div class="heading heading-back">${btn("settings-back",icon("arrow-left"),"","icon-button","Volver a ajustes")}<h1>${esc(title)}</h1></div></header>`}
function inputPref(key,label,type,attrs=""){return `<label class="pref-field"><span><strong>${label}</strong></span><input data-pref="${key}" type="${type}" value="${esc(data.prefs[key])}" ${attrs}></label>`}
function appearanceRange(key,label,min,max){
 return `<label class="pref-field appearance-range"><span><strong>${label}</strong><output data-pref-output="${key}">${data.prefs[key]}%</output></span><input data-pref="${key}" type="range" min="${min}" max="${max}" step="5" value="${data.prefs[key]}"></label>`;
}
const visualKeys=["theme","pastel","transparency","background","glass","textScale","motionMode","reducedMotion","mascotMotion"];
function beginVisualPrefs(s){if(["appearance","accessibility"].includes(s)&&!state.prefBackup)state.prefBackup=Object.fromEntries(visualKeys.map(k=>[k,data.prefs[k]]));}
function discardVisualPrefs(){if(!state.prefBackup)return;Object.assign(data.prefs,state.prefBackup);state.prefBackup=null;applyTheme();}
function setAppearanceValue(el){
 const k=el.dataset.pref;
 if(!["pastel","transparency","background","glass","textScale"].includes(k))return false;
 data.prefs[k]=el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):safeColor(el.value);applyTheme();
 const output=document.querySelector(`[data-pref-output="${k}"]`);if(output)output.textContent=data.prefs[k]+"%";
 return true;
}
function saveAppearance(){
 state.prefBackup=null;if(persist())notify("Apariencia guardada.");beginVisualPrefs(state.settings);
}
function previewEvent(){return `<div class="visual-preview"><small>Vista previa</small><div class="event-card compact" style="--event:#E9BCCB"><div class="event-copy"><span class="event-meta">12:00 – 15:00</span><strong>Seminario</strong><span class="event-location">Universidad</span></div><span class="event-icon">${icon("book-open")}</span></div></div>`}
function dockPreview(){return `<div class="dock-preview"><div class="dock-preview-bg"><i></i><i></i><i></i></div><div class="dock dock-sample"><span class="dock-item active calendar">${icon("calendar-days")}<span>Calendario</span></span><span class="dock-item">${icon("notebook")}<span>Agenda</span></span><span class="dock-item">${icon("search")}<span>Buscar</span></span><span class="dock-item">${icon("settings")}<span>Ajustes</span></span></div></div>`}
function colorButton(target,value,id=""){return btn("pick-color",`<span class="color-swatch" style="background:${safeColor(value)}"></span> Elegir`,`data-target="${target}" data-cal="${esc(id)}" data-value="${safeColor(value)}"`,"outline-btn color-trigger","Elegir color");}
function renderSettings(){
 if(!state.settings)return header("Ajustes")+`<div class="setting-group"><button class="setting-row" data-action="setting" data-setting="google"><span class="setting-icon" style="--event:#DEE9F2">${icon("cloud")}</span><span><strong>Google Calendar</strong><small>${esc(googleStatus())}</small></span>${icon("chevron-right")}</button></div>`+settingGroup("Personalización",settingsRows.slice(0,4))+settingGroup("Pantallas",settingsRows.slice(4,7))+settingGroup("General",settingsRows.slice(7));
 const s=state.settings;let title=settingsRows.find(r=>r[0]===s)?.[2]||"Google Calendar",html="";
 if(s==="appearance"){
  html=`<div class="setting-group"><div class="setting-block"><strong>Tema</strong><div class="theme-options">${[["light","Claro","sun"],["dark","Oscuro","moon"],["auto","Automático","sun-moon"]].map(([k,n,ic])=>`<button class="theme-choice ${data.prefs.theme===k?"selected":""}" data-action="theme" data-value="${k}"><span class="theme-preview ${k}">${icon(ic)}</span><span>${n}</span></button>`).join("")}</div></div><div class="pref-field"><strong>Color de fondo</strong>${colorButton("background",data.prefs.background)}</div>${appearanceRange("pastel","Intensidad pastel",25,90)}<div class="appearance-preview compact-preview"><small>Vista previa de colores</small><div aria-hidden="true" class="pastel-preview">${data.calendars.map(c=>`<span style="--event:${safeColor(c.color)}"></span>`).join("")}</div>${previewEvent()}</div>${appearanceRange("transparency","Transparencia del dock",0,100)}${toggle("glass","Cristal esmerilado")}<div class="appearance-preview compact-preview dock-preview-section"><small class="dock-preview-label">Vista previa del dock</small>${dockPreview()}</div></div><div class="visual-save-bar"><button class="primary full appearance-save" data-action="save-appearance">${icon("check")} Guardar cambios</button></div>`;
 }else if(s==="calendars"){
  html=`<div class="setting-group">${data.calendars.map(c=>`<div class="calendar-setting"><div class="calendar-setting-top"><span class="setting-icon" style="--event:${safeColor(c.color)}">${icon(c.icon)}</span><strong>${esc(c.name)}</strong><input aria-label="Visibilidad de ${esc(c.name)}" type="checkbox" class="toggle" data-cal-visible="${esc(c.id)}" ${c.visible?"checked":""}></div><div class="calendar-setting-controls"><span>Color ${colorButton("calendar",c.color,c.id)}</span>${btn("calendar-icon",icon(c.icon)+" Icono",'data-cal="'+esc(c.id)+'"',"outline-btn")}</div></div>`).join("")}</div><p class="muted">${inGoogle()?"Los colores, iconos y visibilidad se conservan en Luma y no modifican Google.":"La visibilidad no elimina eventos."}</p>`;
 }else if(s==="tags"){
  html=`<div class="setting-group"><div class="setting-block"><div class="section-heading"><h3>Etiquetas reutilizables</h3>${btn("manage-tag-add",icon("plus"),"","create-btn small","Añadir etiqueta")}</div><div class="tag-management">${data.tags.map(t=>`<div class="tag-management-row"><span class="chip selected">${esc(t)}</span><div>${btn("manage-tag-edit",icon("pencil"),'data-tag="'+esc(t)+'"',"icon-button","Renombrar etiqueta")}${btn("manage-tag-delete",icon("trash2"),'data-tag="'+esc(t)+'"',"icon-button","Eliminar del catálogo")}</div></div>`).join("")}</div></div></div><p class="muted">Eliminar del catálogo no borra las etiquetas de los eventos ya guardados.</p>`;
 }else if(s==="accessibility")html=`<div class="setting-group">${appearanceRange("textScale","Tamaño de texto",85,140)}${previewEvent()}${prefSelect("motionMode","Animaciones de la interfaz",[["on","Activadas"],["auto","Según el sistema"],["reduced","Reducidas"]])}${prefSelect("mascotMotion","Animaciones de Luma",[["full","Completas"],["reduced","Reducidas"],["static","Mascota estática"]],"Respeta el movimiento reducido del sistema.")}<div class="mascot-preview">${mascot("motion-mascot","star")}<span><strong>Así se mueve Luma</strong><small>${mascotMotion()==="static"?"Sin movimiento":mascotMotion()==="reduced"?"Solo una entrada suave":"Gestos sutiles"}</small></span></div><div class="setting-block motion-settings"><small>${motionEnabled()?"Transiciones activas.":"Transiciones reducidas."}</small><button class="outline-btn full" data-action="preview-motion">${icon("refresh-cw")} Probar transición</button></div></div><div class="visual-save-bar"><button class="primary full appearance-save" data-action="save-appearance">Guardar cambios</button></div>`;
 else if(s==="calendar")html=`<div class="setting-group">${prefSelect("defaultView","Vista inicial",[["month","Mes"],["week","Semana"],["day","Día"]])}${prefSelect("firstDay","Primer día de la semana",[["1","Lunes"],["0","Domingo"]])}${prefSelect("indicators","Indicadores",[["mixed","Puntos y barras"],["dots","Puntos"]])}${`<div class="pref-field"><strong>Horario habitual desde</strong>${temporalButton("pref","hourStart","Horario habitual desde",data.prefs.hourStart,"time")}</div>`}${`<div class="pref-field"><strong>Horario habitual hasta</strong>${temporalButton("pref","hourEnd","Horario habitual hasta",data.prefs.hourEnd,"time")}</div>`}${toggle("autoHours","Ajustar al primer evento","Las demás horas siguen disponibles.")}${prefSelect("density","Espaciado entre horas",[["compact","Compacto"],["normal","Normal"],["wide","Amplio"]])}</div>`;
 else if(s==="agenda")html=`<div class="setting-group">${prefSelect("agendaPeriod","Periodo inicial",[["upcoming","Próximos eventos"],["week","Esta semana"],["month","Este mes"],["past","Pasados"]])}${toggle("agendaDescriptions","Mostrar descripciones breves")}${toggle("agendaPast","Incluir eventos recientes pasados")}</div>`;
 else if(s==="search")html=`<div class="setting-group">${toggle("history","Guardar historial")}${toggle("rememberSearchFilters","Conservar últimos filtros")}<div class="setting-block"><button class="outline-btn" data-action="clear-history">Borrar búsquedas recientes</button></div></div>`;
 else if(s==="reminders")html=`<div class="setting-group">${prefSelect("defaultReminder","Recordatorio para nuevos eventos",[["none","Ninguno"],["5","5 minutos"],["10","10 minutos"],["30","30 minutos"],["60","1 hora"],["1440","1 día"]])}</div><p class="muted">${inGoogle()?"El recordatorio se envía a Google Calendar al crear un evento. Las notificaciones dependen de Google Calendar y de los permisos de tu teléfono.":"En demostración se guardan los recordatorios localmente, sin notificaciones."}</p>`;
 else if(s==="google")html=googlePanel()+googleDiagnostics()+(!inGoogle()?`<div class="setting-group"><div class="setting-block"><strong>Datos de demostración</strong><p class="muted">Tus ejemplos y eventos locales permanecen separados.</p><button class="outline-btn" data-action="reset-demo">Restablecer ejemplos</button></div></div>`:"");
 else html=`<div class="setting-group"><div class="setting-block center"><img class="small-brand" src="./assets/icon-192.png" alt=""><h2>luma.</h2>${mascot("about-mascot")}${signature()}<p>Versión 0.5.5 · ${nativeAndroid?"Android":"Web"}</p><p class="muted">Calendario móvil. Consulta, crea, edita y elimina eventos de tus calendarios autorizados de Google. Manrope y Lucide se incluyen con sus licencias.</p>${!inGoogle()?'<button class="outline-btn" data-action="download-data">Exportar datos locales (JSON)</button>':""}</div></div>`;
 return settingHeader(title)+html
}
function render({reset=false,preserveTimeline=true,keepHour=false,animate=false,sync=false}={}){
 applyTheme();let pos=window.scrollY,previousTimeline=document.querySelector("#timeline-scroll"),oldTimeline=previousTimeline?.scrollTop||0;
 const opened=sync&&state.modal==="details"?getOcc(state.detailId):null;occCache=new Map();if(opened)getOccs(opened.startDate,opened.endDate,false);
 if(state.showNews){root.innerHTML=whatsNew();renderOverlays();return}
 if(data.onboarded&&!state.tutorial&&demoData.tutorialStatus==="pending")state.tutorial={step:0,first:true,day:12,view:"Mes",month:0,cal:"Escuela",tag:false,icon:"book-open",created:false,details:false,searchCal:false,searchTag:false,searchDate:false,glass:10,dark:false};
 if(state.tutorial){if(!sync||!root.querySelector?.(".tour-screen"))root.innerHTML=tutorialScreen();renderOverlays();if(reset)window.scrollTo(0,0);return}
 if(!data.onboarded){root.innerHTML=welcome();renderOverlays();return}
 let content=state.tab==="calendar"?renderCalendar():state.tab==="agenda"?renderAgenda():state.tab==="search"?renderSearch():renderSettings();
 const visualEditor=state.tab==="settings"&&["appearance","accessibility"].includes(state.settings);
 const nextHTML=`<main class="screen ${state.tab}-screen${state.tab==="calendar"&&state.view!=="month"?" "+state.view+"-screen":""}${visualEditor?" visual-edit-screen":""}${animate&&motionEnabled()?" screen-arrive":""}">${modeStatus()}${content}</main>${visualEditor?"":dock()}`;
 if(sync&&document.createElement&&root.children?.length===2){
  const template=document.createElement("template");template.innerHTML=nextHTML;
  [...template.content.children].forEach((next,i)=>patchFormNode(root.children[i],next));
 }else root.innerHTML=nextHTML;
 const tl=document.querySelector("#timeline-scroll"),key=state.view+"|"+(state.view==="week"?weekStart(state.day,+data.prefs.firstDay):state.day);
 if(tl){
  const retain=previousTimeline&&(keepHour||(preserveTimeline&&state.lastTimelineKey===key));
  const target=retain?oldTimeline:Math.max(0,timelineInitialMinute()*Number(tl.dataset.scale)/60-12);
  tl.scrollTop=target;
  // Native WebView can defer the first timeline layout until after DOM insertion.
  if(target>0&&tl.scrollTop===0&&typeof requestAnimationFrame==="function")requestAnimationFrame(()=>{if(tl.isConnected&&tl.scrollTop===0)tl.scrollTop=target;queueTimelineLabels(tl)});
  state.lastTimelineKey=key;queueTimelineLabels(tl);
 }
 if(reset)window.scrollTo(0,0);else if(pos)window.scrollTo(0,pos);
 if(!sync||(!state.modal&&!state.sub)||state.modal==="google"||(state.modal==="details"&&!state.sub)){const sheet=overlays.querySelector?.(".details-sheet"),scroll=sheet?.scrollTop||0;renderOverlays();const updated=overlays.querySelector?.(".details-sheet");if(updated)updated.scrollTop=scroll;}maybeRefreshGoogle()
}
function newDraft(ds=state.day,time=null){
 const start=time||"09:00",m=minutes(start),endM=Math.min(m+60,1440);
 return {id:uid(),title:"",calendarId:writableCalendars().find(c=>c.visible)?.id||writableCalendars()[0]?.id||"school",icon:"",startDate:ds,endDate:endM===1440?addDays(ds,1):ds,startTime:start,endTime:endM===1440?"00:00":asTime(endM),allDay:false,priority:"normal",location:"",description:"",repeat:"none",reminders:data.prefs.defaultReminder==="none"?[]:[Number(data.prefs.defaultReminder)],tags:[],exceptions:[],until:"",interval:1,link:""}
}
function startForm(e=null,ds=state.day,time=null){
 if(inGoogle()&&e&&googleEditBlock(e)){notify(googleEditBlock(e));return}
 if(inGoogle()&&!e&&!canCreateGoogle()){state.modal="google";loadIdentity();renderOverlays();return}
  state.googleCreateId=inGoogle()&&!e?newGoogleEventId():null;state.googleAttempt=null;state.googleSaving=false;
 state.seriesAnchor=e?.googleSeriesRoot?state.day:null;state.source=e;state.draft=e?clone(e):newDraft(ds,time);state.originalDraft=JSON.stringify(state.draft);state.timeAdjustment="";state.formMore=false;state.error="";state.modal="form";state.sub=null;state.pending=null;renderOverlays();
}
function modalHeader(name,close="close"){return `<div class="sheet-header"><h2>${esc(name)}</h2>${btn(close,icon("x"),"","icon-button","Cerrar")}</div>`}
function overlapLabel(pair){
 const point=(n)=>({day:addDays(pair.from,Math.floor(n/1440)),time:asTime(n%1440)});
 const a=point(pair.start),b=point(pair.end);
 return a.day===b.day?`${weekday(a.day)}, ${fmt(a.day)} · ${a.time} – ${b.time}`:`${fmt(a.day)} · ${a.time} a ${fmt(b.day)} · ${b.time}`;
}
function conflictsContent(){
 const ctx=state.conflictContext;
 if(!ctx)return modalHeader("Coincidencias");
 const pairs=timedConflictPairs(getOccs(ctx.from,ctx.to,ctx.scope!=="all"),ctx.from,ctx.to).filter(p=>!ctx.occ||[p.first.occurrenceId,p.second.occurrenceId].includes(ctx.occ));
 return modalHeader("Coincidencias de horario")+`<div class="sheet-body conflict-list">${pairs.length?`<p class="muted">${pairs.length} ${pairs.length===1?"coincidencia":"coincidencias"} de horario. Selecciona un evento para ver sus detalles.</p>${pairs.map(pair=>`<section class="conflict-pair"><div class="conflict-period">${icon("clock-alert")}<span><strong>${possibleDuplicate(pair.first,pair.second)?"Posible duplicado · mismo horario":"Horario compartido"}</strong><small>${esc(overlapLabel(pair))}</small></span></div>${[pair.first,pair.second].map(e=>`<button type="button" class="event-card compact conflict-event" data-action="conflict-details" data-occ="${esc(e.occurrenceId)}" style="${colorStyle(e)}"><span class="event-copy"><span class="event-meta">${esc(getCal(e.calendarId).name)} · ${esc(timing(e))}</span><strong>${esc(e.title)}</strong></span><span class="event-icon">${icon(eIcon(e))}</span>${icon("chevron-right","conflict-event-arrow")}</button>`).join("")}</section>`).join("")}`:"<p>No hay eventos que coincidan en este periodo.</p>"}</div>`;
}
function detailContent(e){
 if(!e)return empty("calendar-days","El evento ya no está disponible.");
 const info=(ic,label,value)=>value?`<div class="detail-row">${icon(ic)}<div>${label?`<small>${label}</small>`:""}<span>${esc(value)}</span></div></div>`:"";
 const linkRow=(label,url)=>{try{const u=new URL(url);if(!["https:","http:"].includes(u.protocol))return "";return `<div class="detail-row">${icon("link")}<div><small>${esc(label)}</small><a class="detail-link" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${label==="Google Calendar"?"Abrir en Google Calendar":"Abrir enlace"} ${icon("chevron-right")}</a></div></div>`}catch{return ""}};
 const repeats={daily:"Cada día",weekly:"Cada semana",monthly:"Cada mes",yearly:"Cada año"};
 const neighbors=getOccs(e.startDate,e.endDate,false).filter(other=>other.occurrenceId!==e.occurrenceId);
 const duplicates=neighbors.filter(other=>possibleDuplicate(e,other));
 const conflicts=e.allDay?[]:neighbors.filter(other=>overlapWith(e,other));
 return `${state.conflictContext?btn("back-conflicts",icon("arrow-left")+" Coincidencias","","quiet-btn small","Volver a coincidencias"):""}<div class="detail-title"><div><span class="eyebrow">${esc(getCal(e.calendarId).name)}</span><h2>${esc(e.title)}</h2></div><span class="detail-icon" style="${colorStyle(e)}">${icon(eIcon(e))}</span></div>${duplicates.length?`<div class="duplicate-notice">${icon("info")}<span><strong>Posible evento duplicado</strong><small>También aparece en ${esc([...new Set(duplicates.map(x=>getCal(x.calendarId).name))].join(", "))}. Se conservan ambos registros.</small></span></div>`:""}${conflicts.length?`<button type="button" class="conflict-notice conflict-button" data-action="open-conflicts" data-from="${esc(e.startDate)}" data-to="${esc(e.endDate)}" data-scope="all" data-occ="${esc(e.occurrenceId)}" aria-haspopup="dialog">${icon("clock-alert")}<span><strong>Coincidencia de horario</strong><small>Coincide con ${esc(conflicts.map(other=>other.title+" ("+timing(other)+")").join("; "))}.</small></span>${icon("chevron-right","conflict-chevron")}</button>`:""}<div class="detail-rows">${info("calendar-days","Fecha",rangeText(e)+" "+date(e.startDate).getFullYear())}${info("clock","Horario",timing(e)+" · "+duration(e))}${info("map-pin","Ubicación",e.location)}${info("align-left","Descripción",e.description)}${info("bell","Recordatorios",e.reminders?.length?e.reminders.map(n=>n===1440?"1 día antes":n+" min antes").join(", "):"")}${info("repeat","Recurrencia",e.googleRecurringId?"Evento recurrente de Google":repeats[e.repeat])}${e.allDay?info("flag","Prioridad visual",{high:"Alta",normal:"Normal",low:"Baja"}[e.priority]||"Normal"):""}${e.link&&e.link!==e.googleLink?linkRow("Enlace",e.link):""}${e.googleLink?linkRow("Google Calendar",e.googleLink):""}${e.tags?.length?`<div class="detail-row">${icon("tags")}<div><small>Etiquetas</small><div class="chips">${e.tags.map(t=>`<span class="chip selected">${esc(t)}</span>`).join("")}</div></div></div>`:""}</div>${inGoogle()?googleEditBlock(e)?`<p class="muted google-readonly-note">${esc(googleEditBlock(e))}</p>`:`${e.googleRecurringId?'<p class="muted google-readonly-note">Al editar o eliminar podrás elegir esta fecha o toda la serie.</p>':""}${state.error?`<div class="inline-error" role="alert">${esc(state.error)}</div>`:""}<div class="detail-actions">${btn("delete-event",icon("trash2")+(state.googleSaving?" Eliminando…":" Eliminar"),state.googleSaving?"disabled":"","danger-btn")}${btn("edit-event",icon("pencil")+" Editar evento",state.googleSaving?"disabled":"","primary")}</div>`:`<div class="detail-actions">${btn("delete-event",icon("trash2")+" Eliminar","","danger-btn")}${btn("edit-event",icon("pencil")+" Editar evento","","primary")}</div>`}`
}
function format12Hour(value){const m=minutes(value),h=Math.floor(m/60);return (h%12||12)+":"+String(m%60).padStart(2,"0")+" "+(h>=12?"PM":"AM")}
function temporalButton(kind,key,label,value,type){
 const display=value?(type==="date"?fmt(value,{day:"2-digit",month:"short",year:"numeric"}):type==="time"?format12Hour(value):value):"Sin fecha";
 return `<button type="button" class="temporal-trigger" data-action="temporal-picker" data-kind="${esc(kind)}" data-key="${esc(key)}" data-title="${esc(label)}" data-value="${esc(value||"")}" data-type="${type}" aria-haspopup="dialog" aria-label="${esc(label+": "+display)}"><span>${esc(display)}</span>${icon(type==="date"?"calendar-days":"clock")}</button>`;
}
function timeWheel(part,values,current,label){return `<label class="time-wheel-label"><span>${label}</span><div class="time-wheel" data-wheel="${part}" role="listbox" aria-label="${label}" tabindex="0">${values.map(v=>`<button type="button" role="option" aria-selected="${v===current}" class="wheel-option ${v===current?"selected":""}" data-action="wheel-value" data-part="${part}" data-value="${v}">${String(v).padStart(2,"0")}</button>`).join("")}</div></label>`}
function wheelUpdate(part,value,scroll=false){
 const s=state.sub;if(s?.valueType!=="time")return;
 s[part]=Number(value);const wheel=overlays.querySelector?.(`[data-wheel="${part}"]`);if(!wheel)return;
 [...wheel.children].forEach((el,i)=>{const active=Number(el.dataset.value)===s[part];el.classList.toggle("selected",active);el.setAttribute("aria-selected",String(active));if(active&&scroll)wheel.scrollTop=i*44;});
}
function initWheels(){const s=state.sub;if(s?.valueType==="time"){wheelUpdate("hour",s.hour,true);wheelUpdate("minute",s.minute,true);}}
function temporalContent(s){
 if(s.valueType==="time"){
  return modalHeader(s.title,"close-sub")+`<div class="sheet-body"><div class="time-wheels">${timeWheel("hour",Array.from({length:12},(_,i)=>i+1),Number(s.hour),"Hora")}<strong>:</strong>${timeWheel("minute",Array.from({length:60},(_,i)=>i),Number(s.minute),"Minutos")}</div><div class="segments time-period" role="group" aria-label="Periodo">${["AM","PM"].map(v=>`<button data-action="time-period" data-value="${v}" aria-pressed="${s.period===v}" class="${s.period===v?"active":""}">${v}</button>`).join("")}</div><button class="primary full" data-action="apply-time">Aplicar hora</button></div>`;
 }
 const month=s.month,weekdays=Array.from({length:7},(_,i)=>["D","L","M","X","J","V","S"][(i+Number(data.prefs.firstDay))%7]);
 return modalHeader(s.title,"close-sub")+`<div class="sheet-body"><div class="temporal-header">${btn("temporal-month",icon("chevron-left"),'data-value="-1"',"nav-arrow","Mes anterior")}<span>${esc(cap(fmt(month,{month:"long",year:"numeric"})))}</span>${btn("temporal-month",icon("chevron-right"),'data-value="1"',"nav-arrow","Mes siguiente")}</div><div class="temporal-date-grid">${weekdays.map(d=>`<small>${d}</small>`).join("")}${monthWeeks(month,+data.prefs.firstDay).flat().map(ds=>btn("temporal-day",String(date(ds).getDate()),`data-day="${ds}" aria-pressed="${ds===s.selected}"`,"picker-day "+(ds===s.selected?"selected ":"")+(ds.slice(0,7)!==month.slice(0,7)?"outside":""),fmt(ds,{weekday:"long",day:"numeric",month:"long",year:"numeric"}))).join("")}</div><div class="temporal-shortcuts">${btn("temporal-day","Hoy",`data-day="${today()}"`,"quiet-btn small")}${btn("temporal-year","Cambiar año","","quiet-btn small")}${s.key==="until"?btn("temporal-clear","Sin fecha","","quiet-btn small"):""}</div>${s.yearEditing?`<div class="temporal-year-entry"><label>Año<input data-temporal-part="year" type="number" min="1000" max="9999" inputmode="numeric" value="${esc(s.year)}"></label><button class="primary" data-action="apply-temporal-year">Ir al año</button></div>`:""}</div>`;
}
function finishTemporal(value){
 const s=state.sub;if(s?.type!=="temporal")return;state.sub=null;
 handleChange({dataset:{[s.kind]:s.key},value,type:s.valueType});
 if(state.modal==="form")preserveForm(()=>{});else render();
}
function locationSuggestions(q=""){const m=new Map(),query=norm(q).trim();for(const e of data.events){const place=String(e.location||"").trim().replace(/\s+/g," ");if(!place)continue;const k=norm(place);if(query&&!k.includes(query))continue;const old=m.get(k)||{place,count:0,date:""};old.count++;if(e.startDate>old.date)old.date=e.startDate;m.set(k,old);}return [...m.values()].sort((a,b)=>b.count-a.count||b.date.localeCompare(a.date)).slice(0,5).map(x=>btn("use-location",icon("map-pin")+'<span class="location-option-name">'+esc(x.place)+'</span>','data-place="'+esc(x.place)+'"',"location-option")).join("");}
function updateLocations(q){const n=document.querySelector("#location-suggestions");if(n){n.innerHTML=locationSuggestions(q);n.hidden=!n.innerHTML;}}
function field(name,label,type="text",placeholder=""){if(type==="date"||type==="time")return `<label class="form-field"><span>${esc(label)}</span>${temporalButton("field",name,label,state.draft[name],type)}</label>`;return `<label class="form-field"><span>${esc(label)}</span><input type="${type}" data-field="${name}" ${type==="text"?'spellcheck="true" autocorrect="on" autocapitalize="sentences"':type==="url"?'spellcheck="false" autocorrect="off" autocapitalize="off" inputmode="url"':""} value="${esc(state.draft[name]||"")}" placeholder="${esc(placeholder)}"></label>`}
function formContent(){
 const d=state.draft,c=getCal(d.calendarId);const invalidTime=!d.allDay&&(d.endDate<d.startDate||(d.endDate===d.startDate&&minutes(d.endTime)<=minutes(d.startTime)));let tags=[...new Set([...data.tags,...(d.tags||[])])];
 return `<header class="form-header">${btn("cancel-form",icon("x"),"","icon-button","Cancelar")}<div class="form-title"><h2>${state.source?.googleSeriesRoot?"Editar serie":state.source?"Editar evento":"Nuevo evento"}</h2>${!state.source?mascot("form-mascot","add"):""}</div><button class="save-button" data-action="save-event" ${state.googleSaving?"disabled":""}>${state.googleSaving?"Guardando…":state.googleAttempt?"Reintentar":"Guardar"}</button></header><div class="form-body"><div class="inline-error form-error" role="alert" ${state.error?"":"hidden"}>${esc(state.error)}</div>
 <div ${state.googleSaving||state.googleAttempt?"inert":""} class="form-fields">${googleEditMode()&&state.source.googleSeriesRoot?`<div class="editor-note">${icon("repeat")} Estás editando la serie completa. Las fechas y horas corresponden a su primera ocurrencia; se conserva la regla de repetición.</div>`:googleEditMode()&&state.source.googleRecurringId?`<div class="editor-note">${icon("repeat")} Solo se editará este evento de la serie.</div>`:""}<div class="form-group title-group"><div class="title-input"><textarea data-field="title" spellcheck="true" autocorrect="on" autocapitalize="sentences" rows="1" placeholder="Nombre del evento" aria-label="Nombre del evento">${esc(d.title)}</textarea><button class="icon-picker-button" data-action="pick-icon" style="--event:${safeColor(c.color)}" aria-label="Elegir icono">${icon(d.icon||c.icon)}</button></div><span class="tiny-label">Icono del evento</span></div>
 <div class="form-group"><label class="form-field">Calendario${choiceButton("field","calendarId","Calendario",(googleEditMode()?[getCal(d.calendarId)]:writableCalendars()).map(c=>[c.id,c.name,c.color]),d.calendarId,googleEditMode())}</label><label class="pref-field"><strong>Todo el día</strong><input class="toggle" type="checkbox" data-field="allDay" ${d.allDay?"checked":""}></label><div class="two-cols">${field("startDate","Inicio","date")}${field("endDate","Fin","date")}${!d.allDay?field("startTime","Hora de inicio","time")+field("endTime","Hora de fin","time"):""}</div>${invalidTime?`<div class="time-inline-note" role="status">La hora de fin debe ser posterior al inicio.${d.endDate===d.startDate?'<button class="quiet-btn small" data-action="finish-next-day">Termina al día siguiente</button>':""}</div>`:state.timeAdjustment&&!d.allDay?`<div class="time-inline-note adjusted" role="status">${esc(state.timeAdjustment)}</div>`:""}${d.allDay?`<div class="priority-block"><strong>Prioridad visual</strong><div class="segments">${[["high","Alta"],["normal","Normal"],["low","Baja"]].map(([v,n])=>`<button class="${d.priority===v?"active":""}" data-action="priority" data-value="${v}">${n}</button>`).join("")}</div></div>`:""}</div>
 <div class="form-group">${field("location","Ubicación","text","Añadir ubicación")}<div id="location-suggestions" class="location-suggestions" hidden></div><label class="form-field">Descripción<textarea data-field="description" spellcheck="true" autocorrect="on" autocapitalize="sentences" placeholder="Añadir descripción" rows="3">${esc(d.description)}</textarea></label></div>
 <div class="form-group"><div class="section-heading compact-heading"><strong>${icon("tags")} Etiquetas</strong><small>${d.tags?.length||0} seleccionadas</small></div><div class="chips">${tags.map(t=>`<button class="chip ${d.tags?.includes(t)?"selected":""}" data-action="toggle-tag" data-tag="${esc(t)}">${d.tags?.includes(t)?icon("check"):""}${esc(t)}</button>`).join("")}<button class="chip add-chip" data-action="new-tag">${icon("plus")} Añadir etiqueta</button></div><div class="divider"></div><small>Etiquetas seleccionadas</small><div class="chips">${d.tags?.length?d.tags.map(t=>`<button class="chip selected remove-chip" data-action="toggle-tag" data-tag="${esc(t)}">${esc(t)}${icon("x")}</button>`).join(""):'<span class="muted">Ninguna etiqueta seleccionada.</span>'}</div></div>
 <button class="more-options" data-action="form-more">${icon("sliders-horizontal")} Más opciones ${icon(state.formMore?"chevron-up":"chevron-down")}</button>
 ${state.formMore?`<div class="form-group">${googleEditMode()?`<p class="muted">La recurrencia original se conserva.</p>`:`<label class="form-field">Repetir${choiceButton("field","repeat","Repetición",[["none","No repetir"],["daily","Cada día"],["weekly","Cada semana"],["monthly","Cada mes"],["yearly","Cada año"]],d.repeat)}</label>${d.repeat!=="none"?field("until","Repetir hasta (opcional)","date"):""}`}<div class="section-heading compact-heading"><strong>Recordatorios</strong>${btn("add-reminder",icon("plus"),"","icon-button","Añadir recordatorio")}</div>${(d.reminders||[]).map((n,i)=>`<div class="reminder-row">${choiceButton("reminder",String(i),"Recordatorio "+(i+1),[...new Set([5,10,15,30,60,120,1440,2880,n])].sort((a,b)=>a-b).map(v=>[String(v),v>=1440?v/1440+" día(s) antes":v+" min antes"]),String(n))}${btn("remove-reminder",icon("x"),'data-index="'+i+'"',"icon-button","Eliminar recordatorio")}</div>`).join("")}${googleEditMode()?`<small class="muted">Si cambias los recordatorios, Luma reemplazará los anteriores por los seleccionados.</small>`:""}${field("link","Enlace","url","https://...")}</div>`:""}</div></div>`
}
function filtersContent(){return modalHeader(state.tab==="search"?"Filtros generales":"Filtrar eventos")+`<div class="sheet-body">${state.tab==="search"?'<p class="filter-scope-note">Se aplican también a Calendario y Agenda. Combínalos con los filtros de búsqueda.</p>':""}<h3>Calendarios</h3>${data.calendars.map(c=>`<label class="filter-option"><span class="color-dot" style="background:${safeColor(c.color)}"></span><span>${esc(c.name)}</span><input type="checkbox" data-filter-cal="${esc(c.id)}" ${!state.filterCalendars||state.filterCalendars.includes(c.id)?"checked":""}></label>`).join("")}<h3>Etiquetas</h3><div class="chips">${allTags().map(t=>`<button class="chip ${state.filterTags.includes(t)?"selected":""}" data-action="filter-tag" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}</div><div class="detail-actions"><button class="quiet-btn" data-action="reset-filters">Restablecer</button><button class="primary" data-action="close">Listo</button></div></div>`;}
function subContent(){
 const s=state.sub;if(!s)return "";
 let body="";
 if(s.type==="temporal"){body=temporalContent(s);}
 else if(s.type==="color"){
  const palette=["#F7F5F1","#FFFFFF","#F4E6E3","#E9BCCB","#D4C2E3","#BDD5E5","#B9CBB6","#E8D5A5","#E9C7B5","#C9CDD8","#86738E","#726578"];
  body=modalHeader("Elegir color","close-sub")+`<div class="sheet-body"><div class="color-picker-preview" style="--event:${safeColor(s.value)}" id="color-preview">Vista previa</div><div class="color-palette">${palette.map(c=>btn("color-swatch","",'data-value="'+c+'" style="--swatch:'+c+'" aria-pressed="'+(c===s.value)+'"',"color-choice",c)).join("")}</div><label class="form-field">Color personalizado (HEX)<input data-custom-color value="${esc(s.value)}" maxlength="7" placeholder="#E9BCCB"></label><button class="primary full" data-action="apply-color">Aplicar color</button></div>`;
 }else if(s.type==="choice"){
  body=modalHeader(s.title,"close-sub")+`<div class="sheet-body choice-list" role="group" aria-label="${esc(s.title)}">${s.choices.map(([v,n,c],i)=>`<button type="button" class="choice-option ${String(v)===s.selected?"selected":""}" data-action="choose-value" data-index="${i}" aria-pressed="${String(v)===s.selected}">${c?`<span class="color-dot" style="background:${safeColor(c)}"></span>`:""}<span>${esc(n)}</span>${String(v)===s.selected?icon("check"):''}</button>`).join("")}</div>`;
 }else if(s.type==="icons"){
  body=modalHeader("Elegir icono","close-sub")+`<div class="sheet-body"><div class="icon-grid">${ICON_CATALOG.map(i=>`<button class="icon-choice ${(s.cal?getCal(s.cal).icon:state.draft?.icon)===i?"selected":""}" data-action="choose-icon" data-icon="${i}" aria-label="${i}">${icon(i)}</button>`).join("")}</div></div>`;
 }else if(s.type==="tag"){
  body=modalHeader(s.manage?"Etiqueta reutilizable":"Nueva etiqueta","close-sub")+`<div class="sheet-body"><label class="form-field">Nombre<input id="new-tag-input" spellcheck="true" autocorrect="on" autocapitalize="sentences" data-tag-input value="${esc(state.tagInput)}" maxlength="40" placeholder="Nombre de la etiqueta"></label>${s.manage?"":`<label class="radio-label"><input type="radio" name="tag-mode" value="once" ${state.tagMode==="once"?"checked":""}> <span><strong>Solo en este evento</strong><small>No se añadirá al catálogo.</small></span></label><label class="radio-label"><input type="radio" name="tag-mode" value="permanent" ${state.tagMode==="permanent"?"checked":""}> <span><strong>Guardar en mis etiquetas</strong><small>Disponible para otros eventos.</small></span></label>`}<button class="primary full" data-action="add-tag-confirm">Añadir etiqueta</button></div>`;
 }else if(s.type==="google-scope"){
  body=modalHeader(s.operation==="delete"?"Eliminar evento recurrente":"Editar evento recurrente","close-sub")+`<div class="sheet-body"><p>Elige qué parte de la serie quieres ${s.operation==="delete"?"eliminar":"editar"}.</p><button class="scope-option" data-action="google-scope" data-value="one"><span>Solo este evento</span>${icon("chevron-right")}</button><button class="scope-option" data-action="google-scope" data-value="all"><span>Toda la serie</span>${icon("chevron-right")}</button></div>`;
 }else if(s.type==="scope"){
  body=modalHeader(s.operation==="delete"?"Eliminar evento recurrente":"Editar evento recurrente","close-sub")+`<div class="sheet-body"><p>¿Qué ocurrencias quieres ${s.operation==="delete"?"eliminar":"modificar"}?</p>${[["one","Únicamente este evento"],["future","Este evento y los siguientes"],["all","Toda la serie de eventos"]].map(([v,n])=>`<button class="scope-option" data-action="scope" data-value="${v}">${n}${icon("chevron-right")}</button>`).join("")}</div>`;
 }else if(s.type==="conflict"){
  body=modalHeader("Coincidencia de horarios","close-sub")+`<div class="sheet-body"><p>Este evento coincide con:</p><ul>${s.events.map(e=>`<li>${esc(e.title)} · ${esc(timing(e))}</li>`).join("")}</ul><p>Puedes guardarlo de todas formas.</p><div class="detail-actions"><button class="outline-btn" data-action="close-sub">Revisar</button><button class="primary" data-action="save-despite">Guardar igualmente</button></div></div>`;
 }else if(s.type==="confirm"){
  body=modalHeader(s.title,"close-sub")+`<div class="sheet-body"><p>${esc(s.text)}</p><div class="detail-actions"><button class="outline-btn" data-action="close-sub">Cancelar</button><button class="${s.danger?"danger-solid":"primary"}" data-action="confirm-sub">${esc(s.button||"Confirmar")}</button></div></div>`;
 }
 return `<div class="sub-backdrop"><section class="sheet sub-sheet" role="dialog" aria-modal="true">${body}</section></div>`;
}
// Patch the existing form in place. Replacing its outer HTML restarts entry
// animations and destroys WebView text/IME state on every change.
function patchFormNode(current,next){
 if(!current||current.nodeType!==next.nodeType||current.nodeName!==next.nodeName){
  current?.replaceWith(next.cloneNode(true));return;
 }
 if(current.nodeType===3||current.nodeType===8){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return}
 if(current.nodeType!==1)return;
 const name=current.nodeName;
 const field=name==="INPUT"||name==="TEXTAREA"||name==="SELECT";
 const composing=current===document.activeElement&&current.dataset.composing==="true";
 for(const attr of [...current.attributes]){
  if((field&&["value","checked"].includes(attr.name))||(composing&&attr.name==="data-composing"))continue;
  if(!next.hasAttribute(attr.name))current.removeAttribute(attr.name);
 }
 for(const attr of next.attributes){
  if(field&&["value","checked"].includes(attr.name))continue;
  if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
 }
 if(name==="INPUT"||name==="TEXTAREA"){
  // Assign only if the actual value differs; never touch an active IME composition.
  if(!composing&&current.value!==next.value)current.value=next.value;
  if(name==="INPUT"&&current.type==="checkbox"&&current.checked!==next.checked)current.checked=next.checked;
  return;
 }
 const children=[...next.childNodes];
 for(let i=0;i<children.length;i++){
  if(!current.childNodes[i])current.append(children[i].cloneNode(true));
  else patchFormNode(current.childNodes[i],children[i]);
 }
 while(current.childNodes.length>children.length)current.lastChild.remove();
 if(name==="SELECT"&&current.value!==next.value)current.value=next.value;
}
function patchOpenForm(html,sub){
 const form=overlays.querySelector?.(".form-screen");
 if(!form||!document.createElement)return false;
 const template=document.createElement("template");template.innerHTML=html;
 patchFormNode(form,template.content.firstElementChild);
 // Independently update the sheet. Do not remount the dialog behind it.
 const oldSub=overlays.querySelector(".sub-backdrop");
 if(sub){
  template.innerHTML=sub;
  const next=template.content.firstElementChild;
  if(oldSub)patchFormNode(oldSub,next);
  else overlays.append(next.cloneNode(true));
 }else oldSub?.remove();
 return true;
}
function datePickerContent(){
 const current=date(state.day),year=state.pickerYear||current.getFullYear(),month=state.pickerMonth||current.getMonth()+1,exact=state.view!=="month";
 const minYear=Math.max(1000,Math.min(1900,year-25)),maxYear=Math.min(9999,Math.max(2100,year+25));
 const years=Array.from({length:maxYear-minYear+1},(_,i)=>{const y=minYear+i;return btn("picker-year",String(y),`data-value="${y}" aria-pressed="${y===year}"`,"picker-year "+(y===year?"selected":""),`Año ${y}`) }).join("");
 const months=Array.from({length:12},(_,i)=>{const n=i+1,name=cap(fmt(year+"-"+String(n).padStart(2,"0")+"-01",{month:"long"}));return btn("picker-month",esc(name),`data-value="${n}"`,"picker-date "+(n===month?"selected":""),`${name} de ${year}`)}).join("");
 const target=year+"-"+String(month).padStart(2,"0")+"-01";
 const days=exact?`<div class="picker-day-section"><span class="picker-label">${state.view==="week"?"Elige un día de la semana":"Día"}</span><div class="picker-day-grid" role="group" aria-label="Seleccionar día">${monthWeeks(target,+data.prefs.firstDay).flatMap((week,i)=>[
 ...(!i?week.map(ds=>`<span class="picker-weekday">${esc(fmt(ds,{weekday:"narrow"}))}</span>`):[]),
 ...week.map(ds=>ds.slice(0,7)!==target.slice(0,7)?'<span aria-hidden="true"></span>':btn("picker-day",String(date(ds).getDate()),`data-day="${ds}" aria-pressed="${ds===state.day}"`,"picker-day "+(ds===state.day?"selected":""),fmt(ds,{weekday:"long",day:"numeric",month:"long",year:"numeric"})))
 ]).join("")}</div></div>`:"";
 return `${modalHeader(exact?state.view==="week"?"Ir a una semana":"Ir a una fecha":"Ir a mes y año")}<div class="month-year-picker ${exact?"picker-exact":""}"><div class="picker-year-column"><span class="picker-label">Año</span><div class="picker-years" role="group" aria-label="Seleccionar año" tabindex="0">${years}</div></div><div class="picker-month-column"><span class="picker-label">Mes</span><div class="picker-months" role="group" aria-label="Seleccionar mes">${months}</div></div></div>${days}`;

}
function centerPickerYear(){
 const list=overlays.querySelector?.(".picker-years"),selected=list?.querySelector(".picker-year.selected");
 if(selected)list.scrollTop=selected.offsetTop-(list.clientHeight-selected.offsetHeight)/2;
}
function updatePickerYear(){
 const sheet=overlays.querySelector?.(".date-sheet");
 if(sheet&&document.createElement){
  const template=document.createElement("template");
  template.innerHTML='<section>'+datePickerContent()+'</section>';
  const next=template.content.firstElementChild;
  // Keep the existing sheet, focus and scroll container mounted when switching year.
  for(let i=0;i<next.childNodes.length;i++)patchFormNode(sheet.childNodes[i],next.childNodes[i]);
  centerPickerYear();
 }else renderOverlays();
}
function renderOverlays(){
 let html="";if(state.modal==="form")html=`<section class="form-screen" role="dialog" aria-modal="true">${formContent()}</section>`;
 else if(state.modal==="details"){const ev=getOcc(state.detailId);html=`<div class="overlay-backdrop"><section class="sheet details-sheet" role="dialog" aria-modal="true"><div class="grabber"></div>${btn("close",icon("x"),"","sheet-close icon-button","Cerrar")}${detailContent(ev)}</section></div>`}
 else if(state.modal==="conflicts")html=`<div class="overlay-backdrop"><section class="sheet conflicts-sheet" role="dialog" aria-modal="true" aria-label="Coincidencias de horario">${conflictsContent()}</section></div>`;
 else if(state.modal==="filters")html=`<div class="overlay-backdrop"><section class="sheet" role="dialog" aria-modal="true">${filtersContent()}</section></div>`;
 else if(state.modal==="date")html=`<div class="overlay-backdrop"><section class="sheet date-sheet" role="dialog" aria-modal="true" aria-label="${state.view==="month"?"Ir a mes y año":state.view==="week"?"Ir a una semana":"Ir a una fecha"}">${datePickerContent()}</section></div>`;
 else if(state.modal==="google")html=`<div class="overlay-backdrop"><section class="sheet" role="dialog" aria-modal="true">${modalHeader("Conectar Google Calendar")}${googlePanel()}</section></div>`;
 const sub=subContent();
 if(!(state.modal==="form"&&patchOpenForm(html,sub)))overlays.innerHTML=html+sub;
 if(state.modal==="date")centerPickerYear();
 initWheels();
 root.inert=!!(state.modal||state.sub);
 const form=overlays.querySelector?.(".form-screen");if(form)form.inert=!!state.sub;
 const under=overlays.querySelector?.(".overlay-backdrop");if(under)under.inert=!!state.sub;
 document.body.classList.toggle("modal-open",!!(state.modal||state.sub));
 if(window.visualViewport)queueKeyboardLayout();
}
function preserveForm(fn){const f=document.querySelector(".form-body");let pos=f?.scrollTop||0;fn();renderOverlays();const newF=document.querySelector(".form-body");if(newF&&newF.scrollTop!==pos)newF.scrollTop=pos;}
function showFormError(){
 renderOverlays();
 document.querySelector(".form-error:not([hidden])")?.scrollIntoView?.({block:"nearest"});
}
function captureDraftText(){
 if(!state.draft||state.googleSaving||state.googleAttempt)return;
 for(const field of ["title","location","description","link"]){
  const el=document.querySelector('.form-screen [data-field="'+field+'"]');
  if(el)state.draft[field]=el.value;
 }
}
function closeModal(){state.modal=null;state.conflictContext=null;state.sub=null;state.error="";renderOverlays();maybeRefreshGoogle()}
function cleanDraft(d){const e=clone(d);delete e.sourceId;delete e.occurrenceId;delete e.occurrenceKey;delete e.minuteStart;delete e.minuteEnd;delete e.lane;delete e.laneCount;delete e.overlap;e.title=e.title.replace(/\s*\n\s*/g," ").trim();e.tags=[...new Set(e.tags||[])];e.reminders=[...new Set(e.reminders||[])];if(e.repeat==="none")e.until="";return e}
function askGoogleEdit(e){
 if(!e)return notify("El evento ya no está disponible.");
 if(inGoogle()&&e?.googleRecurringId){
  if(googleEditBlock(e))return notify(googleEditBlock(e));
  state.sub={type:"google-scope",operation:"edit",event:e};renderOverlays();
 }else startForm(e);
}
async function chooseGoogleScope(scope){
 const {event,operation}=state.sub;
 state.sub=null;
 if(scope==="one"){
  if(operation==="edit")startForm(event);else confirmGoogleDelete(event);
  return;
 }
 state.googleSaving=true;state.error="";renderOverlays();
 let parent;
 try{
  if(!isAuthorized()&&nativeAndroid)await restoreNativeSession({redraw:false});
  if(!isAuthorized())throw new Error("No se pudo recuperar la sesión de Google.");
  parent=await fetchGoogleSeries(googleSession.token,event);
  if(googleEditBlock(parent))throw new Error(googleEditBlock(parent));
 }catch(err){
  state.error=err.message||"No se pudo consultar la serie original.";
 }finally{state.googleSaving=false}
 if(!parent||state.error){renderOverlays();return}
 if(operation==="edit")startForm(parent);else confirmGoogleDelete(parent);
}
function saveDraft(allowConflict=false){
 if(state.googleSaving)return;
 captureDraftText();
 if(inGoogle()&&state.googleAttempt){void saveGoogleDraft();return}
 if(inGoogle()&&!googleSession.canWrite){state.error="Vuelve a conectar Google con permiso de edición.";showFormError();return}
 const d=state.draft;state.error=validateEvent(d);if(state.error){showFormError();return}
 if(!d.allDay&&!allowConflict&&!state.source?.googleSeriesRoot){
  const all=getOccs(d.startDate,d.endDate,false).filter(e=>!(state.source&&e.sourceId===state.source.sourceId&&e.occurrenceKey===state.source.occurrenceKey));
  const conflicts=all.filter(e=>overlapWith(d,e));if(conflicts.length){state.sub={type:"conflict",events:conflicts};renderOverlays();return}
 }
 state.sub=null;
 if(state.source?.repeat&&state.source.repeat!=="none"){state.sub={type:"scope",operation:"edit"};renderOverlays();return}
 if(inGoogle()){
  if(state.source&&(state.source.googleGuests||state.source.googleRecurringId||state.source.googleSeriesRoot)){
   const e=state.source;
   state.sub={type:"confirm",title:e.googleSeriesRoot?"Guardar cambios en toda la serie":e.googleRecurringId?"Editar este evento de la serie":"Guardar cambios",text:(e.googleSeriesRoot?"Se actualizará la serie original completa, incluidas las fechas pasadas. Los cambios de horario pueden afectar excepciones. ":e.googleRecurringId?"Solo se modificará esta ocurrencia. ":"")+(e.googleGuests?"Google notificará a los invitados sobre los cambios.":""),button:"Guardar",callback:()=>void saveGoogleDraft()};renderOverlays();return
  }
  void saveGoogleDraft();return
 }
 applySave("all")
}
async function saveGoogleDraft(){
 if(state.googleSaving||!inGoogle())return;
 if(!isAuthorized()&&nativeAndroid){
  state.googleSaving=true;renderOverlays();
  await restoreNativeSession({redraw:false});
  state.googleSaving=false;
 }
 if(!isAuthorized()||!googleSession.canWrite){state.error="No se pudo recuperar tu sesión de Google. Conserva el formulario y vuelve a intentar cuando tengas conexión.";showFormError();return}
 const d=state.draft,cal=data.calendars.find(c=>c.id===d.calendarId);
 if(!canWriteCalendar(cal)){state.error="Selecciona un calendario con permiso de escritura.";showFormError();return}
 if(state.source&&googleEditBlock(state.source)){state.error=googleEditBlock(state.source);showFormError();return}
 let attempt=state.googleAttempt;
 try{
  if(!attempt&&state.source){
   const body=serializeGooglePatch(state.source,d);
   if(!Object.keys(body).length){closeModal();notify("No hay cambios que guardar.");return}
   attempt={calId:state.source.calendarId,eventId:state.source.googleId,etag:state.source.googleEtag,body};
  }else if(!attempt)attempt={calId:cal.id,body:serializeGoogleEvent(cleanDraft(d),state.googleCreateId)};
 }
 catch(e){state.error=e.message;showFormError();return}
 googleSession.revision++;state.googleSaving=true;state.error="";state.sub=null;renderOverlays();
 let result;
 try{result=attempt.eventId?await patchGoogleEvent(googleSession.token,attempt.calId,attempt.eventId,attempt.etag,attempt.body):await insertGoogleEvent(googleSession.token,attempt.calId,attempt.body);}
 catch(e){
  state.googleSaving=false;
  if(e.uncertain||state.googleAttempt)state.googleAttempt=attempt;
  state.error=e.message||"No se pudo guardar el evento.";
  if(e.status===401){googleSession.rejectedToken=googleSession.token;googleSession.token=null;state.error+=" Toca Guardar otra vez para intentar recuperar la sesión; no se repetirá automáticamente."}
  showFormError();return;
 }
 state.googleSaving=false;state.googleAttempt=null;
 const event=mapEvent(result,attempt.calId);
 if(event&&!state.source?.googleSeriesRoot)googleData.events=[...googleData.events.filter(e=>e.id!==event.id),event];
 const returnDay=state.seriesAnchor||d.startDate;if(state.monthDay!==returnDay)state.monthDay=null;state.day=returnDay;state.seriesAnchor=null;state.tab="calendar";state.selected=null;state.modal=null;state.sub=null;state.draft=null;state.source=null;
 state.filterCalendars=null;state.filterTags=[];
 const target=data.calendars.find(c=>c.id===attempt.calId);if(target&&!target.visible)setCalendarPreference(target.id,"visible",true);
 const success=attempt.eventId?"Evento actualizado en Google Calendar.":"Evento guardado en Google Calendar.";
 persistGoogleCache();render();notify(success,{celebrate:true});
 await refreshGoogle(false);
 if(googleSession.error)notify("Guardado en Google. No se pudo actualizar la vista.");
}
function applySave(scope){
 let d=cleanDraft(state.draft),src=state.source;
 if(!src){data.events.push(d)}
 else{
  const idx=data.events.findIndex(e=>e.id===src.sourceId),base=data.events[idx];if(!base){notify("No se encontró el evento.");closeModal();return}
  if(base.repeat==="none"){data.events[idx]={...d,id:base.id}}
  else if(scope==="one"){base.exceptions=[...new Set([...(base.exceptions||[]),src.occurrenceKey])];data.events.push({...d,id:uid(),repeat:"none",exceptions:[],until:""})}
  else if(scope==="future"){
   if(src.occurrenceKey===base.startDate){data.events[idx]={...d,id:base.id,exceptions:base.exceptions||[]}}
   else{base.until=addDays(src.occurrenceKey,-1);data.events.push({...d,id:uid(),exceptions:(base.exceptions||[]).filter(x=>x>=src.occurrenceKey)})}
  }else{
   const delta=diffDays(src.occurrenceKey,d.startDate),length=diffDays(d.startDate,d.endDate),newStart=addDays(base.startDate,delta);
   data.events[idx]={...d,id:base.id,startDate:newStart,endDate:addDays(newStart,length),exceptions:(base.exceptions||[]).map(x=>addDays(x,delta))};
  }
 }
 persist();state.modal=null;state.sub=null;state.draft=null;state.source=null;state.selected=null;notify("Evento guardado en la demostración.",{celebrate:true});render()
}
function askDelete(){
 const e=getOcc(state.detailId);if(!e)return closeModal();
 if(inGoogle()){
  if(googleEditBlock(e))return notify(googleEditBlock(e));
  if(e.googleRecurringId){state.sub={type:"google-scope",operation:"delete",event:e};renderOverlays();return}
  confirmGoogleDelete(e);return
 }
 if(e.repeat!=="none"){state.sub={type:"scope",operation:"delete",event:e};renderOverlays()}
 else{state.sub={type:"confirm",title:"Eliminar evento",text:"¿Quieres eliminar «"+e.title+"»? Este cambio afecta a la demostración local.",button:"Eliminar",danger:true,callback:()=>deleteOccurrence(e,"all")};renderOverlays()}
}
function confirmGoogleDelete(e){
 const text="¿Eliminar «"+e.title+"» de "+getCal(e.calendarId).name+"?"+(e.googleSeriesRoot?" Se eliminarán todas las ocurrencias de la serie, incluidas las pasadas.":e.googleRecurringId?" Solo se eliminará esta ocurrencia. Las otras fechas se conservarán.":"")+" Se eliminará también de Google Calendar."+(e.googleGuests?" Google notificará a los invitados.":"");
 state.sub={type:"confirm",title:e.googleSeriesRoot?"Eliminar toda la serie":e.googleRecurringId?"Eliminar este evento de la serie":"Eliminar evento",text,button:"Eliminar",danger:true,callback:()=>void deleteGoogleOccurrence(e)};renderOverlays();
}
async function deleteGoogleOccurrence(e){
 if(!inGoogle()||state.googleSaving||googleEditBlock(e))return;
 googleSession.revision++;state.googleSaving=true;state.error="";state.sub=null;renderOverlays();
 try{
  if(!isAuthorized()&&nativeAndroid)await restoreNativeSession({redraw:false});
  if(!isAuthorized()||googleEditBlock(e))throw new Error("No se pudo recuperar el permiso de edición de Google. Vuelve a intentar o conecta tu cuenta.");
  await deleteGoogleEvent(googleSession.token,e.calendarId,e.googleId,e.googleEtag);
 }catch(err){
  if(err.status===401){googleSession.rejectedToken=googleSession.token;googleSession.token=null;}
  state.googleSaving=false;state.error=(err.message||"No se pudo eliminar el evento.")+(err.status===401?" Vuelve a intentar para recuperar la sesión.":"");renderOverlays();return
 }
 state.googleSaving=false;state.error="";googleData.events=googleData.events.filter(x=>e.googleSeriesRoot?!(x.calendarId===e.calendarId&&(x.googleRecurringId===e.googleId||x.googleId===e.googleId)):x.id!==e.sourceId);persistGoogleCache();
 state.modal=null;state.sub=null;state.detailId=null;state.selected=null;state.conflictContext=null;render();notify("Evento eliminado de Google Calendar.");
 await refreshGoogle(false);
 if(googleSession.error)notify("Eliminado en Google. No se pudo actualizar la vista.");
}
function deleteOccurrence(e,scope){
 const base=data.events.find(x=>x.id===e.sourceId);if(!base)return closeModal();
 if(scope==="one"&&base.repeat!=="none"){base.exceptions=[...new Set([...(base.exceptions||[]),e.occurrenceKey])]}
 else if(scope==="future"&&base.repeat!=="none"&&e.occurrenceKey!==base.startDate){base.until=addDays(e.occurrenceKey,-1)}
 else data.events=data.events.filter(x=>x.id!==base.id);
 persist();state.detailId=null;state.modal=null;state.sub=null;state.selected=null;render();notify("Evento eliminado.")
}
function toggleArray(arr,v){return arr.includes(v)?arr.filter(x=>x!==v):[...arr,v]}
function saveRecent(){
 if(inGoogle())return;
 const q=state.search.trim();if(!q||!data.prefs.history)return;
 data.recent=[q,...data.recent.filter(x=>norm(x)!==norm(q))].slice(0,8);persist()
}
function addTag(){
 const raw=state.tagInput.trim();if(!raw){notify("Escribe el nombre de la etiqueta.");return}
 const sub=state.sub,found=allTags().find(t=>norm(t)===norm(raw)),name=found||raw;
 if(sub.manage){
  if(sub.old&&sub.old!==name){data.tags=data.tags.map(t=>t===sub.old?name:t);data.events.forEach(e=>{e.tags=[...new Set((e.tags||[]).map(t=>t===sub.old?name:t))]});}
  else if(!data.tags.includes(name))data.tags.push(name);
  data.tags=[...new Set(data.tags)];persist();state.sub=null;render();return
 }
 if(state.tagMode==="permanent"&&!data.tags.includes(name)){data.tags.push(name);persist()}
 if(!state.draft.tags.includes(name))state.draft.tags.push(name);
 preserveForm(()=>{state.sub=null;state.tagInput=""})
}
function showMonth(ds){state.day=ds.slice(0,7)===today().slice(0,7)?today():monthStart(ds);state.monthDay=null;state.selected=null;}
function movePeriod(n){if(state.view==="month")showMonth(addMonths(state.day,n));else if(state.view==="week")state.day=addDays(state.day,n*7);else state.day=addDays(state.day,n);state.selected=null;render({reset:state.view==="week",preserveTimeline:false,keepHour:state.view==="week"})}
function changeTab(tab){const animate=state.tab!==tab||state.settings!==null;if(state.tab==="search")saveRecent();discardVisualPrefs();state.tab=tab;state.settings=null;state.selected=null;if(tab==="search"&&!data.prefs.rememberSearchFilters){const q=state.search;resetSearch();state.search=q}render({reset:true,preserveTimeline:false,animate})}
document.addEventListener("click",ev=>{
 const b=ev.target.closest("[data-action]");if(!b){
  const column=ev.target.closest(".timeline-column");if(column&&!state.modal&&state.view==="day"){const h=Number(document.querySelector("#timeline-scroll").dataset.scale),rect=column.getBoundingClientRect(),minute=Math.max(0,Math.min(1410,Math.floor((ev.clientY-rect.top)/h*60/30)*30));startForm(null,column.dataset.day,asTime(minute));}
  if(ev.target.classList.contains("overlay-backdrop")&&!state.googleSaving)closeModal();
  if(ev.target.classList.contains("sub-backdrop")&&!state.googleSaving){state.sub=null;renderOverlays()}
  return
 }
 ev.preventDefault();
 const a=b.dataset.action,v=b.dataset.value;
 if(state.tutorial){tutorialAction(a,b);return}
 if(state.googleSaving)return;
 if(state.googleAttempt&&state.modal==="form"&&!["save-event","cancel-form","confirm-sub","close-sub"].includes(a))return;
 switch(a){
 case "welcome-begin":state.welcomeStep=1;render({reset:true});break;
 case "news-continue":state.showNews=false;demoData.lastSeenVersion=VERSION;persist();render({reset:true});break;
 case "start-demo":if(inGoogle()){disconnectGoogle();break}data.onboarded=true;demoData.lastSeenVersion=VERSION;persist();state.modal=null;if(demoData.tutorialStatus==="pending")beginTutorial(true);else render({reset:true,animate:true});break;
 case "connect-google":state.modal="google";loadIdentity();renderOverlays();break;
 case "save-google-client":saveGoogleClient();break;
 case "google-authorize":authorizeGoogle(true);break;
 case "google-authorize-read":authorizeGoogle(false);break;
 case "google-refresh":refreshGoogle();break;
 case "google-resume":void resumeGoogle();break;
 case "google-settings":state.tab="settings";state.settings="google";state.modal=null;state.sub=null;loadIdentity();render({reset:true,animate:true});break;
 case "google-disconnect":disconnectGoogle();break;
 case "tab":changeTab(b.dataset.tab);break;
 case "view":if(state.view!==b.dataset.view){state.view=b.dataset.view;state.monthDay=null;state.selected=null;render({reset:true,preserveTimeline:false,animate:true})}break;
 case "previous":movePeriod(-1);break;case "next":movePeriod(1);break;
 case "today":state.day=today();state.monthDay=state.view==="month"?today():null;state.agendaPeriod="upcoming";state.agendaDays=60;state.selected=null;render({reset:true,preserveTimeline:false});break;
 case "pick-year":case "pick-date":state.pickerYear=date(state.day).getFullYear();state.pickerMonth=date(state.day).getMonth()+1;state.modal="date";renderOverlays();break;
 case "picker-year":if(state.modal==="date"&&Number.isInteger(Number(v))&&Number(v)>=1000&&Number(v)<=9999){state.pickerYear=Number(v);updatePickerYear();}break;
 case "picker-month":if(state.modal==="date"&&Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=12){
  if(state.view!=="month"){state.pickerMonth=Number(v);updatePickerYear();break;}
  const current=date(state.day),year=state.pickerYear||current.getFullYear();
  showMonth(year+"-"+String(v).padStart(2,"0")+"-01");
  state.modal=null;state.selected=null;render({preserveTimeline:false,keepHour:true});
 }break;
 case "picker-day":if(state.modal==="date"&&state.view!=="month"&&/^\d{4}-\d{2}-\d{2}$/.test(b.dataset.day||"")){
  const ds=b.dataset.day;if(date(ds).getFullYear()!==state.pickerYear||date(ds).getMonth()+1!==state.pickerMonth||iso(date(ds))!==ds)break;
  state.day=ds;state.modal=null;state.selected=null;render({preserveTimeline:false,keepHour:state.view==="week"});
 }break;
 case "choose-day":state.day=b.dataset.day;state.monthDay=state.day;state.selected=null;render();break;
 case "week-day":state.day=b.dataset.day;state.selected=null;render();break;
 case "new":startForm(null,state.day);break;
 case "details":state.error="";if(state.tab==="search")saveRecent();state.conflictContext=null;state.detailId=b.dataset.occ;state.modal="details";if(state.tab==="calendar"&&state.view==="week"&&b.dataset.day&&b.dataset.day!==state.day){state.day=b.dataset.day;render();}else renderOverlays();break;
 case "open-conflicts":state.conflictContext={from:b.dataset.from,to:b.dataset.to,scope:b.dataset.scope||"visible",occ:b.dataset.occ||null};state.modal="conflicts";renderOverlays();break;
 case "conflict-details":state.error="";state.detailId=b.dataset.occ;state.modal="details";renderOverlays();break;
 case "back-conflicts":if(state.conflictContext){state.modal="conflicts";renderOverlays()}break;
 case "close":closeModal();break;
 case "close-sub":preserveForm(()=>{state.sub=null});break;
 case "edit-event":askGoogleEdit(getOcc(state.detailId));break;
 case "google-scope":void chooseGoogleScope(v);break;
 case "delete-event":askDelete();break;
 case "cancel-form":if(JSON.stringify(state.draft)===state.originalDraft){closeModal()}else{preserveForm(()=>{state.sub={type:"confirm",title:"Descartar cambios",text:state.googleAttempt?"Google podría haber guardado el evento. Comprueba tu calendario antes de volver a intentarlo.":"Los cambios no guardados se perderán.",button:"Descartar",danger:true,callback:()=>{state.modal=null;state.sub=null;state.draft=null;state.googleAttempt=null;renderOverlays()}}})}break;
 case "save-event":saveDraft();break;
 case "save-despite":saveDraft(true);break;
 case "scope":{const {operation,event}=state.sub;const scope=v;if(operation==="delete"){state.sub={type:"confirm",title:"Eliminar evento recurrente",text:scope==="all"?"Se eliminará toda la serie.":scope==="future"?"Se eliminarán este evento y los siguientes.":"Se eliminará esta ocurrencia.",button:"Eliminar",danger:true,callback:()=>deleteOccurrence(event,scope)};renderOverlays()}else applySave(scope);break;}
 case "confirm-sub":{const cb=state.sub?.callback;state.sub=null;cb?.();if(state.modal||state.sub)renderOverlays();break;}
 case "priority":preserveForm(()=>state.draft.priority=v);break;
 case "form-more":preserveForm(()=>state.formMore=!state.formMore);break;
 case "use-location":preserveForm(()=>{state.draft.location=b.dataset.place;});break;
 case "pick-icon":preserveForm(()=>state.sub={type:"icons"});break;
 case "pick-color":state.sub={type:"color",target:b.dataset.target,cal:b.dataset.cal,value:v};renderOverlays();break;
 case "color-swatch":state.sub.value=v;renderOverlays();break;
 case "apply-color":{const chosen=state.sub;if(!/^#[0-9a-f]{6}$/i.test(chosen.value)){notify("Introduce un color HEX válido.");break;}state.sub=null;if(chosen.target==="background"){data.prefs.background=chosen.value;applyTheme()}else setCalendarPreference(chosen.cal,"color",chosen.value);render();break;}
 case "calendar-icon":state.sub={type:"icons",cal:b.dataset.cal};renderOverlays();break;
 case "choose-icon":{const s=state.sub;if(s.cal){setCalendarPreference(s.cal,"icon",b.dataset.icon);state.sub=null;render()}else preserveForm(()=>{state.draft.icon=b.dataset.icon;state.sub=null});break;}
 case "toggle-tag":preserveForm(()=>state.draft.tags=toggleArray(state.draft.tags||[],b.dataset.tag));break;
 case "new-tag":preserveForm(()=>{state.tagInput="";state.tagMode="once";state.sub={type:"tag"}});setTimeout(()=>document.querySelector("#new-tag-input")?.focus(),50);break;
 case "add-tag-confirm":addTag();break;
 case "manage-tag-add":state.tagInput="";state.sub={type:"tag",manage:true};renderOverlays();break;
 case "manage-tag-edit":state.tagInput=b.dataset.tag;state.sub={type:"tag",manage:true,old:b.dataset.tag};renderOverlays();break;
 case "manage-tag-delete":{let n=b.dataset.tag;state.sub={type:"confirm",title:"Eliminar etiqueta del catálogo",text:"Los eventos que ya utilizan esta etiqueta la conservarán.",button:"Eliminar",danger:true,callback:()=>{data.tags=data.tags.filter(t=>t!==n);persist();render()}};renderOverlays();break;}
 case "add-reminder":if(inGoogle()&&state.draft.reminders.length>=5){notify("Google admite hasta cinco recordatorios.");break}preserveForm(()=>{const next=[30,10,60,15,120,5,1440,2880].find(n=>!state.draft.reminders.includes(n));if(next!==undefined)state.draft.reminders=[...state.draft.reminders,next]});break;
 case "remove-reminder":preserveForm(()=>state.draft.reminders.splice(Number(b.dataset.index),1));break;
 case "filters":state.modal="filters";renderOverlays();break;
 case "filter-tag":state.filterTags=toggleArray(state.filterTags,b.dataset.tag);render();break;
 case "reset-filters":state.filterCalendars=null;state.filterTags=[];render();break;
 case "more-agenda":state.agendaDays+=60;render();break;
 case "temporal-picker":{
  const {kind,key,title,value,type}=b.dataset,ds=/^\d{4}-\d{2}-\d{2}$/.test(value)?value:today(),parts=(value||"09:00").split(":");
  state.sub={type:"temporal",kind,key,title,valueType:type,selected:value,month:monthStart(ds),year:date(ds).getFullYear(),hour:(Number(parts[0])%12)||12,minute:Number(parts[1])||0,period:Number(parts[0])>=12?"PM":"AM"};
  document.activeElement?.blur?.();renderOverlays();break;
 }
 case "temporal-month":if(state.sub?.type==="temporal"){state.sub.month=monthStart(addMonths(state.sub.month,Number(v)));renderOverlays()}break;
 case "temporal-day":if(state.sub?.type==="temporal"&&/^\d{4}-\d{2}-\d{2}$/.test(b.dataset.day||""))finishTemporal(b.dataset.day);break;
 case "temporal-clear":if(state.sub?.key==="until")finishTemporal("");break;
 case "temporal-year":if(state.sub?.type==="temporal"){state.sub.yearEditing=!state.sub.yearEditing;state.sub.year=date(state.sub.month).getFullYear();renderOverlays()}break;
 case "apply-temporal-year":if(state.sub?.type==="temporal"&&/^\d{4}$/.test(String(state.sub.year))&&Number(state.sub.year)>=1000){state.sub.month=String(state.sub.year)+state.sub.month.slice(4);state.sub.yearEditing=false;renderOverlays()}break;
 case "wheel-value":wheelUpdate(b.dataset.part,v,true);break;
 case "time-period":if(state.sub?.valueType==="time"){state.sub.period=v;renderOverlays()}break;
 case "finish-next-day":if(state.draft)preserveForm(()=>{state.draft.endDate=addDays(state.draft.startDate,1);state.timeAdjustment="";state.error=""});break;
 case "apply-time":if(state.sub?.valueType==="time"){
  const {hour,minute,period}=state.sub;finishTemporal(String((Number(hour)%12)+(period==="PM"?12:0)).padStart(2,"0")+":"+String(minute).padStart(2,"0"));
 }break;
 case "choose-list":{
  const {kind,key,title,selected,choices}=b.dataset;
  state.sub={type:"choice",kind,key,title,selected,choices:JSON.parse(choices)};document.activeElement?.blur?.();renderOverlays();break;
 }
 case "choose-value":{
  const s=state.sub;if(s?.type!=="choice"||!s.choices[+b.dataset.index])break;
  const value=String(s.choices[+b.dataset.index][0]);state.sub=null;
  handleChange({dataset:{[s.kind]:s.key},value,type:"select-one"});
  if(s.kind==="reminder")preserveForm(()=>{});else if(state.modal==="form")renderOverlays();break;
 }
 case "search-period":state.searchPeriod=v;state.searchEngaged=true;state.searchLimit=50;render();break;
 case "search-range":state.searchRange=!state.searchRange;state.searchEngaged=true;state.searchLimit=50;render();break;
 case "more-search":state.searchLimit+=50;render();break;
 case "remove-search-filter":{
  const k=b.dataset.key;if(k==="global-cal")state.filterCalendars=null;else if(k==="global-tag")state.filterTags=state.filterTags.filter(t=>t!==v);else if(k==="search-cal")state.searchCalendar="all";else if(k==="search-tag")state.searchTag="";else if(k==="search-dates")state.searchRange=false;else if(k==="search-period")state.searchPeriod="all";
  state.searchEngaged=true;state.searchLimit=50;render();break;
 }
 case "reset-search":resetSearch();state.filterCalendars=null;state.filterTags=[];render();break;
 case "clear-search":state.search="";state.searchEngaged=false;state.searchLimit=50;render();document.querySelector("#search-input")?.focus();break;
 case "recent":state.search=b.dataset.query;state.searchLimit=50;render();break;
 case "clear-history":data.recent=[];persist();render();notify("Historial borrado.");break;
 case "setting":if(b.dataset.setting==="tutorial"){beginTutorial();break}if(state.settings!==b.dataset.setting){discardVisualPrefs();state.settings=b.dataset.setting;beginVisualPrefs(state.settings);if(state.settings==="google")loadIdentity();render({reset:true,animate:true})}break;
 case "settings-back":if(state.settings!==null){discardVisualPrefs();state.settings=null;render({reset:true,animate:true})}break;
 case "theme":data.prefs.theme=v;render();break;
 case "save-appearance":saveAppearance();break;
 case "preview-motion":if(motionEnabled())render({animate:true});else notify("Activa las animaciones para probar la transición.");break;
 case "reset-demo":if(inGoogle())break;state.sub={type:"confirm",title:"Restablecer datos de demostración",text:"Se borrarán los cambios locales de esta demostración y volverán los eventos de ejemplo.",button:"Restablecer",danger:true,callback:()=>{data.events=sampleEvents(today());data.calendars=clone(CALENDARS);data.tags=[...TAGS];data.recent=[];persist();state.filterCalendars=null;state.filterTags=[];render();notify("Ejemplos restablecidos.")}};renderOverlays();break;
 case "download-data":{if(inGoogle())break;const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="luma-datos-locales.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break;}
 }
});
document.addEventListener("focusin",ev=>{if(ev.target.dataset?.field==="location")updateLocations(ev.target.value);});
document.addEventListener("scroll",ev=>{const w=ev.target;if(w.id==="timeline-scroll")queueTimelineLabels(w);if(w.dataset?.wheel&&state.sub?.valueType==="time"){const i=Math.round(w.scrollTop/44),item=w.children[i];if(item)wheelUpdate(w.dataset.wheel,item.dataset.value);}},true);
document.addEventListener("compositionstart",ev=>{
 if((ev.target.dataset.field&&state.draft)||ev.target.id==="search-input")ev.target.dataset.composing="true";
});
document.addEventListener("compositionend",ev=>{
 const el=ev.target;
 if(el.dataset.field&&state.draft){delete el.dataset.composing;state.draft[el.dataset.field]=el.value;}else if(el.id==="search-input"){delete el.dataset.composing;state.search=el.value;document.querySelector("#search-results").innerHTML=searchResults();}
});
document.addEventListener("input",ev=>{
 const el=ev.target;
 if(state.tutorial){if(el.dataset.tourRange!==undefined){state.tutorial.glass=Number(el.value);const output=document.querySelector("#tour-glass-value"),preview=document.querySelector("#tour-glass-preview");if(output)output.textContent=el.value+"%";preview?.style.setProperty("--tour-opacity",(100-Number(el.value))+"%");}return}
 if(el.dataset.temporalPart&&state.sub?.type==="temporal"){state.sub[el.dataset.temporalPart]=el.value;return}
 if(el.dataset.customColor!==undefined&&state.sub?.type==="color"){state.sub.value=el.value;const p=document.querySelector("#color-preview");if(p&&/^#[0-9a-f]{6}$/i.test(el.value))p.style.setProperty("--event",el.value);return}
 if(el.dataset.googleClient!==undefined){googleSession.clientInput=el.value;return}
 if(el.id==="search-input"){state.search=el.value;state.searchLimit=50;document.querySelector("#search-results").innerHTML=searchResults();const reset=document.querySelector("#search-reset-row");if(reset)reset.hidden=!(state.search.trim()||hasSearchFilters()||state.searchEngaged);return}
 if(el.dataset.tagInput!==undefined){state.tagInput=el.value;return}
 if(el.dataset.field&&state.draft&&el.type!=="checkbox"){if(googleEditMode()&&["calendarId","repeat","until"].includes(el.dataset.field))return;state.draft[el.dataset.field]=el.value;if(el.dataset.field==="location")updateLocations(el.value);return}
 if(el.dataset.pref&&setAppearanceValue(el))return;
});
function handleChange(el){
 if(state.tutorial)return;
 if(el.name==="tag-mode"){state.tagMode=el.value;return}
 if(el.dataset.reminder!==undefined&&state.draft){state.draft.reminders[+el.dataset.reminder]=Number(el.value);return}
 if(el.dataset.field&&state.draft){const k=el.dataset.field;if(googleEditMode()&&["calendarId","repeat","until"].includes(k))return;const d=state.draft,previousDuration=diffDays(d.startDate,d.endDate)*1440+minutes(d.endTime)-minutes(d.startTime);
  d[k]=el.type==="checkbox"?el.checked:el.value;
  if(["startDate","endDate","startTime","endTime","allDay"].includes(k)){state.timeAdjustment="";state.error="";}
  if(d.allDay){if(k==="startDate"&&d.endDate<d.startDate)d.endDate=d.startDate;if(k==="endDate"&&d.endDate<d.startDate)d.startDate=d.endDate;}
  else if(["startDate","startTime"].includes(k)&&diffDays(d.startDate,d.endDate)*1440+minutes(d.endTime)-minutes(d.startTime)<=0){
   const total=minutes(d.startTime)+(previousDuration>0?previousDuration:60);
   d.endDate=addDays(d.startDate,Math.floor(total/1440));d.endTime=asTime(total%1440);
   state.timeAdjustment="Ajustamos el fin para mantener la duración del evento.";
  }
  if(["allDay","calendarId","repeat","startDate","endDate","startTime","endTime","until"].includes(k))preserveForm(()=>{});
  return;
 }
 if(el.dataset.filterCal!==undefined){let a=state.filterCalendars||data.calendars.map(c=>c.id);a=el.checked?[...new Set([...a,el.dataset.filterCal])]:a.filter(x=>x!==el.dataset.filterCal);state.filterCalendars=a.length===data.calendars.length?null:a;render();return}
 if(el.dataset.calVisible!==undefined){setCalendarPreference(el.dataset.calVisible,"visible",el.checked);render();return}
 if(el.dataset.calColor!==undefined){setCalendarPreference(el.dataset.calColor,"color",el.value);render();return}
 if(el.dataset.pref){if(setAppearanceValue(el)){return}const k=el.dataset.pref;data.prefs[k]=el.type==="checkbox"?el.checked:el.type==="range"||k==="firstDay"?Number(el.value):el.value;
  if(k==="motionMode"){data.prefs.reducedMotion=el.value==="reduced";persist();render({animate:true});return}
  if(k==="mascotMotion"){data.prefs.mascotMotion=["full","reduced","static"].includes(el.value)?el.value:"full";persist();render();return}
  if(k==="history"&&!data.prefs.history)data.recent=[];
  if(k==="defaultView"){state.view=el.value;state.monthDay=null;}if(k==="agendaPeriod")state.agendaPeriod=el.value;
  if(["hourStart","hourEnd"].includes(k)&&minutes(data.prefs.hourEnd)<=minutes(data.prefs.hourStart)){data.prefs.hourStart="08:00";data.prefs.hourEnd="21:00";notify("El horario final debe ser posterior al inicial.");}
  persist();render();return
 }
 switch(el.dataset.actionChange){
 case "agenda-period":state.agendaPeriod=el.value;break;case "range-start":state.rangeStart=el.value;if(state.rangeEnd<el.value)state.rangeEnd=el.value;break;
 case "range-end":state.rangeEnd=el.value;if(state.rangeStart>el.value)state.rangeStart=el.value;break;
 case "search-calendar":state.searchCalendar=el.value;state.searchEngaged=true;state.searchLimit=50;break;case "search-tag":state.searchTag=el.value;state.searchEngaged=true;state.searchLimit=50;break;
 case "search-start":if(!el.value){render();return}state.searchLimit=50;state.searchStart=el.value;if(state.searchEnd<el.value)state.searchEnd=el.value;break;
 case "search-end":if(!el.value){render();return}state.searchLimit=50;state.searchEnd=el.value;if(state.searchStart>el.value)state.searchStart=el.value;break;
 default:return
 }render()
}
document.addEventListener("change",ev=>handleChange(ev.target));
document.addEventListener("keydown",e=>{
 if(e.target.dataset?.wheel&&["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();const part=e.target.dataset.wheel,s=state.sub;if(s?.valueType==="time")wheelUpdate(part,Math.max(part==="hour"?1:0,Math.min(part==="hour"?12:59,s[part]+(e.key==="ArrowDown"?1:-1))),true);}
 if(e.key==="Enter"&&e.target.id==="search-input"){saveRecent();e.target.blur()}
 if(e.key==="Enter"&&e.target.id==="new-tag-input"){e.preventDefault();addTag()}
 if(e.key==="Escape"&&!state.googleSaving){if(state.sub){state.sub=null;renderOverlays()}else if(state.modal==="form"){document.querySelector('[data-action="cancel-form"]')?.click()}else if(state.modal)closeModal()}
});
let keyboardFrame=0,nativeIme=typeof window.__lumaImeVisible==="boolean"?window.__lumaImeVisible:null;
let viewportMaximum=Number(window.innerHeight)||0;
const textField=el=>!!el?.matches?.("textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=file])");
function keepActiveFieldVisible(){
 const vv=window.visualViewport;
 const active=document.activeElement,typing=textField(active),h=vv?.height||window.innerHeight||0;
 if(!typing)viewportMaximum=Math.max(viewportMaximum,h);
 const mobile=nativeAndroid||window.matchMedia?.("(pointer: coarse)")?.matches;
 const keyboard=nativeIme!==null?nativeIme:typing&&(mobile||viewportMaximum-h>100);
 document.documentElement.dataset.keyboard=keyboard?"open":"closed";
 if(!vv||!document.documentElement.style)return;
 document.documentElement.style.setProperty("--visible-height",vv.height+"px");
 document.documentElement.style.setProperty("--visible-top",vv.offsetTop+"px");
 const el=document.activeElement;
 if(!textField(el))return;
 const container=el.closest(".form-body,.sheet");
 if(!container)return;
 const r=el.getBoundingClientRect(),c=container.getBoundingClientRect(),bottom=Math.min(c.bottom,vv.offsetTop+vv.height)-18,top=Math.max(c.top,vv.offsetTop)+12;
 if(r.bottom>bottom)container.scrollTop+=Math.ceil(r.bottom-bottom);
 else if(r.top<top)container.scrollTop-=Math.ceil(top-r.top);
}
function queueKeyboardLayout(){
 if(typeof requestAnimationFrame!=="function")return;
 cancelAnimationFrame(keyboardFrame);keyboardFrame=requestAnimationFrame(keepActiveFieldVisible);
}
window.lumaNativeIme=visible=>{nativeIme=!!visible;queueKeyboardLayout();};
if(window.visualViewport){window.visualViewport.addEventListener("resize",queueKeyboardLayout);window.visualViewport.addEventListener("scroll",queueKeyboardLayout);}
window.addEventListener("resize",queueKeyboardLayout);document.addEventListener("focusin",queueKeyboardLayout);document.addEventListener("focusout",queueKeyboardLayout);queueKeyboardLayout();
let touch=null;
document.addEventListener("touchstart",e=>{touch=null;if(e.touches.length!==1)return;const tour=state.tutorial?.step===0&&e.target.closest(".tour-days,.tour-timeline");if(tour||(!state.tutorial&&state.tab==="calendar"&&!state.modal&&e.target.closest("#calendar-view")))touch={x:e.touches[0].clientX,y:e.touches[0].clientY,tour:!!tour}}, {passive:true});
document.addEventListener("touchcancel",()=>{touch=null},{passive:true});
document.addEventListener("touchend",e=>{if(!touch)return;let dx=e.changedTouches[0].clientX-touch.x,dy=e.changedTouches[0].clientY-touch.y,tour=touch.tour;touch=null;if(Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.6){if(tour&&state.tutorial){state.tutorial.month+=dx>0?-1:1;state.tutorial.day=1;render()}else if(!state.tutorial)movePeriod(dx>0?-1:1)}}, {passive:true});
window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change",()=>applyTheme());
window.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change",()=>applyTheme());
window.addEventListener("storage",e=>{if(e.key===STORAGE)notify("Los datos locales han cambiado en otra pestaña. Recarga para verlos.")});
render({reset:true});
const splash=document.querySelector("#luma-splash");
if(splash){
 if(!motionEnabled())splash.remove();
 else window.setTimeout(()=>{splash.classList.add("leaving");window.setTimeout(()=>splash.remove(),270)},450);
}
if(nativeAndroid&&inGoogle())void resumeGoogle({force:true});
document.addEventListener("visibilitychange",()=>{document.documentElement.dataset.hidden=document.visibilityState==="hidden"?"yes":"no";if(document.visibilityState==="visible")void resumeGoogle()});
if(nativeAndroid&&window.setInterval)window.setInterval(()=>{
 if(document.visibilityState==="visible"&&inGoogle()&&!googleSession.restoreBlocked)void resumeGoogle();
},60000);
if(!nativeAndroid&&"serviceWorker" in navigator&&location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{}))

// Route Android back through the same navigation and unsaved-form protection as the UI.
if(nativeAndroid)window.lumaNativeBack=()=>{
 if(state.googleSaving)return true;
 if(state.sub){state.sub=null;renderOverlays();return true}
 if(state.modal==="form"){document.querySelector('[data-action="cancel-form"]')?.click();return true}
 if(state.modal){closeModal();return true}
 if(state.tutorial){if(state.tutorial.step>0){state.tutorial.step--;render({reset:true});}else endTutorial("skipped");return true}
 if(state.showNews){document.querySelector('[data-action="news-continue"]')?.click();return true}
 if(state.settings){discardVisualPrefs();state.settings=null;render({reset:true,animate:true});return true}
 if(state.tab!=="calendar"){state.tab="calendar";render({reset:true,animate:true});return true}
 return false;
};
