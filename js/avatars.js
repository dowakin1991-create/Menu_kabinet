import { getMyEmployeeId, saveMyAvatar, watchEmployeeAvatars } from "./user-directory.js?v=20261214.1";
import { watchAuth } from "./auth.js?v=20261015.2";

const root=document.getElementById("avatar-picker");
const status=document.getElementById("avatar-status");
const options=[...document.querySelectorAll(".avatar-option")];
let stopAvatars=null;
let generation=0;
let saving=false;

function selectAvatar(id){
  for(const button of options){
    const selected=button.dataset.avatar===id;
    button.classList.toggle("is-selected",selected);
    button.setAttribute("aria-pressed",String(selected));
  }
}
for(const button of options){
  const index=Number(button.dataset.avatar.replace("avatar-",""))-1;
  button.style.backgroundPosition=`${(index%5)*25}% ${Math.floor(index/5)*100}%`;
  button.addEventListener("click",async()=>{
    if(saving)return;
    saving=true;
    options.forEach(item=>item.disabled=true);
    status.textContent="Зберігаємо аватар…";
    try{
      await saveMyAvatar(button.dataset.avatar);
      selectAvatar(button.dataset.avatar);
      status.textContent="Аватар збережено. Він відображатиметься в графіку команди.";
    }catch(error){
      status.textContent=error.message||"Не вдалося зберегти аватар.";
    }finally{
      saving=false;
      options.forEach(item=>item.disabled=false);
    }
  });
}

watchAuth(user=>{
  const ticket=++generation;
  stopAvatars?.();stopAvatars=null;
  if(!user||user.isAnonymous){root.hidden=true;return;}
  status.textContent="Перевіряємо прив’язку до графіка…";
  getMyEmployeeId(user).then(employeeId=>{
    if(ticket!==generation)return;
    if(!employeeId){root.hidden=true;return;}
    root.hidden=false;
    status.textContent="Обери персонажа — його побачить уся команда.";
    stopAvatars=watchEmployeeAvatars(avatars=>{
      if(ticket!==generation)return;
      const record=avatars[employeeId];
      if(record?.uid===user.uid)selectAvatar(record.avatarId);
      else selectAvatar("");
    });
  }).catch(error=>{
    if(ticket!==generation)return;
    root.hidden=true;
    console.warn("Avatar profile unavailable:",error.code||error.message);
  });
});
