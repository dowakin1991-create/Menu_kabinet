import {initPush, setPushAccess, disconnectPush, notifySchedule} from './push.js?v=20261211.pushlabel2';
import { initUserDirectory, refreshOwnerUserDirectory, watchMyApproval } from './user-directory.js?v=20261031.presence';
import { watchTeamAccess, watchViewerAccess, syncTeamAccess } from './access.js?v=20261019.8';
import { initOwnerPanel } from './owner.js?v=20261019.8';
import { initAccount, openAccount, setScheduleAccess } from './account.js?v=20261211.compactmenu1';
import { isOwner, currentUser, canEditWorker, ensureWorkerSession, isAdmin, login, logout, watchAuth } from './auth.js?v=20261019.8';
import { ensureMonthRoster, moveEmployee, subscribeSchedule, monthId, updateSchedule, setAvailability, employeeAccess, bindEmployee, bindOwnerEmployee, addReceipt, deleteReceipt, removeBanquet, readReceipt } from './store.js?v=20261213.rosterfix1';
import { dutyName as getDutyName, shiftCount, toast } from './ui.js?v=20261220.dutyicons1';
import { withBusy, recordChange, changeJournal, clearChangeJournal } from './session.js?v=20261017.4';
import { compressReceipt } from './receipts.js?v=20261015.2';
import { exportHalfMonth as exportPNG } from './export.js?v=20261110.supra';
import { initScheduleLayout } from './schedule-layout.js?v=20261221.adaptive-viewport1';

// Keep the page controls unchanged; only the schedule surface adapts to the visible viewport.
initScheduleLayout();

function renderRoleBadge(user) {
  const badge = document.getElementById('role-badge');
  const label = isOwner(user) ? 'Власник' : isAdmin(user) ? 'Шеф' : '';
  badge.textContent = label;
  badge.hidden = !label;
  badge.dataset.role = isOwner(user) ? 'owner' : 'admin';
  document.body.dataset.owner = isOwner(user) ? 'true' : 'false';
  if (document.body.dataset.page === 'admin') document.title = label ? `KABINET — ${label}` : 'KABINET — Вхід';
}
const admin = document.body.dataset.page === 'admin';
const $ = id => document.getElementById(id);
const monthNames = ['Січень','Лютий','Березень','Квітень','Травень','Червень','Липень','Серпень','Вересень','Жовтень','Листопад','Грудень'];
const dayNames = ['Нд','Пн','Вт','Ср','Чт','Пт','Сб'];
let todayDate = new Date();
const notificationTarget = (()=>{try{const url=new URL(location.href),month=url.searchParams.get('month'),day=Number(url.searchParams.get('day')),endDay=Number(url.searchParams.get('endDay')),rawDays=url.searchParams.get('days');if(/^20\d\d-(0[1-9]|1[0-2])$/.test(month||'')&&Number.isInteger(day)&&day>0&&day<=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate())return{month,day,endDay:Number.isInteger(endDay)&&endDay>=day&&endDay<=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()?endDay:day,days:rawDays&&/^\d{1,2}(,\d{1,2})*$/.test(rawDays)?rawDays.split(',').map(Number).filter(d=>d>=1&&d<=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()):null};}catch{}return null;})();
let currentDate = notificationTarget ? new Date(Number(notificationTarget.month.slice(0,4)),Number(notificationTarget.month.slice(5,7))-1,1) : new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
let employees = [], banquets = {}, unsubscribe = null, generation = 0;
let stopViewerAccess=null,stopApprovalAccess=null,viewerMode=false;
let stopTeamAccess = null, accessGeneration = 0, boundEmployeeId = null;
let ready = false, allowed = false, loadError = false, initialScrollDone = false;
let activeColDay = null, activeRowEmpId = null, isRedDotMode = false;
let daySettingsStage = 'main';
let scheduleEditMode=false, scheduleEditBase=[], scheduleEditDraft=[], scheduleEditedCells=new Map();
let pendingAction = null, currentEditEmpId = null, currentEditDay = null, currentSettingsDay = null, currentReceiptDay = null;
const getDocId = () => monthId(currentDate);
const findEmployee = id => employees.find(e => String(e.id) === String(id));
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeId = value => escapeHTML(JSON.stringify(value));
const emptyMessage = () => loadError ? 'Не вдалося завантажити графік. Натисніть «Повторити».' : ready ? 'У цьому місяці ще немає працівників.' : '⏳ Завантаження графіка…';
const show = id => { $(id).style.display = 'flex'; };
const hide = id => { $(id).style.display = 'none'; };
function status(text, error = false) {
  const node = $('connection-status');
  node.querySelector('span').textContent = text;
  node.className = error ? 'error' : '';
  $('retry-load').hidden = !error;
  node.hidden = !text && !error;
}
function render() {
  $('month-label').textContent = `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  if (admin) renderAdmin(); else renderIndex();
}
let notificationFocusTimer;
function focusNotificationDay(day,endDay=day,days=null) {
  const wrapper=$('schedule-view');
  if(wrapper?.hidden) return;
  document.querySelectorAll('.notification-focus').forEach(node=>node.classList.remove('notification-focus'));
  const nodes=[...document.querySelectorAll('[data-day]')].filter(node=>days?.length?days.includes(Number(node.dataset.day)):Number(node.dataset.day)>=day&&Number(node.dataset.day)<=endDay);
  nodes.forEach(node=>node.classList.add('notification-focus'));
  const th=document.querySelector(`#header-row [data-day="${day}"]`);
  if(th) th.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});
  clearTimeout(notificationFocusTimer);
  notificationFocusTimer=setTimeout(()=>nodes.forEach(node=>node.classList.remove('notification-focus')),4200);
}
window.showScheduleView=()=>{closePersonalDayDialog();if($('schedule-view'))$('schedule-view').hidden=false;if($('personal-view'))$('personal-view').hidden=true;$('schedule-tab')?.setAttribute('aria-pressed','true');$('personal-tab')?.setAttribute('aria-pressed','false');document.body.classList.remove('personal-mode');};
window.showPersonalView=()=>{if($('schedule-view'))$('schedule-view').hidden=true;if($('personal-view'))$('personal-view').hidden=false;$('schedule-tab')?.setAttribute('aria-pressed','false');$('personal-tab')?.setAttribute('aria-pressed','true');document.body.classList.add('personal-mode');renderPersonalDashboard();};

let personalDayDialogReturnFocus = null;
let personalDayDialogTicket = 0;
function ensurePersonalDayDialog() {
  let overlay = $('personal-day-dialog');
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.id = 'personal-day-dialog';
  overlay.className = 'personal-day-dialog-overlay';
  overlay.hidden = true;
  overlay.innerHTML = '<section class="personal-day-dialog" role="dialog" aria-modal="true" aria-labelledby="personal-day-dialog-title"><button class="personal-day-dialog-close" type="button" aria-label="Закрити вікно">×</button><div class="personal-day-dialog-kicker">МІЙ ГРАФІК</div><h2 id="personal-day-dialog-title"></h2><div class="personal-day-dialog-content"></div></section>';
  document.body.append(overlay);
  overlay.addEventListener('click', event => {
    if (event.target === overlay || event.target.closest('.personal-day-dialog-close')) closePersonalDayDialog();
  });
  return overlay;
}
function closePersonalDayDialog() {
  const overlay = $('personal-day-dialog');
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  personalDayDialogTicket++;
  document.body.classList.remove('personal-day-dialog-open');
  personalDayDialogReturnFocus?.focus?.();
  personalDayDialogReturnFocus = null;
}
function appendPersonalDayCard(container, title, className = '') {
  const card = document.createElement('section');
  card.className = 'personal-day-detail-card' + (className ? ' ' + className : '');
  const heading = document.createElement('h3');
  heading.textContent = title;
  card.append(heading);
  container.append(card);
  return card;
}
function openPersonalDayDetails(day, employee, year, month, trigger) {
  if (!employee || !ready) return;
  const overlay = ensurePersonalDayDialog();
  const dialog = overlay.querySelector('.personal-day-dialog');
  const content = overlay.querySelector('.personal-day-dialog-content');
  const ticket = ++personalDayDialogTicket;
  personalDayDialogReturnFocus = trigger || document.activeElement;
  content.replaceChildren();
  const date = new Date(year, month, day);
  const monthName = monthNames[month].toLocaleLowerCase('uk-UA');
  $('personal-day-dialog-title').textContent = day + ' ' + monthName + ' ' + year;
  const hasFull = (employee.shifts || []).includes(day);
  const hasFirst = (employee.shiftsFirst || []).includes(day);
  const hasSecond = (employee.shiftsSecond || []).includes(day);
  const hasCabinetShift = hasFull || hasFirst || hasSecond;
  const isSoho = (employee.shiftsSoho || []).includes(day);
  const isSupra = (employee.shiftsSupra || []).includes(day);
  const event = banquets[day]?.active ? banquets[day] : null;
  const status = appendPersonalDayCard(content, 'Твій день', hasCabinetShift ? 'is-working' : isSoho || isSupra ? 'is-venue' : 'is-day-off');
  const statusText = document.createElement('p');
  statusText.className = 'personal-day-detail-status';
  if (hasCabinetShift) statusText.textContent = hasFull || (hasFirst && hasSecond) ? 'Робоча зміна' : hasFirst ? 'Робоча зміна · перша половина' : 'Робоча зміна · друга половина';
  else if (isSoho) statusText.textContent = 'Зміна в SOHO';
  else if (isSupra) statusText.textContent = 'Зміна в SUPRA';
  else statusText.textContent = 'Вихідний';
  status.append(statusText);
  if (hasCabinetShift) {
    const coworkers = employees.filter(candidate => {
      if (String(candidate.id) === String(employee.id)) return false;
      const full = (candidate.shifts || []).includes(day);
      const first = (candidate.shiftsFirst || []).includes(day);
      const second = (candidate.shiftsSecond || []).includes(day);
      if (hasFull || (hasFirst && hasSecond)) return full || first || second;
      if (hasFirst) return full || first;
      if (hasSecond) return full || second;
      return false;
    });
    const team = appendPersonalDayCard(content, 'Працюєш разом');
    if (coworkers.length) {
      const list = document.createElement('ul');
      list.className = 'personal-day-coworkers';
      coworkers.forEach(candidate => {
        const item = document.createElement('li');
        item.textContent = candidate.name;
        list.append(item);
      });
      team.append(list);
    } else {
      const empty = document.createElement('p');
      empty.className = 'personal-day-detail-muted';
      empty.textContent = 'Інших працівників на цю зміну не вказано.';
      team.append(empty);
    }
  }
  if (event?.type === 'cleaning') {
    const cleaning = appendPersonalDayCard(content, 'Подія дня', 'is-cleaning');
    const message = document.createElement('p');
    message.className = 'personal-day-detail-status';
    message.textContent = 'Генеральне прибирання';
    cleaning.append(message);
  } else if (event && hasCabinetShift) {
    const banquetCard = appendPersonalDayCard(content, 'Бенкет', 'is-banquet');
    const details = [event.time && 'Початок: ' + event.time, event.guests && 'Гостей: ' + event.guests, event.note].filter(Boolean);
    if (details.length) {
      const note = document.createElement('p');
      note.className = 'personal-day-detail-muted';
      note.textContent = details.join(' · ');
      banquetCard.append(note);
    }
    const photos = document.createElement('div');
    photos.className = 'personal-day-receipts';
    banquetCard.append(photos);
    const receiptIds = Array.isArray(event.receiptIds) ? event.receiptIds : [];
    if (receiptIds.length) receiptIds.forEach((id, index) => {
      const placeholder = document.createElement('div');
      placeholder.className = 'personal-day-receipt-placeholder';
      placeholder.textContent = 'Завантаження чеку ' + (index + 1) + '…';
      photos.append(placeholder);
      readReceipt(monthId(date), id).then(source => {
        if (ticket !== personalDayDialogTicket || !overlay.isConnected) return;
        if (typeof source !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(source)) throw new Error('Invalid receipt');
        const image = document.createElement('img');
        image.src = source;
        image.alt = 'Фото чеку ' + (index + 1);
        image.loading = 'lazy';
        image.className = 'personal-day-receipt-image';
        placeholder.replaceWith(image);
      }).catch(() => {
        if (ticket !== personalDayDialogTicket || !overlay.isConnected) return;
        placeholder.textContent = 'Не вдалося завантажити чек ' + (index + 1) + '.';
        placeholder.classList.add('is-error');
      });
    });
    const links = (event.links || []).filter(url => typeof url === 'string' && /^https:\/\//.test(url));
    links.forEach((url, index) => {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'personal-day-receipt-link';
      link.textContent = 'Відкрити чек ' + (index + 1) + ' ↗';
      photos.append(link);
    });
    if (!receiptIds.length && !links.length) {
      const empty = document.createElement('p');
      empty.className = 'personal-day-detail-muted';
      empty.textContent = 'Фото чеку ще не додано.';
      photos.append(empty);
    }
  }
  overlay.hidden = false;
  document.body.classList.add('personal-day-dialog-open');
  dialog.querySelector('.personal-day-dialog-close').focus();
}
document.addEventListener('keydown', event => {
  const overlay = $('personal-day-dialog');
  if (!overlay || overlay.hidden) return;
  if (event.key === 'Escape') { closePersonalDayDialog(); return; }
  if (event.key !== 'Tab') return;
  const dialog = overlay.querySelector('.personal-day-dialog');
  const focusable = [...dialog.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];
  if (!focusable.length) { event.preventDefault(); dialog.focus(); return; }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

function renderPersonalDashboard(){
  const monthLabel=`${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
  $('month-label-profile').textContent=monthLabel;
  $('month-label').textContent=monthLabel;
  const employee=employees.find(item=>String(item.id)===String(boundEmployeeId));
  const chart=$('personal-chart');
  chart.replaceChildren();
  if(!employee){
    $('personal-heading').textContent='Особиста статистика';
    $('personal-days').textContent='0';
    $('personal-soho').textContent='';
    $('personal-supra').textContent='';
    $('personal-breakdown').textContent='Працівника ще не прив’язано до облікового запису.';
    chart.setAttribute('aria-label','Немає прив’язаного працівника');
    return;
  }
  const year=currentDate.getFullYear(),month=currentDate.getMonth(),totalDays=new Date(year,month+1,0).getDate();
  const full=new Set(employee.shifts||[]),first=new Set(employee.shiftsFirst||[]),second=new Set(employee.shiftsSecond||[]),soho=new Set(employee.shiftsSoho||[]),supra=new Set(employee.shiftsSupra||[]);
  const count=full.size+(first.size+second.size)/2;
  $('personal-heading').textContent=`Особиста статистика · ${employee.name}`;
  $('personal-days').textContent=Number.isInteger(count)?String(count):count.toFixed(1).replace('.',',');
  $('personal-soho').textContent=soho.size?`+${soho.size} SOHO`:'';
  $('personal-supra').textContent=supra.size?`+${supra.size} SUPRA`:'';
  $('personal-breakdown').textContent=`${full.size} повних · ${first.size} перша половина · ${second.size} друга половина · ${soho.size} SOHO · ${supra.size} SUPRA`;
  chart.setAttribute('aria-label',`Календар змін за ${monthLabel}`);
  const offset=(new Date(year,month,1).getDay()+6)%7;
  for(let blank=0;blank<offset;blank++){
    const spacer=document.createElement('span');spacer.className='personal-day-spacer';spacer.setAttribute('aria-hidden','true');chart.append(spacer);
  }
  const today=new Date();
  for(let day=1;day<=totalDays;day++){
    const isCabinetShift=full.has(day)||first.has(day)||second.has(day);
    const isFull=full.has(day);
    const isHalf=!isFull&&(first.has(day)||second.has(day));
    const halfSide=first.has(day)?'first':second.has(day)?'second':null;
    const venue=soho.has(day)?'soho':supra.has(day)?'supra':null;
    const event=banquets[day];
    const isCleaning=!!event?.active&&event.type==='cleaning';
    const isPersonalBanquet=!!event?.active&&event.type!=='cleaning'&&isCabinetShift;
    const isToday=today.getFullYear()===year&&today.getMonth()===month&&today.getDate()===day;
    const stateClass=isCleaning?'is-cleaning':isPersonalBanquet?'is-banquet':venue?'is-'+venue:isFull?'is-full':isHalf?'is-half':'is-off';
    const cell=document.createElement('div');
    cell.className='personal-day '+stateClass+(isHalf?' is-half-'+halfSide:'')+(isToday?' is-today':'');
    const description=isCleaning?'генеральне прибирання для всіх':isPersonalBanquet?'бенкет у вашу зміну':venue==='soho'?'зміна SOHO':venue==='supra'?'зміна SUPRA':isFull?'повна зміна':isHalf?'половина зміни':'немає зміни';
    cell.setAttribute('aria-label',`${day} ${monthNames[month]}: ${description}${isToday?', сьогодні':''}, відкрити деталі дня`);
    cell.setAttribute('role','button');
    cell.tabIndex=0;
    cell.addEventListener('click',()=>openPersonalDayDetails(day,employee,year,month,cell));
    cell.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openPersonalDayDetails(day,employee,year,month,cell);}});
    const number=document.createElement('span');number.className='personal-day-number';number.textContent=String(day);cell.append(number);
    chart.append(cell);
  }
}

function installOwnerSelfBinding() {
  const panel=$('owner-panel');
  if (!panel || $('owner-self-binding')) return;
  const section=document.createElement('section');section.id='owner-self-binding';
  section.innerHTML='<h3>Моє ім’я в графіку</h3><p>Оберіть своє ім’я серед уже доданих працівників.</p><select id="owner-self-select" aria-label="Моє ім’я в графіку"></select><button id="owner-self-save" type="button">Прив’язати моє ім’я</button><p id="owner-self-status" role="status"></p>';
  panel.insertBefore(section,$('owner-requests'));
  $('owner-self-save').addEventListener('click',action(async()=>{
    if (!isOwner(currentUser())) return;
    const id=$('owner-self-select').value;
    if (!employees.some(e=>String(e.id)===id)) throw new Error('Оберіть ім’я.');
    await bindOwnerEmployee(employees.map(e=>e.id),id,currentUser().uid);
    boundEmployeeId=id;
    $('owner-self-status').textContent='Ваш акаунт прив’язано до обраного імені.';
  }));
}
function renderOwnerSelfBinding() {
  const section=$('owner-self-binding');if(!section)return;
  section.hidden=!isOwner(currentUser());
  const select=$('owner-self-select'),value=boundEmployeeId || select.value;
  select.replaceChildren(new Option('Оберіть ім’я',''));
  for(const e of employees)select.add(new Option(e.name,String(e.id)));
  if([...select.options].some(o=>o.value===value))select.value=value;
}

function closeAll() {
  closePersonalDayDialog();
  document.querySelectorAll('.modal-overlay').forEach(node => { node.style.display = 'none'; });
  pendingAction = null; currentEditEmpId = null; currentEditDay = null; currentSettingsDay = null; currentReceiptDay = null;
}
function clearPrivateContent() {
  for (const id of ['header-row','body-row','h-row','b-row','infoModalName','receiptImagesContainer','legacy-receipts','resultImageContainer']) {
    const node=$(id); if(node) {node.ticket=null;node.replaceChildren();}
  }
}
async function loadData() {
  unsubscribe?.();
  const ticket = ++generation;
  ready = false; loadError = false; employees = []; banquets = {}; closeAll(); render();
  if (!allowed) return;
  status('Підключення…');
  if (admin) {
    try { await ensureMonthRoster(getDocId()); }
    catch (error) {
      if (ticket !== generation) return;
      console.error(error); loadError = true; render();
      toast('Не вдалося перенести список із попереднього місяця. Можна додати працівників вручну.', 'error');
    }
    if (ticket !== generation || !allowed) return;
  }
  unsubscribe = subscribeSchedule(getDocId(), data => {
    if (ticket !== generation) return;
    employees = data.employees; banquets = data.banquets; ready = true; loadError = false;
    status(data.availabilityError ? 'Графік відкрито, але вихідні тимчасово недоступні (Firestore: availability).' : '', !!data.availabilityError); render(); renderOwnerSelfBinding(); if(admin)refreshOwnerUserDirectory();
    if($('personal-view')&&!$('personal-view').hidden)renderPersonalDashboard();
    if(!admin&&notificationTarget&&getDocId()===notificationTarget.month){focusNotificationDay(notificationTarget.day,notificationTarget.endDay,notificationTarget.days);history.replaceState(null,'',location.pathname+location.hash);}
    if (admin && currentSettingsDay !== null && $('daySettingsModal').style.display === 'flex') renderDaySettings();
    if (!admin && currentReceiptDay !== null && $('receiptModal').style.display === 'flex') renderWorkerReceipts();
  }, error => {
    if (ticket !== generation) return;
    console.error(error); ready = false; loadError = true; employees = []; banquets = {};
    closeAll(); render();
    const denied=error?.code==='permission-denied';
    const offline=error?.code==='unavailable' || (typeof navigator!=='undefined' && !navigator.onLine);
    const message=denied?`Firestore заборонив читання ${error.scheduleSource==='availability'?'заявок на вихідні (availability)':error.scheduleSource==='schedules'?'графіка (schedules)':'даних'}. Перевірте Rules у Firebase.`:offline?'Немає з’єднання з Firebase. Перевірте інтернет і повторіть.':`Не вдалося завантажити графік (${error?.code || 'невідома помилка'}).`;
    status(message,true);
    toast(message,'error');
  });
}
function action(fn) {
  return withBusy(async (...args) => {
    if (!ready || !allowed) return toast('Дочекайтеся завантаження графіка.', 'error');
    try { return await fn(...args); }
    catch (error) {
      console.error(error);
      toast(error.code === 'permission-denied' ? 'Немає дозволу. Адміністратор має прив’язати ваш код доступу до працівника.' : error.message || 'Не вдалося зберегти. Спробуйте ще раз.', 'error');
    }
  });
}
let draggedEmployee = null;
const saveEmployeeOrder = action(async (id, target, after, month) => {
  if (!admin) return;
  await moveEmployee(month, id, target, after);
  toast('Порядок працівників збережено');
});
window.moveEmployeeRow = (event, id, direction) => {
  event.stopPropagation();
  const index = employees.findIndex(e => String(e.id) === String(id));
  const target = employees[index + direction];
  if (index < 0 || !target) return;
  return saveEmployeeOrder(id, target.id, direction > 0, getDocId());
};
window.startEmployeeDrag = (event, id) => {
  if (!admin || !ready || !allowed || document.documentElement.dataset.saving) { event.preventDefault(); return; }
  draggedEmployee = {id, month: getDocId()};
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(id));
};
window.overEmployeeRow = event => {
  if (!draggedEmployee) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  const row = event.currentTarget;
  const after = event.clientY > row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2;
  row.classList.toggle('drop-after', after);
  row.classList.toggle('drop-before', !after);
};
window.leaveEmployeeRow = event => event.currentTarget.classList.remove('drop-before', 'drop-after');
window.endEmployeeDrag = () => {
  draggedEmployee = null;
  document.querySelectorAll('.drop-before,.drop-after').forEach(row => row.classList.remove('drop-before','drop-after'));
};
window.dropEmployeeRow = (event, target) => {
  event.preventDefault(); event.stopPropagation();
  const source = draggedEmployee;
  const rect = event.currentTarget.getBoundingClientRect();
  const after = event.clientY > rect.top + rect.height / 2;
  window.endEmployeeDrag();
  if (!source || source.month !== getDocId() || String(source.id) === String(target)) return;
  return saveEmployeeOrder(source.id, target, after, source.month);
};
window.changeMonth = dir => {
  if(scheduleEditMode)window.cancelScheduleEdit();
  currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + dir, 1);
  activeColDay = null; activeRowEmpId = null; initialScrollDone = false;
  document.querySelector('.table-wrapper').scrollLeft = 0;
  loadData();
};
window.closeModal = id => { hide(id); if (id === 'daySettingsModal') currentSettingsDay = null; if (id === 'receiptModal') currentReceiptDay = null; };
window.toggleRowHighlight = id => { activeRowEmpId = activeRowEmpId === id ? null : id; render(); };
window.toggleColHighlight = day => { activeColDay = activeColDay === day ? null : day; render(); };
window.showEmployeeInfo = (event, id) => {
  event?.stopPropagation(); const emp = findEmployee(id); if (!emp) return;
  currentEditEmpId = emp.id; window.toggleRowHighlight(emp.id);
  $('infoModalName').textContent = emp.name;
  const venueCount=(field,start,end)=>(emp[field]||[]).filter(day=>day>=start&&day<=end).length;
  const end = new Date(currentDate.getFullYear(), currentDate.getMonth()+1, 0).getDate();
  $('statFirstHalf').textContent=shiftCount(emp,1,15);
  $('statFirstSoho').textContent=venueCount('shiftsSoho',1,15)?`+${venueCount('shiftsSoho',1,15)}`:'';
  $('statFirstSupra').textContent=venueCount('shiftsSupra',1,15)?`+${venueCount('shiftsSupra',1,15)}`:'';
  $('statSecondLabel').querySelector('.shift-stat-label').textContent=`Зміни (16-${end}):`;
  $('statSecondHalf').textContent=shiftCount(emp,16,end);
  $('statSecondSoho').textContent=venueCount('shiftsSoho',16,end)?`+${venueCount('shiftsSoho',16,end)}`:'';
  $('statSecondSupra').textContent=venueCount('shiftsSupra',16,end)?`+${venueCount('shiftsSupra',16,end)}`:'';
  show('infoModal');
};
// The original pencil referenced an undefined editEmployee function.
window.editEmployee = (event, id) => window.showEmployeeInfo(event, id);

window.toggleRedDotMode = () => {
  if (!canEditWorker()) { openAccount(); return toast('Увійдіть і підтвердьте пошту, щоб редагувати вихідні.', 'error'); }
  if (!boundEmployeeId || !employees.some(employee => String(employee.id) === String(boundEmployeeId))) return toast('Адміністратор має прив’язати ваш обліковий запис до рядка працівника.', 'error');
  isRedDotMode = !isRedDotMode;
  $('redDotToggleBtn').className = 'mode-btn ' + (isRedDotMode ? 'on' : 'off');
  $('redDotToggleBtn').textContent = isRedDotMode ? '❌ Вийти з режиму редагування' : '🗓️ Поставити вихідний';
};
window.cancelRedDot = () => { hide('confirmModal'); pendingAction = null; };
window.executeRedDot = action(async () => {
  if (!pendingAction) return;
  if (!canEditWorker()) throw new Error('Увійдіть і підтвердьте пошту.');
  const { month, id, day, unavailable } = pendingAction;
  if (!isAdmin(currentUser()) && (!boundEmployeeId || String(id) !== String(boundEmployeeId))) throw new Error('Можна позначати вихідні лише у своєму рядку.');
  await setAvailability(month,id,day,unavailable);
  window.cancelRedDot(); toast('Вихідний збережено.');
});
window.handleCellClick = (id, day) => {
  if (!ready) return;
  // While editing, read the latest staged value so repeated taps act on the visible draft.
  const sourceEmployees = admin && scheduleEditMode ? scheduleEditDraft : employees;
  const emp = sourceEmployees.find(item => String(item.id) === String(id)); if (!emp) return;
  if (admin) {
    if(!scheduleEditMode){toast('Спочатку натисніть «Редагувати графік».','error');return;}
    const hasShift = shiftTypeForDay(emp, day) !== 'none';
    currentEditEmpId = emp.id; currentEditDay = day;
    if (hasShift) show('shiftModal'); else window.setShiftType('full');
  } else if (isRedDotMode && boundEmployeeId && String(emp.id) === String(boundEmployeeId)) {
    const removing = emp.unavail.includes(day);
    pendingAction = {month:getDocId(), id:emp.id, day, unavailable:!removing};
    $('confirmTitle').textContent = removing ? 'Скасувати вихідний?' : 'Додати вихідний?';
    $('confirmText').textContent = `${removing ? 'Прибрати' : 'Поставити'} червону крапку для ${emp.name} на ${day} ${monthNames[currentDate.getMonth()].toLowerCase()}?`;
    $('confirmBtn').textContent = removing ? 'Так, прибрати' : 'Так, додати';
    $('confirmBtn').className = 'modal-btn ' + (removing ? 'btn-danger' : 'btn-confirm');
    show('confirmModal');
  } else if (isRedDotMode) {
    toast(boundEmployeeId ? 'Можна позначати вихідні лише у своєму рядку.' : 'Адміністратор ще не прив’язав ваш обліковий запис до працівника.', 'error');
  }
};
function shiftTypeForDay(employee,day){
  if((employee.shifts||[]).includes(day))return 'full';
  if((employee.shiftsFirst||[]).includes(day))return 'first';
  if((employee.shiftsSecond||[]).includes(day))return 'second';
  if((employee.shiftsSoho||[]).includes(day))return 'soho';
  if((employee.shiftsSupra||[]).includes(day))return 'supra';
  return 'none';
}
function applyShiftType(employee,day,type){
  for(const key of ['shifts','shiftsFirst','shiftsSecond','shiftsSoho','shiftsSupra'])employee[key]=(employee[key]||[]).filter(value=>Number(value)!==Number(day));
  const field={full:'shifts',first:'shiftsFirst',second:'shiftsSecond',soho:'shiftsSoho',supra:'shiftsSupra'}[type];
  if(field)employee[field].push(Number(day));
}
window.startScheduleEdit=()=>{
  if(!admin||!ready||!isAdmin(currentUser()))return;
  scheduleEditBase=employees.map(e=>({...e,shifts:[...(e.shifts||[])],shiftsFirst:[...(e.shiftsFirst||[])],shiftsSecond:[...(e.shiftsSecond||[])],shiftsSoho:[...(e.shiftsSoho||[])],shiftsSupra:[...(e.shiftsSupra||[])]}));
  scheduleEditDraft=scheduleEditBase.map(e=>({...e,shifts:[...e.shifts],shiftsFirst:[...e.shiftsFirst],shiftsSecond:[...e.shiftsSecond],shiftsSoho:[...e.shiftsSoho],shiftsSupra:[...e.shiftsSupra]}));
  scheduleEditedCells.clear();scheduleEditMode=true;
  $('schedule-edit-start').hidden=true;$('schedule-edit-save').hidden=false;$('schedule-edit-cancel').hidden=false;
  $('schedule-edit-state').textContent='Режим редагування: зміни поки не збережені.';
  render();
};
window.cancelScheduleEdit=()=>{
  scheduleEditMode=false;scheduleEditBase=[];scheduleEditDraft=[];scheduleEditedCells.clear();
  if($('schedule-edit-start'))$('schedule-edit-start').hidden=false;
  if($('schedule-edit-save'))$('schedule-edit-save').hidden=true;
  if($('schedule-edit-cancel'))$('schedule-edit-cancel').hidden=true;
  if($('schedule-edit-state'))$('schedule-edit-state').textContent='';
  render();
};
window.saveScheduleEdit=action(async()=>{
  if(!scheduleEditMode||!scheduleEditedCells.size)return toast('Немає змін для збереження.','error');
  const month=getDocId(),changes=[...scheduleEditedCells.values()];
  const draftById=new Map(scheduleEditDraft.map(e=>[String(e.id),e]));
  const notices=[];
  const changedRecipients=new Set();
  for(const change of changes){
    const id=String(change.id);
    const base=scheduleEditBase.find(e=>String(e.id)===id);
    const next=draftById.get(id);
    if(!base||!next)throw new Error('Працівника вже немає у графіку.');
    const before=shiftTypeForDay(base,change.day);
    const after=shiftTypeForDay(next,change.day);
    if(before===after)continue;
    // Notify only real additions/removals; a shift-type adjustment is not an add/remove.
    if(before==='none'&&after!=='none'){
      notices.push({kind:'schedule-added',day:change.day,targetEmployeeIds:[id]});
      changedRecipients.add(id);
    }else if(before!=='none'&&after==='none'){
      notices.push({kind:'schedule-removed',day:change.day,targetEmployeeIds:[id]});
      changedRecipients.add(id);
    }
  }
  await updateSchedule(month,draft=>{
    for(const change of changes){
      const current=draft.employees.find(e=>String(e.id)===String(change.id));
      const base=scheduleEditBase.find(e=>String(e.id)===String(change.id));
      const next=draftById.get(String(change.id));
      if(!current||!base||!next)throw new Error('Склад працівників змінився. Скасуйте редагування та оновіть графік.');
      if(shiftTypeForDay(current,change.day)!==change.baseType)throw new Error('Цей день уже змінив інший адміністратор. Оновіть графік і повторіть.');
      applyShiftType(current,change.day,shiftTypeForDay(next,change.day));
    }
  });
  for(const day of new Set(changes.map(item=>item.day)))recordChange(month,'shifts',day);
  window.cancelScheduleEdit();
  if(notices.length) {
    try {const allRecipients=[...new Set(notices.flatMap(item=>item.targetEmployeeIds||[]))];const summary=await notifySchedule(month,notices,allRecipients);toast('Графік збережено. '+summary);}
    catch(error){toast('Графік збережено, але сповіщення не надіслано: '+(error.message||'помилка сервісу.'),'error');}
  } else toast('Графік збережено.');
});
window.setShiftType = action(async type => {
  if (!admin || !scheduleEditMode || currentEditEmpId === null || !currentEditDay) return;
  const id=String(currentEditEmpId),day=Number(currentEditDay);
  const employee=scheduleEditDraft.find(e=>String(e.id)===id);
  const base=scheduleEditBase.find(e=>String(e.id)===id);
  if(!employee||!base)throw new Error('Працівника вже видалено.');
  applyShiftType(employee,day,type);
  scheduleEditedCells.set(id+':'+day,{id,day,baseType:shiftTypeForDay(base,day)});
  hide('shiftModal');$('schedule-edit-state').textContent='Незбережених змін: '+scheduleEditedCells.size;
  render();
});
window.addEmployee = action(async () => {
  if (!admin) return;
  const name = $('newEmpName').value.trim();
  if (!name || name.length > 80) throw new Error('Введіть ім’я до 80 символів.');
  const id = crypto.randomUUID();
  await updateSchedule(getDocId(), draft => {
    if (draft.employees.some(e => e.name.toLocaleLowerCase('uk') === name.toLocaleLowerCase('uk'))) throw new Error('Таке ім’я вже існує.');
    draft.employees.push({id,name,shifts:[],shiftsFirst:[],shiftsSecond:[],shiftsSoho:[],shiftsSupra:[],unavail:[]});
  });
  $('newEmpName').value = '';
});
window.triggerEditName = action(async () => {
  const emp = findEmployee(currentEditEmpId); if (!admin || !emp) return;
  const name = prompt(`Редагування: ${emp.name}\n\nВведіть нове ім’я:`,emp.name)?.trim();
  if (!name || name === emp.name) return;
  if (name.length > 80) throw new Error('Ім’я має містити до 80 символів.');
  const id = emp.id;
  await updateSchedule(getDocId(),draft => {
    const target = draft.employees.find(e => String(e.id) === String(id));
    if (!target) throw new Error('Працівника вже видалено.');
    if (draft.employees.some(e => String(e.id)!==String(id) && e.name.toLocaleLowerCase('uk')===name.toLocaleLowerCase('uk'))) throw new Error('Таке ім’я вже існує.');
    target.name = name;
  });
  hide('infoModal');
});
window.triggerDeleteEmp = action(async () => {
  const emp = findEmployee(currentEditEmpId);
  if (!admin || !emp || !confirm(`Видалити працівника «${emp.name}» з цього місяця?`)) return;
  const id = emp.id;
  await updateSchedule(getDocId(),draft => {draft.employees = draft.employees.filter(e => String(e.id)!==String(id));});
  hide('infoModal');
});
window.editEmployeeAccess = action(async () => {
  const id = currentEditEmpId; if (!admin || id === null) return;
  const old = await employeeAccess(id);
  const uid = prompt('Код доступу працівника (порожнє поле вимикає редагування):', old);
  if (uid === null) return;
  if (uid.trim().length > 128) throw new Error('Неправильний код доступу.');
  await bindEmployee(id,uid); toast('Доступ оновлено.');
});

window.openDaySettings = day => {
  if (!admin || !ready) return;
  currentSettingsDay = day; daySettingsStage='main';
  $('daySettingsTitle').textContent = `Налаштування: ${day} ${monthNames[currentDate.getMonth()].toLowerCase()}`;
  renderDaySettings(); show('daySettingsModal');
};
window.toggleColFromSettings = () => { window.toggleColHighlight(currentSettingsDay); hide('daySettingsModal'); currentSettingsDay = null; };
window.handleHeaderClick = day => {
  if (!ready) return;
  if (!banquets[day]?.active) return window.toggleColHighlight(day);
  currentReceiptDay = day;
  $('receiptDate').textContent = `${day} ${monthNames[currentDate.getMonth()].toLowerCase()} ${currentDate.getFullYear()}`;
  $('receiptModal').querySelector('h3').textContent=banquets[day].type==='cleaning'?'🧹 ГЕНЕРАЛЬНЕ ПРИБИРАННЯ':'🎉 БЕНКЕТ';
  renderWorkerReceipts(); show('receiptModal');
};
window.toggleColFromReceipt = () => { window.toggleColHighlight(currentReceiptDay); hide('receiptModal'); currentReceiptDay = null; };
function renderWorkerReceipts() {
  const b = banquets[currentReceiptDay];
  renderPhotos($('receiptImagesContainer'),getDocId(),currentReceiptDay,b,false);
}
window.showBanquetChoices = () => { daySettingsStage='banquet'; renderDaySettings(); };
window.showDayMainActions = () => { daySettingsStage='main'; renderDaySettings(); };
window.chooseDayEvent = type => {
  if(type==='banquet')return window.showBanquetChoices();
  if(type==='cleaning')return window.markCleaning();
};
function renderDaySettings() {
  const day=currentSettingsDay,b=banquets[day],container=$('banquetContainer');
  if(!day)return;
  container.replaceChildren();
  const file=document.createElement('input');
  file.type='file'; file.id='banquetFile'; file.accept='image/*'; file.multiple=true; file.hidden=true;
  file.addEventListener('change',event=>window.handleBanquetUpload(event));
  container.append(file);
  const actions=document.createElement('div'); actions.className='day-action-list';container.append(actions);
  const button=(label,color,click)=>{
    const el=document.createElement('button');el.type='button';el.className='day-action-btn '+color;el.textContent=label;el.onclick=click;actions.append(el);return el;
  };
  const active=!!b?.active, type=b?.type==='cleaning'?'cleaning':'banquet';
  const highlighting=activeColDay===day;
  if(daySettingsStage==='banquet'){
    const text=document.createElement('p');text.className='day-action-note';text.textContent='Як додати бенкет?';actions.append(text);
    button('📸 Додати фото чеку','gold',()=>file.click());
    button('🎉 Виділити бенкет без чеку','gold',()=>window.markBanquetNoPhoto());
    button('← Назад','neutral',()=>window.showDayMainActions());
  }else{
    button(highlighting?'🟩 Зняти виділення стовпця':'🟩 Виділити стовпець','green',()=>window.toggleColFromSettings());
    if(active){
      const msg=document.createElement('p');msg.className='day-action-note';msg.textContent=type==='cleaning'?'🧹 Заплановано генеральне прибирання':'🎉 Заплановано бенкет';actions.append(msg);
      if(type==='banquet'){
         button('📸 Додати фото чеку','gold',()=>file.click());
         button('🔔 Надіслати сповіщення повторно','neutral',()=>window.shareBanquet());
       }
      button('🗑 Скасувати '+(type==='cleaning'?'генеральне прибирання':'бенкет'),'danger',()=>window.deleteBanquet());
      if(type==='cleaning')button('🎉 Додати бенкет','gold',()=>{if(confirm('Замінити прибирання на бенкет?'))window.showBanquetChoices();});
      else button('🧹 Додати генеральне прибирання','pink',()=>{if(confirm('Замінити бенкет на прибирання? Фото чеків цього бенкету буде від’єднано.'))window.markCleaning();});
    }else{
      button('🎉 Додати бенкет','gold',()=>window.showBanquetChoices());
      button('🧹 Додати генеральне прибирання','pink',()=>window.markCleaning());
    }
  }
  const photos=document.createElement('div');photos.id='legacy-receipts';container.append(photos);
  if(active&&type==='banquet')renderPhotos(photos,getDocId(),day,b,true);
}

function renderPhotos(container,month,day,banquet,editable) {
  const ticket = {}; container.ticket = ticket; container.replaceChildren();
  const ids = banquet?.receiptIds || [];
  if (!ids.length && !(banquet?.links || []).length) {
    container.textContent = banquet?.active ? 'Бенкет активний (фото чеків немає).' : '';
    return;
  }
  ids.forEach((id,index) => {
    const card = document.createElement('div'); card.style.cssText='position:relative;padding:10px;margin-bottom:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-body)';
    card.textContent = 'Завантаження фото…'; container.append(card);
    readReceipt(month,id).then(source => {
      if (!container.isConnected || container.ticket !== ticket) return;
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(source)) throw new Error('Неправильний формат фото.');
      const img = new Image(); img.src=source; img.alt=`Чек ${index+1}`; img.className='receipt-photo'+(editable?'':' receipt-full');
      img.onclick = () => img.classList.toggle('receipt-full'); card.replaceChildren(img);
      if (editable) {
        const button=document.createElement('button'); button.textContent='X';button.setAttribute('aria-label','Видалити фото');button.style.cssText='position:absolute;top:5px;right:5px;background:#e74c3c;color:white;border:none;border-radius:50%;width:30px;height:30px;font-weight:bold;cursor:pointer';
        button.onclick=action(async()=>{if(confirm('Видалити це фото?')){await deleteReceipt(month,day,id);recordChange(month,'banquets',day)}});card.append(button);
      }
    }).catch(()=>{ if(container.ticket===ticket && container.isConnected) {card.textContent='Фото недоступне. ';const retry=document.createElement('button');retry.textContent='Повторити';retry.onclick=()=>renderPhotos(container,month,day,banquet,editable);card.append(retry);} });
  });
  for (const url of banquet?.links || []) {
    if (!/^https:\/\//.test(url)) continue;
    const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Відкрити чек ↗';link.className='modal-btn';container.append(link);
  }
}

// Only shifts physically worked in this cabinet count for banquet notifications.
// SOHO and SUPRA are shifts at other venues and must never be included.
function cabinetShiftEmployeeIds(day) {
  const targetDay=Number(day);
  return employees
    .filter(employee=>['shifts','shiftsFirst','shiftsSecond'].some(field=>
      Array.isArray(employee[field])&&employee[field].some(value=>Number(value)===targetDay)
    ))
    .map(employee=>String(employee.id))
    .filter(Boolean);
}

window.shareBanquet = action(async () => {
  const day=Number(currentSettingsDay),month=getDocId(),banquet=banquets[day];
  if(!allowed || !isAdmin(currentUser()) || !day || !banquet?.active || banquet.type==='cleaning')return;
  try {
    const recipients=cabinetShiftEmployeeIds(day);
    const summary=await notifySchedule(month,[{kind:'banquet',day}],recipients);
    toast(summary);
  } catch(error) { toast(error.message||'Не вдалося сповістити команду.','error'); }
});

async function notifyTeamEvent(month,kind,day) {
  try {
    const recipients=['banquet','cancel-banquet'].includes(kind)?cabinetShiftEmployeeIds(day):undefined;
    const summary=await notifySchedule(month,[{kind,day}],recipients);
    toast(summary);
  } catch(error) {
    toast('Подію збережено, але push не надіслано: '+(error.message||'помилка сервісу сповіщень.'),'error');
  }
}
window.markBanquetNoPhoto = action(async () => {
  const month=getDocId(),day=currentSettingsDay;if(!admin || !day)return;
  await updateSchedule(month,draft=>{draft.banquets[day]={...(draft.banquets[day]||{}),active:true,type:'banquet'};});
  recordChange(month,'banquets',day,'banquet');daySettingsStage='main';
  await notifyTeamEvent(month,'banquet',Number(day));
});
window.markCleaning = action(async () => {
  const month=getDocId(),day=currentSettingsDay;if(!admin||!day)return;
  await updateSchedule(month,draft=>{draft.banquets[day]={active:true,type:'cleaning',note:'',links:[],receiptIds:[],time:'',guests:null};});
  daySettingsStage='main';recordChange(month,'banquets',day,'cleaning');toast('Генеральне прибирання додано.');
  await notifyTeamEvent(month,'cleaning',Number(day));
});
window.deleteBanquet = action(async () => {
  const month=getDocId(),day=currentSettingsDay;
  if (!admin || !day || !confirm(`Скасувати ${banquets[day]?.type==='cleaning'?'генеральне прибирання':'бенкет'} повністю?`)) return;
  const oldType=banquets[day]?.type==='cleaning'?'cleaning':'banquet';await removeBanquet(month,day);recordChange(month,'banquets',day,oldType);
  await notifyTeamEvent(month,oldType==='cleaning'?'cancel-cleaning':'cancel-banquet',Number(day));
});
window.handleBanquetUpload = action(async event => {
  const files=[...event.target.files],month=getDocId(),day=currentSettingsDay;
  if (!admin || !day || !files.length)return;
  if (files.length+(banquets[day]?.receiptIds?.length||0)>8) throw new Error('До одного бенкету можна додати не більше 8 фото.');
  let saved=0;
  try {
    // Compress before creating a banquet: an invalid first file must not create an empty event.
    for (const file of files) {
      const image=await compressReceipt(file);
      if (!saved && (!banquets[day]?.active || banquets[day]?.type==='cleaning')) {
        await updateSchedule(month,draft=>{draft.banquets[day]={...(draft.banquets[day]?.type==='cleaning'?{}:draft.banquets[day]||{}),active:true,type:'banquet'};});
        await notifyTeamEvent(month,'banquet',Number(day));
      }
      await addReceipt(month,day,image);saved++;recordChange(month,'banquets',day);
    }
    daySettingsStage='main';toast(`Збережено фото: ${saved}.`);
  } catch(error) {throw new Error(`Збережено фото: ${saved}. ${error.message || 'Помилка завантаження.'}`);}
  finally {event.target.value='';}
});
const noticeTitles={'schedule-added':'Графік додано',schedule:'Графік змінено',banquet:'Додано Бенкет',cleaning:'Додано генеральне прибирання','cancel-banquet':'Бенкет скасовано','cancel-cleaning':'Генеральне прибирання скасовано'};
function noticeText(n) {
  const month=String(currentDate.getMonth()+1).padStart(2,'0');
  if(n.kind==='schedule' && n.endDay && n.endDay>n.day) return 'Графік змінено з '+String(n.day).padStart(2,'0')+'.'+month+' по '+String(n.endDay).padStart(2,'0')+'.'+month+'.';
  const date=n.kind==='schedule-added'?monthNames[currentDate.getMonth()].toLowerCase()+' '+String(n.day).padStart(2,'0')+'-'+String(n.endDay).padStart(2,'0'):String(n.day).padStart(2,'0')+'.'+month;
  return noticeTitles[n.kind]+' '+(n.kind==='schedule-added'?'на ':'')+date+'.';
}
function openNoticeEditor(notices,month,fromJournal=false) {
 const modal=$('notice-editor-modal'),list=$('notice-editor-list'),send=$('notice-editor-send');
 const selected=notices.map((notice,i)=>({...notice,selectionId:i}));
 let showAll=false;
 function redraw(){
   list.replaceChildren();
   const visible=showAll?selected:selected.slice(0,3);
   for(const item of visible){
     const row=document.createElement('div');row.className='notice-editor-item';
     const label=document.createElement('span');label.textContent=noticeText(item);
     const remove=document.createElement('button');remove.type='button';remove.textContent='✕';remove.setAttribute('aria-label','Прибрати: '+noticeText(item));
     remove.addEventListener('click',()=>{const i=selected.indexOf(item);if(i!==-1)selected.splice(i,1);redraw();});
     row.append(label,remove);list.append(row);
   }
   if(selected.length>3){
     const more=document.createElement('button');more.type='button';more.className='text-button';more.textContent=showAll?'Згорнути список':'Показати всі дії ('+selected.length+')';
     more.addEventListener('click',()=>{showAll=!showAll;redraw();});list.append(more);
   }
   send.disabled=!selected.length;
   $('notice-editor-count').textContent=selected.length?`Пунктів: ${selected.length}. Одне push-повідомлення.`:'Немає вибраних змін.';
 }
 redraw();modal.hidden=false;
 $('notice-editor-cancel').onclick=()=>{modal.hidden=true;};
 send.onclick=action(async()=>{
   if(!selected.length)return;
   const chosen=selected.map(({selectionId,...item})=>item);
   const summary=await notifySchedule(month,chosen);
   modal.hidden=true;
   if(fromJournal && /^Передано службі сповіщень: [1-9]\\d*\\. Помилок: 0\\./.test(summary)){
     clearChangeJournal(month);
   }
   toast(summary);
 });
}
window.notifyNewSchedule = action(async half => {
  if(!admin || !isAdmin(currentUser()))return;
  const month=getDocId(),day=half===1?1:16,endDay=half===1?15:new Date(currentDate.getFullYear(),currentDate.getMonth()+1,0).getDate();
  openNoticeEditor([{kind:'schedule-added',day,endDay}],month);
});
window.notifyTeam = action(async () => {
  if (!allowed || !isAdmin(currentUser())) return;
  const journal=changeJournal(getDocId()),notices=[];
  const shiftDays=[...journal.shifts].map(Number).filter(Number.isInteger).sort((a,b)=>a-b);
  for(let i=0;i<shiftDays.length;){
    const start=shiftDays[i];let end=start;
    while(i+1<shiftDays.length && shiftDays[i+1]===end+1){i++;end=shiftDays[i];}
    notices.push({kind:'schedule',day:start,...(end>start?{endDay:end}:{})});i++;
  }
  for(const [day,oldType] of journal.banquets){const event=banquets[day];notices.push({kind:event?.active?(event.type==='cleaning'?'cleaning':'banquet'):(oldType==='cleaning'?'cancel-cleaning':'cancel-banquet'),day:Number(day)});}
  const unique=[...new Map(notices.map(item=>[`${item.kind}:${item.day}`,item])).values()].sort((a,b)=>b.day-a.day);
  if(!unique.length)return toast('Немає нових змін для сповіщення.','error');
  openNoticeEditor(unique,getDocId(),true);
});
window.exportViewerSchedule = action(async half => {
  if(!viewerMode)return;
  await exportPNG(currentDate,{employees,banquets},half);
});
window.exportHalfMonth = action(async (event,half) => {
  await exportPNG(currentDate,{employees,banquets},half,{container:$('resultImageContainer'),modal:$('resultModal')});
});
$('retry-load').addEventListener('click',()=>{ if(allowed)loadData();else startWorker(); });
initPush();
if(admin){
  $('admin-tools-close')?.addEventListener('click',()=>{
    const panel=$('admin-tools-panel');
    if(panel){panel.open=false;panel.querySelector('summary')?.focus();}
  });
}
if (admin) {
  initOwnerPanel(); initUserDirectory(()=>employees); installOwnerSelfBinding();
  let stopOwnerBinding=null;
  watchAuth(user=>{
    stopOwnerBinding?.();stopOwnerBinding=null;
    if(isOwner(user))stopOwnerBinding=watchTeamAccess(user,(linked,id)=>{
      boundEmployeeId=linked?id:null;
      if(linked && $('owner-self-select') && [...$('owner-self-select').options].some(option=>option.value===String(id))) $('owner-self-select').value=String(id);
    });
  });
  $('newEmpName').maxLength=80;
  $('newEmpName').addEventListener('keydown',event=>{if(event.key==='Enter')window.addEmployee();});
  $('login-form').addEventListener('submit',async event=>{
    event.preventDefault();$('login-submit').disabled=true;$('login-error').textContent='';
    try{const user=await login($('login-email').value,$('login-password').value);if(!isAdmin(user)){await logout();throw new Error('Цей обліковий запис не має прав адміністратора.');}}
    catch(error){$('login-error').textContent=error.code?'Не вдалося увійти. Перевірте пошту, пароль і з’єднання.':error.message;}
    finally{$('login-submit').disabled=false;$('login-password').value='';}
  });
  $('logout').addEventListener('click',()=>{window.location.assign(new URL('index.html',location.href).href);});
  let lastAdminSession=null;
  watchAuth(user=>{const nextAllowed=isAdmin(user),sessionKey=`${user?.uid||'guest'}:${nextAllowed}`;if(lastAdminSession===sessionKey)return;lastAdminSession=sessionKey;const authLoading=$('admin-auth-loading');if(authLoading)authLoading.hidden=true;renderRoleBadge(user);allowed=nextAllowed;setPushAccess(allowed);unsubscribe?.();generation++;closeAll();employees=[];banquets={};ready=false;$('admin-panel').hidden=!allowed;$('login-panel').hidden=allowed;if(!allowed)clearPrivateContent();if(allowed){loadData();syncTeamAccess().catch(()=>toast('Для доступу працівників опублікуйте нові Rules та перезавантажте адмінку.','error'));}});
} else {
  initAccount();
  $('copy-access').addEventListener('click',async()=>{
    if (!canEditWorker()) return openAccount();
    const user=currentUser();
    try { await navigator.clipboard.writeText(user.uid); toast('Код скопійовано. Передайте адміністратору.'); }
    catch { prompt('Скопіюйте код і передайте адміністратору:',user.uid); }
  });
  let lastWorkerAuthUid=null,lastWorkerAdmin=null;
  watchAuth(user=>{
    const authUid=user?.uid||null,adminRole=isAdmin(user);
    if(authUid===lastWorkerAuthUid&&adminRole===lastWorkerAdmin)return;
    lastWorkerAuthUid=authUid;lastWorkerAdmin=adminRole;
    renderRoleBadge(user);
    stopTeamAccess?.();stopViewerAccess?.();stopApprovalAccess?.();viewerMode=false;const ticket=++accessGeneration;
    let accountApproved=false,teamLinked=false,linkedEmployee=null,viewerLinked=false,lastAccessKey=null;
    const refreshAccess=()=>{
      if(ticket!==accessGeneration||isAdmin(user))return;
      const viewerAllowed=accountApproved&&viewerLinked&&!teamLinked;
      const workerAllowed=accountApproved&&teamLinked;
      viewerMode=viewerAllowed;
      applyAccess(workerAllowed||viewerAllowed,workerAllowed?linkedEmployee:null);
    };
    const applyAccess = (access, employeeId = null) => {
      if(ticket!==accessGeneration)return;
      const accessKey=`${access}:${access?employeeId??'viewer':'none'}:${viewerMode}`;
      if(lastAccessKey===accessKey)return;
      lastAccessKey=accessKey;
      unsubscribe?.();generation++;closeAll();ready=false;allowed=access;
      boundEmployeeId=access?employeeId:null;
      employees=[];banquets={};isRedDotMode=false;
      $('redDotToggleBtn').className='mode-btn off';
      $('redDotToggleBtn').textContent='🗓️ Поставити вихідний';
      $('private-schedule').hidden=!access;
      $('viewer-export').hidden=!access || !viewerMode;
      $('redDotToggleBtn').hidden=viewerMode;
      $('personal-tab').hidden=viewerMode;
      if(viewerMode)window.showScheduleView();
      document.querySelectorAll('[data-schedule-only]').forEach(node=>node.hidden=!access);
      setScheduleAccess(access);
      setPushAccess(access || (!!user && !user.isAnonymous));
      if(access)loadData();else clearPrivateContent();
    };
    applyAccess(false);
    if(isAdmin(user)) {
      applyAccess(true);
      stopTeamAccess=watchTeamAccess(user,(linked,id)=>{
        if(ticket!==accessGeneration)return;
        boundEmployeeId=linked?id:null;
        if($('personal-view')&&!$('personal-view').hidden)renderPersonalDashboard();
      });
    } else {
      stopTeamAccess=watchTeamAccess(user,(linked,id)=>{teamLinked=linked;linkedEmployee=id;refreshAccess();});
      stopViewerAccess=watchViewerAccess(user,enabled=>{viewerLinked=enabled;refreshAccess();});
      stopApprovalAccess=watchMyApproval(user,approved=>{accountApproved=approved;refreshAccess();});
    }
  });
}
async function startWorker(){render();try{await ensureWorkerSession();}catch(error){loadError=true;render();status('Не вдалося підключитися. Перевірте інтернет.',true);}}
let lastRecoveryAt=0;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&allowed&&!ready&&Date.now()-lastRecoveryAt>12000){lastRecoveryAt=Date.now();loadData();}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const tools=$('admin-tools-panel');if(tools?.open){tools.open=false;tools.querySelector('summary')?.focus();}closeAll();}});
function nameInitials(name) {
  return Array.from(String(name || '').replace(/[^\p{L}\p{N}]/gu, '')).slice(0, 2).join('').toUpperCase();
}
function dayHeaderMarkup(day, dayIndex, thClass, duty, banquetLabel, clickHandler) {
  const parts = String(duty || '').trim().split(/\s+/);
  const dutyIcon = parts.shift() || '';
  const dutyLabel = parts.join(' ');
  const dutyFiles = { '🧽': 'tables.webp', '💨': 'hood.webp', '🍟': 'fryer.webp' };
  const dutyImage = dutyFiles[dutyIcon]
    ? `<img src="assets/icons/${dutyFiles[dutyIcon]}" alt="${escapeHTML(dutyLabel)}" width="36" height="36" style="width:36px;height:36px;object-fit:contain;display:block;margin:0 auto" loading="eager">`
    : escapeHTML(dutyIcon);
  return `<th data-day="${day}" class="${thClass}" style="min-width:50px;cursor:pointer" onclick="${clickHandler}(${day})">
    <div class="schedule-day-header">
      <span class="schedule-day-number">${day}</span>
      <span class="schedule-day-name">${dayNames[dayIndex]}</span>
      <span class="schedule-duty-icon" aria-hidden="true">${dutyImage}</span>
      <span class="duty-text">${escapeHTML(dutyLabel)}</span>
      <span class="schedule-event-slot">${banquetLabel}</span>
    </div>
  </th>`;
}

    function renderIndex() {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const head = document.getElementById('header-row');
        const body = document.getElementById('body-row');
        
        let headHtml = '<th>Ім\'я</th>';
        for(let i=1; i<=daysInMonth; i++) {
            const dayIndex = new Date(year, month, i).getDay();
            const isWeekend = (dayIndex === 0 || dayIndex === 6);
            const isToday = (year === todayDate.getFullYear() && month === todayDate.getMonth() && i === todayDate.getDate());
            const dayEvent = banquets[i]?.active ? banquets[i] : null;
            const isBanquet = !!dayEvent;
            const duty = getDutyName(year, month, i);
            
            let thClass = isWeekend ? 'weekend' : '';
            if (isToday) thClass += ' current-day-th';
            if (isBanquet) thClass += ' event-day-th';
            if (isBanquet) thClass += dayEvent.type==='cleaning' ? ' cleaning-th' : ' banquet-th';
            else if ((isBanquet && dayEvent.type !== 'cleaning') || activeColDay === i) thClass += ' highlight-col';
            
            let banquetLabel = isBanquet ? `<span class="${dayEvent.type==='cleaning'?'cleaning-label':'banquet-label'}" title="${dayEvent.type==='cleaning'?'Генеральне прибирання':'Бенкет'}">${dayEvent.type==='cleaning'?'ГЕН.':'БЕНК.'}</span>` : '';

            headHtml += dayHeaderMarkup(i, dayIndex, thClass, duty, banquetLabel, 'handleHeaderClick');
        }
        head.innerHTML = headHtml;

        if (employees.length === 0) {
            body.innerHTML = `<tr><td colspan="${daysInMonth + 1}" style="padding: 30px; text-align: center; color: #888; font-weight: bold;">${emptyMessage()}</td></tr>`;
            return;
        }

        const displayedEmployees = scheduleEditMode ? scheduleEditDraft : employees;
        body.innerHTML = displayedEmployees.map((emp, index) => {
            const isLastRow = (index === employees.length - 1);
            const isRowHighlighted = (activeRowEmpId === emp.id);
            const worksOnActiveDay = activeColDay && (emp.shifts.includes(activeColDay) || emp.shiftsFirst.includes(activeColDay) || emp.shiftsSecond.includes(activeColDay) || (emp.shiftsSoho||[]).includes(activeColDay) || (emp.shiftsSupra||[]).includes(activeColDay));
            
            return `<tr class="${isRowHighlighted ? 'highlight-row' : ''}">
                <td onclick="showEmployeeInfo(event, ${safeId(emp.id)})" class="${worksOnActiveDay ? 'highlight-name' : ''}">${escapeHTML(emp.name)}</td>
                ${Array.from({length:daysInMonth}, (_, i) => {
                    const day = i + 1;
                    const isWeekend = (new Date(year, month, day).getDay() % 6 === 0);
                    const isToday = (year === todayDate.getFullYear() && month === todayDate.getMonth() && day === todayDate.getDate());
                    const isBanquet = (banquets[day] && banquets[day].active);
                    
                    let tdClass = isWeekend ? 'weekend' : '';
                    if (isToday) tdClass += ' current-day-td';
                    if (isToday && isLastRow) tdClass += ' current-day-td-bottom';
                    if (isBanquet) {
                        tdClass += banquets[day].type==='cleaning' ? ' cleaning-td' : ' banquet-td';
                        if (banquets[day].type !== 'cleaning' || activeColDay === day) tdClass += ' highlight-col';
                    } else if (activeColDay === day) tdClass += ' highlight-col';

                    let content = '';
                    if(emp.shifts.includes(day)) content = '<span class="shift-icon shift-full"></span>';
                    else if(emp.shiftsFirst.includes(day)) content = '<span class="shift-icon shift-first"></span>';
                    else if(emp.shiftsSecond.includes(day)) content = '<span class="shift-icon shift-second"></span>';
                    else if((emp.shiftsSoho||[]).includes(day)) content = '<span class="shift-soho">SOHO</span>';
                    else if((emp.shiftsSupra||[]).includes(day)) content = '<span class="shift-supra">SUPRA</span>';
                    if(emp.unavail.includes(day)) content += '<span class="unavailable">•</span>';
                    
                    return `<td data-day="${day}" class="${tdClass}" onclick="handleCellClick(${safeId(emp.id)}, ${day})">${content}</td>`;
                }).join('')}
            </tr>`;
        }).join('');

        if (!initialScrollDone && year === todayDate.getFullYear() && month === todayDate.getMonth()) {
            setTimeout(() => {
                const todayTh = document.querySelector('.current-day-th');
                if (todayTh) todayTh.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                initialScrollDone = true;
            }, 300);
        }
    }

    function renderAdmin() {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        // In batch-edit mode the table must render the draft, not the live Firebase snapshot.
        const displayEmployees = scheduleEditMode ? scheduleEditDraft : employees;

        const head = document.getElementById('h-row');
        const body = document.getElementById('b-row');
        
        let headHtml = '<th>Працівник</th>';
        for(let i=1; i<=daysInMonth; i++) {
            const dayIndex = new Date(year, month, i).getDay();
            const isWeekend = (dayIndex === 0 || dayIndex === 6);
            const isToday = (year === todayDate.getFullYear() && month === todayDate.getMonth() && i === todayDate.getDate());
            const dayEvent = banquets[i]?.active ? banquets[i] : null;
            const isBanquet = !!dayEvent;
            const duty = getDutyName(year, month, i);
            
            let thClass = isWeekend ? 'weekend' : '';
            if (isToday) thClass += ' current-day-th';
            if (isBanquet) thClass += ' event-day-th';
            if (isBanquet) thClass += dayEvent.type==='cleaning' ? ' cleaning-th' : ' banquet-th';
            else if ((isBanquet && dayEvent.type !== 'cleaning') || activeColDay === i) thClass += ' highlight-col';
            
            let banquetLabel = isBanquet ? `<span class="${dayEvent.type==='cleaning'?'cleaning-label':'banquet-label'}" title="${dayEvent.type==='cleaning'?'Генеральне прибирання':'Бенкет'}">${dayEvent.type==='cleaning'?'ГЕН.':'БЕНК.'}</span>` : '';

        headHtml += dayHeaderMarkup(i, dayIndex, thClass, duty, banquetLabel, 'openDaySettings');
        }
        head.innerHTML = headHtml;

        if (displayEmployees.length === 0) {
            body.innerHTML = `<tr><td colspan="${daysInMonth + 1}" style="padding: 30px; text-align: center; color: #888; font-weight: bold;">${emptyMessage()}</td></tr>`;
            return;
        }

        body.innerHTML = displayEmployees.map((emp, index) => {
            const isLastRow = (index === employees.length - 1);
            const isRowHighlighted = (activeRowEmpId === emp.id);
            const worksOnActiveDay = activeColDay && (emp.shifts.includes(activeColDay) || emp.shiftsFirst.includes(activeColDay) || emp.shiftsSecond.includes(activeColDay) || (emp.shiftsSoho||[]).includes(activeColDay) || (emp.shiftsSupra||[]).includes(activeColDay));
            
            return `<tr ondragover="overEmployeeRow(event)" ondragleave="leaveEmployeeRow(event)" ondrop="dropEmployeeRow(event, ${safeId(emp.id)})" class="${isRowHighlighted ? 'highlight-row' : ''}">
                <td onclick="showEmployeeInfo(event, ${safeId(emp.id)})" class="${worksOnActiveDay ? 'highlight-name' : ''}">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span>${escapeHTML(emp.name)}</span>
                        <span class="row-order-controls" onclick="event.stopPropagation()">
                            <button class="row-drag" draggable="true" ondragstart="startEmployeeDrag(event, ${safeId(emp.id)})" ondragend="endEmployeeDrag()" title="Перетягніть рядок або скористайтеся стрілками" aria-label="Перетягнути рядок ${escapeHTML(emp.name)}">⠿</button>
                            <button onclick="moveEmployeeRow(event, ${safeId(emp.id)}, -1)" ${index === 0 ? 'disabled' : ''} aria-label="Перемістити ${escapeHTML(emp.name)} вгору">↑</button>
                            <button onclick="moveEmployeeRow(event, ${safeId(emp.id)}, 1)" ${isLastRow ? 'disabled' : ''} aria-label="Перемістити ${escapeHTML(emp.name)} вниз">↓</button>
                        </span>
                        <button class="edit-btn" onclick="editEmployee(event, ${safeId(emp.id)})">✏️</button>
                    </div>
                </td>
                ${Array.from({length:daysInMonth}, (_, i) => {
                    const day = i + 1;
                    const isWeekend = (new Date(year, month, day).getDay() % 6 === 0);
                    const isToday = (year === todayDate.getFullYear() && month === todayDate.getMonth() && day === todayDate.getDate());
                    const isBanquet = (banquets[day] && banquets[day].active);
                    
                    let tdClass = isWeekend ? 'weekend' : '';
                    if (isToday) tdClass += ' current-day-td';
                    if (isToday && isLastRow) tdClass += ' current-day-td-bottom';
                    if (isBanquet) {
                        tdClass += banquets[day].type==='cleaning' ? ' cleaning-td' : ' banquet-td';
                        if (banquets[day].type !== 'cleaning' || activeColDay === day) tdClass += ' highlight-col';
                    } else if (activeColDay === day) tdClass += ' highlight-col';

                    let content = '';
                    if(emp.shifts.includes(day)) content = '<span class="shift-icon shift-full"></span>';
                    else if(emp.shiftsFirst.includes(day)) content = '<span class="shift-icon shift-first"></span>';
                    else if(emp.shiftsSecond.includes(day)) content = '<span class="shift-icon shift-second"></span>';
                    else if((emp.shiftsSoho||[]).includes(day)) content = '<span class="shift-soho">SOHO</span>';
                    else if((emp.shiftsSupra||[]).includes(day)) content = '<span class="shift-supra">SUPRA</span>';
                    if(emp.unavail.includes(day)) content += '<span class="unavail-marker">•</span>';
                    
                    return `<td data-day="${day}" class="${tdClass}" onclick="handleCellClick(${safeId(emp.id)}, ${day})">${content}</td>`;
                }).join('')}
            </tr>`;
        }).join('');

        if (!initialScrollDone && year === todayDate.getFullYear() && month === todayDate.getMonth()) {
            setTimeout(() => {
                const todayTh = document.querySelector('.current-day-th');
                if (todayTh) todayTh.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
                initialScrollDone = true;
            }, 300);
        }
    }
