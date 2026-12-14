const root=document.documentElement;
const key="kabinet.theme";
const read=()=>{try{return localStorage.getItem(key)}catch{return null}};
const save=value=>{try{localStorage.setItem(key,value)}catch{}};
const system=()=>matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
const apply=value=>{
  const theme=value==="dark"||value==="light"?value:system();
  root.dataset.theme=theme;
  const button=document.getElementById("theme-toggle");
  if(button){button.textContent=theme==="dark"?"☀️":"🌙";button.setAttribute("aria-label",theme==="dark"?"Увімкнути світлу тему":"Увімкнути темну тему");button.title=button.getAttribute("aria-label");}
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta)meta.content=theme==="dark"?"#0d1721":"#eef3f8";
};
apply(read());
document.addEventListener("DOMContentLoaded",()=>{
  const button=document.getElementById("theme-toggle");
  if(button)button.addEventListener("click",()=>{const next=root.dataset.theme==="dark"?"light":"dark";save(next);apply(next);});
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{if(!read())apply(null);});
