import {dealThresholdLevel,getThresholdMaxValue,isThresholdMoveValid,THRESHOLD_ANOMALY_CYCLE} from './threshold-core.ts';
const thresholdStyles=":host {\n      --bg: #0b0d10;\n      --panel: #11151a;\n      --panel-2: #161b22;\n      --border: #242b35;\n      --border-soft: #1a2028;\n      --text: #d7dde4;\n      --muted: #7e8998;\n      --dim: #49525e;\n      --amber: #d6a458;\n      --amber-soft: rgba(214, 164, 88, 0.14);\n      --teal: #6ba69f;\n      --teal-soft: rgba(107, 166, 159, 0.14);\n      --danger: #c8695a;\n      --danger-soft: rgba(200, 105, 90, 0.14);\n      --ok: #79a97c;\n      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", monospace;\n      --sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif;\n    }\n\n    * { box-sizing: border-box; }\n\n    :host{display:block;min-height:100%;background:var(--bg);color:var(--text);font-family:var(--sans);overflow-x:hidden;user-select:none;}\n\n    /* Liminal waiting-room floor grid & soft ambient lighting (zero jumpscares) */\n    .app::before {\n      content: \"\";\n      position: fixed;\n      inset: 0;\n      pointer-events: none;\n      background:\n        radial-gradient(circle at 50% 18%, rgba(107, 166, 159, 0.05), transparent 55%),\n        radial-gradient(circle at 50% 82%, rgba(214, 164, 88, 0.04), transparent 60%),\n        linear-gradient(to right, rgba(255, 255, 255, 0.017) 1px, transparent 1px),\n        linear-gradient(to bottom, rgba(255, 255, 255, 0.017) 1px, transparent 1px);\n      background-size: 100% 100%, 100% 100%, 44px 44px, 44px 44px;\n      z-index: 0;\n    }\n\n    .app::after {\n      content: \"\";\n      position: fixed;\n      inset: 0;\n      pointer-events: none;\n      box-shadow: inset 0 0 120px rgba(0, 0, 0, 0.78);\n      z-index: 1;\n    }\n\n    .app {\n      position: relative;\n      z-index: 2;\n      max-width: 1100px;\n      margin: 0 auto;\n      padding: 22px 20px 44px;\n      display: flex;\n      flex-direction: column;\n      gap: 16px;\n    }\n\n    header {\n      display: flex;\n      flex-wrap: wrap;\n      align-items: center;\n      justify-content: space-between;\n      gap: 12px;\n      padding: 14px 18px;\n      background: rgba(17, 21, 26, 0.9);\n      border: 1px solid var(--border);\n      border-radius: 10px;\n      backdrop-filter: blur(6px);\n    }\n\n    .brand {\n      display: flex;\n      flex-direction: column;\n      gap: 3px;\n    }\n\n    .brand-title {\n      font-family: var(--mono);\n      font-size: 13px;\n      letter-spacing: 0.2em;\n      color: var(--amber);\n      text-transform: uppercase;\n    }\n\n    .brand-sub {\n      font-size: 12px;\n      color: var(--muted);\n    }\n\n    .hud {\n      display: flex;\n      flex-wrap: wrap;\n      align-items: center;\n      gap: 10px;\n      font-family: var(--mono);\n      font-size: 12px;\n    }\n\n    .stat {\n      padding: 6px 10px;\n      background: var(--panel-2);\n      border: 1px solid var(--border-soft);\n      border-radius: 6px;\n      display: flex;\n      align-items: center;\n      gap: 7px;\n    }\n\n    .stat-label { color: var(--muted); }\n    .stat-val { color: var(--text); font-weight: 600; }\n\n    .pips {\n      display: inline-flex;\n      gap: 4px;\n      align-items: center;\n    }\n\n    .pip {\n      width: 8px;\n      height: 8px;\n      border-radius: 50%;\n      background: var(--teal);\n      box-shadow: 0 0 8px rgba(107, 166, 159, 0.45);\n      transition: opacity 0.3s ease, transform 0.3s ease;\n    }\n\n    .pip.lost {\n      background: var(--dim);\n      box-shadow: none;\n      opacity: 0.3;\n      transform: scale(0.8);\n    }\n\n    .controls-top {\n      display: flex;\n      flex-wrap: wrap;\n      gap: 8px;\n      align-items: center;\n    }\n\n    button {\n      font-family: var(--mono);\n      font-size: 11.5px;\n      color: var(--text);\n      background: var(--panel-2);\n      border: 1px solid var(--border);\n      border-radius: 6px;\n      padding: 7px 11px;\n      cursor: pointer;\n      transition: border-color 0.2s ease, background 0.2s ease, transform 0.12s ease;\n    }\n\n    button:hover:not(:disabled) {\n      border-color: var(--amber);\n      background: #1c222a;\n    }\n\n    button:active:not(:disabled) {\n      transform: translateY(1px);\n    }\n\n    button:disabled {\n      opacity: 0.38;\n      cursor: not-allowed;\n    }\n\n    button.accent {\n      border-color: rgba(214, 164, 88, 0.45);\n      color: var(--amber);\n    }\n\n    button.active-mode {\n      border-color: var(--teal);\n      color: var(--teal);\n      background: var(--teal-soft);\n    }\n\n    .sector-banner {\n      display: flex;\n      flex-wrap: wrap;\n      align-items: center;\n      justify-content: space-between;\n      gap: 10px;\n      padding: 10px 16px;\n      border-radius: 8px;\n      border: 1px solid var(--border-soft);\n      background: rgba(17, 21, 26, 0.72);\n      font-family: var(--mono);\n      font-size: 11.5px;\n      color: var(--muted);\n    }\n\n    .sector-banner.anomaly {\n      border-color: rgba(214, 164, 88, 0.4);\n      background: rgba(214, 164, 88, 0.05);\n      color: var(--amber);\n    }\n\n    /* Automata */\n    .automata-grid {\n      display: grid;\n      grid-template-columns: repeat(2, minmax(0, 1fr));\n      gap: 14px;\n    }\n\n    @media (max-width: 720px) {\n      .automata-grid { grid-template-columns: 1fr; }\n    }\n\n    .bot-card {\n      background: rgba(17, 21, 26, 0.9);\n      border: 1px solid var(--border);\n      border-radius: 10px;\n      padding: 15px 16px;\n      display: flex;\n      flex-direction: column;\n      gap: 10px;\n      transition: border-color 0.3s ease, box-shadow 0.3s ease;\n    }\n\n    .bot-card.drifting {\n      border-color: rgba(214, 164, 88, 0.45);\n    }\n\n    .bot-card.poised {\n      border-color: rgba(214, 164, 88, 0.85);\n      box-shadow: 0 0 24px rgba(214, 164, 88, 0.1);\n    }\n\n    .bot-card.hesitating {\n      border-color: rgba(107, 166, 159, 0.55);\n    }\n\n    .bot-top {\n      display: flex;\n      align-items: center;\n      justify-content: space-between;\n      gap: 8px;\n    }\n\n    .bot-name {\n      font-family: var(--mono);\n      font-size: 12px;\n      letter-spacing: 0.14em;\n      color: var(--teal);\n      display: flex;\n      align-items: center;\n      gap: 8px;\n    }\n\n    .dot {\n      width: 7px;\n      height: 7px;\n      border-radius: 50%;\n      background: var(--dim);\n    }\n\n    .bot-card.drifting .dot {\n      background: var(--amber);\n      animation: softPulse 2.4s ease-in-out infinite;\n    }\n\n    .bot-card.poised .dot {\n      background: var(--amber);\n      animation: softPulse 1.05s ease-in-out infinite;\n    }\n\n    .bot-card.hesitating .dot {\n      background: var(--teal);\n      animation: softPulse 1.7s ease-in-out infinite;\n    }\n\n    @keyframes softPulse {\n      0%, 100% { opacity: 0.35; transform: scale(0.92); }\n      50% { opacity: 1; transform: scale(1.15); }\n    }\n\n    .bot-tag {\n      font-family: var(--mono);\n      font-size: 10.5px;\n      padding: 3px 8px;\n      border-radius: 999px;\n      border: 1px solid var(--border);\n      color: var(--muted);\n      background: var(--panel-2);\n    }\n\n    .bot-card.drifting .bot-tag,\n    .bot-card.poised .bot-tag {\n      color: var(--amber);\n      border-color: rgba(214, 164, 88, 0.35);\n      background: var(--amber-soft);\n    }\n\n    .bot-card.hesitating .bot-tag {\n      color: var(--teal);\n      border-color: rgba(107, 166, 159, 0.35);\n      background: var(--teal-soft);\n    }\n\n    .bot-meta {\n      display: flex;\n      justify-content: space-between;\n      flex-wrap: wrap;\n      gap: 6px;\n      font-family: var(--mono);\n      font-size: 11px;\n      color: var(--muted);\n    }\n\n    .tells-row {\n      display: flex;\n      flex-wrap: wrap;\n      gap: 6px;\n      font-family: var(--mono);\n      font-size: 10.5px;\n    }\n\n    .tell-chip {\n      padding: 3px 7px;\n      border-radius: 5px;\n      background: var(--panel-2);\n      border: 1px solid var(--border-soft);\n      color: #b5bec9;\n    }\n\n    .tell-chip.accent-tell {\n      color: var(--amber);\n      border-color: rgba(214, 164, 88, 0.3);\n    }\n\n    .tell-chip.calm-tell {\n      color: var(--teal);\n      border-color: rgba(107, 166, 159, 0.3);\n    }\n\n    .bot-clue {\n      font-size: 12.5px;\n      color: #bcc5cf;\n      line-height: 1.45;\n      min-height: 36px;\n    }\n\n    .bar-track {\n      height: 5px;\n      width: 100%;\n      background: #0a0c0f;\n      border-radius: 999px;\n      overflow: hidden;\n      border: 1px solid rgba(255, 255, 255, 0.04);\n    }\n\n    .bar-fill {\n      height: 100%;\n      width: 0%;\n      background: linear-gradient(90deg, var(--teal), var(--amber));\n      transition: width 0.2s linear;\n    }\n\n    .bot-backs {\n      display: flex;\n      gap: 5px;\n      min-height: 22px;\n      align-items: center;\n      flex-wrap: wrap;\n    }\n\n    .mini-card {\n      width: 15px;\n      height: 21px;\n      border-radius: 3px;\n      border: 1px solid var(--border);\n      background: repeating-linear-gradient(\n        -45deg,\n        rgba(107, 166, 159, 0.14),\n        rgba(107, 166, 159, 0.14) 3px,\n        rgba(17, 21, 26, 0.9) 3px,\n        rgba(17, 21, 26, 0.9) 6px\n      );\n    }\n\n    /* Threshold & Telemetry */\n    .stage {\n      display: grid;\n      grid-template-columns: 1fr auto 1fr;\n      align-items: center;\n      gap: 18px;\n      padding: 18px;\n      background: rgba(17, 21, 26, 0.78);\n      border: 1px solid var(--border);\n      border-radius: 12px;\n    }\n\n    @media (max-width: 760px) {\n      .stage {\n        grid-template-columns: 1fr;\n        justify-items: center;\n        text-align: center;\n      }\n    }\n\n    .info-col {\n      display: flex;\n      flex-direction: column;\n      gap: 6px;\n      font-size: 12.5px;\n      color: var(--muted);\n      line-height: 1.5;\n    }\n\n    .info-col strong {\n      font-family: var(--mono);\n      font-size: 11px;\n      letter-spacing: 0.12em;\n      text-transform: uppercase;\n      color: var(--text);\n    }\n\n    .telemetry-line {\n      font-family: var(--mono);\n      font-size: 11px;\n      color: var(--teal);\n    }\n\n    .threshold-card {\n      width: 138px;\n      height: 184px;\n      border-radius: 12px;\n      border: 1px solid var(--border);\n      background: var(--panel-2);\n      display: flex;\n      flex-direction: column;\n      align-items: center;\n      justify-content: space-between;\n      padding: 12px;\n      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.5);\n      transition: border-color 0.25s ease, box-shadow 0.25s ease;\n    }\n\n    .threshold-card.ok {\n      border-color: var(--ok);\n      box-shadow: 0 0 28px rgba(121, 169, 124, 0.2);\n    }\n\n    .threshold-card.err {\n      border-color: var(--danger);\n      box-shadow: 0 0 28px rgba(200, 105, 90, 0.25);\n    }\n\n    .t-cap {\n      font-family: var(--mono);\n      font-size: 10px;\n      letter-spacing: 0.14em;\n      color: var(--muted);\n      text-transform: uppercase;\n    }\n\n    .t-num {\n      font-family: var(--mono);\n      font-size: 46px;\n      font-weight: 600;\n      color: var(--text);\n      line-height: 1;\n    }\n\n    .t-num.open {\n      font-size: 19px;\n      color: var(--dim);\n      letter-spacing: 0.18em;\n    }\n\n    /* Player Hand */\n    .hand-panel {\n      background: rgba(17, 21, 26, 0.9);\n      border: 1px solid var(--border);\n      border-radius: 12px;\n      padding: 16px 18px;\n      display: flex;\n      flex-direction: column;\n      gap: 14px;\n    }\n\n    .hand-header {\n      display: flex;\n      flex-wrap: wrap;\n      align-items: center;\n      justify-content: space-between;\n      gap: 8px;\n    }\n\n    .hand-title {\n      font-family: var(--mono);\n      font-size: 12px;\n      letter-spacing: 0.14em;\n      color: var(--amber);\n      text-transform: uppercase;\n    }\n\n    .hand-sub {\n      font-size: 12px;\n      color: var(--muted);\n    }\n\n    .hand-cards {\n      display: flex;\n      flex-wrap: wrap;\n      gap: 12px;\n      min-height: 148px;\n      align-items: center;\n    }\n\n    .card-btn {\n      position: relative;\n      width: 106px;\n      height: 144px;\n      border-radius: 10px;\n      background: var(--panel-2);\n      border: 1px solid var(--border);\n      padding: 10px;\n      display: flex;\n      flex-direction: column;\n      justify-content: space-between;\n      overflow: hidden;\n      transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;\n    }\n\n    .card-btn:hover:not(:disabled) {\n      transform: translateY(-6px);\n      border-color: var(--amber);\n      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);\n    }\n\n    .card-btn.below-lock {\n      border-color: rgba(200, 105, 90, 0.55);\n      background: rgba(200, 105, 90, 0.05);\n    }\n\n    .hold-fill {\n      position: absolute;\n      left: 0;\n      bottom: 0;\n      width: 100%;\n      height: 0%;\n      background: rgba(214, 164, 88, 0.16);\n      pointer-events: none;\n    }\n\n    .c-top, .c-bot {\n      position: relative;\n      z-index: 1;\n      font-family: var(--mono);\n      font-size: 10px;\n      color: var(--dim);\n      text-align: center;\n    }\n\n    .c-top { text-align: left; }\n    .c-bot { letter-spacing: 0.06em; color: var(--muted); }\n\n    .card-btn.below-lock .c-bot {\n      color: var(--danger);\n    }\n\n    .c-val {\n      position: relative;\n      z-index: 1;\n      font-family: var(--mono);\n      font-size: 33px;\n      font-weight: 600;\n      text-align: center;\n      color: var(--text);\n    }\n\n    /* Log */\n    .log {\n      background: rgba(11, 13, 16, 0.88);\n      border: 1px solid var(--border-soft);\n      border-radius: 10px;\n      padding: 12px 14px;\n      font-family: var(--mono);\n      font-size: 11.5px;\n      color: var(--muted);\n      max-height: 136px;\n      overflow-y: auto;\n      display: flex;\n      flex-direction: column;\n      gap: 5px;\n    }\n\n    .log .ok { color: var(--teal); }\n    .log .err { color: var(--danger); }\n    .log .warn { color: var(--amber); }\n\n    /* Modal */\n    .backdrop {\n      position: fixed;\n      inset: 0;\n      background: rgba(7, 9, 12, 0.82);\n      display: none;\n      align-items: center;\n      justify-content: center;\n      padding: 20px;\n      z-index: 30;\n      backdrop-filter: blur(4px);\n    }\n\n    .backdrop.open { display: flex; }\n\n    .modal {\n      max-width: 560px;\n      width: 100%;\n      background: var(--panel);\n      border: 1px solid var(--border);\n      border-radius: 12px;\n      padding: 22px;\n      display: flex;\n      flex-direction: column;\n      gap: 14px;\n      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75);\n    }\n\n    .modal h2 {\n      margin: 0;\n      font-family: var(--mono);\n      font-size: 14.5px;\n      letter-spacing: 0.14em;\n      color: var(--amber);\n      text-transform: uppercase;\n    }\n\n    .modal p, .modal li {\n      font-size: 13px;\n      line-height: 1.55;\n      color: #bec7d1;\n      margin: 0;\n    }\n\n    .modal ul {\n      padding-left: 18px;\n      display: flex;\n      flex-direction: column;\n      gap: 7px;\n    }\n\n    .modal-foot {\n      display: flex;\n      justify-content: flex-end;\n      gap: 10px;\n      margin-top: 4px;\n    }.career-stat .stat-val{color:var(--teal)}button:focus-visible{outline:3px solid var(--teal);outline-offset:3px}.modal button:focus-visible{outline-color:var(--amber)}@media(max-width:720px){.hud{width:100%}.stat{flex:1 1 auto}.controls-top{width:100%}.controls-top button{flex:1 1 auto;min-height:40px}.card-btn{min-width:92px;min-height:132px;touch-action:manipulation}.hand-cards{gap:8px}}@media(prefers-reduced-motion:reduce){.app *,.app *::before,.app *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}",thresholdMarkup="<div class=\"app\" id=\"thresholdApp\">\n    <header>\n      <div class=\"brand\">\n        <div class=\"brand-title\">THRESHOLD // INFINITE</div>\n        <div class=\"brand-sub\">SILENT CORRIDOR / ASCEND WITHOUT BREAKING THE ORDER</div>\n      </div>\n\n      <div class=\"hud\">\n        <div class=\"stat\">\n          <span class=\"stat-label\">LEVEL</span>\n          <span class=\"stat-val\" id=\"hudSector\">1</span>\n        </div>\n        <div class=\"stat\">\n          <span class=\"stat-label\">COHERENCE</span>\n          <span class=\"pips\" id=\"hudLives\"></span>\n        </div>\n        <div class=\"stat\">\n          <span class=\"stat-label\">SYNC TOKENS</span>\n          <span class=\"stat-val\" id=\"hudTokens\">1</span>\n        </div>\n        <div class=\"stat\">\n          <span class=\"stat-label\">CARDS LEFT</span>\n          <span class=\"stat-val\" id=\"hudLeft\">0</span>\n        </div>\n        <div class=\"stat career-stat\"><span class=\"stat-label\">BEST LEVEL</span><span class=\"stat-val\" id=\"hudBest\">---</span></div>\n        <div class=\"stat career-stat\"><span class=\"stat-label\">LEVELS CLEARED</span><span class=\"stat-val\" id=\"hudWins\">0</span></div>\n      </div>\n\n      <div class=\"controls-top\">\n        <button id=\"btnHoldMode\" type=\"button\" aria-pressed=\"false\" title=\"Toggle Hold-to-Release\">RELEASE: CLICK</button>\n        <button id=\"btnPause\" type=\"button\" aria-pressed=\"false\" title=\"Shortcut: Space\">PAUSE</button>\n        <button id=\"btnAudio\" type=\"button\" aria-pressed=\"false\">DRONE: OFF</button>\n        <button id=\"btnProtocol\" type=\"button\">PROTOCOL</button>\n        <button id=\"btnReset\" type=\"button\" class=\"accent\">RESET</button>\n      </div>\n    </header>\n\n    <div class=\"sector-banner\" id=\"sectorBanner\" role=\"status\" aria-live=\"polite\">\n      <span id=\"anomalyLabel\">CORRIDOR STATE: STANDARD CALIBRATION</span>\n      <span id=\"silenceStatus\">SILENCE: NONE</span>\n    </div>\n\n    <section class=\"automata-grid\" aria-label=\"Automata opponents\">\n      <div class=\"bot-card\" id=\"botCard0\">\n        <div class=\"bot-top\">\n          <div class=\"bot-name\">\n            <span class=\"dot\"></span>\n            <span>AUTOMATON // ALPHA</span>\n          </div>\n          <span class=\"bot-tag\" id=\"botTag0\">DORMANT</span>\n        </div>\n        <div class=\"bot-meta\">\n          <span id=\"botCount0\">0 HELD</span>\n          <span id=\"botBand0\">CORRIDOR: --</span>\n        </div>\n        <div class=\"tells-row\" id=\"botTells0\"></div>\n        <div class=\"bot-clue\" id=\"botClue0\">Awaiting corridor sync...</div>\n        <div class=\"bar-track\">\n          <div class=\"bar-fill\" id=\"botBar0\"></div>\n        </div>\n        <div class=\"bot-backs\" id=\"botBacks0\"></div>\n      </div>\n\n      <div class=\"bot-card\" id=\"botCard1\">\n        <div class=\"bot-top\">\n          <div class=\"bot-name\">\n            <span class=\"dot\"></span>\n            <span>AUTOMATON // BETA</span>\n          </div>\n          <span class=\"bot-tag\" id=\"botTag1\">DORMANT</span>\n        </div>\n        <div class=\"bot-meta\">\n          <span id=\"botCount1\">0 HELD</span>\n          <span id=\"botBand1\">CORRIDOR: --</span>\n        </div>\n        <div class=\"tells-row\" id=\"botTells1\"></div>\n        <div class=\"bot-clue\" id=\"botClue1\">Awaiting corridor sync...</div>\n        <div class=\"bar-track\">\n          <div class=\"bar-fill\" id=\"botBar1\"></div>\n        </div>\n        <div class=\"bot-backs\" id=\"botBacks1\"></div>\n      </div>\n    </section>\n\n    <section class=\"stage\" aria-label=\"Threshold\">\n      <div class=\"info-col\">\n        <strong>Ascending Threshold</strong>\n        <span>Every card placed must be strictly higher than the current threshold. A card at or below the threshold costs 1 Coherence and deals a fresh hand at the same level. A depleted run restarts at Level 1.</span>\n        <span class=\"telemetry-line\" id=\"echoReadout\">AFTERIMAGE: NO PRIOR PLACEMENT</span>\n        <span class=\"telemetry-line\" id=\"densityReadout\">ABOVE THRESHOLD: 100 OF 100 POSSIBLE</span>\n      </div>\n\n      <div class=\"threshold-card\" id=\"thresholdCard\">\n        <div class=\"t-cap\">THRESHOLD</div>\n        <div class=\"t-num open\" id=\"thresholdNum\">OPEN</div>\n        <div class=\"t-cap\" id=\"thresholdCount\">0 PLACED</div>\n      </div>\n\n      <div class=\"info-col\">\n        <strong>Sync Token [T]</strong>\n        <span>Dampens automata drift, clears hesitation locks, and sharpens corridor estimates. Wide jumps (+25 or more) trigger brief corridor silence.</span>\n        <div style=\"margin-top:4px;\">\n          <button id=\"btnToken\" type=\"button\" class=\"accent\">USE SYNC TOKEN</button>\n        </div>\n      </div>\n    </section>\n\n    <section class=\"hand-panel\" aria-label=\"Player Hand\">\n      <div class=\"hand-header\">\n        <div class=\"hand-title\">YOUR HAND // KEYS [1-9] OR CLICK</div>\n        <div class=\"hand-sub\" id=\"handSub\">Read tells, cadence, and corridor density before releasing a card.</div>\n      </div>\n      <div class=\"hand-cards\" id=\"handCards\"></div>\n    </section>\n\n    <div class=\"log\" id=\"logBox\" role=\"log\" aria-live=\"polite\" aria-label=\"Game events\"></div>\n  </div>\n\n  <div class=\"backdrop\" id=\"backdrop\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"modalTitle\" aria-describedby=\"modalBody\" aria-hidden=\"true\">\n    <div class=\"modal\">\n      <h2 id=\"modalTitle\">THRESHOLD PROTOCOL</h2>\n      <div id=\"modalBody\">\n        <ul>\n          <li><strong>The Loop:</strong> Level 1 starts with numbers from 1 to 100. Each completed level adds 10 to the maximum number. You and two blind automata receive N cards each, where N is the current level.</li>\n          <li><strong>Strict Order and Level 1 Reset:</strong> Cards must reach the threshold in <strong>ascending order</strong>. A broken sequence costs <strong>1 Coherence</strong> and resets the range to <strong>100</strong> at Level 1.</li>\n          <li><strong>Bot Tells:</strong> Read each automaton's <em>Corridor Band</em>, <em>Weight Tell</em> (Low / Mid / Upper range), <em>Cadence Tell</em> (Steady / Surging / Hesitant / Stalled), and <em>Signal Clarity</em>.</li>\n          <li><strong>Sympathy, Silence &amp; Anomalies:</strong> High tension nudges the partner automaton; wide jumps (+25+) create brief silence; The corridor anomalies recur every 12 levels.</li>\n        </ul>\n      </div>\n      <div class=\"modal-foot\">\n        <button id=\"modalClose\">CLOSE</button>\n        <button id=\"modalAction\" class=\"accent\">BEGIN LEVEL 1</button>\n      </div>\n    </div>\n  </div>";
export function bindThreshold(host,api={}){
 const shadow=host.shadowRoot||host.attachShadow({mode:'open'});shadow.innerHTML=`<style>${thresholdStyles}</style>${thresholdMarkup}`;
 const root=shadow,doc=host.ownerDocument,win=doc.defaultView||window,getById=id=>root.querySelector('#'+id);
 const lifecycleController=new AbortController(),pendingTimeouts=new Set(),reducedMotion=win.matchMedia?win.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
 let rafId=0,disposed=false,lifecyclePaused=false,inView=true;
 function canRun(){return !disposed&&!lifecyclePaused&&!doc.hidden&&inView;}
 function schedule(){if(!rafId&&canRun()){game.lastFrame=win.performance.now();rafId=win.requestAnimationFrame(step);}}
 function stopLoop(){if(rafId)win.cancelAnimationFrame(rafId);rafId=0;game.lastFrame=0;cancelHold();}
const MAX_LIVES = 4;
      const HOLD_DURATION_MS = 380;

      const ANOMALIES = {
        4: {
          code: "WIDE BAND",
          desc: "Corridor estimates widen (±18); rely more on timing and tells."
        },
        8: {
          code: "OPAQUE ECHO",
          desc: "Afterimage gap deltas are masked on the threshold readout."
        },
        11: {
          code: "BRISK DRIFT",
          desc: "Automata drift 20% faster with tighter corridor estimates."
        }
      };

      const game = {
        level: 1,
        maxValue: 100,
        lives: MAX_LIVES,
        tokens: 1,
        topCard: 0,
        prevCard: 0,
        prevGap: 0,
        placed: 0,
        silenceTimer: 0,
        hand: [],
        bots: [],
        paused: false,
        over: false,
        holdMode: Boolean(api.preferences?.holdMode),
        modalKind: "protocol", // "protocol" | "levelClear" | "sequenceBreak" | "defeat"
        lastFrame: win.performance.now(),
        audioOn: false,
        ctx: null,
        masterGain: null,
        holdTimer: null,
        holdStart: 0,
        holdingIndex: null
      };

      const ui = {
        hudSector: getById("hudSector"),
        hudLives: getById("hudLives"),
        hudTokens: getById("hudTokens"),
        hudLeft: getById("hudLeft"),
        hudBest: getById("hudBest"),
        hudWins: getById("hudWins"),
        sectorBanner: getById("sectorBanner"),
        anomalyLabel: getById("anomalyLabel"),
        silenceStatus: getById("silenceStatus"),
        handCards: getById("handCards"),
        handSub: getById("handSub"),
        thresholdCard: getById("thresholdCard"),
        thresholdNum: getById("thresholdNum"),
        thresholdCount: getById("thresholdCount"),
        echoReadout: getById("echoReadout"),
        densityReadout: getById("densityReadout"),
        logBox: getById("logBox"),
        btnHoldMode: getById("btnHoldMode"),
        btnPause: getById("btnPause"),
        btnAudio: getById("btnAudio"),
        btnProtocol: getById("btnProtocol"),
        btnReset: getById("btnReset"),
        btnToken: getById("btnToken"),
        backdrop: getById("backdrop"),
        modalTitle: getById("modalTitle"),
        modalBody: getById("modalBody"),
        modalAction: getById("modalAction"),
        modalClose: getById("modalClose")
      };

      function getAnomaly(level = game.level) {
        const cycleLevel = ((level - 1) % THRESHOLD_ANOMALY_CYCLE) + 1;
        return ANOMALIES[cycleLevel] || null;
      }

      function writeLog(text, kind = "") {
        const line = document.createElement("div");
        line.className = kind;
        const stamp = new Date().toTimeString().slice(0, 8);
        line.textContent = `[${stamp}] ${text}`;
        ui.logBox.prepend(line);
        while (ui.logBox.children.length > 55) {
          ui.logBox.removeChild(ui.logBox.lastChild);
        }
      }

      function toggleAudio() {
        try {
          if (!game.audioOn) {
            const AudioContextClass = win.AudioContext || win.webkitAudioContext;
            if (!AudioContextClass) return;
            if (!game.ctx) {
              game.ctx = new AudioContextClass();
              const gain = game.ctx.createGain();
              gain.gain.value = 0.045;
              gain.connect(game.ctx.destination);
              game.masterGain = gain;

              [65.41, 98.0, 130.81].forEach((freq, i) => {
                const osc = game.ctx.createOscillator();
                const g = game.ctx.createGain();
                osc.type = i === 1 ? "triangle" : "sine";
                osc.frequency.value = freq;
                g.gain.value = i === 0 ? 0.45 : 0.14;
                osc.connect(g);
                g.connect(gain);
                osc.start();
              });
            } else if (game.ctx.state === "suspended") {
              game.ctx.resume();
            }
            game.masterGain.gain.setTargetAtTime(0.045, game.ctx.currentTime, 0.35);
            game.audioOn = true;
            ui.btnAudio.textContent = "DRONE: ON";
            ui.btnAudio.setAttribute("aria-pressed", "true");
            writeLog("Low room hum engaged.");
          } else {
            if (game.masterGain && game.ctx) {
              game.masterGain.gain.setTargetAtTime(0.0001, game.ctx.currentTime, 0.25);
            }
            game.audioOn = false;
            ui.btnAudio.textContent = "DRONE: OFF";
            ui.btnAudio.setAttribute("aria-pressed", "false");
            writeLog("Low room hum muted.");
          }
        } catch (_) {
          // Safe no-op if audio blocked
        }
      }

      function playCue(type) {
        if (!game.audioOn || !game.ctx || game.ctx.state !== "running" || !game.masterGain) return;
        const now = game.ctx.currentTime;
        const osc = game.ctx.createOscillator();
        const gain = game.ctx.createGain();

        if (type === "ok") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(320, now);
          osc.frequency.exponentialRampToValueAtTime(426, now + 0.16);
          gain.gain.setValueAtTime(0.03, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
        } else if (type === "err") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.linearRampToValueAtTime(120, now + 0.32);
          gain.gain.setValueAtTime(0.04, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(240, now);
          gain.gain.setValueAtTime(0.02, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        }

        osc.connect(gain);
        gain.connect(game.masterGain);
        osc.start(now);
        osc.stop(now + 0.38);
      }

      function createShuffledDeck(maxValue = game.maxValue) {
        const deck = Array.from({ length: maxValue }, (_, i) => i + 1);
        for (let i = deck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
      }

      function corridorBand(cards, tight = false) {
        if (!cards.length) return "NONE";
        const anomaly = getAnomaly();
        const low = cards[0];
        const high = cards[cards.length - 1];
        let pad = tight ? 7 : 13;
        if (anomaly && anomaly.code === "WIDE BAND") pad = 18;
        if (anomaly && anomaly.code === "BRISK DRIFT") pad = tight ? 6 : 10;

        const bMin = Math.max(1, Math.floor((low - pad) / 10) * 10);
        const bMax = Math.min(game.maxValue, Math.ceil((high + pad) / 10) * 10);
        return `${bMin}-${bMax}`;
      }

      function computeTells(bot) {
        if (!bot.cards.length) {
          return {
            weightTell: "RANGE: DEPLETED",
            cadenceTell: "CADENCE: IDLE",
            clarityTell: "SIGNAL: --",
            clue: "No cards left in this corridor."
          };
        }

        const lowest = bot.cards[0];
        const anomaly = getAnomaly();

        const lowBoundary = Math.floor(game.maxValue / 3);
        const upperBoundary = Math.ceil((game.maxValue * 2) / 3);
        let weightTell = `RANGE: MID FIELD (${lowBoundary + 1}-${upperBoundary})`;
        if (lowest <= lowBoundary) {
          weightTell = `RANGE: LOW END (1-${lowBoundary})`;
        } else if (lowest > upperBoundary) {
          weightTell = `RANGE: UPPER END (${upperBoundary + 1}-${game.maxValue})`;
        }

        let cadenceTell = "CADENCE: STEADY";
        if (game.silenceTimer > 0) {
          cadenceTell = "CADENCE: DAMPENED BY SILENCE";
        } else if (bot.hesitateTimer > 0) {
          cadenceTell = "CADENCE: HESITANT";
        } else if (bot.baseRate >= 12.5) {
          cadenceTell = "CADENCE: SURGING";
        } else if (bot.baseRate <= 7.8) {
          cadenceTell = "CADENCE: MEASURED";
        }

        let clarityTell = "SIGNAL: HAZY";
        if (bot.tightScan) {
          clarityTell = "SIGNAL: TUNED";
        } else if (anomaly && anomaly.code === "WIDE BAND") {
          clarityTell = "SIGNAL: DISPERSED";
        } else if (anomaly && anomaly.code === "BRISK DRIFT") {
          clarityTell = "SIGNAL: TIGHT";
        }

        let clue = "";
        if (bot.hesitateTimer > 0) {
          clue = `Holding back after corridor shift (${bot.cards.length} left). Lowest anchor leans ${weightTell.replace("RANGE: ", "").toLowerCase()}.`;
        } else if (bot.tension >= 78) {
          clue = `Near release threshold (${bot.cards.length} left). ${cadenceTell.replace("CADENCE: ", "Flow is ")} around ${corridorBand(bot.cards, bot.tightScan)}.`;
        } else if (bot.tension >= 36) {
          clue = `Drifting toward release (${bot.cards.length} left). Watch for low-range anchors before jumping wide.`;
        } else {
          clue = `Resting in corridor (${bot.cards.length} left). ${weightTell.replace("RANGE: ", "Anchor sits in ")} with ${clarityTell.replace("SIGNAL: ", "").toLowerCase()} telemetry.`;
        }

        return { weightTell, cadenceTell, clarityTell, clue };
      }

      function makeBot(id, code, cards) {
        const sorted = [...cards].sort((a, b) => a - b);
        const lowest = sorted[0] ?? 50;
        const bias = Math.max(0.58, (game.maxValue * 1.06 - lowest) / (game.maxValue * 0.72));
        const anomaly = getAnomaly();
        const mult = anomaly && anomaly.code === "BRISK DRIFT" ? 1.2 : 1.0;

        return {
          id,
          code,
          cards: sorted,
          tension: 10 + Math.random() * 18,
          baseRate: (7.2 + Math.random() * 5.2) * bias * mult,
          hesitateTimer: 0,
          sympathySent: false,
          tightScan: false,
          tag: "DORMANT",
          tells: {
            weightTell: "RANGE: --",
            cadenceTell: "CADENCE: --",
            clarityTell: "SIGNAL: --",
            clue: "Calibrating corridor..."
          },
          clueTimer: 2.0 + Math.random() * 2.2
        };
      }

      function cancelHold() {
        if (game.holdTimer) {
          win.cancelAnimationFrame(game.holdTimer);
          game.holdTimer = null;
        }
        game.holdingIndex = null;
        root.querySelectorAll(".hold-fill").forEach((el) => {
          el.style.height = "0%";
        });
      }

      function startLevel(level, resetRun = false) {
        cancelHold();
        if (resetRun) {
          game.lives = MAX_LIVES;
          game.tokens = 1;
          game.over = false;
          ui.logBox.innerHTML = "";
          void api.recordEvent?.("run-start", { level: 1, coherence: game.lives });
        }
        game.level = level;
        game.maxValue = getThresholdMaxValue(level);
        game.topCard = 0;
        game.prevCard = 0;
        game.prevGap = 0;
        game.placed = 0;
        game.silenceTimer = 0;
        game.paused = false;
        ui.btnPause.textContent = "PAUSE";
        const deck = createShuffledDeck(game.maxValue);
        const deal = dealThresholdLevel(deck, level);
        game.hand = deal.hand;
        game.bots = [makeBot(0, "ALPHA", deal.alpha), makeBot(1, "BETA", deal.beta)];
        const anomaly = getAnomaly(level);
        refreshBotTelemetry(true);
        if (anomaly) writeLog(`Level ${level} [ANOMALY: ${anomaly.code}] - ${anomaly.desc}`, "warn");
        else writeLog(`Level ${level} open. ${level} cards per entity in range 1-${game.maxValue}.`, "warn");
        renderAll();
      }

      function refreshBotTelemetry(force = false) {
        game.bots.forEach((bot) => {
          if (!bot.cards.length) {
            bot.tag = "SETTLED";
            bot.tension = 0;
          } else if (bot.hesitateTimer > 0) {
            bot.tag = "HESITATING";
          } else if (bot.tension >= 78) {
            bot.tag = "POISED";
          } else if (bot.tension >= 36) {
            bot.tag = "DRIFTING";
          } else {
            bot.tag = "DORMANT";
          }

          if (force || bot.clueTimer <= 0) {
            bot.tells = computeTells(bot);
            bot.clueTimer = 3.5 + Math.random() * 2.5;
          }
        });
      }

      function pulseThreshold(ok) {
        ui.thresholdCard.classList.remove("ok", "err");
        void ui.thresholdCard.offsetWidth;
        ui.thresholdCard.classList.add(ok ? "ok" : "err");
        if (!reducedMotion.matches) {
          const timeoutId = win.setTimeout(() => { pendingTimeouts.delete(timeoutId); ui.thresholdCard.classList.remove("ok", "err"); }, 420);
          pendingTimeouts.add(timeoutId);
        }
      }

      function commitCard(actor, value, botIdx = null) {
        if (game.over || game.paused) return;
        cancelHold();

        const prior = game.topCard;
        const delta = prior > 0 ? value - prior : value;
        game.placed += 1;

        if (isThresholdMoveValid(prior, value, game.maxValue)) {
          void api.recordEvent?.("card", { level: game.level, coherence: game.lives });
          game.prevCard = prior;
          game.prevGap = prior > 0 ? delta : 0;
          game.topCard = value;
          pulseThreshold(true);
          playCue("ok");

          if (prior > 0 && delta >= 25) {
            game.silenceTimer = Math.max(game.silenceTimer, 1.15);
            writeLog(`${actor} released [${value}] (gap +${delta}) - corridor falls quiet.`, "ok");
          } else {
            const gapText = prior > 0 ? ` (gap +${delta})` : "";
            writeLog(`${actor} released [${value}]${gapText}.`, "ok");
          }

          game.bots.forEach((b, idx) => {
            if (!b.cards.length || idx === botIdx) return;
            const lowest = b.cards[0];
            if (lowest < value) {
              b.hesitateTimer = Math.max(b.hesitateTimer, 0.8 + Math.random() * 0.7);
              b.tension = Math.min(92, b.tension + 11);
              b.clueTimer = 0;
            } else {
              b.tension = Math.min(95, b.tension + 7);
            }
          });

          evaluateLevel();
          if (!game.over) {
            renderAll();
          }
        } else {
          // One mistake costs Coherence but preserves current level progress.
          game.lives -= 1;
          void api.recordEvent?.("card", { level: game.level, coherence: game.lives });
          pulseThreshold(false);
          playCue("err");
          writeLog(
            `${actor} released [${value}] at or below threshold (${prior})! Coherence -1. Retry Level ${game.level} with the same range.`,
            "err"
          );

          if (game.lives <= 0) {
            game.lives = 0;
            game.over = true;
            void api.recordEvent?.("defeat", { level: game.level, coherence: 0 });
            renderAll();
            showModal("defeat", prior, value);
            return;
          }

          renderAll();
          showModal("sequenceBreak", prior, value);
        }
      }

      function playFromHand(idx) {
        if (game.over || game.paused) return;
        if (idx < 0 || idx >= game.hand.length) return;
        const [card] = game.hand.splice(idx, 1);
        if (card !== undefined) {
          commitCard("YOU", card, null);
        }
      }

      function triggerSyncToken() {
        if (game.over || game.paused || game.tokens <= 0) return;
        cancelHold();
        game.tokens -= 1;
        playCue("sync");
        game.bots.forEach((b) => {
          b.tension = Math.max(6, b.tension - 36);
          b.hesitateTimer = 0;
          b.sympathySent = false;
          b.tightScan = true;
          b.clueTimer = 0;
        });
        refreshBotTelemetry(true);
        writeLog("Sync Token spent: drift dampened, hesitation cleared, tells sharpened.", "warn");
        renderAll();
      }

      function evaluateLevel() {
        const remainingBots = game.bots.reduce((sum, bot) => sum + bot.cards.length, 0);
        if (game.hand.length !== 0 || remainingBots !== 0) return;
        let reward = "";
        if (game.level % 2 === 0) {
          if (game.lives < MAX_LIVES) { game.lives += 1; reward = "Coherence +1 restored."; }
          else { game.tokens += 1; reward = "Sync Token +1 granted."; }
        } else { game.tokens += 1; reward = "Sync Token +1 granted."; }
        void api.recordEvent?.("level-clear", { level: game.level, coherence: game.lives });
        const nextMax = getThresholdMaxValue(game.level + 1);
        writeLog(`Level ${game.level} aligned. The range expands to 1-${nextMax}. ${reward}`, "ok");
        showModal("levelClear", reward);
      }

      function showModal(kind, noteOrPrior = "", extraVal = null) {
        cancelHold();
        game.modalKind = kind;
        ui.backdrop.classList.add("open");
        ui.backdrop.setAttribute("aria-hidden", "false");
        ui.modalAction.focus();
        if (kind === "protocol") {
          ui.modalTitle.textContent = "THRESHOLD PROTOCOL";
          ui.modalBody.innerHTML = `
            <ul>
              <li><strong>The Loop:</strong> Level 1 starts with numbers from 1 to 100. Every completed level adds 10 to the maximum number. You and two blind automata receive N cards each, where N is the current level.</li>
              <li><strong>Strict Order and Recovery:</strong> Every card must be higher than the current threshold. A broken sequence costs 1 Coherence but retries the current level with the same range. Only a depleted run restarts at Level 1.</li>
              <li><strong>Bot Tells:</strong> Read each automaton's <em>Corridor Band</em>, <em>Weight Tell</em>, <em>Cadence Tell</em>, and <em>Signal Clarity</em>.</li>
              <li><strong>Sympathy, Silence and Anomalies:</strong> High tension nudges the partner automaton; wide jumps (+25+) create brief silence; the corridor anomalies recur every 12 levels.</li>
            </ul>
          `;
          ui.modalAction.textContent = "CONTINUE";
          ui.modalClose.textContent = "CLOSE";
        } else if (kind === "sequenceBreak") {
          ui.modalTitle.textContent = "SEQUENCE BROKEN // RETRY CURRENT LEVEL";
          ui.modalBody.innerHTML = `
            <p>Card <strong>${extraVal}</strong> did not exceed threshold <strong>${noteOrPrior}</strong> in Level ${game.level}.</p>
            <p><strong>1 Coherence</strong> lost (${game.lives} remaining). Keep Level ${game.level} and its <strong>1-${game.maxValue}</strong> range. A fresh hand is ready when you continue.</p>
          `;
          ui.modalAction.textContent = "RETRY LEVEL";
          ui.modalClose.textContent = "RETRY LEVEL";
        } else if (kind === "levelClear") {
          const nextLevel = game.level + 1;
          const nextMaxValue = getThresholdMaxValue(nextLevel);
          const nextAnomaly = getAnomaly(nextLevel);
          const nextNote = nextAnomaly ? ` <strong>Upcoming Anomaly (${nextAnomaly.code}):</strong> ${nextAnomaly.desc}` : "";
          ui.modalTitle.textContent = `LEVEL ${game.level} STABILIZED`;
          ui.modalBody.innerHTML = `
            <p>Level ${game.level} completed cleanly. ${noteOrPrior ? `<strong>${noteOrPrior}</strong>` : ""}</p>
            <p>Next up: Level ${nextLevel} with ${nextLevel} cards per entity and a 1-${nextMaxValue} number range.${nextNote}</p>
          `;
          ui.modalAction.textContent = `ENTER LEVEL ${nextLevel}`;
          ui.modalClose.textContent = `ENTER LEVEL ${nextLevel}`;
        } else if (kind === "defeat") {
          ui.modalTitle.textContent = "COHERENCE DEPLETED";
          ui.modalBody.innerHTML = `
            <p>Sequence broken in Level ${game.level} when <strong>${extraVal}</strong> fell at or below threshold <strong>${noteOrPrior}</strong>.</p>
            <p>Start again at Level 1 with the range back to <strong>1-100</strong>.</p>
          `;
          ui.modalAction.textContent = "NEW RUN";
          ui.modalClose.textContent = "NEW RUN";
        }
      }

      function hideModal(restoreFocus = true) {
        ui.backdrop.classList.remove("open");
        ui.backdrop.setAttribute("aria-hidden", "true");
        if (restoreFocus) win.requestAnimationFrame(() => (root.querySelector(".card-btn:not(:disabled)") || ui.btnPause)?.focus());
      }
      function onModalAction() {
        const kind = game.modalKind; hideModal(false);
        if (kind === "levelClear") startLevel(game.level + 1, false);
        else if (kind === "sequenceBreak") startLevel(game.level, false);
        else if (kind === "defeat") startLevel(1, true);
        (root.querySelector(".card-btn:not(:disabled)") || ui.btnPause)?.focus();
      }
      function onModalClose() { if (game.modalKind === "protocol") hideModal(); else onModalAction(); }
      function updateCareerUI() {
        const profile = typeof api.getProfile === "function" ? api.getProfile() : (api.profile || {});
        ui.hudBest.textContent = Number(profile.bestLevel) > 0 ? `L${profile.bestLevel}` : "---";
        ui.hudWins.textContent = String(Number(profile.levelsCleared) || 0);
      }

      function step(now) {
        // The RAF callback has fired. Clear its handle before scheduling the next frame.
        rafId = 0;
        const dt = Math.min(0.25, (now - game.lastFrame) / 1000);
        game.lastFrame = now;

        const modalOpen = ui.backdrop.classList.contains("open");
        if (!game.paused && !game.over && !modalOpen) {
          let dirty = false;

          if (game.silenceTimer > 0) {
            game.silenceTimer = Math.max(0, game.silenceTimer - dt);
            dirty = true;
          }

          const silenceFactor = game.silenceTimer > 0 ? 0.35 : 1.0;

          for (let idx = 0; idx < game.bots.length; idx++) {
            const bot = game.bots[idx];
            if (!bot.cards.length) continue;
            bot.clueTimer -= dt;
            dirty = true;

            if (bot.hesitateTimer > 0) {
              bot.hesitateTimer = Math.max(0, bot.hesitateTimer - dt);
              bot.tension = Math.min(98, bot.tension + bot.baseRate * 0.25 * silenceFactor * dt);
            } else {
              bot.tension += bot.baseRate * silenceFactor * dt;
            }

            if (bot.tension >= 70 && !bot.sympathySent) {
              bot.sympathySent = true;
              const partner = game.bots[1 - idx];
              if (partner && partner.cards.length > 0 && partner.hesitateTimer <= 0) {
                partner.tension = Math.min(94, partner.tension + 6);
              }
            }

            if (bot.tension >= 100) {
              bot.tension = 12 + Math.random() * 14;
              bot.sympathySent = false;
              bot.tightScan = false;
              bot.clueTimer = 0;
              const nextCard = bot.cards.shift();
              if (nextCard !== undefined) {
                commitCard(`AUTOMATON // ${bot.code}`, nextCard, idx);
                // Stop bot loop for this frame if modal opened or game ended
                if (game.over || ui.backdrop.classList.contains("open")) {
                  break;
                }
              }
            }
          }

          if (dirty && !game.over) {
            refreshBotTelemetry(false);
            renderBots();
            ui.silenceStatus.textContent =
              game.silenceTimer > 0 ? `SILENCE: ${game.silenceTimer.toFixed(1)}s` : "SILENCE: NONE";
          }
        }

        schedule();
      }

      function renderBots() {
        game.bots.forEach((bot, idx) => {
          const cardEl = getById(`botCard${idx}`);
          const tagEl = getById(`botTag${idx}`);
          const countEl = getById(`botCount${idx}`);
          const bandEl = getById(`botBand${idx}`);
          const tellsEl = getById(`botTells${idx}`);
          const clueEl = getById(`botClue${idx}`);
          const barEl = getById(`botBar${idx}`);
          const backsEl = getById(`botBacks${idx}`);

          cardEl.classList.remove("drifting", "poised", "hesitating");
          if (bot.tag === "POISED") cardEl.classList.add("poised");
          else if (bot.tag === "DRIFTING") cardEl.classList.add("drifting");
          else if (bot.tag === "HESITATING") cardEl.classList.add("hesitating");

          tagEl.textContent = bot.tag;
          countEl.textContent = `${bot.cards.length} HELD`;
          bandEl.textContent = `CORRIDOR: ${corridorBand(bot.cards, bot.tightScan)}`;

          tellsEl.innerHTML = `
            <span class="tell-chip calm-tell">${bot.tells.weightTell}</span>
            <span class="tell-chip accent-tell">${bot.tells.cadenceTell}</span>
            <span class="tell-chip">${bot.tells.clarityTell}</span>
          `;

          clueEl.textContent = bot.tells.clue;
          barEl.style.width = `${Math.min(100, Math.max(0, bot.tension)).toFixed(1)}%`;

          backsEl.innerHTML = "";
          const shown = Math.min(bot.cards.length, 12);
          for (let i = 0; i < shown; i++) {
            const m = document.createElement("span");
            m.className = "mini-card";
            backsEl.appendChild(m);
          }
        });
      }

      function renderAll() {
        const appRoot = getById("thresholdApp");
        if (appRoot) { appRoot.dataset.level = String(game.level); appRoot.dataset.maxValue = String(game.maxValue); }
        ui.hudSector.textContent = String(game.level);
        ui.hudTokens.textContent = String(game.tokens);

        const botLeft = game.bots.reduce((sum, b) => sum + b.cards.length, 0);
        ui.hudLeft.textContent = String(game.hand.length + botLeft);

        const anomaly = getAnomaly();
        ui.sectorBanner.classList.toggle("anomaly", Boolean(anomaly));
        ui.anomalyLabel.textContent = anomaly
          ? `ANOMALY // ${anomaly.code}: ${anomaly.desc.toUpperCase()}`
          : "CORRIDOR STATE: STANDARD CALIBRATION";
        ui.silenceStatus.textContent =
          game.silenceTimer > 0 ? `SILENCE: ${game.silenceTimer.toFixed(1)}s` : "SILENCE: NONE";

        ui.hudLives.innerHTML = "";
        ui.hudLives.setAttribute("aria-label", `${game.lives} of ${MAX_LIVES} Coherence remaining`);
        for (let i = 0; i < MAX_LIVES; i++) {
          const pip = document.createElement("span");
          pip.className = `pip ${i >= game.lives ? "lost" : ""}`;
          pip.setAttribute("aria-hidden", "true");
          ui.hudLives.appendChild(pip);
        }

        const possibleAbove = Math.max(0, game.maxValue - game.topCard);
        ui.densityReadout.textContent = `ABOVE THRESHOLD: ${possibleAbove} OF ${game.maxValue} POSSIBLE`;

        if (game.topCard === 0) {
          ui.thresholdNum.textContent = "OPEN";
          ui.thresholdNum.classList.add("open");
          ui.echoReadout.textContent = "AFTERIMAGE: NO PRIOR PLACEMENT";
        } else {
          ui.thresholdNum.textContent = String(game.topCard);
          ui.thresholdNum.classList.remove("open");
          if (anomaly && anomaly.code === "OPAQUE ECHO") {
            ui.echoReadout.textContent = "AFTERIMAGE: DELTA MASKED BY ANOMALY";
          } else if (game.prevCard > 0 && game.prevGap > 0) {
            ui.echoReadout.textContent = `AFTERIMAGE: ${game.prevCard} → ${game.topCard} (DELTA +${game.prevGap})`;
          } else {
            ui.echoReadout.textContent = `AFTERIMAGE: OPEN → ${game.topCard} (DELTA +${game.topCard})`;
          }
        }
        ui.thresholdCount.textContent = `${game.placed} PLACED`;

        ui.btnToken.disabled = game.tokens <= 0 || game.over || game.paused;
        ui.btnHoldMode.textContent = game.holdMode ? "RELEASE: HOLD" : "RELEASE: CLICK";
        ui.btnHoldMode.classList.toggle("active-mode", game.holdMode);
        ui.btnHoldMode.setAttribute("aria-pressed", String(game.holdMode));
        ui.btnPause.setAttribute("aria-pressed", String(game.paused));
        updateCareerUI();
        ui.handSub.textContent = game.holdMode
          ? "Hold a card briefly to release it-prevents accidental misclicks."
          : "Click a card (or press 1-9) to release it onto the threshold.";

        ui.handCards.innerHTML = "";
        if (!game.hand.length) {
          const msg = document.createElement("div");
          msg.className = "hand-sub";
          msg.textContent = "Your hand is empty. Waiting for remaining automata cards.";
          ui.handCards.appendChild(msg);
        } else {
          game.hand.forEach((val, idx) => {
            const btn = document.createElement("button");
            const below = val <= game.topCard;
            btn.className = `card-btn ${below ? "below-lock" : ""}`;
            btn.disabled = game.over || game.paused;

            const fill = document.createElement("span");
            fill.className = "hold-fill";
            btn.appendChild(fill);

            const keyHint = idx < 9 ? `[${idx + 1}]` : "";
            btn.insertAdjacentHTML(
              "beforeend",
              `
              <span class="c-top">${keyHint}</span>
              <span class="c-val">${val}</span>
              <span class="c-bot">${below ? "BREAKS SEQ" : "ABOVE"}</span>
            `
            );

            if (game.holdMode) {
              btn.addEventListener("pointerdown", () => {
                if (btn.disabled) return;
                cancelHold();
                game.holdingIndex = idx;
                game.holdStart = win.performance.now();
                const animateHold = (t) => {
                  const pct = Math.min(100, ((t - game.holdStart) / HOLD_DURATION_MS) * 100);
                  fill.style.height = `${pct}%`;
                  if (pct >= 100) {
                    playFromHand(idx);
                  } else if (game.holdingIndex === idx) {
                    game.holdTimer = win.requestAnimationFrame(animateHold);
                  }
                };
                game.holdTimer = win.requestAnimationFrame(animateHold);
              });
              btn.addEventListener("click", event => { if (event.detail === 0 && !btn.disabled) playFromHand(idx); });
              ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"].forEach((ev) => {
                btn.addEventListener(ev, () => {
                  if (game.holdingIndex === idx) cancelHold();
                });
              });
            } else {
              btn.addEventListener("click", () => playFromHand(idx));
            }

            ui.handCards.appendChild(btn);
          });
        }

        renderBots();
      }

      ui.btnHoldMode.addEventListener("click", () => {
        game.holdMode = !game.holdMode;
        api.setHoldMode?.(game.holdMode);
        cancelHold();
        renderAll();
      });

      ui.btnPause.addEventListener("click", () => {
        if (game.over) return;
        game.paused = !game.paused;
        cancelHold();
        ui.btnPause.textContent = game.paused ? "RESUME" : "PAUSE";
        ui.btnPause.setAttribute("aria-pressed", String(game.paused));
        writeLog(game.paused ? "Corridor paused." : "Corridor resumed.");
        renderAll();
      });

      ui.btnAudio.addEventListener("click", toggleAudio);
      ui.btnProtocol.addEventListener("click", () => showModal("protocol"));
      ui.btnReset.addEventListener("click", () => startLevel(1, true));
      ui.btnToken.addEventListener("click", triggerSyncToken);
      ui.modalAction.addEventListener("click", onModalAction);
      ui.modalClose.addEventListener("click", onModalClose);

      const onKeyDown = e => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (ui.backdrop.classList.contains("open")) {
          if (e.key === "Escape") { e.preventDefault(); onModalClose(); }
          else if (e.key === "Tab") {
            const focusable = [...ui.backdrop.querySelectorAll("button:not(:disabled)")];
            if (focusable.length) {
              const first = focusable[0], last = focusable[focusable.length - 1];
              if (e.shiftKey && root.activeElement === first) { e.preventDefault(); last.focus(); }
              else if (!e.shiftKey && root.activeElement === last) { e.preventDefault(); first.focus(); }
            }
          }
          return;
        }
        if (e.key === " ") {
          if (e.target instanceof win.HTMLButtonElement && e.target.matches(".card-btn")) return;
          e.preventDefault(); ui.btnPause.click();
        } else if (e.key.toLowerCase() === "t") triggerSyncToken();
        else if (/^[1-9]$/.test(e.key)) { const i = Number(e.key) - 1; if (i < game.hand.length) playFromHand(i); }
      };
      win.addEventListener("keydown", onKeyDown);

      startLevel(1, true);
      showModal("protocol");
      schedule();
      const onVisibilityChange = () => { if (doc.hidden) stopLoop(); else schedule(); };
      doc.addEventListener("visibilitychange", onVisibilityChange);
      const observer = typeof win.IntersectionObserver === "function" ? new win.IntersectionObserver(entries => {
        inView = Boolean(entries[0]?.isIntersecting && entries[0]?.intersectionRatio > 0);
        if (inView) schedule(); else stopLoop();
      }, { threshold: 0.01 }) : null;
      observer?.observe(host);
      return {
        pause() { lifecyclePaused = true; stopLoop(); },
        resume() { if (!disposed) { lifecyclePaused = false; schedule(); } },
        dispose() {
          if (disposed) return;
          disposed = true; lifecyclePaused = true; stopLoop();
          doc.removeEventListener("visibilitychange", onVisibilityChange);
          win.removeEventListener("keydown", onKeyDown);
          observer?.disconnect();
          for (const id of pendingTimeouts) win.clearTimeout(id);
          pendingTimeouts.clear();
          lifecycleController.abort();
          if (game.ctx && game.ctx.state !== "closed") void game.ctx.close().catch(() => {});
        }
      };
}
