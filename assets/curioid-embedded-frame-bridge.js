(() => {
  const osFrameToken = document.querySelector('meta[name="curioid-frame-token"]')?.content || '';
  const osFrameParentOrigin = document.querySelector('meta[name="curioid-frame-parent-origin"]')?.content || '';
  const osFramePayload = document.querySelector('meta[name="curioid-script-source"]')?.content || '';
  if (osFrameToken && osFrameParentOrigin && osFramePayload) {
    let hostPort = null;
    const sendHost = message => {
      if (!hostPort) throw new Error('The private OS host channel is unavailable.');
      hostPort.postMessage({ __curioidOS: 1, token: osFrameToken, ...message });
    };
    const report = message => { try { sendHost({ type: 'boot-error', message: String(message || 'Sandbox OS startup failed.').slice(0, 420) }); } catch (_) {} };
    const stage = name => { try { sendHost({ type: 'boot-stage', stage: name }); } catch (_) {} };
    const secureOrigin = (() => {
      try { const url = new URL(osFrameParentOrigin); return /^https?:$/.test(url.protocol) && url.origin === osFrameParentOrigin; }
      catch (_) { return false; }
    })();
    addEventListener('error', event => report(event.message || 'Unhandled script error'));
    addEventListener('unhandledrejection', event => report(event.reason?.message || event.reason || 'Unhandled startup promise rejection'));
    addEventListener('securitypolicyviolation', event => report('Sandbox CSP blocked ' + String(event.violatedDirective || 'a resource') + ' (' + String(event.blockedURI || 'unknown resource') + ').'));
    try {
      if (!secureOrigin || typeof MessageChannel !== 'function') throw new Error('Sandbox frame authentication data is missing or invalid.');
      const endpoints = new MessageChannel();
      hostPort = endpoints.port1;
      Object.defineProperty(window, '__curioidOsHostPort', { value: hostPort, writable: false, configurable: false });
      hostPort.start?.();
      window.parent.postMessage({ __curioidOS: 1, token: osFrameToken, type: 'host-channel-ready' }, osFrameParentOrigin, [endpoints.port2]);
      stage('host-channel-established');
      stage('frame-bootstrap-running');
      const binary = atob(osFramePayload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      stage('payload-decoded');
      const sourceUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const script = document.createElement('script');
      script.src = sourceUrl;
      script.onload = () => { URL.revokeObjectURL(sourceUrl); stage('payload-script-loaded'); };
      script.onerror = () => { URL.revokeObjectURL(sourceUrl); report('Sandbox OS runtime payload could not load inside its isolated frame.'); };
      document.head.appendChild(script);
      stage('payload-script-appended');
    } catch (error) {
      report(error?.message || error);
    }
    return;
  }
  const embedded = window.top !== window.self;
  let parentOrigin = '';
  if (embedded) {
    try {
      const ownOrigin = new URL(window.location.href).origin;
      const referrerOrigin = new URL(document.referrer).origin;
      if (ownOrigin === referrerOrigin) parentOrigin = referrerOrigin;
    } catch (_) {}
  }
  const blocked = embedded && !parentOrigin;
  if (!embedded) return;

  if (!blocked) {
    let stopped = false;
    let lastHeight = 0;
    let frameRequest = 0;
    let resizeObserver = null;
    let mutationObserver = null;
    let observing = false;
    const reportHeight = () => {
      frameRequest = 0;
      if (stopped) return;
      const body = document.body;
      const doc = document.documentElement;
      if (!body || !doc) return;
      const height = Math.max(1, Math.ceil(Math.max(body.scrollHeight, doc.scrollHeight, body.offsetHeight, doc.offsetHeight)));
      if (Math.abs(height - lastHeight) < 2) return;
      lastHeight = height;
      try { window.parent.postMessage({ type: 'CURIOID_APP_HEIGHT', height }, parentOrigin); } catch (_) {}
    };
    const scheduleHeight = () => {
      if (stopped || frameRequest) return;
      frameRequest = requestAnimationFrame(reportHeight);
    };
    const suspendObservers = () => {
      if (frameRequest) cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      resizeObserver = null;
      mutationObserver = null;
      window.removeEventListener('resize', scheduleHeight);
      observing = false;
    };
    const stopObservers = () => {
      if (stopped) return;
      suspendObservers();
      stopped = true;
      try { window.__curioidAppDisposed = true; } catch (_) {}
      document.removeEventListener('DOMContentLoaded', startObservers);
      window.removeEventListener('load', scheduleHeight);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('message', onParentMessage);
    };
    function startObservers() {
      if (stopped || observing) return;
      observing = true;
      scheduleHeight();
      window.addEventListener('resize', scheduleHeight, { passive: true });
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(scheduleHeight);
        if (document.documentElement) resizeObserver.observe(document.documentElement);
        if (document.body) resizeObserver.observe(document.body);
      }
      if (typeof MutationObserver === 'function' && document.documentElement) {
        mutationObserver = new MutationObserver(scheduleHeight);
        mutationObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      }
    }
    const onPageHide = event => { if (event?.persisted === true) suspendObservers(); else stopObservers(); };
    const onPageShow = event => { if (event?.persisted === true) startObservers(); };
    const onParentMessage = event => {
      if (stopped || event.source !== window.parent || event.origin !== parentOrigin || event.data?.type !== 'CURIOID_APP_DISPOSE') return;
      stopObservers();
      try { window.dispatchEvent(new Event('curioid-app-dispose')); } catch (_) {}
    };
    window.addEventListener('load', scheduleHeight, { once: true });
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('message', onParentMessage);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObservers, { once: true });
    else startObservers();
    Object.defineProperty(window, '__curioidTrustedParentOrigin', { value: parentOrigin, configurable: false, enumerable: false, writable: false });
  }

  if (!blocked) return;
  const cancelInteraction = event => {
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  };
  const blockedEvents = [
    'click', 'auxclick', 'dblclick', 'contextmenu', 'submit', 'reset',
    'beforeinput', 'input', 'change', 'focus', 'focusin', 'keydown', 'keypress', 'keyup',
    'pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup',
    'touchstart', 'touchend', 'dragstart', 'drop'
  ];
  for (const type of blockedEvents) window.addEventListener(type, cancelInteraction, { capture: true, passive: false });
  const showFrameWarning = () => {
    if (document.body) document.body.inert = true;
    if (document.getElementById('curioid-frame-warning')) return;
    const panel = document.createElement('section');
    panel.id = 'curioid-frame-warning';
    panel.setAttribute('role', 'alert');
    panel.setAttribute('aria-live', 'assertive');
    panel.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;justify-items:center;gap:12px;box-sizing:border-box;padding:32px;background:#101014;color:#f8f7ff;font:16px/1.55 system-ui,sans-serif;text-align:center;pointer-events:auto;isolation:isolate;';
    const heading = document.createElement('h1');
    heading.textContent = 'Open CURIOID directly';
    heading.style.cssText = 'max-width:24ch;margin:0;font-size:clamp(24px,5vw,38px);line-height:1.15;';
    const message = document.createElement('p');
    message.textContent = 'For your safety, this page is disabled inside another website. Open it in its own tab to use CURIOID.';
    message.style.cssText = 'max-width:48ch;margin:0;color:#d2d0dc;';
    panel.append(heading, message);
    document.documentElement.append(panel);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showFrameWarning, { once: true });
  else showFrameWarning();
})();
