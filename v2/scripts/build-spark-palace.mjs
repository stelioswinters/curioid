import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const v2Root = path.resolve(scriptDir, '..');
const repoRoot = path.resolve(v2Root, '..');
const read = file => readFile(path.join(repoRoot, file), 'utf8');
const write = async (file, value) => {
  const target = path.join(v2Root, 'public', file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, value);
};
function replaceOnce(source, before, after, label) {
  const first = source.indexOf(before);
  assert.notEqual(first, -1, label + ': expected source anchor is missing.');
  assert.equal(first, source.lastIndexOf(before), label + ': source anchor is ambiguous.');
  return source.slice(0, first) + after + source.slice(first + before.length);
}
function replaceAllRequired(source, before, after, label) {
  const count = source.split(before).length - 1;
  assert.ok(count > 0, label + ': expected source anchor is missing.');
  return source.split(before).join(after);
}

let html = await read('spark-palace.html');
const adapter = await read('apps/spark-palace/spark-palace-run-adapters.js');
const wallet = await read('runtime/services/spark-wallet.js');
const anomaly = await read('runtime/services/curioid-anomaly-engine.js');
const artwork = await readFile(path.join(repoRoot, 'apps/spark-palace/spark-palace-bankroll-vault.webp'));

assert.ok(html.includes('id="spark-balance"'), 'Original House Chips display is missing.');
assert.ok(html.includes('function receiveWalletMessage(event)'), 'Original wallet bridge receiver is missing.');
assert.ok(html.includes('run-save'), 'Original expedition save bridge is missing.');
assert.ok(adapter.includes('API_VERSION = 2'), 'Original Spark Palace run adapter contract changed.');
assert.ok(wallet.includes('curioid-spark-palace-bankroll-v1'), 'Original House Chips ledger key is missing.');
assert.ok(wallet.includes('curioid-spark-palace-profile-v1'), 'Original Palace profile key is missing.');
assert.ok(wallet.includes('curioid-spark-palace-run-v1'), 'Original expedition key is missing.');
assert.ok(anomaly.includes('curioid-anomaly-state-v1') && anomaly.includes('CurioidAnomalies'), 'The shared Field Notes service contract is missing.');

const dailyButton = '      <button class="btn daily-spark-button" id="btn-daily-spark" type="button" aria-live="polite" aria-label="Daily Spark, claim 100 House Chips">✦ Daily Spark +100</button>\n';
html = replaceOnce(
  html,
  '      <button class="btn" id="btn-refill" type="button" hidden>↻ Refill practice chips</button>',
  dailyButton + '      <button class="btn" id="btn-refill" type="button" hidden>↻ Refill practice chips</button>',
  'Daily Spark header control'
);

const dailyCss = '\n    .daily-spark-button{border-color:rgba(245,199,112,.42);background:linear-gradient(135deg,rgba(237,185,78,.17),rgba(237,185,78,.07));color:#ffe1a3;font-weight:850}\n    .daily-spark-button:disabled{opacity:.68;cursor:default}\n    @media(prefers-reduced-motion:reduce){.daily-spark-button{transition:none}}\n';
html = replaceOnce(html, '</style>\n\n</head>', dailyCss + '  </style>\n\n</head>', 'Daily Spark styles');

const stateAnchor = '      practiceRefillAvailable: false\n    };';
const stateReplacement = '      practiceRefillAvailable: false,\n      dailySparkReady: false,\n      dailySparkAvailable: false,\n      dailySparkClaimedToday: false,\n      dailySparkPending: false,\n      dailySparkAmount: 100,\n      dailySparkReason: ""\n    };';
html = replaceOnce(html, stateAnchor, stateReplacement, 'Daily Spark state');

const dailyRender = '      const daily=document.getElementById("btn-daily-spark");\n      if(daily){\n        const label=!state.dailySparkReady?"Daily Spark Checking...":state.dailySparkReason?"Daily Spark Unavailable":state.dailySparkPending?"Claiming Daily Spark...":state.dailySparkAvailable?"✦ Daily Spark +"+state.dailySparkAmount:"✓ Daily Spark Claimed Today";\n        daily.textContent=label;\n        daily.disabled=!walletConnected||walletBlocked||!state.dailySparkReady||!state.dailySparkAvailable||state.dailySparkPending||!!state.dailySparkReason;\n        daily.setAttribute("aria-label",!state.dailySparkReady?"Checking Daily Spark availability":state.dailySparkReason?"Daily Spark unavailable: "+state.dailySparkReason:state.dailySparkAvailable?"Claim "+state.dailySparkAmount+" free House Chips for today":"Daily Spark already claimed today");\n      }\n';
html = replaceOnce(
  html,
  '      if(refill){refill.hidden=!(state.practiceRefillAvailable&&state.sparks<50);refill.disabled=walletBlocked;}\n',
  '      if(refill){refill.hidden=!(state.practiceRefillAvailable&&state.sparks<50);refill.disabled=walletBlocked;}\n' + dailyRender,
  'Daily Spark wallet rendering'
);

const bridgeState = 'state.practiceRefillAvailable = message.practiceRefillAvailable === true;';
const bridgeReplacement = bridgeState + '\n        state.dailySparkReady = true;\n        state.dailySparkAvailable = message.dailySparkAvailable === true;\n        state.dailySparkClaimedToday = message.dailySparkClaimedToday === true;\n        state.dailySparkReason = typeof message.dailySparkReason === "string" ? message.dailySparkReason.slice(0, 160) : "";\n        state.dailySparkAmount = boundedInt(message.dailySparkAmount, 100, 1, 1000);';
html = replaceAllRequired(html, bridgeState, bridgeReplacement, 'Daily Spark wallet status');
const refillState = 'state.practiceRefillAvailable=message.practiceRefillAvailable===true;';
const refillReplacement = refillState + 'state.dailySparkReady=true;state.dailySparkAvailable=message.dailySparkAvailable===true;state.dailySparkClaimedToday=message.dailySparkClaimedToday===true;state.dailySparkReason=typeof message.dailySparkReason==="string"?message.dailySparkReason.slice(0,160):"";state.dailySparkAmount=boundedInt(message.dailySparkAmount,100,1,1000);';
html = replaceOnce(html, refillState, refillReplacement, 'Daily Spark refill status');

const dailyMessageHandler = '      if (message.type === "daily-spark-result") {\n        state.dailySparkPending = false;\n        state.dailySparkReady = true;\n        state.dailySparkAvailable = message.dailySparkAvailable === true;\n        state.dailySparkClaimedToday = message.dailySparkClaimedToday === true;\n        state.dailySparkReason = typeof message.dailySparkReason === "string" ? message.dailySparkReason.slice(0, 160) : "";\n        state.dailySparkAmount = boundedInt(message.dailySparkAmount, 100, 1, 1000);\n        if (Number.isSafeInteger(message.balance) && message.balance >= 0 && message.balance <= MAX_HOUSE_CHIPS) { state.sparks = message.balance; walletAckBalance = message.balance; }\n        showToast(message.ok === true ? (message.duplicate ? "Your Daily Spark is already claimed today." : "+" + state.dailySparkAmount + " House Chips. Your Daily Spark is ready.") : String(message.reason || "The Daily Spark could not be claimed.").slice(0, 180));\n        renderWallet();\n        return;\n      }\n';
html = replaceOnce(
  html,
  '      if (message.type === "wallet-balance") {',
  dailyMessageHandler + '      if (message.type === "wallet-balance") {',
  'Daily Spark wallet response'
);

const refillListener = '    document.getElementById("btn-refill")?.addEventListener("click",()=>{if(!walletConnected||!walletPort||walletBlocked)return;try{walletPort.postMessage({type:"practice-refill"});showToast("Checking your free House Chips refill…");}catch(_){showToast("The refill request could not be sent. Reopen Spark Palace to retry.");}});';
const dailyListener = '    document.getElementById("btn-daily-spark")?.addEventListener("click",()=>{if(!walletConnected||!walletPort||walletBlocked||!state.dailySparkReady||!state.dailySparkAvailable||state.dailySparkPending)return;state.dailySparkPending=true;renderWallet();try{walletPort.postMessage({type:"daily-spark-claim"});}catch(_){state.dailySparkPending=false;showToast("The Daily Spark request could not be sent. Reopen Spark Palace to retry.");renderWallet();}});';
html = replaceOnce(html, refillListener, refillListener + '\n' + dailyListener, 'Daily Spark claim action');

const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(match => !/\bsrc\s*=/.test(match[1]));
assert.equal(inlineScripts.length, 1, 'Expected exactly one inline application script for the page CSP.');
const inlineHash = createHash('sha256').update(inlineScripts[0][2], 'utf8').digest('base64');
const cspMatch = html.match(/(<meta http-equiv="Content-Security-Policy" content=")([^"]+)(")/i);
assert.ok(cspMatch, 'Spark Palace CSP meta tag is missing.');
assert.match(cspMatch[2], /&#x27;sha256-[^&]+&#x27;/, 'The inline-script CSP hash token is missing.');
const updatedCsp = cspMatch[2].replace(/&#x27;sha256-[^&]+&#x27;/, '&#x27;sha256-' + inlineHash + '&#x27;');
html = html.replace(cspMatch[0], cspMatch[1] + updatedCsp + cspMatch[3]);

assert.equal(html.includes(String.fromCharCode(8212)), false, 'The generated Spark Palace page contains an em dash.');
assert.equal(adapter.includes(String.fromCharCode(8212)), false, 'The Spark Palace adapter contains an em dash.');
assert.equal(wallet.includes(String.fromCharCode(8212)), false, 'The House Chips service contains an em dash.');
assert.equal(anomaly.includes(String.fromCharCode(8212)), false, 'The Field Notes service contains an em dash.');

await write('games/spark-palace.html', html);
await write('games/apps/spark-palace/spark-palace-run-adapters.js', adapter);
await write('runtime/services/spark-wallet.js', wallet);
await write('runtime/services/curioid-anomaly-engine.js', anomaly);
const artworkTarget = path.join(v2Root, 'public/games/apps/spark-palace/spark-palace-bankroll-vault.webp');
await mkdir(path.dirname(artworkTarget), { recursive: true });
await writeFile(artworkTarget, artwork);

const pageHash = createHash('sha256').update(html, 'utf8').digest('hex');
console.log('Spark Palace build complete: ' + html.length + ' characters, CSP hash updated, separate House Chips bridge preserved, Daily Spark UI added, source SHA-256 ' + pageHash + '.');
