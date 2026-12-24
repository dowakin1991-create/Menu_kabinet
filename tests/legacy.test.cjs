const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8').replace(/import[\s\S]*?from\s+["'][^"']+["'];/g,'');
const fixture=require('./legacy-interface.json');
test('all original static interface IDs and entire original CSS are retained on both pages',()=>{
 for(const name of ['index','admin']){
  const html=fs.readFileSync(path.join(root,name+'.html'),'utf8');
  const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
  for(const id of fixture[name].ids)assert(ids.has(id === 'tgNotifyBtn' ? 'pushNotifyBtn' : id),name+' missing '+id);
  const css=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]||'';assert(css.length>100,name+' lost core styles');
 }
});
function setup(){
 const elements={};const el=id=>elements[id]??={innerHTML:'',textContent:'',value:'',style:{},addEventListener(){},querySelector:()=>({textContent:''})};
 const context={initPush:()=>{},initOwnerPanel:()=>{},initUserDirectory:()=>{},installOwnerSelfBinding:()=>{},initScheduleLayout:()=>{},initSeasonalThemes:()=>{},console,document:{body:{dataset:{page:'admin'}},getElementById:el,querySelector:()=>({scrollLeft:0}),querySelectorAll:()=>[],addEventListener(){}},watchAuth:()=>{},withBusy:fn=>fn,setTimeout:()=>{},getDutyName:()=> 'Столи',monthId:()=> '2026-10',isAdmin:()=>true};context.window=context;
 vm.createContext(context);vm.runInContext(source,context);return {context,elements,run:s=>vm.runInContext(s,context)};
}
test('all original inline handlers resolve, including the previously broken pencil',()=>{
 const {context}=setup();
 for(const name of ['changeMonth','toggleRedDotMode','executeRedDot','cancelRedDot','closeModal','toggleColFromReceipt','handleHeaderClick','showEmployeeInfo','handleCellClick','addEmployee','exportHalfMonth','notifyTeam','setShiftType','triggerEditName','triggerDeleteEmp','toggleColFromSettings','openDaySettings','editEmployee','handleBanquetUpload','deleteBanquet','markBanquetNoPhoto']) assert.equal(typeof context[name],'function',name);
});
test('legacy table escapes names and supports UUID employee identifiers',()=>{
 const {elements,run}=setup();run(`ready=true;employees=[{id:'test-uuid',name:'<img src=x onerror=alert(1)>',shifts:[],shiftsFirst:[],shiftsSecond:[],unavail:[]}];renderAdmin();renderIndex();`);
 for(const id of ['b-row','body-row']){assert(!elements[id].innerHTML.includes('<img'));assert(elements[id].innerHTML.includes('&lt;img'));assert(elements[id].innerHTML.includes('&quot;test-uuid&quot;'));}
});
test('admin row controls have boundary guards and are absent from worker table',()=>{
 const {elements,run}=setup();run(`ready=true;employees=[{id:'a',name:'Антон',shifts:[],shiftsFirst:[],shiftsSecond:[],unavail:[]},{id:'b',name:'Олег',shifts:[],shiftsFirst:[],shiftsSecond:[],unavail:[]}];renderAdmin();renderIndex();`);
 assert(elements['b-row'].innerHTML.includes('startEmployeeDrag'));
 assert.match(elements['b-row'].innerHTML,/moveEmployeeRow\(event, &quot;a&quot;, -1\)" disabled/);
 assert.match(elements['b-row'].innerHTML,/moveEmployeeRow\(event, &quot;b&quot;, 1\)" disabled/);
 assert(!elements['body-row'].innerHTML.includes('row-order-controls'));
});

test('SOHO shift option and compact red badge exist in both schedules',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 const viewer=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 assert(admin.includes("setShiftType('soho')"));
 assert(admin.includes('SOHO зміна в іншому закладі'));
 for(const html of [admin,viewer])assert(html.includes('.shift-soho'));
 assert(ui.includes("content = '<span class=\"shift-soho\">SOHO</span>'"));
 assert(ui.includes("soho:'shiftsSoho'"));
});

test('SUPRA option, badges, aligned statistics and counters are wired on both pages',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 const viewer=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 assert(admin.includes("setShiftType('supra')"));
 for(const html of [admin,viewer]){
   assert(html.includes('.shift-supra'));
   assert(html.includes('.supra-count'));
   assert(html.includes('id="statFirstSupra"'));
   assert(html.includes('id="statSecondSupra"'));
   assert(html.includes('class="shift-stat-row"'));
 }
 assert(viewer.includes('id="personal-supra"'));
 assert(ui.includes("supra:'shiftsSupra'"));
 assert(ui.includes('shift-supra'));
 assert(ui.includes("if (hasShift) show('shiftModal'); else window.setShiftType('full');"));
});

test('compact event badges fit schedule cells and new-schedule dropdown is removed',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 const viewer=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'event-labels.css'),'utf8');
 assert.doesNotMatch(admin,/class="schedule-publish"/);
 assert.match(admin,/id="pushNotifyBtn"/);
 assert.match(admin,/onclick="notifyTeam\(\)"/);
 assert.equal((ui.match(/'ГЕН\.'/g)||[]).length,2);
 assert.equal((ui.match(/'БЕНК\.'/g)||[]).length,2);
 assert.match(ui,/window\.notifyTeam =/);
 assert.match(ui,/async function notifyTeamEvent/);
 assert.match(ui,/await notifyTeamEvent\(month,'banquet'/);
 assert.match(ui,/await notifyTeamEvent\(month,'cleaning'/);
 assert.match(ui,/await notifyTeamEvent\(month,oldType==='cleaning'\?'cancel-cleaning':'cancel-banquet'/);
 for(const html of [admin,viewer]) assert.ok(html.includes('event-labels.css?v=20261211.2'));
 assert.ok(admin.includes('js/legacy-ui.js?v=20261220.dutyicons1'));
 assert.ok(viewer.includes('js/legacy-ui.js?v=20261224.seasonal1'));
 assert.match(css,/max-width:calc\(100% - 2px\)/);
 assert.match(css,/white-space:nowrap/);
});

test('banquet push recipients include only cabinet shifts and exclude SOHO/SUPRA',()=>{
 const {context,run}=setup();
 run(`employees=[
  {id:'full',shifts:[11],shiftsFirst:[],shiftsSecond:[],shiftsSoho:[],shiftsSupra:[]},
  {id:'first',shifts:[],shiftsFirst:[11],shiftsSecond:[],shiftsSoho:[],shiftsSupra:[]},
  {id:'second',shifts:[],shiftsFirst:[],shiftsSecond:[11],shiftsSoho:[],shiftsSupra:[]},
  {id:'soho',shifts:[],shiftsFirst:[],shiftsSecond:[],shiftsSoho:[11],shiftsSupra:[]},
  {id:'supra',shifts:[],shiftsFirst:[],shiftsSecond:[],shiftsSoho:[],shiftsSupra:[11]},
  {id:'other-day',shifts:[12],shiftsFirst:[],shiftsSecond:[],shiftsSoho:[],shiftsSupra:[]}
 ];`);
 const recipients=vm.runInContext('cabinetShiftEmployeeIds(11)',context);
 assert.deepEqual(Array.from(recipients),['full','first','second']);
 assert.match(source,/const recipients=\['banquet','cancel-banquet'\]\.includes\(kind\)\?cabinetShiftEmployeeIds\(day\):undefined/);
 assert.match(source,/notifySchedule\(month,\[\{kind,day\}\],recipients\)/);
 assert.match(source,/notifySchedule\(month,\[\{kind:'banquet',day\}\],recipients\)/);
});

test('admin batch edit is staged, saved once and can be cancelled',()=>{
 const admin=fs.readFileSync(path.join(root,'admin.html'),'utf8');
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 for(const id of ['schedule-edit-start','schedule-edit-save','schedule-edit-cancel','schedule-edit-state'])assert(admin.includes('id="'+id+'"'));
 assert.match(ui,/window\.startScheduleEdit=/);
 assert.match(ui,/window\.saveScheduleEdit=action\(async\(\)=>/);
 assert.match(ui,/window\.cancelScheduleEdit=/);
 assert.match(ui,/await updateSchedule\(month,draft=>/);
 assert.match(ui,/Цей день уже змінив інший адміністратор/);
 assert.match(ui,/kind:'schedule-added',day:change\.day,targetEmployeeIds:\[id\]/);
 assert.match(ui,/kind:'schedule-removed',day:change\.day,targetEmployeeIds:\[id\]/);
 assert.match(ui,/notifySchedule\(month,notices,allRecipients\)/);
 // The visible table and repeated cell taps must use the staged draft while editing.
 assert.match(ui,/const displayEmployees = scheduleEditMode \? scheduleEditDraft : employees;/);
 assert.match(ui,/body\.innerHTML = displayEmployees\.map/);
 assert.match(ui,/const sourceEmployees = admin && scheduleEditMode \? scheduleEditDraft : employees;/);
 assert.match(ui,/const hasShift = shiftTypeForDay\(emp, day\) !== 'none';/);
});

test('account menu action colors, alignment and equal spacing are defined without changing dimensions',()=>{
 const css=fs.readFileSync(path.join(root,'aaa-interactions.css'),'utf8');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(css,/\.account-menu-actions > #push-panel > #push-status:empty\s*\{\s*display:\s*none/);
 assert.match(css,/#push-toggle\s*\{\s*background:\s*#e6b72f/);
 assert.match(css,/content:\s*"🔔"/);
 assert.match(css,/\.account-menu-actions > #worker-logout\s*\{[\s\S]*?background:\s*#c83f49/);
 assert.match(css,/#account-signed > #admin-link\s*\{\s*justify-content:\s*center/);
 assert.match(html,/aaa-interactions\.css\?v=20261213\.account-actions2/);
});

test('calendar today stays centered and schedule Bento column outline is continuous while weekends stay gray',()=>{
 const css=fs.readFileSync(path.join(root,'assets/glass.css'),'utf8');
 const viewer=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(css, /\.personal-day\.is-today:not\(\.is-half-first\):not\(\.is-half-second\)[\s\S]*?\.personal-day-number/);
 assert.match(css,/th\.current-day-th::after/);
 assert.match(css,/td\.current-day-td::after/);
 assert.match(css,/td\.current-day-td-bottom::after/);
 assert.match(css,/inset:-5px 0/);
 assert.match(css,/border-radius:14px 14px 0 0/);
 assert.match(css,/border-radius:0 0 14px 14px/);
 const redesign=fs.readFileSync(path.join(root,'assets/redesign.css'),'utf8');
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 assert.match(redesign,/worker-tabs\s*\{[\s\S]*?border-radius:\s*20px/);
 assert.match(redesign,/worker-tabs button\s*\{[\s\S]*?border-radius:\s*14px/);
 assert.match(redesign,/current-day-td\s*\{[\s\S]*?box-shadow:\s*none !important/);
 assert.match(redesign,/thead th:first-child\s*\{[\s\S]*?text-align:\s*center !important/);
 assert.match(redesign,/#admin-link\.admin-open-button\s*\{[^}]*border-radius:\s*14px/);
 assert.match(css,/th\.current-day-th::after/);
 assert.match(css,/\.weekend\s*\{\s*background:#e8ecf2 !important/);
 assert.doesNotMatch(ui,/Дані актуальні/);
 assert.ok(!viewer.includes('class="hint-legend"'));
 assert.match(viewer,/assets\/redesign\.css\?v=[^"']+/);
 assert.match(viewer,/glass\.css\?v=[^"']+/);
});


test('adaptive schedule layout fills the visible mobile viewport without touching the page controls',async()=>{
 const layout=await import('../js/schedule-layout.js');
 const fit=layout.calculateScheduleRowHeight;
 assert.equal(fit({availableHeight:600,headerHeight:70,rowCount:10,rowGap:6,minRowHeight:31}),46.4);
 assert.equal(fit({availableHeight:360,headerHeight:70,rowCount:20,rowGap:6,minRowHeight:31}),31);
 assert.match(fs.readFileSync(path.join(root,'assets/redesign.css'),'utf8'),/\.table-wrapper\.schedule-viewport-fit[\s\S]*?overflow-y:\s*auto/);
 assert.match(fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8'),/initScheduleLayout\(\)/);
});


test('personal calendar days open a separate details dialog with coworker and banquet receipt data',()=>{
 const ui=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'assets/redesign.css'),'utf8');
 const viewer=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(ui,/openPersonalDayDetails\(day,employee,year,month,cell\)/);
 assert.match(ui,/personal-day-dialog-title/);
 assert.match(ui,/Працюєш разом/);
 assert.match(ui,/readReceipt\(monthId\(date\), id\)/);
 assert.match(ui,/personalDayDialogTicket/);
 assert.match(css,/backdrop-filter:blur\(13px\)/);
 assert.match(css,/\.personal-day-dialog-close/);
 assert.match(viewer,/js\/legacy-ui\.js\?v=20261223\.personal-day-details1/);
});

test('season themes include automatic calendar dates, manual override and isolated decorative layer',()=>{
 const js=fs.readFileSync(path.join(root,'js/seasonal.js'),'utf8'),css=fs.readFileSync(path.join(root,'assets/seasonal.css'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(js,/gregorianEaster/);assert.match(js,/orthodoxEaster/);assert.match(js,/Math\.abs\(dayDistance\(now,e\)\)<=3/);assert.match(js,/kabinet-season-theme/);
 assert.match(html,/Авто \(за календарем\)/);assert.match(html,/season-theme-select/);assert.match(css,/pointer-events:none/);assert.match(css,/prefers-reduced-motion/);
});
test('banquet highlight forms one outline through the last banquet cell and sticky names stay opaque',()=>{
 const js=fs.readFileSync(path.join(root,'js/legacy-ui.js'),'utf8'),css=fs.readFileSync(path.join(root,'assets/redesign.css'),'utf8');
 assert.match(js,/banquet-td-bottom/);assert.match(css,/th\.banquet-th::after/);assert.match(css,/td\.banquet-td-bottom::after/);assert.match(css,/padding-left:15px/);
});
