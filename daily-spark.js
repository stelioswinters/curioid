(function () {
  'use strict';
  const root = document.querySelector('[data-daily-spark]');
  if (!root || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const challenges = Object.freeze([
    { id: 'retro-desktop', title: 'Build a tiny retro desktop', description: 'Open Doors98 and arrange a little desktop that looks like a lost computer from another decade. Give it three shortcuts and a wallpaper with a story.', projectId: 'dead-interface', world: 'DOORS98' },
    { id: 'recipe-remix', title: 'Invent a strange comfort-food recipe', description: 'Visit THE RECIPE FOUNDRY and turn three ordinary ingredients into a recipe with a name, a twist and one tiny serving ritual.', projectId: 'food-alchemy', world: 'THE RECIPE FOUNDRY' },
    { id: 'eight-beat-loop', title: 'Make an eight-beat sound loop', description: 'Open Chambers of Echoes or D4RK L00PER. Build a short rhythm with a clear beginning, one surprise and a satisfying ending.', projectId: 'echonoise-os', world: 'CHAMBERS OF ECHOES' },
    { id: 'three-colour-poster', title: 'Design a three-colour poster', description: 'Use SOVEREIGN PHOTOGRAPHIC EDITOR to make a bold poster with only three colours, one focal point and a title that feels like a band that does not exist.', projectId: 'umbra-os', world: 'SOVEREIGN PHOTOGRAPHIC EDITOR' },
    { id: 'idea-constellation', title: 'Connect three unrelated ideas', description: 'Open COGNITIVE FIELD and turn three unrelated thoughts into a small constellation. Give the connection a name you would remember tomorrow.', projectId: 'aether-os', world: 'COGNITIVE FIELD' },
    { id: 'release-concept', title: 'Invent a tiny creative release', description: 'Use ADMINISTRATIVE CREATIVE ENVIRONMENT to sketch a release concept: its name, its mood, three ingredients and the one person who would love it.', projectId: 'aura-synthesis', world: 'ADMINISTRATIVE CREATIVE ENVIRONMENT' },
    { id: 'creative-brief', title: 'Give a blank project a purpose', description: 'Open HYPNOGRAFT and define one project that solves a small personal problem or makes a delightful thing. Start with its first screen.', projectId: 'hypnograft', world: 'HYPNOGRAFT' },
    { id: 'colour-world', title: 'Create a colour world', description: 'Use Chroma Loom to create a five-colour palette for an imaginary place. Give each colour a role, not just a name.', projectId: 'chroma-loom', world: 'CHROMA LOOM' },
    { id: 'visual-experiment', title: 'Make a visual experiment', description: 'Open VANTA DECK and explore one visual effect. Change one parameter at a time until the result feels unmistakably yours.', projectId: 'vanta-deck', world: 'VANTA DECK' },
    { id: 'tiny-game-rule', title: 'Invent one new game rule', description: 'Open DUO, choose one of its games and add a rule that changes how you play without making it harder to understand.', projectId: 'duo', world: 'DUO' },
    { id: 'spark-palace-round', title: 'Play a Spark Palace cabinet', description: 'Choose one cabinet, set a small stake and play a round using Sparks you earned elsewhere in CURIOID.', projectId: 'spark-palace', world: 'SPARK PALACE' }
  ]);

  const STORAGE_KEY = 'curioid-daily-spark-v1';
  const LOCK_NAME = 'curioid:daily-spark:v1';
  const titleNode = root.querySelector('[data-daily-title]');
  const descriptionNode = root.querySelector('[data-daily-description]');
  const dateNode = root.querySelector('[data-daily-date]');
  const worldNode = root.querySelector('[data-daily-world]');
  const streakNode = root.querySelector('[data-daily-streak]');
  const statusNode = root.querySelector('[data-daily-status]');
  const openButton = root.querySelector('[data-daily-open]');
  const completeButton = root.querySelector('[data-daily-complete]');
  let opened = false;
  let memoryCompletion = false;
  const DAILY_REWARD = 60;
  function rewardId(date) { return `daily-spark:${date}`; }
  function rewardClaimed(date) { return !!window.CurioidSparks?.hasClaim?.(rewardId(date)); }

  function localDateKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  function todayKey() { return localDateKey(new Date()); }
  function hashDate(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return hash >>> 0;
  }
  function todayChallenge() {
    return challenges[hashDate(todayKey()) % challenges.length];
  }
  function safeRead() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ok: true, completed: [] };
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.completed) || parsed.completed.length > 120) return { ok: false, completed: [] };
      const validIds = new Set(challenges.map(item => item.id));
      const completed = parsed.completed.filter(item => item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && validIds.has(item.challengeId)).slice(-90);
      return { ok: true, completed };
    } catch (_) { return { ok: false, completed: [] }; }
  }
  function streakCount(completed, date) {
    const days = new Set(completed.map(item => item.date));
    const cursor = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (!days.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (streak < 90 && days.has(localDateKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }
    return streak;
  }
  function render() {
    const date = new Date();
    const day = todayKey();
    const challenge = todayChallenge();
    const saved = safeRead();
    const completed = memoryCompletion || saved.completed.some(item => item.date === day && item.challengeId === challenge.id);
    const claimed = rewardClaimed(day);
    const done = completed && claimed;
    titleNode.textContent = challenge.title;
    descriptionNode.textContent = challenge.description;
    dateNode.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(date).toUpperCase();
    worldNode.textContent = challenge.world;
    streakNode.textContent = streakCount(saved.completed, date) + (done && streakCount(saved.completed, date) === 0 ? 1 : 0) + '-DAY STREAK';
    completeButton.disabled = done || (!opened && !completed);
    completeButton.textContent = done ? 'Completed today ✓' : completed ? `Retry +${DAILY_REWARD} Sparks` : opened ? `Mark complete · +${DAILY_REWARD} Sparks` : 'Open today’s challenge first';
    if (!saved.ok) statusNode.textContent = 'Daily Spark is available, but this browser is blocking local progress storage. The challenge itself still works.';
    else if (done) statusNode.textContent = `Today’s spark is complete. +${DAILY_REWARD} Sparks have been added to your CURIOID wallet. Come back tomorrow for a different prompt.`;
    else if (completed) statusNode.textContent = 'Your challenge completion was saved, but the Sparks reward was not confirmed. Press the button again to retry; it will not duplicate a successful reward.';
    else statusNode.textContent = opened ? `Nice. Make the thing your way, then mark today’s spark complete to earn +${DAILY_REWARD} Sparks.` : `Open today’s creative challenge first. Complete it to earn +${DAILY_REWARD} Sparks.`;
  }
  openButton.addEventListener('click', function () {
    const challenge = todayChallenge();
    if (typeof window.CurioidNavigateToProject !== 'function') {
      statusNode.textContent = 'The project launcher is still loading. Try again in a moment.';
      return;
    }
    window.CurioidNavigateToProject(challenge.projectId);
    opened = true;
    render();
  });
  completeButton.addEventListener('click', async function () {
    if (completeButton.disabled) return;
    const challenge = todayChallenge();
    const date = todayKey();
    completeButton.disabled = true;
    const commit = function () {
      const latest = safeRead();
      if (!latest.ok) throw new Error('Local progress storage is not available.');
      const alreadyDone = latest.completed.some(item => item.date === date && item.challengeId === challenge.id);
      if (alreadyDone) return latest.completed;
      const next = [...latest.completed, { date, challengeId: challenge.id, completedAt: new Date().toISOString() }].slice(-90);
      const serialized = JSON.stringify({ version: 1, completed: next });
      localStorage.setItem(STORAGE_KEY, serialized);
      const verify = localStorage.getItem(STORAGE_KEY);
      if (verify !== serialized) throw new Error('The browser could not verify the saved daily progress.');
      return next;
    };
    try {
      if (!navigator.locks || typeof navigator.locks.request !== 'function') {
        throw new Error('This browser cannot safely coordinate daily progress across tabs. The challenge remains available, but completion was not saved.');
      }
      statusNode.textContent = 'Saving today’s spark on this device…';
      await navigator.locks.request(LOCK_NAME, { mode: 'exclusive' }, commit);
      memoryCompletion = true;
      if (!window.CurioidSparks || typeof window.CurioidSparks.awardOnce !== 'function') {
        throw new Error('The Sparks wallet is still loading. Press the reward button again in a moment.');
      }
      const reward = await window.CurioidSparks.awardOnce(rewardId(date), DAILY_REWARD, 'daily-spark');
      if (!reward || reward.ok !== true) throw new Error(String(reward?.reason || 'The Sparks reward could not be saved. Press again to retry.'));
      window.CurioidSparks.refresh?.();
      render();
    } catch (error) {
      completeButton.disabled = false;
      statusNode.textContent = String(error && error.message || error).slice(0, 220);
    }
  });
  window.addEventListener('storage', function (event) { if (event.key === STORAGE_KEY) render(); });
  render();
})();
