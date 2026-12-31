"""Optional real-browser regression test. Run with python tests/form-browser.py."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import functools
import os

root=Path(__file__).resolve().parents[1]
handler=functools.partial(SimpleHTTPRequestHandler,directory=str(root))
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':393,'height':830},is_mobile=True,has_touch=True,device_scale_factor=2)
 page.on('pageerror',lambda e:print("PAGE ERROR",e))
 page.add_init_script("""window.authCalls=0;window.restoreCalls=0;
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{LumaGoogle:{
 authorize:async()=>{window.authCalls++;sessionStorage.setItem('mockRemembered','yes');return {accessToken:'mock',canWrite:true,expiresIn:2700}},
 restore:async()=>{window.restoreCalls++;return sessionStorage.getItem('mockRemembered')?{accessToken:'renewed',canWrite:true,expiresIn:2700}:{needsAuthorization:true}},
 forget:async()=>sessionStorage.removeItem('mockRemembered')
 }}};
 const original=window.fetch;window.savedEvents=[];window.postCount=0;window.patchCount=0;window.deleteCount=0;
 window.fetch=async (url,ops={})=>{
 const u=new URL(url,location.href);if(u.hostname!=='www.googleapis.com')return original(url,ops);
 if(u.pathname.endsWith('calendarList'))return new Response(JSON.stringify({items:[{id:'mockcal',summary:'Personal de prueba',primary:true,accessRole:'owner',backgroundColor:'#aabbcc'}]}));
 if(ops.method==='POST'){window.postCount++;const item={...JSON.parse(ops.body),status:'confirmed',etag:'"v1"',organizer:{self:true}};window.savedEvents.push(item);await new Promise(r=>setTimeout(r,200));return new Response(JSON.stringify(item))}
 if(ops.method==='PATCH'||ops.method==='DELETE'){
 const item=window.savedEvents[0];if(!item||!u.pathname.endsWith('/'+item.id)||ops.headers['If-Match']!==item.etag||u.searchParams.get('sendUpdates')!=='all')return new Response('{}',{status:412});
 if(ops.method==='PATCH'){window.patchCount++;Object.assign(item,JSON.parse(ops.body),{etag:'"v2"'});return new Response(JSON.stringify(item))}
 window.deleteCount++;window.savedEvents=[];return new Response(null,{status:204});
 }
 return new Response(JSON.stringify({items:window.savedEvents.map(e=>({...e,recurringEventId:e.recurrence?'series-test':undefined}))}));
 };""")
 page.goto(url)
 assert page.locator('#luma-splash').count()==1
 assert page.get_by_text('ANNIE',exact=True).is_visible()
 assert page.get_by_text('Organiza tus días a tu ritmo.',exact=False).is_visible()
 assert page.locator('.welcome .star-field i').count()==22
 assert page.get_by_text('código libre',exact=False).count()==0
 page.locator('#luma-splash').wait_for(state='detached')
 page.locator('[data-action="welcome-begin"]').click()
 page.locator('[data-action="start-demo"]').click()
 assert page.get_by_role('heading',name='Tu calendario, a tu ritmo').is_visible()
 assert page.locator('.tour-mascot').get_attribute('data-pose')=='point'
 page.wait_for_function("document.querySelector('.tour-mascot')?.complete && document.querySelector('.tour-mascot')?.naturalWidth>0")
 saved_before=page.evaluate("JSON.parse(localStorage.getItem('luma-demo-v1')).events")
 page.locator('[data-action="tour-choice"][data-key="view"][data-value="Semana"]').click()
 assert page.locator('.mini-week').is_visible()
 page.locator('[data-action="tour-next"]').click()
 assert page.locator('.tour-mascot').get_attribute('data-pose')=='add'
 page.locator('[data-action="tour-choice"][data-key="created"]').click()
 assert page.get_by_text('¡Listo! No se creó ningún evento real.').is_visible()
 page.locator('[data-action="tour-next"]').click()
 page.locator('.tour-card-button').first.click()
 assert page.locator('.tour-detail').is_visible()
 page.locator('[data-action="tour-next"]').click()
 page.locator('[data-action="tour-choice"][data-key="searchTag"]').click()
 assert page.locator('.tour-event').count()==1
 page.locator('[data-action="tour-next"]').click()
 page.locator('[data-action="tour-choice"][data-key="dark"][data-value="1"]').click()
 assert page.locator('.tour-dark').is_visible()
 page.locator('[data-tour-range]').fill('90')
 assert page.locator('#tour-glass-value').inner_text()=='90%'
 page.locator('[data-action="tour-next"]').click()
 page.locator('[data-action="tour-finish"]').click()
 assert page.evaluate("JSON.parse(localStorage.getItem('luma-demo-v1')).tutorialStatus")=='completed'
 assert page.evaluate("JSON.parse(localStorage.getItem('luma-demo-v1')).events")==saved_before
 assert page.evaluate('postCount===0 && patchCount===0 && deleteCount===0')
 def neutral_month():
  assert page.locator('.day-cell.selected, .month-card [aria-pressed=true], .calendar-view .event-card').count()==0
  assert page.get_by_text('Selecciona un día',exact=True).is_visible()
 assert page.locator('.day-cell.selected.today').count()==1
 chosen=page.locator('.day-cell.today').get_attribute('data-day')
 page.locator(f'.day-cell[data-day="{chosen}"]').click()
 assert page.locator('.day-cell.selected').count()==1
 page.locator('[data-action="next"]').click()
 neutral_month()
 page.locator('[data-action="previous"]').click()
 neutral_month()
 page.locator(f'.day-cell[data-day="{chosen}"]').click()
 page.evaluate("""(()=>{const el=document.querySelector('.month-card');el.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[new Touch({identifier:1,target:el,clientX:300,clientY:300})]}));el.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[new Touch({identifier:1,target:el,clientX:100,clientY:300})]}))})()""")
 neutral_month()
 page.locator('[data-action="today"]').click()
 assert page.locator('.day-cell.selected.today').count()==1
 # Week fits a mobile screen; only the time grid scrolls. Event opens a sheet.
 page.locator('[data-action="view"][data-view="week"]').click()
 assert page.locator('.week-screen').count()==1
 assert page.locator('.week-screen .event-card').count()==0
 assert page.evaluate("document.documentElement.scrollHeight <= innerHeight+1"), page.evaluate("({height:innerHeight,doc:document.documentElement.scrollHeight,body:document.body.scrollHeight,screen:document.querySelector('.week-screen').getBoundingClientRect().toJSON()})")
 grid=page.locator('#timeline-scroll')
 assert grid.evaluate('e=>e.scrollTop>200')
 assert grid.evaluate('e=>e.scrollHeight>e.clientHeight && e.clientHeight>100')
 week_event=page.locator('.week-event').first
 week_event.scroll_into_view_if_needed()
 before=grid.evaluate('e=>e.scrollTop')
 week_event.click()
 assert page.locator('.details-sheet').is_visible()
 page.locator('.details-sheet [data-action="close"]').click()
 assert abs(grid.evaluate('e=>e.scrollTop')-before)<2
 week_scroll=grid.evaluate('e=>e.scrollTop')
 page.locator('[data-action="next"]').click()
 assert abs(grid.evaluate('e=>e.scrollTop')-week_scroll)<2
 page.locator('[data-action="pick-year"]').click()
 assert page.locator('.date-sheet input[type=date], .picker-days').count()==0
 assert page.locator('.picker-months .picker-date').count()==12
 current_year=int(page.locator('.picker-year.selected').inner_text())
 sheet=page.locator('.date-sheet')
 page.evaluate("window.pickerSheet=document.querySelector('.date-sheet')")
 page.locator(f'.picker-years [data-value="{current_year+1}"]').click()
 assert page.locator('.picker-year.selected').inner_text()==str(current_year+1)
 assert page.evaluate("window.pickerSheet===document.querySelector('.date-sheet')")
 page.locator('.picker-months [data-value="2"]').click()
 assert sheet.count()==1
 assert page.locator('.picker-day-grid button').count() in (28,29)
 chosen=f'{current_year+1}-02-15'
 page.locator(f'.picker-day[data-day="{chosen}"]').click()
 assert sheet.count()==0
 assert str(current_year+1) in page.locator('.page-header .eyebrow').inner_text()
 assert page.locator(f'[data-action="week-day"][data-day="{chosen}"]').count()==1
 page.locator('[data-action="view"][data-view="day"]').click()
 page.locator('[data-action="pick-date"]').click()
 page.locator('.picker-years [data-value="2028"]').click()
 page.locator('.picker-months [data-value="2"]').click()
 assert page.locator('.picker-day-grid button').count()==29
 page.locator('.picker-day[data-day="2028-02-29"]').click()
 assert '29' in page.locator('.title-button').inner_text()
 page.locator('[data-action="view"][data-view="month"]').click()
 page.locator('[data-action="pick-date"]').click()
 assert page.locator('.picker-day-grid').count()==0
 page.locator('.picker-months [data-value="3"]').click()
 assert page.locator('.date-sheet').count()==0
 neutral_month()
 page.locator('[data-action="today"]').click()
 assert page.locator('.day-cell.selected.today').count()==1

 # A new day resets to useful hours, the plus is in the header, and the grid uses the height.
 page.locator('[data-action="view"][data-view="day"]').click()
 assert page.locator('.day-screen .page-header [data-action="new"]').is_visible()
 assert page.locator('#timeline-scroll').evaluate("e=>e.clientHeight>350")
 assert page.evaluate("document.querySelector('.day-screen .timeline-scroll-hint').getBoundingClientRect().bottom<=document.querySelector('nav.dock').getBoundingClientRect().top"), 'Daily grid must end above dock'
 page.locator('#timeline-scroll').evaluate("e=>e.scrollTop=0")
 page.locator('[data-action="next"]').click()
 assert page.locator('#timeline-scroll').evaluate("e=>e.scrollTop>200")
 page.locator('[data-action="tab"][data-tab="settings"]').click()
 page.locator('[data-action="setting"][data-setting="appearance"]').click()
 page.locator('[data-action="theme"][data-value="dark"]').click()
 assert page.locator('html').get_attribute('data-resolved-theme')=='dark'
 assert page.evaluate("getComputedStyle(document.querySelector('.dock-item .icon')).color")=='rgb(243, 239, 245)'
 page.locator('[data-action="theme"][data-value="light"]').click()
 assert page.locator('nav.dock').count()==0 and page.locator('.dock-sample').count()==1
 assert page.locator('.appearance-save').is_visible()
 assert page.locator('.dock-preview-section').count()==1
 assert page.evaluate("document.querySelector('.dock-preview-section').previousElementSibling.querySelector('[data-pref=glass]')!==null")
 page.locator('[data-action="save-appearance"]').click()
 page.locator('[data-action="settings-back"]').click()
 page.locator('[data-action="setting"][data-setting="accessibility"]').click()
 page.locator('[data-action="choose-list"][data-key="mascotMotion"]').click()
 page.locator('.choice-option').filter(has_text='Mascota estática').click()
 assert page.locator('html').get_attribute('data-mascot-motion')=='static'
 assert page.locator('.motion-mascot').evaluate("e=>getComputedStyle(e).animationName")=='none'
 page.locator('[data-action="save-appearance"]').click()
 assert page.evaluate("JSON.parse(localStorage.getItem('luma-demo-v1')).prefs.mascotMotion")=='static'
 page.locator('[data-action="settings-back"]').click()
 page.locator('[data-action="setting"][data-setting="tutorial"]').click()
 page.locator('[data-action="tour-skip"]').click()
 assert page.get_by_role('heading',name='Ajustes').is_visible()
 page.locator('[data-action="tab"][data-tab="calendar"]').click()
 page.locator('[data-action="view"][data-view="month"]').click()
 page.locator('[data-action="today"]').click()
 # Search: filters work without text, can be combined, and clear together.
 page.locator('[data-action="tab"][data-tab="search"]').click()
 page.locator('[data-action="choose-list"][data-key="search-tag"]').click()
 assert page.locator('select').count()==0
 page.locator('.choice-option').filter(has_text='Académico').click()
 assert page.locator('#search-results .event-card').count()>0
 page.locator('[data-action="choose-list"][data-key="search-calendar"]').click()
 page.locator('.choice-option').filter(has_text='Escuela').click()
 assert page.locator('#search-results .event-card').count()>0
 page.locator('#search-input').fill('Seminario')
 page.evaluate("window.lumaNativeIme(true)")
 page.wait_for_function("document.documentElement.dataset.keyboard==='open'")
 assert not page.locator('nav.dock').is_visible()
 page.evaluate("window.lumaNativeIme(false)")
 page.wait_for_function("document.documentElement.dataset.keyboard==='closed'")
 assert page.locator('nav.dock').is_visible()
 assert page.locator('#search-results .event-card').count()>0
 assert all('Seminario' in t for t in page.locator('#search-results .event-card').all_inner_texts())
 page.locator('[data-action="reset-search"]').click()
 assert page.locator('#search-input').input_value()==''
 page.locator('[data-action="search-range"]').click()
 assert page.locator('#search-results .event-card').count()>0
 page.locator('[data-action="reset-search"]').click()
 page.locator('[data-action="search-period"][data-value="all"]').click()
 assert page.locator('#search-results .event-card').count()>0
 page.locator('[data-action="reset-search"]').click()
 page.locator('[data-action="tab"][data-tab="settings"]').click()
 page.locator('[data-action="setting"][data-setting="google"]').click()
 page.locator('[data-action="google-authorize"]').click()
 page.locator('[data-action="new"]').wait_for()
 page.locator('[data-action="new"]').click()
 page.locator('[data-action="temporal-picker"][data-key="startTime"]').click()
 page.locator('[data-action="wheel-value"][data-part="hour"][data-value="1"]').click()
 page.locator('[data-action="wheel-value"][data-part="minute"][data-value="15"]').click()
 page.locator('[data-action="time-period"][data-value="PM"]').click()
 page.locator('[data-action="apply-time"]').click()
 assert '1:15 PM' in page.locator('[data-action="temporal-picker"][data-key="startTime"]').inner_text()
 assert '2:15 PM' in page.locator('[data-action="temporal-picker"][data-key="endTime"]').inner_text()
 assert page.locator('.time-inline-note.adjusted').is_visible()
 page.locator('[data-action="temporal-picker"][data-key="startDate"]').click()
 assert page.locator('.temporal-date-grid .picker-day').count()>=28
 page.locator('.temporal-date-grid .picker-day.selected').click()
 page.locator('[data-field="title"]').fill('Evento de prueba simulado')
 page.locator('[data-field="location"]').fill('Lugar de prueba')
 page.locator('[data-field="description"]').fill('Descripción con acentos')
 page.evaluate("""window.formRef=document.querySelector('.form-screen');window.bodyRef=document.querySelector('.form-body');window.titleRef=document.querySelector('[data-field=title]');window.descRef=document.querySelector('[data-field=description]');""")
 page.locator('[data-field="allDay"]').check()
 assert page.evaluate("formRef===document.querySelector('.form-screen') && bodyRef===document.querySelector('.form-body') && descRef===document.querySelector('[data-field=description]')")
 assert page.evaluate("getComputedStyle(formRef).animationName === 'none' && getComputedStyle(formRef).opacity === '1'")
 page.locator('[data-action="priority"][data-value="high"]').click()
 page.locator('[data-action="toggle-tag"][data-tag="Opcional"]').first.click()
 page.locator('[data-action="toggle-tag"][data-tag="Independiente"]').first.click()
 assert page.get_by_text('2 seleccionadas').is_visible()
 page.locator('[data-action="form-more"]').click()
 page.locator('[data-field="link"]').fill('https://example.com')
 # Simulate Android resizing the WebView for an IME. The focused lower field
 # must be readable and remain in place instead of jumping to the title.
 page.set_viewport_size({'width':393,'height':470})
 page.wait_for_timeout(250)
 assert page.evaluate("(()=>{const e=document.activeElement,r=e.getBoundingClientRect(),c=document.querySelector('.form-body').getBoundingClientRect();return e.dataset.field==='link'&&r.bottom<=Math.min(c.bottom,visualViewport.height)+1&&r.top>=c.top-1})()")
 assert page.evaluate("getComputedStyle(document.querySelector('.chip')).userSelect==='none'")
 page.set_viewport_size({'width':393,'height':830})
 page.wait_for_timeout(100)

 page.locator('[data-action="choose-list"][data-key="repeat"]').click()
 page.locator('.choice-option').filter(has_text='Cada semana').click()
 page.locator('[data-action="temporal-picker"][data-key="until"]').click()
 page.locator('[data-action="temporal-year"]').click()
 page.locator('[data-temporal-part="year"]').fill('2030')
 page.locator('[data-action="apply-temporal-year"]').click()
 page.locator('.temporal-date-grid .picker-day:not(.outside)').first.click()
 assert '2030' in page.locator('[data-action="temporal-picker"][data-key="until"]').inner_text()
 assert page.locator('[data-field="link"]').input_value()=='https://example.com'
 page.locator('[data-action="pick-icon"]').click()
 page.locator('[data-action="choose-icon"][data-icon="coffee"]').click()
 assert page.evaluate("formRef===document.querySelector('.form-screen') && descRef===document.querySelector('[data-field=description]')")
 page.locator('[data-action="new-tag"]').click()
 page.locator('#new-tag-input').fill('Personalizada')
 page.locator('[data-action="add-tag-confirm"]').click()
 assert page.get_by_text('3 seleccionadas').is_visible()
 # Active text composition: trigger a structural update while the live field has a composition in progress.
 page.locator('[data-field="description"]').focus()
 page.evaluate("""descRef.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));descRef.value='Descripción en composición';descRef.setSelectionRange(12,12);document.querySelector('[data-action=priority][data-value=normal]').click()""")
 assert page.evaluate("document.activeElement===descRef && descRef.value==='Descripción en composición' && descRef.selectionStart===12")
 page.evaluate("descRef.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'n'}))")
 assert page.evaluate("titleRef===document.querySelector('[data-field=title]') && formRef===document.querySelector('.form-screen') && bodyRef===document.querySelector('.form-body')")
 page.locator('[data-action="save-event"]').click()
 page.get_by_text('Evento guardado en Google Calendar.').wait_for()
 assert page.evaluate("postCount===1 && savedEvents[0].summary==='Evento de prueba simulado' && savedEvents[0].description==='Descripción en composición' && JSON.parse(savedEvents[0].extendedProperties.private.lumaTags).length===3 && savedEvents[0].extendedProperties.private.lumaIcon==='coffee'")
 # Edit and delete only the mocked recurrence instance. No Google account is touched.
 page.locator('[data-action="new"]:enabled').wait_for()
 saved_day=page.evaluate('savedEvents[0].start.date')
 page.locator(f'.day-cell[data-day="{saved_day}"]').click()
 page.locator('.event-card').filter(has_text='Evento de prueba simulado').click()
 page.locator('[data-action="edit-event"]').click()
 page.locator('[data-action="google-scope"][data-value="one"]').click()
 page.locator('[data-field="title"]').fill('Evento editado simulado')
 page.locator('[data-action="save-event"]').click()
 page.locator('[data-action="confirm-sub"]').click()
 page.get_by_text('Evento actualizado en Google Calendar.',exact=True).wait_for()
 page.locator('[data-action="new"]:enabled').wait_for()
 assert page.evaluate("patchCount===1 && savedEvents[0].summary==='Evento editado simulado' && savedEvents[0].recurrence.length===1")
 page.locator('.event-card').filter(has_text='Evento editado simulado').click()
 page.locator('[data-action="delete-event"]').click()
 page.locator('[data-action="google-scope"][data-value="one"]').click()
 page.locator('[data-action="confirm-sub"]').click()
 page.get_by_text('Evento eliminado de Google Calendar.',exact=True).wait_for()
 assert page.evaluate('deleteCount===1 && savedEvents.length===0')
 # Cold reload uses native silent restore, not interactive authorization.
 page.reload()
 page.locator('#luma-splash').wait_for(state='detached')
 page.get_by_role('button', name='Conectado · edición activa', exact=True).wait_for()
 assert page.evaluate("authCalls===0 && restoreCalls===1 && !localStorage.getItem('luma-demo-v1').includes('renewed')")
 assert page.get_by_text('ANNIE',exact=True).count()==0
 page.locator('[data-action="tab"][data-tab="settings"]').click()
 page.locator('[data-action="setting"][data-setting="google"]').click()
 page.locator('[data-action="google-disconnect"]').click()
 page.reload()
 page.locator('#luma-splash').wait_for(state='detached')
 assert page.evaluate("authCalls===0 && restoreCalls===0 && !sessionStorage.getItem('mockRemembered')")
 # An existing installation sees the news once; a fresh install has the welcome instead.
 page.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('luma-demo-v1'));d.lastSeenVersion='0.5.2';localStorage.setItem('luma-demo-v1',JSON.stringify(d))})()")
 page.reload()
 page.locator('#luma-splash').wait_for(state='detached')
 assert page.get_by_role('heading', name='Novedades de Luma').is_visible()
 assert page.locator('.news-hero .star-field i').count()==22
 assert page.locator('.news-mascot').get_attribute('data-pose')=='star'
 page.locator('[data-action="news-continue"]').click()
 assert page.locator('.day-cell.today.selected').count()==1
 page.reload()
 page.locator('#luma-splash').wait_for(state='detached')
 assert page.locator('.news-screen').count()==0

 # A legacy install can replay the tour but is not forced into it. A synthetic long event
 # spanning midnight remains identifiable at the top and bottom of its visible slice.
 overnight=browser.new_page(viewport={'width':360,'height':740},is_mobile=True,has_touch=True,device_scale_factor=2)
 overnight.add_init_script("""(()=>{
 if(localStorage.getItem('luma-demo-v1'))return;
 const d=new Date(), iso=x=>[x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-');
 const yesterday=new Date(d);yesterday.setDate(yesterday.getDate()-1);
 localStorage.setItem('luma-demo-v1',JSON.stringify({onboarded:true,lastSeenVersion:'0.5.5',prefs:{defaultView:'day',hourStart:'08:00'},events:[{id:'overnight-qa',title:'Prueba nocturna',calendarId:'school',startDate:iso(yesterday),endDate:iso(d),startTime:'23:30',endTime:'10:00',allDay:false,repeat:'none',tags:[],icon:'clock',reminders:[],exceptions:[]}]}))
 })()""")
 overnight.goto(url)
 overnight.locator('#luma-splash').wait_for(state='detached')
 assert overnight.locator('.tour-screen').count()==0
 overnight.locator('.day-event').wait_for()
 grid2=overnight.locator('#timeline-scroll')
 assert grid2.evaluate('e=>e.scrollTop>200')
 for hour in (0,8):
  grid2.evaluate('(e,h)=>e.scrollTop=h*Number(e.dataset.scale)',hour)
  overnight.wait_for_timeout(100)
  assert overnight.evaluate("""(()=>{const r=document.querySelector('#timeline-scroll').getBoundingClientRect(),e=document.querySelector('.day-event .timeline-event-content').getBoundingClientRect();return e.top>=r.top-1&&e.bottom<=r.bottom+1&&e.height>0})()"""), 'Event label is outside visible portion'
 assert overnight.locator('.day-event .timeline-event-copy').inner_text().startswith('00:00 – 10:00')
 overnight.locator('.day-event').click()
 assert overnight.locator('.details-sheet').get_by_text('Prueba nocturna',exact=True).is_visible()
 overnight.close()
 # A fresh user can skip the tour and it remains skipped after reopening.
 skip=browser.new_page(viewport={'width':360,'height':740},is_mobile=True,has_touch=True)
 skip.goto(url)
 skip.locator('#luma-splash').wait_for(state='detached')
 skip.locator('[data-action="welcome-begin"]').click()
 skip.locator('[data-action="start-demo"]').click()
 skip.locator('[data-action="tour-skip"]').click()
 assert skip.evaluate("JSON.parse(localStorage.getItem('luma-demo-v1')).tutorialStatus")=='skipped'
 skip.reload()
 skip.locator('#luma-splash').wait_for(state='detached')
 assert skip.locator('.tour-screen').count()==0 and skip.locator('.month-card').count()==1
 skip.close()

 print('PASS: Chromium móvil: formulario y controles estables, sin animación; teclado/composición, etiquetas, iconos, recurrencia y guardado simulado.')
 browser.close()
server.shutdown()
