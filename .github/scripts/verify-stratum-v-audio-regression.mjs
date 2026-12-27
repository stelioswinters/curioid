#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const htmlPath = path.join(dist, 'games', 'stratum-v.html');
if (!fs.existsSync(htmlPath)) throw new Error('STRATUM V output is missing: ' + htmlPath);
const html = fs.readFileSync(htmlPath, 'utf8');
const marker = 'CURIOID_STRATUM_V_STEREO_GRAIN_FIX_V1';
if (!html.includes(marker)) throw new Error('STRATUM V high-Z stereo grain patch is not present.');
const tick = String.fromCharCode(96);
const startToken = '    const WORKLET_SRC = ' + tick;
const endToken = '\n    ' + tick + ';';
const start = html.indexOf(startToken);
const end = html.indexOf(endToken, start);
if (start < 0 || end < 0) throw new Error('Could not extract STRATUM V AudioWorklet source.');
const program = html.slice(start + startToken.length, end);
const sampleRate = 48000;
const blockSize = 128;
const totalFrames = sampleRate;
const frequencies = [784, 1046.5, 1568, 2350, 3920];
const phases = [0.1, 0.7, 1.2, 1.9, 2.5];
const leftPan = [1, 0.92, 0.75, 0.58, 0.4];
const rightPan = [0.4, 0.58, 0.75, 0.92, 1];

function makeProcessor(meta, z, freeze) {
  let Processor = null;
  class AudioWorkletProcessorStub {
    constructor() { this.port = { onmessage: null }; }
  }
  let randomState = 0x13579bdf;
  const deterministicMath = Object.create(Math);
  deterministicMath.random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 0x100000000;
  };
  const sandbox = {
    AudioWorkletProcessor: AudioWorkletProcessorStub,
    Float32Array,
    Math: deterministicMath,
    Number,
    Boolean,
    Object,
    sampleRate,
    registerProcessor(name, ctor) {
      if (name !== 'stratum-grain-worklet') throw new Error('Unexpected worklet registration: ' + name);
      Processor = ctor;
    },
  };
  vm.runInNewContext(program, sandbox, { timeout: 1000 });
  if (typeof Processor !== 'function') throw new Error('AudioWorklet processor did not register.');
  const processor = new Processor();
  processor.port.onmessage({ data: { type: 'meta', value: meta } });
  processor.port.onmessage({ data: { type: 'z', value: z } });
  processor.port.onmessage({ data: { type: 'freeze', value: freeze } });
  return processor;
}

function runCase(meta, z, freeze) {
  const processor = makeProcessor(meta, z, freeze);
  const inputL = new Float32Array(blockSize);
  const inputR = new Float32Array(blockSize);
  const outputL = new Float32Array(blockSize);
  const outputR = new Float32Array(blockSize);
  let peak = 0, sumL = 0, sumR = 0, inputEnergy = 0, outputEnergy = 0, residualEnergy = 0;
  let differenceEnergy = 0, crossEnergy = 0, leftEnergy = 0, rightEnergy = 0;
  const dryMix = freeze ? 0.98 : 0.97;
  for (let base = 0; base < totalFrames; base += blockSize) {
    for (let i = 0; i < blockSize; i++) {
      const sample = base + i;
      let left = 0, right = 0;
      for (let voice = 0; voice < frequencies.length; voice++) {
        const angle = 2 * Math.PI * frequencies[voice] * sample / sampleRate + phases[voice];
        const tone = Math.sin(angle) * 0.14;
        left += tone * leftPan[voice];
        right += Math.sin(angle + 0.21 + voice * 0.03) * 0.14 * rightPan[voice];
      }
      inputL[i] = left;
      inputR[i] = right;
    }
    processor.process([[inputL, inputR]], [[outputL, outputR]]);
    for (let i = 0; i < blockSize; i++) {
      const l = outputL[i], r = outputR[i];
      const inL = inputL[i], inR = inputR[i];
      if (!Number.isFinite(l) || !Number.isFinite(r)) throw new Error('Non-finite sample at ' + (base + i));
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      sumL += l; sumR += r;
      inputEnergy += inL * inL + inR * inR;
      outputEnergy += l * l + r * r;
      const residualL = l - inL * dryMix;
      const residualR = r - inR * dryMix;
      residualEnergy += residualL * residualL + residualR * residualR;
      differenceEnergy += (l - r) * (l - r);
      crossEnergy += l * r;
      leftEnergy += l * l;
      rightEnergy += r * r;
    }
  }
  const count = totalFrames * 2;
  const inputRms = Math.sqrt(inputEnergy / count);
  const outputRms = Math.sqrt(outputEnergy / count);
  const residualRatio = Math.sqrt(residualEnergy / count) / Math.max(1e-9, outputRms);
  const dcOffset = Math.max(Math.abs(sumL / totalFrames), Math.abs(sumR / totalFrames));
  const correlation = crossEnergy / Math.sqrt(Math.max(1e-12, leftEnergy * rightEnergy));
  const stereoDifferenceRms = Math.sqrt(differenceEnergy / totalFrames);
  const outputToInputRms = outputRms / Math.max(1e-9, inputRms);
  const result = {
    meta,z,freeze,
    peak:+peak.toFixed(5),
    inputRms:+inputRms.toFixed(5),
    outputRms:+outputRms.toFixed(5),
    outputToInputRms:+outputToInputRms.toFixed(4),
    residualRatio:+residualRatio.toFixed(4),
    dcOffset:+dcOffset.toFixed(6),
    stereoDifferenceRms:+stereoDifferenceRms.toFixed(5),
    stereoCorrelation:+correlation.toFixed(5),
  };
  if (peak > 1.25) throw new Error('Peak envelope exceeded 1.25: ' + JSON.stringify(result));
  if (dcOffset > 0.03) throw new Error('Unexpected DC offset: ' + JSON.stringify(result));
  if (residualRatio > 0.35) throw new Error('Granular residual exceeded the high-Z noise budget: ' + JSON.stringify(result));
  if (outputToInputRms < 0.75 || outputToInputRms > 1.25) throw new Error('Unexpected high-note output RMS: ' + JSON.stringify(result));
  if (stereoDifferenceRms < 0.02 || Math.abs(correlation) > 0.995) throw new Error('Stereo output collapsed: ' + JSON.stringify(result));
  return result;
}

const results = [];
for (const [meta, z, freeze] of [
  [0.48, 0.35, false],
  [1, 0.35, false],
  [0.48, 1, false],
  [1, 1, false],
  [1, 1, true],
]) results.push(runCase(meta, z, freeze));

console.log('STRATUM V high-pitch/high-Z DSP regression passed: ' +
  results.length + ' scenarios, ' + (totalFrames * 2 * results.length).toLocaleString('en-US') +
  ' stereo samples, tones ' + frequencies.join('/') + ' Hz.');
for (const result of results) console.log(JSON.stringify(result));
