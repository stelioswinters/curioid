export interface FullscreenController {
  toggle(): Promise<void>;
  sync(): void;
  destroy(): void;
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: (() => Promise<void> | void);
};
type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

let fallbackOwner: HTMLElement | null = null;

export function bindOsFullscreen(
  shell: HTMLElement | null,
  button: HTMLButtonElement | null,
  onError: (message: string) => void = () => {},
): FullscreenController {
  let alive=true;
  let scrollY=0;
  const html=document.documentElement;
  const body=document.body;
  const doc=document as FullscreenDocument;
  const nativeElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement||null;
  const fallback=()=>Boolean(shell?.classList.contains('curioid-os-fullscreen-fallback'));
  const active=()=>nativeElement()===shell||fallback();
  const viewportHeight=()=>Math.max(240,Math.round(window.visualViewport?.height||window.innerHeight||html.clientHeight||600));
  const dispatch=(isActive=active(),mode=fallback()?'fallback':isActive?'native':'window')=>{
    try{shell?.dispatchEvent(new CustomEvent('curioid:fullscreen-layout',{detail:{active:isActive,mode}}));}catch{/* optional layout signal */}
  };
  const sync=()=>{
    if(!shell)return;
    const isFallback=fallback(),isActive=nativeElement()===shell||isFallback;
    shell.classList.toggle('curioid-os-fullscreen-active',isActive);
    if(isActive)shell.style.setProperty('--curioid-fullscreen-height',`${viewportHeight()}px`);
    else shell.style.removeProperty('--curioid-fullscreen-height');
    shell.dataset.curioidFullscreenMode=isFallback?'fallback':isActive?'native':'window';
    if(button){
      button.setAttribute('aria-pressed',String(isActive));
      button.setAttribute('aria-label',isActive?(isFallback?'Exit fullscreen layout mode':'Exit fullscreen'):'Enter fullscreen');
      button.title=isActive?(isFallback?'Exit fullscreen layout mode · Esc':'Exit fullscreen · Esc'):'Enter fullscreen';
    }
  };
  const clearPreviousFallback=(next:HTMLElement)=>{
    if(!fallbackOwner||fallbackOwner===next)return;
    fallbackOwner.classList.remove('curioid-os-fullscreen-fallback');
    fallbackOwner.dispatchEvent(new CustomEvent('curioid:fullscreen-fallback-replaced'));
    fallbackOwner=null;
    html.classList.remove('curioid-os-fullscreen-page-lock');
    body.classList.remove('curioid-os-fullscreen-page-lock');
  };
  const leaveFallback=(restoreFocus=true)=>{
    if(!shell||!fallback())return false;
    shell.classList.remove('curioid-os-fullscreen-fallback');
    if(fallbackOwner===shell){
      fallbackOwner=null;
      html.classList.remove('curioid-os-fullscreen-page-lock');
      body.classList.remove('curioid-os-fullscreen-page-lock');
    }
    sync();dispatch(false,'window');
    try{window.scrollTo({top:scrollY,behavior:'instant'});}catch{window.scrollTo(0,scrollY);}
    if(restoreFocus&&button?.isConnected)requestAnimationFrame(()=>{try{button.focus({preventScroll:true});}catch{button.focus();}});
    return true;
  };
  const enterFallback=()=>{
    if(!shell)throw new Error('The UMBRA editor surface is unavailable.');
    clearPreviousFallback(shell);
    scrollY=window.scrollY||window.pageYOffset||0;
    fallbackOwner=shell;
    html.classList.add('curioid-os-fullscreen-page-lock');
    body.classList.add('curioid-os-fullscreen-page-lock');
    shell.classList.add('curioid-os-fullscreen-fallback');
    sync();dispatch(true,'fallback');
  };
  const toggle=async()=>{
    if(!alive||!shell)return;
    try{
      if(nativeElement()===shell){
        const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
        if(!exit)throw new Error('This browser cannot exit native fullscreen.');
        await exit.call(doc);return;
      }
      if(fallback()){leaveFallback();return;}
      if(nativeElement()){
        const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
        if(exit)await exit.call(doc);
      }
      const request=(shell as FullscreenElement).requestFullscreen||(shell as FullscreenElement).webkitRequestFullscreen;
      if(request&&doc.fullscreenEnabled!==false){
        try{await request.call(shell);}catch{enterFallback();}
      }else enterFallback();
    }catch(error){
      const message=String((error as Error)?.message||'Fullscreen is unavailable.');
      try{onError(message);}catch{/* status callback is optional */}
      try{enterFallback();}catch(fallbackError){try{onError(String((fallbackError as Error)?.message||message));}catch{/* status callback is optional */}}
    }finally{sync();}
  };
  const onKeyDown=(event:KeyboardEvent)=>{
    if(!alive||!shell||event.defaultPrevented)return;
    const target=event.target as HTMLElement|null;
    if(!(shell.contains(target)||active())||target?.isContentEditable||target?.matches?.('input,textarea,select,[contenteditable=""],[contenteditable="true"]'))return;
    if(event.key.toLowerCase()==='f'&&event.altKey&&(event.ctrlKey||event.metaKey)&&!event.repeat){event.preventDefault();void toggle();}
    else if(event.key==='Escape'&&fallback()){
      if(shell.querySelector('dialog[open],[role="dialog"][aria-modal="true"]:not([hidden])'))return;
      event.preventDefault();leaveFallback();
    }
  };
  const onResize=()=>{
    if(!alive||!active()||!shell)return;
    shell.style.setProperty('--curioid-fullscreen-height',`${viewportHeight()}px`);
    requestAnimationFrame(()=>{if(alive&&active())dispatch(true);});
  };
  const onChange=()=>{if(!alive)return;sync();dispatch();};
  const onFallbackReplaced=()=>{if(!alive)return;sync();dispatch(false,'window');};
  const onButtonClick=()=>void toggle();
  button?.addEventListener('click',onButtonClick);
  document.addEventListener('fullscreenchange',onChange);
  document.addEventListener('webkitfullscreenchange',onChange);
  document.addEventListener('keydown',onKeyDown);
  shell?.addEventListener('curioid:fullscreen-fallback-replaced',onFallbackReplaced);
  document.addEventListener('visibilitychange',onResize);
  window.addEventListener('resize',onResize,{passive:true});
  window.addEventListener('orientationchange',onResize,{passive:true});
  window.visualViewport?.addEventListener('resize',onResize);
  sync();
  return {
    toggle,sync,
    destroy(){
      if(!alive)return;
      if(fallback())leaveFallback(false);
      if(nativeElement()===shell){
        const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
        if(exit){try{void Promise.resolve(exit.call(doc)).catch(()=>{});}catch{/* best effort */}}
      }
      alive=false;
      button?.removeEventListener('click',onButtonClick);
      document.removeEventListener('fullscreenchange',onChange);
      document.removeEventListener('webkitfullscreenchange',onChange);
      document.removeEventListener('keydown',onKeyDown);
      shell?.removeEventListener('curioid:fullscreen-fallback-replaced',onFallbackReplaced);
      document.removeEventListener('visibilitychange',onResize);
      window.removeEventListener('resize',onResize);
      window.removeEventListener('orientationchange',onResize);
      window.visualViewport?.removeEventListener('resize',onResize);
      shell?.classList.remove('curioid-os-fullscreen-active','curioid-os-fullscreen-fallback');
      shell?.style.removeProperty('--curioid-fullscreen-height');
      if(fallbackOwner===shell)fallbackOwner=null;
    },
  };
}
