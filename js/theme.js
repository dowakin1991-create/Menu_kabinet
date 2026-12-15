(() => {
  const root=document.documentElement;
  const page=document.body?.dataset.page==='admin'?'admin':'index';
  const key='kabinet-ui-theme-'+page;
  let saved='';
  try{saved=localStorage.getItem(key)||'';}catch{}
  root.dataset.theme=(saved==='light'||saved==='dark')?saved:(page==='admin'?'dark':'light');
  const header=document.querySelector('header');
  if(!header||header.querySelector('.ab-theme-toggle'))return;
  const button=document.createElement('button');
  button.type='button';button.className='ab-theme-toggle';
  button.setAttribute('aria-label','Змінити тему');button.title='Змінити тему';
  const current=()=>root.dataset.theme|| (page==='admin'?'dark':'light');
  const paint=()=>{button.textContent=current()==='dark'?'☀':'☾';button.setAttribute('aria-pressed',String(current()==='dark'));};
  button.addEventListener('click',()=>{const next=current()==='dark'?'light':'dark';root.dataset.theme=next;try{localStorage.setItem(key,next);}catch{}paint();});
  const month=header.querySelector('.month-selector');
  if(month)month.after(button);else header.append(button);
  paint();
})();