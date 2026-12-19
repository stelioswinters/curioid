(()=>{
  'use strict';
  const file='apps/audio/dark-looper-app.js';
  const integrity='sha384-+dt1XFTqs/fMGX20rhw5W4nX817SOGSfeLBudPgxtxFq/abjruAECpjV0hJktS4B';
  document.body.dataset.app='dark-looper';
  document.title='D4RK L00P3R | CURIOID Music Studio';
  const section=document.querySelector('[data-studio-app="dark-looper"]');
  if(section)section.hidden=false;
  const script=document.createElement('script');script.src=new URL(file,location.href).href;script.async=false;script.integrity=integrity;script.crossOrigin='anonymous';script.referrerPolicy='no-referrer';
  script.onerror=()=>{const box=document.createElement('div');box.setAttribute('role','alert');box.style.cssText='margin:24px;padding:18px;border:1px solid #b45309;border-radius:12px;background:#241b13;color:#ffdfad;font:14px/1.55 system-ui';box.textContent='D4RK L00PER could not start. Its verified local script failed to load. Check the deployment file set and release hashes.';(section||document.body).appendChild(box);};
  document.head.appendChild(script);
  /* Disposal is handled by the trusted opaque-origin parent bridge installed in the frame guard. */
})();