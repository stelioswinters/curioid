(()=>{
  'use strict';
  const allowed=new Set(['vanta-deck','devtoys']);
  let requested='vanta-deck';
  try { requested=decodeURIComponent(location.hash.slice(1)||'vanta-deck'); }
  catch (_) { requested='vanta-deck'; }
  const active=allowed.has(requested)?requested:'vanta-deck';
  document.body.dataset.app=active;
  document.title=active==='devtoys'?'GLITCHYARD | CURIOID Developer Tools':'VANTA DECK | CURIOID Tools';
  const section=document.querySelector(`[data-studio-app="${active}"]`);
  if(section)section.hidden=false;
  const sources={ 'vanta-deck':'apps/creative/vanta-deck-app.js', 'devtoys':'apps/creative/glitchyard-app.js' };
  const sri={'apps/creative/vanta-deck-app.js':'sha384-oP98QFsJCASXbiV5ISLkOg3UVO9EqpOTj/DgHRBMmdxbw35OM82vVaNyGib9Zrsz','apps/creative/glitchyard-app.js':'sha384-bVDnhQrjGI6moCuw23im1JRg49CxTL3tnPkNcn5E8xNrtZFV1gpqUKoueUjyVr1T'};
  const showFailure=(message)=>{const host=(active==='devtoys'?document.getElementById('studio-glitchyard-mount'):section)||section||document.body;const box=document.createElement('div');box.setAttribute('role','alert');box.style.cssText='margin:24px;padding:18px;border:1px solid #b45309;border-radius:12px;background:#241b13;color:#ffdfad;font:14px/1.55 system-ui';box.textContent='This studio could not start. '+message+' Refresh the page after the current release files have finished deploying.';host.replaceChildren(box);};
  function loadLocalScript(file,integrity){return new Promise((resolve,reject)=>{if(!/^sha384-[A-Za-z0-9+/]+={0,2}$/.test(integrity||''))return reject(new Error('The release integrity declaration for '+file+' is missing or malformed.'));const script=document.createElement('script');script.src=new URL(file,location.href).href;script.async=false;script.integrity=integrity;script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';script.onload=()=>resolve();script.onerror=()=>reject(new Error('The SRI-verified '+file+' script failed to load. Check that the file is beside this page and belongs to the same release.'));document.head.appendChild(script);});}
  let cleanup=()=>{};
  const appApi={ 'vanta-deck':{file:sources['vanta-deck'],integrity:sri[sources['vanta-deck']]}, 'devtoys':{file:sources.devtoys,integrity:sri[sources.devtoys]} }[active];
  loadLocalScript(appApi.file,appApi.integrity).then(()=>{
    if(window.__curioidAppDisposed)return;
    if(active==='devtoys'){let toastTimer=0;const notify=(message)=>{const toast=document.getElementById('studio-toast');if(!toast)return;toast.textContent=String(message||'Done');toast.classList.add('is-visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('is-visible'),2200);};const host=document.getElementById('studio-glitchyard-mount');if(typeof window.CurioidGlitchyard?.mount!=='function')throw new Error('GLITCHYARD registered no mount function.');cleanup=window.CurioidGlitchyard.mount(host,{toast:notify})||(()=>{});window.addEventListener('curioid-app-dispose',()=>{try{cleanup();}catch(_){}clearTimeout(toastTimer);},{once:true});}
  }).catch(error=>showFailure(String(error?.message||error).slice(0,220)));
})();