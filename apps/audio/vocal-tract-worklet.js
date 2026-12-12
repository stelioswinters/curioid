/*
 * THROAT by Goaty — original articulatory sound instrument.
 * 44-section Kelly–Lochbaum oral tract, coupled 14-section nasal branch,
 * differentiated glottal-flow excitation, aspiration and constriction noise.
 * Two internal propagation steps per output sample preserve tract travel time
 * while resolving area changes more finely than a single-step coarse model.
 */
class ThroatLabProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return []; }

  constructor() {
    super();
    this.N = 44;
    this.NN = 14;
    this.SUBSTEPS = 2;
    this.forward = new Float32Array(this.N + 1);
    this.backward = new Float32Array(this.N + 1);
    this.nextForward = new Float32Array(this.N + 1);
    this.nextBackward = new Float32Array(this.N + 1);
    this.noseForward = new Float32Array(this.NN + 1);
    this.noseBackward = new Float32Array(this.NN + 1);
    this.nextNoseForward = new Float32Array(this.NN + 1);
    this.nextNoseBackward = new Float32Array(this.NN + 1);
    this.areas = new Float32Array(this.N + 1);
    this.targetAreas = new Float32Array(this.N + 1);
    this.noseAreas = new Float32Array(this.NN + 1);
    this.params = {
      pitch: 125, tongueHeight: .22, tonguePosition: .28, jaw: .76,
      lips: .08, velum: .04, tension: .54, breath: .12,
      frication: 0, constriction: .78, openQuotient: .66, master: .18
    };
    this.phase = 0;
    this.previousFlow = 0;
    this.noiseMemory = 0;
    this.previousNoise = 0;
    this.enabled = false;
    this.velumIndex = Math.round(this.N * .43);

    this.port.onmessage = event => {
      const message = event.data || {};
      if (message.type === 'params' && message.params) {
        for (const [key, value] of Object.entries(message.params)) {
          if (key in this.params && Number.isFinite(value)) {
            this.params[key] = Math.max(0, Math.min(key === 'pitch' ? 340 : 1, value));
          }
        }
        if (message.enabled !== undefined) this.enabled = !!message.enabled;
        this.updateGeometry();
      } else if (message.type === 'voice') {
        this.enabled = !!message.enabled;
      } else if (message.type === 'reset') {
        this.forward.fill(0); this.backward.fill(0);
        this.noseForward.fill(0); this.noseBackward.fill(0);
        this.nextForward.fill(0); this.nextBackward.fill(0);
        this.nextNoseForward.fill(0); this.nextNoseBackward.fill(0);
        this.phase = 0; this.previousFlow = 0;
      }
    };

    for (let i = 0; i <= this.N; i++) this.areas[i] = 1.1;
    for (let i = 0; i <= this.NN; i++) {
      const x = i / this.NN;
      this.noseAreas[i] = .2 + .34 * Math.sin(Math.PI * x) + .08 * Math.sin(3 * Math.PI * x) ** 2;
    }
    this.updateGeometry();
  }

  updateGeometry() {
    const p = this.params;
    const N = this.N;
    this.velumIndex = Math.max(15, Math.min(27, Math.round(N * .43)));
    for (let i = 0; i <= N; i++) {
      const x = i / N;
      const tongueDistance = (x - p.tonguePosition) / .105;
      const tongueBody = ( .18 + p.tongueHeight * 1.12 ) * Math.exp(-.5 * tongueDistance * tongueDistance);
      const pharynx = .42 + .78 * Math.exp(-Math.pow((x - .13) / .16, 2));
      const oralVault = .62 + .24 * Math.exp(-Math.pow((x - .64) / .31, 2));
      const tongueGroove = .10 * Math.exp(-Math.pow((x - .72) / .10, 2));
      const palate = 1 - .18 * Math.exp(-Math.pow((x - .82) / .12, 2));
      const lipRounding = 1 - p.lips * .66 * Math.exp(-Math.pow((x - .94) / .13, 2));
      let area = (.22 + p.jaw * .66 + pharynx + oralVault - tongueBody - tongueGroove) * palate * lipRounding;
      if (x > .92) area *= 1 - p.lips * .16;
      if (i === 0) area *= .72;
      if (i === N) area *= Math.max(.11, 1 - p.lips * .84);
      this.targetAreas[i] = Math.max(.035, Math.min(3.4, area));
    }
    this.targetAreas[this.velumIndex] = Math.max(.075, this.targetAreas[this.velumIndex]);
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const out = output[0];
    const N = this.N, NN = this.NN, SUB = this.SUBSTEPS;
    const p = this.params;
    const stepRate = sampleRate * SUB;
    const areaGlide = .00175;
    const oq = Math.max(.35, Math.min(.85, p.openQuotient * (.78 + .22 * p.tension)));
    const f0 = Math.max(55, Math.min(360, p.pitch));
    const velumArea = .025 + p.velum * .88;

    for (let s = 0; s < out.length; s++) {
      let outputSum = 0;
      for (let sub = 0; sub < SUB; sub++) {
        // Smooth articulatory transitions at the internal propagation rate.
        for (let i = 0; i <= N; i++) this.areas[i] += (this.targetAreas[i] - this.areas[i]) * areaGlide;

        let source = 0;
        if (this.enabled) {
          this.phase += f0 / stepRate;
          if (this.phase >= 1) this.phase -= 1;
          let flow;
          if (this.phase < oq) {
            const u = this.phase / oq;
            flow = .5 - .5 * Math.cos(Math.PI * u);
          } else {
            const u = (this.phase - oq) / (1 - oq);
            flow = Math.pow(Math.max(0, Math.cos(u * Math.PI * .5)), 2);
          }
          const derivative = (flow - this.previousFlow) * stepRate / f0;
          this.previousFlow = flow;
          // Rosenberg-like differentiated glottal flow with controllable breath.
          source = derivative * (.23 + .30 * p.tension);
          const white = Math.random() * 2 - 1;
          source += (white - this.noiseMemory * .82) * p.breath * .014;
          this.noiseMemory = white;
        } else {
          this.previousFlow = 0;
          this.noiseMemory = 0;
        }

        // The glottis is a partially reflecting source boundary.
        this.nextForward[0] = source + .72 * this.backward[0];
        const v = this.velumIndex;

        // Oral-tract Kelly–Lochbaum junctions. At the velum, three waveguides
        // share one pressure node, coupling the nasal branch to the oral tract.
        for (let j = 1; j < N; j++) {
          const aL = Math.max(.035, this.areas[j - 1]);
          const aR = Math.max(.035, this.areas[j]);
          const inL = this.forward[j - 1];
          const inR = this.backward[j];
          if (j === v) {
            const aN = velumArea;
            const inN = this.noseBackward[0];
            const pressure = 2 * (aL * inL + aR * inR + aN * inN) / (aL + aR + aN);
            this.nextBackward[j - 1] = pressure - inL;
            this.nextForward[j] = pressure - inR;
            this.nextNoseForward[0] = pressure - inN;
          } else {
            const pressure = 2 * (aL * inL + aR * inR) / (aL + aR);
            this.nextBackward[j - 1] = pressure - inL;
            this.nextForward[j] = pressure - inR;
          }
        }
        // Mouth radiation boundary: advance the travelling wave to the outlet.
        this.nextForward[N] = this.forward[N - 1];
        const mouthReflection = -.88 * this.forward[N];
        this.nextBackward[N - 1] = mouthReflection;
        this.nextBackward[N] = mouthReflection;

        // Nasal tract: independent section areas, coupled at the velum node.
        for (let j = 1; j < NN; j++) {
          const aL = this.noseAreas[j - 1], aR = this.noseAreas[j];
          const inL = this.noseForward[j - 1], inR = this.noseBackward[j];
          const pressure = 2 * (aL * inL + aR * inR) / (aL + aR);
          this.nextNoseBackward[j - 1] = pressure - inL;
          this.nextNoseForward[j] = pressure - inR;
        }
        this.nextNoseForward[NN] = this.noseForward[NN - 1];
        const noseReflection = -.82 * this.noseForward[NN];
        this.nextNoseBackward[NN - 1] = noseReflection;
        this.nextNoseBackward[NN] = noseReflection;

        // Turbulence is injected at the selected oral constriction.
        if (p.frication > .001) {
          const position = Math.max(2, Math.min(N - 2, Math.round(p.constriction * N)));
          const noise = Math.random() * 2 - 1;
          const highPassed = noise - this.previousNoise * .88;
          this.previousNoise = noise;
          const amount = highPassed * p.frication * .0168;
          this.nextForward[position] += amount;
          this.nextBackward[Math.max(0, position - 1)] += amount * .45;
        }

        const mouth = this.forward[N] + this.backward[N];
        const nose = this.noseForward[NN] + this.noseBackward[NN];
        const sample = (mouth + nose * Math.min(.55, p.velum * .65)) * p.master;
        outputSum += Math.tanh(sample * 2.35) * .48;

        let swap = this.forward; this.forward = this.nextForward; this.nextForward = swap;
        swap = this.backward; this.backward = this.nextBackward; this.nextBackward = swap;
        swap = this.noseForward; this.noseForward = this.nextNoseForward; this.nextNoseForward = swap;
        swap = this.noseBackward; this.noseBackward = this.nextNoseBackward; this.nextNoseBackward = swap;
      }
      // Average the two internal substeps to suppress high-frequency aliasing.
      out[s] = Number.isFinite(outputSum) ? outputSum / SUB : 0;
    }
    return true;
  }
}

registerProcessor('throat-lab-processor', ThroatLabProcessor);
