// Сезонні теми. Вікно Великодня: before: 48 охопить і Великий піст; church: 'orthodox' | 'western' | 'both'
const EASTER = { before: 3, after: 3, church: 'both' };
const KEY = 'kabinet-season';
const NAMES = { auto:'Авто (за календарем)', off:'Вимкнено', christmas:'Різдвяна', valentine:'День Валентина', easter:'Великдень', halloween:'Хелловін' };
const GLYPHS = { christmas:['❄︎','•'], valentine:['♥︎'], easter:['❀','❦'], halloween:['🦇','🎃'] };

export function westernEaster(y) {
  const a=y%19, b=Math.floor(y/100), c=y%100, h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30;
  const l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7, m=Math.floor((a+11*h+22*l)/451), n=h+l-7*m+114;
  return new Date(y, Math.floor(n/31)-1, n%31+1);
}
export function orthodoxEaster(y) { // чинно для 1900–2099
  const d=(19*(y%19)+15)%30, n=d+(2*(y%4)+4*(y%7)-d+34)%7+114;
  return new Date(y, Math.floor(n/31)-1, n%31+1+13);
}
export function seasonFor(date) {
  const y=date.getFullYear(), md=(date.getMonth()+1)*100+date.getDate();
  if (md>=1220 || md<=107) return 'christmas';
  if (md>=210 && md<=216) return 'valentine';
  if (md>=1024 && md<=1102) return 'halloween';
  const day=Date.UTC(y,date.getMonth(),date.getDate());
  const easters=[];
  if (EASTER.church!=='western') easters.push(orthodoxEaster(y));
  if (EASTER.church!=='orthodox') easters.push(westernEaster(y));
  return easters.some(e => { const diff=(day-Date.UTC(y,e.getMonth(),e.getDate()))/864e5; return diff>=-EASTER.before && diff<=EASTER.after; }) ? 'easter' : 'off';
}

function start() {
  const read = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
  let mode = read(), shown;
  const layer = document.createElement('div');
  layer.id = 'season-layer'; layer.setAttribute('aria-hidden','true');
  document.body.append(layer);
  const apply = () => {
    const season = mode==='auto' || !NAMES[mode] ? seasonFor(new Date()) : mode;
    if (season===shown) return;
    shown = season; document.documentElement.dataset.season = season; layer.replaceChildren();
    if (season==='halloween') for (let i=0;i<2;i++) { const w=document.createElement('span'); w.className='web'; layer.append(w); }
    const set = GLYPHS[season]; if (!set) return;
    for (let i=0, n=season==='halloween'?6:18; i<n; i++) {
      const p=document.createElement('i'); p.textContent=set[i%set.length];
      p.style.cssText=`left:${(i*37)%100}%;font-size:${10+(i*7)%10}px;animation-duration:${11+(i*5)%9}s;animation-delay:-${(i*13)%19}s`;
      layer.append(p);
    }
  };
  const addSetting = () => {
    const panel = document.getElementById('account-panel');
    if (!panel || panel.querySelector('.season-setting')) return;
    const label=document.createElement('label'), select=document.createElement('select');
    label.className='season-setting'; label.append('Святкова тема', select);
    for (const [value,text] of Object.entries(NAMES)) select.add(new Option(text,value));
    select.value=mode;
    select.onchange=()=>{ mode=select.value; try { localStorage.setItem(KEY,mode); } catch {} apply(); };
    panel.append(label);
  };
  apply(); addSetting();
  const panel=document.getElementById('account-panel');
  if (panel) new MutationObserver(addSetting).observe(panel,{childList:true});
  document.addEventListener('visibilitychange', apply);
  setInterval(apply, 600000);

  // Анімації тільки на дію користувача, щоб синхронізація не спричиняла блимання
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const timing = { duration:280, easing:'cubic-bezier(.32,.72,0,1)' };
  document.addEventListener('click', e => {
    if (still.matches || !e.target.closest('#schedule th, .modal-btn, .day-action-btn')) return;
    setTimeout(() => document.querySelectorAll('#schedule .highlight-col').forEach(c => c.animate({opacity:[0,1]},{...timing,pseudoElement:'::after'})), 30);
  });
  const month=document.getElementById('month-label');
  if (month) new MutationObserver(() => {
    if (!still.matches) document.querySelector('.table-wrapper')?.animate([{opacity:.25,transform:'translateX(12px)'},{opacity:1,transform:'none'}],timing);
  }).observe(month,{childList:true,characterData:true,subtree:true});
}
if (typeof document !== 'undefined') start();
