#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(process.argv[2] || 'website/v2/dist');
const target = path.join(root, 'games', 'stratum-v.html');
if (!fs.existsSync(target)) throw new Error('STRATUM V output is missing: ' + target);
let html = fs.readFileSync(target, 'utf8');
const marker = 'CURIOID_STRATUM_V_STEREO_GRAIN_FIX_V1';
const alreadyPatched = html.includes(marker);
if (alreadyPatched) console.log('STRATUM V audio stability patch already present; rerunning the DSP canary.');

if (!alreadyPatched) {
function replaceOnce(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(`${label}: expected exactly one anchor, found ${count}`);
  return source.replace(before, after);
}

const workletStart = html.indexOf('    const WORKLET_SRC = `');
const workletEndToken = '\n    `;';
const workletEnd = html.indexOf(workletEndToken, workletStart);
if (workletStart < 0 || workletEnd < 0) throw new Error('STRATUM V AudioWorklet source block was not found.');
const replacementWorklet = `    const WORKLET_SRC = \`
      // ${marker}
      // Process one sample-frame at a time, advancing grain state once per frame.
      // Keep left/right delay lines independent so stereo input is not collapsed.
      class StratumGrainWorklet extends AudioWorkletProcessor {
        constructor() {
          super();
          this.freeze = false;
          this.meta = 0.48;
          this.zDepth = 0.35;
          this.ringL = new Float32Array(16384);
          this.ringR = new Float32Array(16384);
          this.writeIndex = 0;
          this.grainPhase = 1;
          this.grainPosition = 0;
          this.port.onmessage = (event) => {
            const data = event.data;
            if (!data) return;
            if (data.type === 'freeze') this.freeze = Boolean(data.value);
            if (data.type === 'meta') this.meta = Math.max(0, Math.min(1, Number(data.value) || 0));
            if (data.type === 'z') this.zDepth = Math.max(0, Math.min(1, Number(data.value) || 0));
          };
        }
        process(inputs, outputs) {
          const input = inputs[0];
          const output = outputs[0];
          if (!output || !output.length || !output[0]) return true;
          const leftInput = input && input[0] ? input[0] : null;
          const rightInput = input && input[1] ? input[1] : leftInput;
          const leftOutput = output[0];
          const rightOutput = output[1] || null;
          const frameCount = leftOutput.length;
          const capacity = this.ringL.length;
          const safeRate = Math.max(8000, sampleRate);
          // A calmer grain cadence avoids rapidly re-trigering random segments
          const grainRate = 8 + this.meta * 7 + this.zDepth * 5;
          const windowSpan = Math.max(128, Math.min(capacity - 1, Math.floor((0.08 + this.meta * 0.14) * capacity)));
          const grainMix = 0.035 + this.meta * 0.055 + this.zDepth * 0.035;
          const dryMix = this.freeze ? 0.98 : 0.97;
          const wetMix = this.freeze ? 0.2 : grainMix;

          for (let frame = 0; frame < frameCount; frame++) {
            const left = leftInput ? leftInput[frame] || 0 : 0;
            const right = rightInput ? rightInput[frame] || 0 : left;
            if (!this.freeze) {
              this.ringL[this.writeIndex] = left;
              this.ringR = right;
              this.writeIndex = (this.writeIndex + 1) % capacity;
            }

            const envelope = Math.sin(Math.max(0, Math.min(1, this.grainPhase)) * Math.PI);
            const window = envelope * envelope;
            const grainL = this.ringL[this.grainPosition] || 0;
            const grainR = this.ringR[this.grainPosition] || 0;
            leftOutput[frame] = left * dryMix + grainL * window * wetMix;
            if (rightOutput) rightOutput[frame] = right * dryMix + grainR * window * wetMix;

            // Advance the grain envelope and read head once per sample-frame,
            // not once for each output channel.
            this.grainPhase += grainRate / safeRate;
            this.grainPosition = (this.grainPosition + 1) % capacity;
            if (this.grainPhase >= 1) {
              this.grainPhase -= 1;
              const jitter = Math.floor(Math.random() * windowSpan);
              this.grainPosition = (this.writeIndex - windowSpan + jitter + capacity) % capacity;
            }
          }
          return true;
        }
      }
      registerProcessor('stratum-grain-worklet', StratumGrainWorklet);
    \`;`;
html = html.slice(0, workletStart) + replacementWorklet + html.slice(workletEnd + workletEndToken.length);

html = replaceOnce(html,
  '    let workletNode = null;\n    let dspLabel = "STANDBY";',
  `    let workletNode = null;
    let outputGuard = null;
    let lastAudioTelemetryAt = 0;
    let dspLabel = "STANDBY";

    function publishAudioTelemetry(force = false) {
      const now = performance.now();
      if (!force && now - lastAudioTelemetryAt < 250) return;
      lastAudioTelemetryAt = now;
      const pitches = voices.map(voice => Number(voice.freq || 0));
      window.__CURIOID_STRATUM_V_AUDIO__ = Object.freeze({
        version: 1,
        contextState: audioCtx?.state || 'not-created',
        sampleRate: audioCtx?.sampleRate || 0,
        activeVoices: voices.filter(voice => !voice.muted).length,
        maxPitchHz: pitches.length ? Math.max(...pitches) : 0,
        zDepth: globalZ,
        morph: metamorphosis,
        workletActive: Boolean(workletNode),
        limiterReductionDb: Number(outputGuard?.reduction || 0),
        grainRateHz: 8 + metamorphosis * 7 + globalZ * 5,
        grainMix: 0.035 + metamorphosis * 0.055 + globalZ * 0.035,
        outputGuardActive: Boolean(outputGuard),
        renderer: dspLabel
      });
    }
    publishAudioTelemetry(true);`,
  'audio telemetry and safety guard state');

html = replaceOnce(html,
  '        masterGain.connect(audioCtx.destination);',
  `        outputGuard = audioCtx.createDynamicsCompressor();
        outputGuard.threshold.value = -9;
        outputGuard.knee.value = 6;
        outputGuard.ratio.value = 8;
        outputGuard.attack.value = 0.003;
        outputGuard.release.value = 0.18;
        masterGain.connect(outputGuard);
        outputGuard.connect(audioCtx.destination);
        publishAudioTelemetry(true);`,
  'final output safety compressor');

html = replaceOnce(html,
  '              workletNode.port.postMessage({ type: "z", value: globalZ });\n              dspLabel = "WORKLET+SHEPARD";',
  `              workletNode.port.postMessage({ type: "z", value: globalZ });
              workletFode.addEventListener('processorerror', () => {
                try { busGain.disconnect(workletNode); } catch (_) {}
                try { workletNode.disconnect(); } catch (_) {}
                workletFode = null;
                try { busGain.connect(masterGain); } catch (_) {}
                dspLabel = 'WEBAUDIO+SHEPARD (WORKLET FALLBACK)';
                publishAudioTelemetry(true);
              });
              dspLabel = "WORKLET+SHEPARD";
              publishAudioTelemetry(true);`,
  'worklet activation and recovery');

html = replaceOnce(html,
  '              URL.revokeObjectURL(url);\n            });',
  `              URL.revokeObjectURL(url);
              dspLabel = 'WEBAUDIO+SHEPARD (WORKLET FALLBACK)';
              publishAudioTelemetry(true);
            });`,
  'worklet initialization fallback');

html = replaceOnce(html,
  '      v.audio.vGain.gain.setTargetAtTime(gainVal, now, tau);',
  `      v.audio.vGain.gain.setTargetAtTime(v.muted ? 0 : (v.dragging ? 0.17 : 0.105), now, tau);
      publishAudioTelemetry();`,
  'smoother voice gain headroom');

html = replaceOnce(html,
  '      if (worklet.node) workletNode.port.postMessage({ type: "meta", value: metamorphosis });',
  `      if (worklet.node) workletNode.port.postMessage({ type: "meta", value: metamorphosis });
      publishAudioTelemetry(true);`,
  'morph telemetry');
html = replaceOnce(html,
  '      for (let i = 0; i < voices.length; i++) {\n        voices[i].z = globalZ;\n        updateVoiceDSP(voices[i], 0.04);\n      }\n      if (workletNode) workletNode.port.postMessage({ type: "z", value: globalZ });',
  `     for (let i = 0; i < voices.length; i++) {
        voices[i].z = globalZ;\n        updateVoiceDSP(voices[i], 0.04);\n      }\n      if (workletNode) workletNode.port.postMessage({ type: "z", value: globalZ });
      publishAudioTelemetry(true);`,
  'depth telemetry');
html = replaceOnce(html,
  '      if (audioCtx && masterGain) masterGain.gain.setTargetAtTime(masterVol, audioCtx.currentTime, 0.06);',
  `      if (audioCtx && masterGain) masterGain.gain.setTargetAtTime(masterVol, audioCtx.currentTime, 0.06);
      publishAudioTelemetry(true);`
  'gain telemetry');

// Provide a final static marker and update release identity inside the app itself.
html = html.replace('</body>', '<!-- CURIOID_STRATUM_V_STEREO_GRAIN_FIX_V1 -->\n</body>');
fs.writeFileSync(target, html);
}

// Run the actual embedded AudioWorklet processor in a lightweight Node harness.
// This catches stereo-channel, NaN and runaway-output regressions before release.
const workletStartAfterPatch = html.indexOf('    const WORKLET_SRC = `');
const workletEndAfterPatch = html.indexOf('\n    `;', workletStartAfterPatch);
if (workletStartAfterPatch < 0 || workletEndAfterPatch < 0) throw new Error('STRATUM V worklet could not be re-read for its DSP canary.');
const workletTerm = 'const WORKLET_SRC = a';
const workletTermLength = workletTerm.length;