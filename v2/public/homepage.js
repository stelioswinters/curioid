// @ts-check
// Small, dependency-free homepage controller served as a static ES module.
// This keeps the shared Astro layout free of a generated layout-script manifest.

/** @type {HTMLElement | null} */
const track = document.querySelector('#featured-track');
/** @type {HTMLButtonElement | null} */
const previous = document.querySelector('#featured-prev');
/** @type {HTMLButtonElement | null} */
const next = document.querySelector('#featured-next');
/** @type {HTMLElement | null} */
const count = document.querySelector('#featured-count');
/** @type {HTMLElement[]} */
const groups = track ? Array.from(track.querySelectorAll('.featured-turn')) : [];

if (track && previous && next && count && groups.length > 0) {
  let activeTurn = 0;

  const renderTurn = () => {
    track.style.transform = `translateX(-${activeTurn * 20}%)`;
    count.textContent = `${String(activeTurn + 1).padStart(2, '0')} / ${String(groups.length).padStart(2, '0')}`;
    previous.disabled = activeTurn === 0;
    next.disabled = activeTurn === groups.length - 1;

    groups.forEach((group, index) => {
      const inactive = index !== activeTurn;
      group.setAttribute('aria-hidden', String(inactive));
      group.inert = inactive;
    });
  };

  previous.addEventListener('click', () => {
    if (activeTurn > 0) {
      activeTurn -= 1;
      renderTurn();
    }
  });

  next.addEventListener('click', () => {
    if (activeTurn < groups.length - 1) {
      activeTurn += 1;
      renderTurn();
    }
  });

  renderTurn();
}

/** @type {HTMLElement | null} */
const appShell = document.querySelector('.app-shell');
/** @type {HTMLElement | null} */
const catalogue = document.querySelector('#catalogue');
/** @type {HTMLButtonElement | null} */
const basicModeButton = document.querySelector('#homepage-mode-basic');
/** @type {HTMLButtonElement | null} */
const advancedModeButton = document.querySelector('#homepage-mode-advanced');
/** @type {HTMLButtonElement | null} */
const advancedMoreButton = document.querySelector('#homepage-mode-advanced-more');
/** @type {HTMLElement[]} */
const advancedSections = Array.from(document.querySelectorAll('[data-advanced-section]'));
/** @type {HTMLElement[]} */
const basicOnlyElements = Array.from(document.querySelectorAll('[data-basic-only]'));
let homepageMode = 'basic';

/**
 * @param {'basic' | 'advanced'} mode
 * @param {{ scrollToCatalogue?: boolean, scrollToDiscover?: boolean, scrollToAdvanced?: boolean }} [options]
 */
function setHomepageMode(mode, options = {}) {
  homepageMode = mode;
  const advanced = mode === 'advanced';
  if (appShell) appShell.dataset.homepageMode = mode;
  if (catalogue) catalogue.hidden = !advanced;
  advancedSections.forEach((section) => { section.hidden = !advanced; });
  basicOnlyElements.forEach((element) => { element.hidden = advanced; });
  basicModeButton?.setAttribute('aria-pressed', String(!advanced));
  advancedModeButton?.setAttribute('aria-pressed', String(advanced));

  const target = options.scrollToCatalogue
    ? catalogue
    : options.scrollToAdvanced
      ? advancedSections[0] ?? null
      : options.scrollToDiscover
        ? document.querySelector('#discover')
        : null;
  if (target) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }
}

/** @type {HTMLDetailsElement | null} */
const settingsMenu = document.querySelector('#homepage-settings');
/** @type {HTMLElement | null} */
const settingsSummary = settingsMenu?.querySelector('summary') ?? null;

setHomepageMode('basic');
basicModeButton?.addEventListener('click', () => {
  setHomepageMode('basic', { scrollToDiscover: true });
  if (settingsMenu) settingsMenu.open = false;
});
advancedModeButton?.addEventListener('click', () => {
  setHomepageMode('advanced', { scrollToCatalogue: true });
  if (settingsMenu) settingsMenu.open = false;
});
advancedMoreButton?.addEventListener('click', () => {
  if (!settingsMenu) return;
  settingsMenu.open = true;
  settingsSummary?.focus();
});

/** @type {HTMLElement[]} */
const catalogueOpeners = Array.from(document.querySelectorAll('[data-open-catalogue]'));
catalogueOpeners.forEach((opener) => {
  opener.addEventListener('click', () => setHomepageMode('advanced'));
});

/** @type {HTMLInputElement[]} */
const searchInputs = Array.from(document.querySelectorAll('#catalogue-search, #sidebar-search'));
/** @type {HTMLElement[]} */
const cards = Array.from(document.querySelectorAll('[data-experience-card]'));
/** @type {HTMLElement[]} */
const groupsForCategory = Array.from(document.querySelectorAll('[data-category-section]'));
/** @type {HTMLButtonElement[]} */
const filterButtons = Array.from(document.querySelectorAll('[data-category-filter]'));
/** @type {HTMLElement | null} */
const statusElement = document.querySelector('#catalogue-status');
let activeCategory = 'all';
let activeQuery = '';

function updateCatalogue() {
  let visible = 0;
  const query = activeQuery.trim().toLocaleLowerCase();

  cards.forEach((card) => {
    const categoryMatches = activeCategory === 'all' || card.dataset.category === activeCategory;
    const queryMatches = !query || (card.dataset.search ?? '').includes(query);
    const show = categoryMatches && queryMatches;
    card.hidden = !show;
    if (show) visible += 1;
  });

  groupsForCategory.forEach((group) => {
    const hasVisibleCards = Boolean(group.querySelector('[data-experience-card]:not([hidden])'));
    group.hidden = !hasVisibleCards;
  });

  filterButtons.forEach((button) => {
    const selected = button.dataset.categoryFilter === activeCategory;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });

  if (statusElement) {
    const scope = activeCategory === 'all'
      ? 'all categories'
      : document.querySelector(`[data-category-filter="${activeCategory}"]`)?.textContent?.trim() ?? activeCategory;
    statusElement.textContent = `Showing ${visible} of ${cards.length} experiences in ${scope}${query ? ` matching “${activeQuery.trim()}”` : ''}.`;
  }
}

searchInputs.forEach((input) => {
  input.addEventListener('input', () => {
    if (input.value.trim() && homepageMode === 'basic') {
      setHomepageMode('advanced', { scrollToCatalogue: true });
    }
    activeQuery = input.value;
    searchInputs.forEach((other) => {
      if (other !== input) other.value = input.value;
    });
    updateCatalogue();
  });
});

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    activeCategory = button.dataset.categoryFilter ?? 'all';
    updateCatalogue();
  });
});

/** @type {HTMLButtonElement[]} */
const intentButtons = Array.from(document.querySelectorAll('[data-intent-category]'));
intentButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setHomepageMode('advanced', { scrollToCatalogue: true });
    activeCategory = button.dataset.intentCategory ?? 'all';
    updateCatalogue();
  });
});

updateCatalogue();

// The slash shortcut opens the persistent catalogue search, but does not steal focus while typing.
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const target = event.target instanceof HTMLElement ? event.target : null;
  if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;

  event.preventDefault();
  /** @type {HTMLInputElement | null} */
  const sidebarInput = document.querySelector('#sidebar-search');
  /** @type {HTMLInputElement | null} */
  const catalogueInput = /** @type {HTMLInputElement | null} */ (document.querySelector('#catalogue-search'));
  const visibleSearch = sidebarInput?.getClientRects().length ? sidebarInput : catalogueInput;
  if (visibleSearch === catalogueInput) setHomepageMode('advanced', { scrollToCatalogue: true });
  visibleSearch?.focus();
});
