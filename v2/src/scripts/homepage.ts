const track = document.querySelector<HTMLElement>('#featured-track');
const previous = document.querySelector<HTMLButtonElement>('#featured-prev');
const next = document.querySelector<HTMLButtonElement>('#featured-next');
const count = document.querySelector<HTMLElement>('#featured-count');
const groups = track ? Array.from(track.querySelectorAll<HTMLElement>('.featured-turn')) : [];

if (track && previous && next && count && groups.length > 0) {
  let activeTurn = 0;
  const renderTurn = (): void => {
    track.style.transform = `translateX(-${activeTurn * 50}%)`;
    count.textContent = `${String(activeTurn + 1).padStart(2, '0')} / ${String(groups.length).padStart(2, '0')}`;
    previous.disabled = activeTurn === 0;
    next.disabled = activeTurn === groups.length - 1;
    groups.forEach((group, index) => {
      group.setAttribute('aria-hidden', String(index !== activeTurn));
      group.inert = index !== activeTurn;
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

const searchInputs = Array.from(document.querySelectorAll<HTMLInputElement>('#catalogue-search, #sidebar-search'));
const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-experience-card]'));
const groupsForCategory = Array.from(document.querySelectorAll<HTMLElement>('[data-category-section]'));
const filterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-category-filter]'));
const statusElement = document.querySelector<HTMLElement>('#catalogue-status');
let activeCategory = 'all';
let activeQuery = '';

function updateCatalogue(): void {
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
    activeQuery = input.value;
    searchInputs.forEach((other) => { if (other !== input) other.value = input.value; });
    updateCatalogue();
  });
});

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    activeCategory = button.dataset.categoryFilter ?? 'all';
    updateCatalogue();
  });
});

document.querySelectorAll<HTMLButtonElement>('[data-intent-category]').forEach((button) => {
  button.addEventListener('click', () => {
    activeCategory = button.dataset.intentCategory ?? 'all';
    updateCatalogue();
    document.querySelector('#catalogue')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
});

updateCatalogue();

// The slash shortcut opens the persistent catalogue search, but does not steal focus while typing.
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
  event.preventDefault();
  const sidebarInput = document.querySelector<HTMLInputElement>('#sidebar-search');
  const visibleSearch = sidebarInput?.getClientRects().length ? sidebarInput : document.querySelector<HTMLInputElement>('#catalogue-search');
  visibleSearch?.focus();
});
