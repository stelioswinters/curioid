(() => {
  'use strict';
  const frame = document.getElementById('spark-palace-game');
  const status = document.getElementById('spark-palace-host-status');
  const wallet = window.CurioidPalaceWallet;
  const anomalies = window.CurioidAnomalies;
  const DAILY_KEY = 'curioid-spark-palace-daily-spark-v1';
  const WALLET_KEY = 'curioid-spark-palace-bankroll-v1';
  const LOCK_KEY = 'curioid:spark-palace-wallet:v1';
  const DAILY_AMOUNT = 100;
  const STARTING_CHIPS = 1000;
  const MAX_BALANCE = 9000000000000000;
  const ID_PATTERN = /^[A-Za-z0-9:_-]{8,100}$/;
  let port = null;
  let initialized = false;
  let disposed = false;
  let unsubscribe = null;
  let commandQueue = Promise.resolve();
  let hostToken = '';

  const dateKey = () => {
    const date = new Date();
    return String(date.getFullYear()).padStart(4, '0') + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0');
  };
  const safePost = value => {
    if (!port || disposed) return false;
    try { port.postMessage(value); return true; } catch (_) { return false; }
  };
  const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
  function normalizeWallet(value) {
    if (!plain(value) || value.version !== 1) return null;
    const safeInt = number => Number.isSafeInteger(number) && number >= 0 && number <= MAX_BALANCE;
    if (!safeInt(value.balance) || !safeInt(value.earned) || !safeInt(value.spent) ||
        typeof value.lastPracticeRefill !== 'string' ||
        (value.lastPracticeRefill && !/^\d{4}-\d{2}-\d{2}$/.test(value.lastPracticeRefill)) ||
        !Array.isArray(value.transactions) || value.transactions.length > 512) return null;
    const seen = new Set();
    const transactions = [];
    for (const transaction of value.transactions) {
      if (!plain(transaction) || typeof transaction.id !== 'string' || !ID_PATTERN.test(transaction.id) ||
          !Number.isSafeInteger(transaction.delta) || transaction.delta === 0 ||
          Math.abs(transaction.delta) > MAX_BALANCE || typeof transaction.at !== 'number' ||
          !Number.isFinite(transaction.at) || seen.has(transaction.id)) return null;
      seen.add(transaction.id);
      transactions.push({ id: transaction.id, delta: transaction.delta, at: transaction.at });
    }
    return {
      version: 1,
      balance: value.balance,
      earned: value.earned,
      spent: value.spent,
      lastPracticeRefill: value.lastPracticeRefill,
      transactions
    };
  }
  function newWallet() {
    return { version: 1, balance: STARTING_CHIPS, earned: 0, spent: 0, lastPracticeRefill: '', transactions: [] };
  }
  function readDailyMarker(raw) {
    if (raw === null) return { ok: true, marker: null };
    try {
      const value = JSON.parse(raw);
      if (!plain(value) || value.version !== 1 ||
          typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
          value.amount !== DAILY_AMOUNT) return { ok: false, reason: 'The Daily Spark record is unreadable. It was left untouched.' };
      return { ok: true, marker: value };
    } catch (_) {
      return { ok: false, reason: 'The Daily Spark record is unreadable. It was left untouched.' };
    }
  }
  function dailySnapshot() {
    try {
      const today = dateKey();
      const rawWallet = localStorage.getItem(WALLET_KEY);
      const walletState = rawWallet === null ? newWallet() : normalizeWallet(JSON.parse(rawWallet));
      if (!walletState) return { available: false, claimedToday: false, amount: DAILY_AMOUNT, reason: 'The House Chips ledger is unreadable.' };
      const markerResult = readDailyMarker(localStorage.getItem(DAILY_KEY));
      if (!markerResult.ok) return { available: false, claimedToday: false, amount: DAILY_AMOUNT, reason: markerResult.reason };
      const transactionId = 'daily-spark:' + today;
      const claimedToday = markerResult.marker?.date === today ||
        walletState.transactions.some(item => item.id === transactionId);
      if (claimedToday) return { available: false, claimedToday: true, amount: DAILY_AMOUNT, reason: '' };
      if (walletState.balance > MAX_BALANCE - DAILY_AMOUNT) {
        return { available: false, claimedToday: false, amount: DAILY_AMOUNT, reason: 'The House Chips balance has reached its safe limit.' };
      }
      return { available: true, claimedToday: false, amount: DAILY_AMOUNT, reason: '' };
    } catch (_) {
      return { available: false, claimedToday: false, amount: DAILY_AMOUNT, reason: 'Browser storage is unavailable for Daily Spark.' };
    }
  }
  function walletFields(snapshot) {
    const daily = dailySnapshot();
    return {
      balance: snapshot.balance,
      practiceRefillAvailable: snapshot.practiceRefillAvailable === true,
      dailySparkAvailable: daily.available,
      dailySparkClaimedToday: daily.claimedToday,
      dailySparkReason: daily.reason,
      dailySparkAmount: daily.amount
    };
  }
  async function claimDailySpark() {
    if (!navigator.locks || typeof navigator.locks.request !== 'function') {
      return { ok: false, reason: 'Safe cross-tab storage locking is unavailable. Daily Spark was not changed.' };
    }
    try {
      return await navigator.locks.request(LOCK_KEY, { mode: 'exclusive' }, () => {
        let walletRaw = null;
        let dailyRaw = null;
        try {
          walletRaw = localStorage.getItem(WALLET_KEY);
          dailyRaw = localStorage.getItem(DAILY_KEY);
          const walletState = walletRaw === null ? newWallet() : normalizeWallet(JSON.parse(walletRaw));
          if (!walletState) return { ok: false, reason: 'The House Chips ledger is unreadable. Daily Spark was not changed.' };
          const markerResult = readDailyMarker(dailyRaw);
          if (!markerResult.ok) return { ok: false, reason: markerResult.reason };
          const today = dateKey();
          const transactionId = 'daily-spark:' + today;
          const alreadyClaimed = markerResult.marker?.date === today ||
            walletState.transactions.some(item => item.id === transactionId);
          if (alreadyClaimed) {
            if (markerResult.marker?.date !== today) {
              const markerText = JSON.stringify({ version: 1, date: today, amount: DAILY_AMOUNT });
              localStorage.setItem(DAILY_KEY, markerText);
              if (localStorage.getItem(DAILY_KEY) !== markerText) throw new Error('The Daily Spark claim marker could not be verified.');
            }
            return { ok: true, duplicate: true, balance: walletState.balance, reason: '' };
          }
          if (walletState.balance > MAX_BALANCE - DAILY_AMOUNT) {
            return { ok: false, balance: walletState.balance, reason: 'The House Chips balance has reached its safe limit.' };
          }
          walletState.balance += DAILY_AMOUNT;
          walletState.earned = Math.min(MAX_BALANCE, walletState.earned + DAILY_AMOUNT);
          walletState.transactions.push({ id: transactionId, delta: DAILY_AMOUNT, at: Date.now() });
          if (walletState.transactions.length > 512) walletState.transactions.splice(0, walletState.transactions.length - 512);
          const walletText = JSON.stringify(walletState);
          const markerText = JSON.stringify({ version: 1, date: today, amount: DAILY_AMOUNT });
          try {
            localStorage.setItem(WALLET_KEY, walletText);
            if (localStorage.getItem(WALLET_KEY) !== walletText) throw new Error('The House Chips ledger could not be verified.');
            localStorage.setItem(DAILY_KEY, markerText);
            if (localStorage.getItem(DAILY_KEY) !== markerText) throw new Error('The Daily Spark claim marker could not be verified.');
          } catch (error) {
            try {
              if (walletRaw === null) localStorage.removeItem(WALLET_KEY);
              else localStorage.setItem(WALLET_KEY, walletRaw);
              if (dailyRaw === null) localStorage.removeItem(DAILY_KEY);
              else localStorage.setItem(DAILY_KEY, dailyRaw);
            } catch (_) {}
            return { ok: false, reason: String(error?.message || error).slice(0, 180) };
          }
          return { ok: true, duplicate: false, balance: walletState.balance, reason: '' };
        } catch (error) {
          return { ok: false, reason: String(error?.message || error).slice(0, 180) };
        }
      });
    } catch (_) {
      return { ok: false, reason: 'The Daily Spark claim could not acquire its safe storage lock. Please retry.' };
    }
  }
  async function sendBalance(type, extra) {
    if (!wallet || !port) return;
    const snapshot = await wallet.snapshot();
    if (!snapshot.available) {
      safePost({ type: 'wallet-error', reason: snapshot.reason || 'The House Chips ledger is unavailable.' });
      return;
    }
    safePost(Object.assign({ type }, walletFields(snapshot), extra || {}));
  }
  async function initializeWallet() {
    if (initialized || disposed) return;
    const snapshot = await wallet.snapshot();
    if (!snapshot.available) {
      safePost({ type: 'wallet-error', reason: snapshot.reason || 'The House Chips ledger is unavailable.' });
      return;
    }
    initialized = true;
    const daily = dailySnapshot();
    const anomalySnapshot = anomalies?.snapshot ? anomalies.snapshot() : { available: false, mode: 'off', notes: [] };
    safePost({
      type: 'wallet-ready',
      balance: snapshot.balance,
      practiceRefillAvailable: snapshot.practiceRefillAvailable === true,
      profile: wallet.getGameProfile(),
      palaceRun: wallet.getPalaceRun(),
      anomalyMode: anomalySnapshot.available ? anomalySnapshot.mode : 'off',
      anomalyIds: anomalySnapshot.available ? anomalySnapshot.notes.filter(note => note.sourceProjectId === 'spark-palace').map(note => note.eventId).slice(0, 20) : [],
      dailySparkAvailable: daily.available,
      dailySparkClaimedToday: daily.claimedToday,
      dailySparkReason: daily.reason,
      dailySparkAmount: daily.amount
    });
    unsubscribe = wallet.subscribe(snapshot => {
      if (disposed || !port) return;
      safePost(Object.assign({ type: 'wallet-balance' }, walletFields(snapshot)));
    });
    if (status) status.textContent = 'House Chips connected. Daily Spark is a separate, optional Palace reward.';
  }
  async function handleCommand(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return;
    if (message.type === 'hello' && message.protocol === 1) {
      await initializeWallet();
      return;
    }
    if (!initialized || disposed) return;
    if (message.type === 'save-profile') {
      await wallet.saveGameProfile(message.profile);
      return;
    }
    if (message.type === 'delta') {
      if (!ID_PATTERN.test(String(message.requestId || '')) || !Number.isSafeInteger(message.delta) || message.delta === 0) return;
      const result = await wallet.applyGameDelta(message.delta, message.requestId);
      safePost({ type: 'delta-result', requestId: message.requestId, ok: result.ok === true, duplicate: result.duplicate === true, balance: Number.isSafeInteger(result.balance) ? result.balance : 0, granted: result.granted || 0, reason: result.reason || '' });
      return;
    }
    if (message.type === 'practice-refill') {
      const result = await wallet.practiceRefill();
      const snapshot = await wallet.snapshot();
      const daily = dailySnapshot();
      safePost({
        type: 'practice-refill-result',
        ok: result.ok === true,
        balance: snapshot.balance,
        practiceRefillAvailable: snapshot.practiceRefillAvailable === true,
        dailySparkAvailable: daily.available,
        dailySparkClaimedToday: daily.claimedToday,
        dailySparkReason: daily.reason,
        dailySparkAmount: daily.amount,
        reason: result.reason || ''
      });
      return;
    }
    if (message.type === 'daily-spark-claim') {
      const result = await claimDailySpark();
      const snapshot = await wallet.snapshot();
      const daily = dailySnapshot();
      safePost({
        type: 'daily-spark-result',
        ok: result.ok === true,
        duplicate: result.duplicate === true,
        balance: snapshot.balance,
        practiceRefillAvailable: snapshot.practiceRefillAvailable === true,
        dailySparkAvailable: daily.available,
        dailySparkClaimedToday: daily.claimedToday,
        dailySparkReason: daily.reason,
        dailySparkAmount: daily.amount,
        reason: result.reason || ''
      });
      return;
    }
    if (message.type === 'run-save') {
      const result = await wallet.savePalaceRun(message.run);
      safePost({ type: 'run-saved', requestId: message.requestId, ok: result.ok === true && result.saved === true, run: result.run || message.run, reason: result.reason || '' });
      return;
    }
    if (message.type === 'anomaly-file') {
      if (!anomalies?.file || typeof message.requestId !== 'string' || typeof message.eventId !== 'string' || typeof message.trigger !== 'string') {
        safePost({ type: 'anomaly-filed', requestId: message.requestId, eventId: message.eventId, ok: false, reason: 'The Field Notes service is unavailable.' });
        return;
      }
      const result = await anomalies.file(message.eventId, { explicit: true, sourceProjectId: 'spark-palace', trigger: message.trigger });
      const snapshot = anomalies.snapshot();
      safePost({ type: 'anomaly-filed', requestId: message.requestId, eventId: message.eventId, ok: result.ok === true, duplicate: result.duplicate === true, reason: result.reason || '' });
      if (result.ok === true && !result.duplicate) safePost({ type: 'wallet-balance', balance: (await wallet.snapshot()).balance, practiceRefillAvailable: false, dailySparkAvailable: dailySnapshot().available, dailySparkClaimedToday: dailySnapshot().claimedToday, dailySparkReason: dailySnapshot().reason, dailySparkAmount: DAILY_AMOUNT, anomalyMode: snapshot.mode, anomalyIds: snapshot.notes.filter(note => note.sourceProjectId === 'spark-palace').map(note => note.eventId).slice(0, 20) });
    }
  }
  function onReady(event) {
    const message = event.data;
    if (disposed || port || event.source !== frame?.contentWindow || event.origin !== 'null' ||
        message?.channel !== 'CURIOID_SPARK_WALLET' || message.type !== 'ready' ||
        message.protocol !== 1 || message.hostToken !== hostToken || event.ports?.length !== 1) return;
    port = event.ports[0];
    port.onmessage = event => {
      commandQueue = commandQueue.then(() => handleCommand(event.data)).catch(error => {
        safePost({ type: 'wallet-error', reason: String(error?.message || error).slice(0, 180) });
      });
    };
    port.start?.();
    safePost({ type: 'connect', protocol: 1 });
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    window.removeEventListener('message', onReady);
    unsubscribe?.();
    try { port?.close(); } catch (_) {}
    port = null;
  }
  if (!frame || !wallet) {
    if (status) status.textContent = 'Spark Palace could not connect to its local House Chips service.';
    return;
  }
  try {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    hostToken = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  } catch (_) {
    if (status) status.textContent = 'Secure browser randomness is unavailable. Spark Palace has not been opened.';
    return;
  }
  window.addEventListener('message', onReady);
  window.addEventListener('pagehide', dispose, { once: true });
  const gameUrl = frame.dataset.gameUrl;
  if (!gameUrl) {
    if (status) status.textContent = 'The Spark Palace game asset is not configured.';
    return;
  }
  frame.src = gameUrl + '#curioid-host=' + hostToken;
})();