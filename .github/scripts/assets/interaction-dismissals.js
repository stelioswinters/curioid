/* CURIOID global popup dismissal and mode synchronization. */
(() => {
  if (window.__CURIOID_INTERACTION_DISMISSALS_V1__) return;
  Object.defineProperty(window, '__CURIOID_INTERACTION_DISMISSALS_V1__', { value: true });

  const settings = document.querySelector('#homepage-settings');
  const settingsSummary = settings?.querySelector('summary');
  const modeToggle = document.querySelector('#homepage-settings-mode-toggle');
  const shell = document.querySelector('.app-shell');
  const panel = document.querySelector('#siteControlCenter');
  const controlPanelButton = document.querySelector('#open-site-control');

  function syncExpertControls() {
    if (!controlPanelButton) return;
    // The accessible switch is the canonical state. The outer shell is updated
    // by a separate animation path and can lag by one frame during rapid toggles.
    const expert = modeToggle
      ? modeToggle.getAttribute('aria-checked') === 'true'
      : shell?.dataset.homepageMode === 'advanced';
    controlPanelButton.hidden = !expert;
    if (!expert && panel?.open) panel.close('basic-mode');
  }

  if (shell && typeof MutationObserver === 'function') {
    new MutationObserver(syncExpertControls).observe(shell, {
      attributes: true,
      attributeFilter: ['data-homepage-mode'],
    });
  }
  if (modeToggle && typeof MutationObserver === 'function') {
    new MutationObserver(syncExpertControls).observe(modeToggle, {
      attributes: true,
      attributeFilter: ['aria-checked'],
    });
  }
  // Reconcile after the application's click handler and its native disclosure
  // default action have completed, including an Expert -> Basic transition.
  modeToggle?.addEventListener('click', () => requestAnimationFrame(syncExpertControls));
  document.addEventListener('curioid:experience-mode-change', syncExpertControls);
  window.addEventListener('storage', event => {
    if (event.key === null || [
      'curioid.experience-level.v1',
      'curioid.homepage.experience-level.v1',
      'curioid-user-mode-v1',
    ].includes(event.key)) syncExpertControls();
  });
  syncExpertControls();

  // Close the Settings disclosure as soon as the Panel's close action enters
  // the dialog. Capture on the dialog, not the button, so delegated handlers
  // cannot intercept the event before Settings is closed.
  panel?.addEventListener('click', event => {
    const clicked = event.target instanceof Element ? event.target : event.target?.parentElement;
    if (clicked?.closest('[data-control-close]') && settings) settings.open = false;
  }, true);

  // Also cover Escape, backdrop and programmatic dialog close paths. The
  // microtask runs after the native dialog close event and its focus handling.
  panel?.addEventListener('close', () => {
    queueMicrotask(() => {
      if (settings) settings.open = false;
      settingsSummary?.focus({ preventScroll: true });
    });
  });

  const toElement = target => target instanceof Element
    ? target
    : target?.parentElement instanceof Element ? target.parentElement : null;

  // ALL is an explicit navigation action; close Settings before the
  // dynamically injected catalogue click handler runs.
  document.addEventListener('click', event => {
    const target = toElement(event.target);
    if (!target?.closest('#all-experiences') || !settings) return;
    if (window.__CURIOID_SETTINGS_REOPEN_FRAME__) {
      cancelAnimationFrame(window.__CURIOID_SETTINGS_REOPEN_FRAME__);
      window.__CURIOID_SETTINGS_REOPEN_FRAME__ = 0;
    }
    settings.open = false;
    settingsSummary?.focus({ preventScroll: true });
  }, true);

  function controlledBy(target, panelElement) {
    const id = panelElement.id;
    if (!id) return false;
    const escaped = CSS.escape(id);
    return !!toElement(target)?.closest(`[aria-controls~="${escaped}"], [aria-owns~="${escaped}"]`);
  }

  function closeNativeDialogsOutside(event) {
    const target = toElement(event.target);
    document.querySelectorAll('dialog[open]').forEach(dialog => {
      // The dialog element itself is the visible panel. Its rectangle excludes
      // the native ::backdrop, even when the browser retargets the pointer.
      const rect = dialog.getBoundingClientRect();
      const withinBounds = event.clientX >= rect.left && event.clientX <= rect.right
        && event.clientY >= rect.top && event.clientY <= rect.bottom;
      const insideDialog = target && dialog.contains(target) && target !== dialog;
      if (insideDialog || withinBounds) return;
      try {
        dialog.close('outside');
      } catch {
        dialog.removeAttribute('open');
      }
    });

    document.querySelectorAll('[role="dialog"][data-state="open"], [role="dialog"][data-modal-open="true"], .modal.is-open, .modal-overlay.is-open').forEach(dialog => {
      if (dialog.contains(target) || controlledBy(target, dialog)) return;
      dialog.setAttribute('data-state', 'closed');
      dialog.removeAttribute('data-modal-open');
      dialog.classList.remove('is-open', 'open', 'active');
      if ('hidden' in dialog) dialog.hidden = true;
      if (dialog.id) {
        const escaped = CSS.escape(dialog.id);
        document.querySelectorAll(`[aria-controls~="${escaped}"], [aria-owns~="${escaped}"]`)
          .forEach(trigger => trigger.setAttribute('aria-expanded', 'false'));
      }
    });
  }
  function closeDetailsOutside(target) {
    document.querySelectorAll('details[open]').forEach(details => {
      if (details.contains(target) || details.hasAttribute('data-keep-open')) return;
      details.open = false;
    });
  }

  function closeNativePopoversOutside(target) {
    document.querySelectorAll('[popover]').forEach(popover => {
      let open = false;
      try { open = popover.matches(':popover-open'); } catch { }
      if (!open || popover.contains(target) || controlledBy(target, popover)) return;
      try { popover.hidePopover(); } catch { }
    });
  }

  function closeExpandedPanelsOutside(target) {
    document.querySelectorAll('[aria-expanded="true"][aria-controls], [aria-expanded="true"][aria-owns]').forEach(trigger => {
      const ids = `${trigger.getAttribute('aria-controls') || ''} ${trigger.getAttribute('aria-owns') || ''}`
        .trim().split(/\s+/).filter(Boolean);
      const panels = ids.map(id => document.getElementById(id)).filter(Boolean);
      if (!panels.length || trigger.contains(target) || panels.some(element => element.contains(target))) return;
      trigger.setAttribute('aria-expanded', 'false');
      panels.forEach(element => {
        if ('hidden' in element) element.hidden = true;
        element.removeAttribute('data-open');
        element.classList.remove('is-open', 'open', 'active');
      });
    });
  }

  function closeClassBasedPopupsOutside(event) {
    const target = toElement(event.target);
    const selectors = [
      '.modal.open',
      '.modal-backdrop.open',
      '.modal-overlay.open',
      '.rec-popup-overlay.open',
      '[role="dialog"][aria-modal="true"][aria-hidden="false"]',
      '[role="dialog"]:not([hidden])',
      '.window-list-menu:not([hidden])',
      '[class*="menu-popover"].open',
      '[class*="menu"].open',
      '[class*="popover"].open',
      '.dd-menu.open',
      '.options-menu.open',
      '.rules-dropdown.open',
      '.window-list-menu.open',
    ].join(',');

    document.querySelectorAll(selectors).forEach(element => {
      if (element.hasAttribute('data-keep-open') || controlledBy(target, element)) return;
      const isModal = /modal|overlay|dialog/i.test(String(element.className || ''))
        || element.getAttribute('role') === 'dialog';
      const nonModalDialog = element.matches('[role="dialog"]:not([aria-modal="true"])');
      const surface = nonModalDialog
        ? element
        : isModal
          ? element.querySelector('[data-popup-surface], [role="document"], .modal-content, .rec-popup-content, .modal, .card')
            || element.firstElementChild
            || element
          : element;
      const rect = surface.getBoundingClientRect();
      const withinBounds = event.clientX >= rect.left && event.clientX <= rect.right
        && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if ((target && surface.contains(target)) || withinBounds) return;

      element.classList.remove('open', 'is-open', 'active');
      if (element.hasAttribute('aria-hidden')) element.setAttribute('aria-hidden', 'true');
      if (element.hasAttribute('aria-expanded')) element.setAttribute('aria-expanded', 'false');
      if ('hidden' in element) element.hidden = true;
      if (element.dataset.state === 'open') element.dataset.state = 'closed';
      if (element.id) {
        const escaped = CSS.escape(element.id);
        document.querySelectorAll(`[aria-controls~="${escaped}"], [aria-owns~="${escaped}"]`)
          .forEach(trigger => trigger.setAttribute('aria-expanded', 'false'));
      }
    });
  }

  function closeManagedMenusOutside(target) {
    const selectors = [
      '[data-dismiss-surface][data-open="true"]',
      '[data-dropdown-open="true"]',
      '[data-popover-open="true"]',
      '[data-menu-open="true"]',
      '[role="menu"][data-state="open"]',
      '[role="listbox"][data-state="open"]',
      '.dropdown-menu.is-open',
      '.popover.is-open',
      '.context-menu.is-open',
      '.menu-panel.is-open',
    ].join(',');

    document.querySelectorAll(selectors).forEach(element => {
      if (element.contains(target) || controlledBy(target, element)) return;
      element.removeAttribute('data-open');
      element.removeAttribute('data-dropdown-open');
      element.removeAttribute('data-popover-open');
      element.removeAttribute('data-menu-open');
      element.dataset.state = 'closed';
      element.classList.remove('is-open', 'open', 'active');
      if ('hidden' in element) element.hidden = true;
      if (element.id) {
        const escaped = CSS.escape(element.id);
        document.querySelectorAll(`[aria-controls~="${escaped}"], [aria-owns~="${escaped}"]`)
          .forEach(trigger => trigger.setAttribute('aria-expanded', 'false'));
      }
    });
  }

  function dismissOutside(event) {
    const target = toElement(event.target);
    if (!target) return;
    closeNativeDialogsOutside(event);
    closeClassBasedPopupsOutside(event);
    closeDetailsOutside(target);
    closeNativePopoversOutside(target);
    closeExpandedPanelsOutside(target);
    closeManagedMenusOutside(target);
  }

  document.addEventListener('pointerdown', dismissOutside, true);
  document.addEventListener('click', dismissOutside, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const openDetails = [...document.querySelectorAll('details[open]')].reverse();
    if (openDetails.length) {
      openDetails[0].open = false;
      return;
    }
    const openPopovers = [...document.querySelectorAll('[popover]')].filter(element => {
      try { return element.matches(':popover-open'); } catch { return false; }
    });
    if (openPopovers.length) {
      try { openPopovers.at(-1).hidePopover(); } catch { }
    }
  });
})();
