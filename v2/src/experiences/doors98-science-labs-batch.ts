export const DOORS98_SCIENCE_LABS_IDS = Object.freeze([
  'pendulum-lab', 'orbit-desk', 'spectral-lab', 'molecule-desk', 'cellular-desk',
  'probability-desk', 'signal-scope', 'weather-station', 'afterimage-lab',
  'data-forge', 'checksum-lab', 'chart-room',
] as const);
export type Doors98ScienceLabId = typeof DOORS98_SCIENCE_LABS_IDS[number];

export interface Doors98ScienceLabKey {
  readonly id: string;
  readonly name: string;
  readonly sizeBytes: number;
}
export interface Doors98ScienceLabsOptions {
  readonly listKeyRingFiles?: () => readonly Doors98ScienceLabKey[];
  readonly readKeyRingFile?: (id: string) => Promise<Blob>;
  readonly saveArtifact?: (file: File) => Promise<boolean>;
}

export interface Doors98PendulumReading {
  readonly periodSeconds: number;
  readonly angularFrequency: number;
}
export function calculateDoors98Pendulum(lengthMetres: number, gravity: number, angleDegrees: number): Doors98PendulumReading {
  if (![lengthMetres, gravity, angleDegrees].every(Number.isFinite) ||
      lengthMetres < 0.3 || lengthMetres > 2.2 || gravity < 2 || gravity > 20 || angleDegrees < 5 || angleDegrees > 60) {
    throw new RangeError('Pendulum inputs are outside the supported experiment range.');
  }
  const angle = angleDegrees * Math.PI / 180;
  const base = 2 * Math.PI * Math.sqrt(lengthMetres / gravity);
  const correction = 1 + angle * angle / 16 + 11 * Math.pow(angle, 4) / 3072;
  return { periodSeconds: base * correction, angularFrequency: Math.sqrt(gravity / lengthMetres) };
}

export interface Doors98OrbitState { readonly x: number; readonly y: number; readonly vx: number; readonly vy: number; }
export function stepDoors98Orbit(state: Doors98OrbitState, mu: number, dt: number): Doors98OrbitState {
  if (![state.x, state.y, state.vx, state.vy, mu, dt].every(Number.isFinite) || mu <= 0 || dt <= 0 || dt > 0.2) {
    throw new RangeError('Orbit inputs are invalid.');
  }
  const acceleration = (x: number, y: number) => {
    const radiusSquared = Math.max(1, x * x + y * y);
    const scale = -mu / Math.pow(radiusSquared, 1.5);
    return { x: x * scale, y: y * scale };
  };
  const initial = acceleration(state.x, state.y);
  const halfVx = state.vx + initial.x * dt / 2;
  const halfVy = state.vy + initial.y * dt / 2;
  const x = state.x + halfVx * dt;
  const y = state.y + halfVy * dt;
  const next = acceleration(x, y);
  return { x, y, vx: halfVx + next.x * dt / 2, vy: halfVy + next.y * dt / 2 };
}
export function doors98OrbitEnergy(state: Doors98OrbitState, mu: number): number {
  const radius = Math.max(1, Math.hypot(state.x, state.y));
  return 0.5 * (state.vx * state.vx + state.vy * state.vy) - mu / radius;
}

export interface Doors98SpectrumReading {
  readonly wavelengthNm: number;
  readonly frequencyThz: number;
  readonly photonEnergyEv: number;
  readonly photonEnergyJoules: number;
}
export function calculateDoors98Spectrum(wavelengthNm: number): Doors98SpectrumReading {
  if (!Number.isFinite(wavelengthNm) || wavelengthNm < 380 || wavelengthNm > 700) {
    throw new RangeError('Wavelength must be between 380 and 700 nanometres.');
  }
  const c = 299792458;
  const h = 6.62607015e-34;
  const joulesPerEv = 1.602176634e-19;
  const frequency = c / (wavelengthNm * 1e-9);
  const energy = h * frequency;
  return { wavelengthNm, frequencyThz: frequency / 1e12, photonEnergyEv: energy / joulesPerEv, photonEnergyJoules: energy };
}

const ATOMIC_MASS: Readonly<Record<string, number>> = Object.freeze({ H: 1.008, C: 12.011, N: 14.007, O: 15.999, S: 32.06, Cl: 35.45 });
export function calculateDoors98Molecule(composition: Readonly<Record<string, number>>) {
  const keys = Object.keys(composition);
  if (keys.some(key => {
    const count = composition[key] ?? 0;
    return !(key in ATOMIC_MASS) || !Number.isSafeInteger(count) || count < 0 || count > 10000;
  })) {
    throw new RangeError('Use supported atoms and whole-number atom counts from 0 to 10,000.');
  }
  const elements = keys.filter(key => (composition[key] ?? 0) > 0).sort((a, b) =>
    a === 'C' ? -1 : b === 'C' ? 1 : a === 'H' ? -1 : b === 'H' ? 1 : a.localeCompare(b));
  const atomCount = elements.reduce((sum, key) => sum + (composition[key] ?? 0), 0);
  const mass = elements.reduce((sum, key) => sum + (ATOMIC_MASS[key] ?? 0) * (composition[key] ?? 0), 0);
  const subscript = (value: number) => String(value).replace(/\d/g, digit => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)] ?? digit);
  const formula = elements.map(key => {
    const count = composition[key] ?? 0;
    return key + (count > 1 ? subscript(count) : '');
  }).join('') || '—';
  return { formula, atomCount, elementCount: elements.length, mass, elements: elements.map(key => ({ key, count: composition[key] ?? 0 })) };
}

export type Doors98LifeRule = 'conway' | 'highlife' | 'daynight' | 'seeds';
export function stepDoors98Life(cells: Uint8Array, columns = 20, rows = 12, rule: Doors98LifeRule = 'conway'): Uint8Array {
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || columns < 1 || rows < 1 ||
      columns * rows !== cells.length || cells.length > 2000) throw new RangeError('Cellular grid dimensions are invalid.');
  const birth: Readonly<Record<Doors98LifeRule, readonly number[]>> = {
    conway: [3], highlife: [3, 6], daynight: [3, 6, 7, 8], seeds: [2],
  };
  const survival: Readonly<Record<Doors98LifeRule, readonly number[]>> = {
    conway: [2, 3], highlife: [2, 3], daynight: [3, 4, 6, 7, 8], seeds: [],
  };
  const next = new Uint8Array(cells.length);
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    let neighbours = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      neighbours += cells[((y + dy + rows) % rows) * columns + ((x + dx + columns) % columns)] ? 1 : 0;
    }
    const index = y * columns + x;
    next[index] = cells[index] ? Number(survival[rule].includes(neighbours)) : Number(birth[rule].includes(neighbours));
  }
  return next;
}

export type Doors98ProbabilityMode = 'coin' | 'die' | 'two-dice';
export function simulateDoors98Probability(mode: Doors98ProbabilityMode, trials: number, random: () => number = Math.random) {
  if (!Number.isSafeInteger(trials) || trials < 100 || trials > 20000) throw new RangeError('Choose between 100 and 20,000 trials.');
  const labels = mode === 'coin' ? ['TAILS', 'HEADS'] : mode === 'die' ? ['1', '2', '3', '4', '5', '6'] : Array.from({ length: 11 }, (_, i) => String(i + 2));
  const counts = Array(labels.length).fill(0) as number[];
  const sample = () => {
    const value = Number(random());
    if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError('Random source must return a finite value between 0 and 1.');
    return Math.min(0.999999999, value);
  };
  for (let i = 0; i < trials; i += 1) {
    const result = mode === 'coin'
      ? (sample() < 0.5 ? 1 : 0)
      : mode === 'die'
        ? 1 + Math.floor(sample() * 6)
        : 2 + Math.floor(sample() * 6) + Math.floor(sample() * 6);
    const countIndex = mode === 'coin' ? result : mode === 'die' ? result - 1 : result - 2;
    counts[countIndex] = (counts[countIndex] ?? 0) + 1;
  }
  const expected = mode === 'coin' ? 0.5 : mode === 'die' ? 1 / 6 : 1 / 6;
  const observedIndex = mode === 'coin' ? 1 : mode === 'die' ? 5 : 5;
  return { labels, counts, trials, observed: (counts[observedIndex] ?? 0) / trials, expected };
}

export function doors98WaveValue(kind: 'sine' | 'square' | 'triangle' | 'saw', radians: number): number {
  if (!Number.isFinite(radians)) throw new TypeError('Wave angle must be finite.');
  if (kind === 'square') return Math.sin(radians) >= 0 ? 1 : -1;
  if (kind === 'triangle') return 2 / Math.PI * Math.asin(Math.sin(radians));
  if (kind === 'saw') return 2 * (radians / (2 * Math.PI) - Math.floor(0.5 + radians / (2 * Math.PI)));
  return Math.sin(radians);
}

export function parseDoors98ScienceCsv(value: string, maximumBytes = 250000): string[][] {
  if (value.length > maximumBytes) throw new RangeError('CSV input exceeds the local processing limit.');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false, closed = false, cells = 0;
  const pushCell = () => {
    if (cell.length > 100000 || row.length >= 20 || ++cells > 5000) throw new RangeError('CSV input exceeds its row, cell or column limit.');
    row.push(cell); cell = ''; closed = false;
  };
  const pushRow = () => { pushCell(); rows.push(row); row = []; if (rows.length > 251) throw new RangeError('CSV input supports at most 250 data rows.'); };
  for (let i = 0; i < value.length; i += 1) {
    const char = value[i] ?? '';
    if (quoted) {
      if (char === '"') {
        if (value[i + 1] === '"') { cell += '"'; i += 1; }
        else { quoted = false; closed = true; }
      } else cell += char;
    } else if (char === '"' && !cell.trim() && !closed) { cell = ''; quoted = true; }
    else if (char === ',') pushCell();
    else if (char === '\n' || char === '\r') { if (char === '\r' && value[i + 1] === '\n') i += 1; pushRow(); }
    else if (closed) { if (!/\s/.test(char)) throw new SyntaxError('Unexpected text after a quoted CSV field.'); }
    else cell += char;
  }
  if (quoted) throw new SyntaxError('A quoted CSV field is not closed.');
  if (cell.length || row.length || closed) pushRow();
  if (!rows.length) throw new Error('No CSV rows were found.');
  return rows;
}
export function serializeDoors98ScienceCsv(rows: readonly (readonly string[])[]): string {
  return rows.map(row => row.map(value => {
    const cell = String(value ?? '');
    return /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell;
  }).join(',')).join('\r\n');
}
export function transformDoors98Data(value: string, mode: 'json' | 'csv', action: 'format' | 'minify'): string {
  if (value.length > 500000) throw new RangeError('Input exceeds the 500,000-character local processing limit.');
  if (mode === 'json') {
    const parsed: unknown = JSON.parse(value);
    return JSON.stringify(parsed, null, action === 'format' ? 2 : 0);
  }
  const rows = parseDoors98ScienceCsv(value, 500000);
  return action === 'format'
    ? rows.map(row => row.map(cell => /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell).join(', ')).join('\n')
    : serializeDoors98ScienceCsv(rows);
}

export interface Doors98ChartData { readonly labels: readonly string[]; readonly values: readonly number[]; }
export function parseDoors98Chart(value: string): Doors98ChartData {
  const rows = parseDoors98ScienceCsv(value);
  if (rows.length < 2 || rows.some(row => row.length !== 2)) throw new Error('Charts need a header and at least one row with exactly two columns.');
  const labels = rows.slice(1).map(row => (row[0] ?? '').trim());
  const values = rows.slice(1).map(row => {
    if (!(row[1] ?? '').trim()) throw new Error('A chart value is blank.');
    const number = Number(row[1]);
    if (!Number.isFinite(number)) throw new Error('Every chart value must be a finite number.');
    return number;
  });
  return { labels, values };
}
function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] ?? char);
}
export function createDoors98ChartSvg(data: Doors98ChartData, title: string, kind: 'bar' | 'line'): string {
  const width = 900, height = 480, left = 64, top = 84, plotWidth = 800, plotHeight = 320;
  const minimum = Math.min(0, ...data.values), maximum = Math.max(0, ...data.values), span = Math.max(1, maximum - minimum);
  const y = (value: number) => top + plotHeight - (value - minimum) / span * plotHeight;
  const points = data.values.map((value, index) => ({
    x: kind === 'bar' ? left + (index + 0.5) * plotWidth / data.values.length : left + index * plotWidth / Math.max(1, data.values.length - 1),
    y: y(value), baseY: y(0), value, label: data.labels[index] ?? '',
  }));
  const grid = Array.from({ length: 5 }, (_, i) => '<line x1="' + left + '" y1="' + (top + i * plotHeight / 4) + '" x2="' + (left + plotWidth) + '" y2="' + (top + i * plotHeight / 4) + '" stroke="#bdc7b7"/>').join('');
  const marks = kind === 'bar'
    ? points.map(point => '<rect x="' + (point.x - plotWidth / data.values.length * 0.31) + '" y="' + Math.min(point.y, point.baseY) + '" width="' + (plotWidth / data.values.length * 0.62) + '" height="' + Math.abs(point.baseY - point.y) + '" fill="#637d6b"/>').join('')
    : '<polyline fill="none" stroke="#637d6b" stroke-width="4" points="' + points.map(point => point.x + ',' + point.y).join(' ') + '"/>';
  const labels = points.map(point => '<text x="' + point.x + '" y="' + (top + plotHeight + 28) + '" font-size="12" text-anchor="middle" fill="#526457">' + escapeXml(point.label.slice(0, 20)) + '</text>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '"><rect width="100%" height="100%" fill="#f3f1e6"/><text x="44" y="46" font-size="24" font-weight="bold" fill="#3a5145">' + escapeXml(title.slice(0, 64)) + '</text>' + grid + marks + labels + '</svg>';
}

export interface Doors98ScienceLabController {
  has(id: string): id is Doors98ScienceLabId;
  open(id: string): Promise<void>;
  close(id: string): Promise<void>;
  pause(id: string): void;
  resume(id: string): void;
  save(): Promise<void>;
  dispose(): Promise<void>;
}

export function createDoors98ScienceLabsBatch(root: HTMLElement, options: Doors98ScienceLabsOptions = {}): Doors98ScienceLabController {
  const cleanups: Array<() => void> = [];
  let active: Doors98ScienceLabId | '' = '';
  let paused = false;
  const query = <T extends HTMLElement>(view: HTMLElement, selector: string): T => {
    const item = view.querySelector<T>(selector);
    if (!item) throw new Error('Science Lab view is missing ' + selector + '.');
    return item;
  };
  const listen = <T extends HTMLElement>(view: HTMLElement, selector: string, type: string, handler: (event: Event, element: T) => void): void => {
    const element = query<T>(view, selector);
    const callback = (event: Event) => handler(event, element);
    element.addEventListener(type, callback);
    cleanups.push(() => element.removeEventListener(type, callback));
  };
  const interval = (handler: () => void, milliseconds: number): void => {
    const id = window.setInterval(() => { if (!paused) handler(); }, milliseconds);
    cleanups.push(() => window.clearInterval(id));
  };
  const download = (blob: Blob, name: string): void => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = name; anchor.hidden = true; anchor.rel = 'noopener';
    document.body.append(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };
  const clipboard = async (value: string): Promise<void> => {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard permission is unavailable. Select and copy the result manually.');
    await navigator.clipboard.writeText(value);
  };
  const text = (view: HTMLElement, selector: string, value: string): void => { query(view, selector).textContent = value; };
  const viewFor = (id: Doors98ScienceLabId): HTMLElement => {
    const view = root.querySelector<HTMLElement>('[data-native-program-view="' + id + '"]');
    if (!view) throw new Error('Doors98 Science Lab screen is missing for ' + id + '.');
    return view;
  };
  const initPendulum = (view: HTMLElement) => {
    const canvas = query<HTMLCanvasElement>(view, '[data-pendulum-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Pendulum canvas is unavailable.');
    const length = query<HTMLInputElement>(view, '[data-pendulum-length]');
    const gravity = query<HTMLInputElement>(view, '[data-pendulum-g]');
    const start = query<HTMLInputElement>(view, '[data-pendulum-start]');
    const damping = query<HTMLInputElement>(view, '[data-pendulum-damping]');
    let angle = Number(start.value) * Math.PI / 180, velocity = 0, running = true, elapsed = 0, trail: Array<{ x: number; y: number }> = [];
    const update = () => {
      const reading = calculateDoors98Pendulum(Number(length.value) / 100, Number(gravity.value), Number(start.value));
      text(view, '[data-pendulum-period]', reading.periodSeconds.toFixed(3) + ' s');
      text(view, '[data-pendulum-angle-out]', (angle * 180 / Math.PI).toFixed(1) + '°');
      text(view, '[data-pendulum-energy]', Math.abs(velocity) < 0.025 ? 'NEAR REST' : 'OSCILLATING');
      text(view, '[data-pendulum-length-out]', (Number(length.value) / 100).toFixed(2) + ' m');
      text(view, '[data-pendulum-g-out]', Number(gravity.value).toFixed(2) + ' m/s²');
      text(view, '[data-pendulum-start-out]', start.value + '°');
      text(view, '[data-pendulum-damping-out]', (Number(damping.value) / 100).toFixed(2) + ' s⁻¹');
    };
    const draw = () => {
      const cx = canvas.width / 2, cy = 28, distance = Number(length.value) / 100 * 92;
      const px = cx + Math.sin(angle) * distance, py = cy + Math.cos(angle) * distance;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e7e5d8'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#b9bdb0'; ctx.beginPath(); ctx.moveTo(40, cy + distance + 12); ctx.lineTo(canvas.width - 40, cy + distance + 12); ctx.stroke();
      if (trail.length > 1) { ctx.beginPath(); trail.forEach((point, index) => { if (!index) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y); }); ctx.strokeStyle = 'rgba(103,137,119,.48)'; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.strokeStyle = '#596e68'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.fillStyle = '#a06c5e'; ctx.fill(); ctx.strokeStyle = '#f8f2df'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#53675f'; ctx.font = '12px ui-monospace,monospace'; ctx.fillText('t = ' + elapsed.toFixed(2) + ' s', 16, canvas.height - 15);
    };
    const reset = () => { angle = Number(start.value) * Math.PI / 180; velocity = 0; elapsed = 0; trail = []; update(); draw(); };
    listen(view, '[data-pendulum-length]', 'input', () => { reset(); });
    listen(view, '[data-pendulum-g]', 'input', () => { reset(); });
    listen(view, '[data-pendulum-start]', 'input', () => { reset(); });
    listen(view, '[data-pendulum-damping]', 'input', () => { reset(); });
    listen(view, '[data-pendulum-toggle]', 'click', (_event, button) => { running = !running; button.textContent = running ? 'Pause motion' : 'Resume motion'; });
    listen(view, '[data-pendulum-reset]', 'click', reset);
    interval(() => {
      if (running) {
        const l = Number(length.value) / 100, g = Number(gravity.value), c = Number(damping.value) / 100, dt = 0.01;
        for (let i = 0; i < 2; i += 1) { const acceleration = -(g / l) * Math.sin(angle) - c * velocity; velocity += acceleration * dt; angle += velocity * dt; elapsed += dt; }
        trail.push({ x: canvas.width / 2 + Math.sin(angle) * l * 92, y: 28 + Math.cos(angle) * l * 92 });
        if (trail.length > 220) trail.shift();
      }
      update(); draw();
    }, 30);
    reset();
  };
  const initOrbit = (view: HTMLElement) => {
    const canvas = query<HTMLCanvasElement>(view, '[data-orbit-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Orbit canvas is unavailable.');
    const mass = query<HTMLInputElement>(view, '[data-orbit-mass]'), speed = query<HTMLInputElement>(view, '[data-orbit-speed-factor]'), gravity = query<HTMLInputElement>(view, '[data-orbit-gravity]');
    let state: Doors98OrbitState = { x: 104, y: 0, vx: 0, vy: 0 }, mu = 18000, time = 0;
    let trail: Array<{ x: number; y: number }> = [];
    const reset = () => { mu = 18000 * Number(mass.value) / 100 * Number(gravity.value) / 100; state = { x: 104, y: 0, vx: 0, vy: Math.sqrt(mu / 104) * Number(speed.value) / 100 }; trail = []; time = 0; draw(); update(); };
    const update = () => {
      const energy = doors98OrbitEnergy(state, mu);
      text(view, '[data-orbit-state]', energy < -0.0001 ? 'BOUND ORBIT' : energy > 0.0001 ? 'ESCAPE PATH' : 'PARABOLIC LIMIT');
      text(view, '[data-orbit-energy]', energy.toFixed(3));
      text(view, '[data-orbit-speed-out]', (Number(speed.value) / 100).toFixed(2) + ' × circular');
      text(view, '[data-orbit-mass-out]', (Number(mass.value) / 100).toFixed(2) + ' M₀');
      text(view, '[data-orbit-gravity-out]', (Number(gravity.value) / 100).toFixed(2) + ' G₀');
      text(view, '[data-orbit-speed]', Math.hypot(state.vx, state.vy).toFixed(2) + ' u/s');
    };
    const draw = () => {
      const cx = canvas.width / 2, cy = canvas.height / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#e7e5d8'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(93,119,108,.18)'; for (let radius = 40; radius < 190; radius += 40) { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke(); }
      if (trail.length > 1) { ctx.beginPath(); trail.forEach((point, index) => { if (!index) ctx.moveTo(cx + point.x, cy + point.y); else ctx.lineTo(cx + point.x, cy + point.y); }); ctx.strokeStyle = 'rgba(89,117,105,.65)'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fillStyle = '#b58d58'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx + state.x, cy + state.y, 7, 0, Math.PI * 2); ctx.fillStyle = '#597d91'; ctx.fill();
      ctx.fillStyle = '#66766c'; ctx.font = '11px ui-monospace,monospace'; ctx.fillText('t = ' + time.toFixed(1), 12, canvas.height - 14);
    };
    listen(view, '[data-orbit-mass]', 'input', reset);
    listen(view, '[data-orbit-speed-factor]', 'input', reset);
    listen(view, '[data-orbit-gravity]', 'input', reset);
    listen(view, '[data-orbit-reset]', 'click', reset);
    listen(view, '[data-orbit-clear]', 'click', () => { trail = []; draw(); });
    interval(() => {
      for (let i = 0; i < 2; i += 1) { state = stepDoors98Orbit(state, mu, 0.07); time += 0.07; }
      trail.push({ x: state.x, y: state.y }); if (trail.length > 500) trail.shift();
      if (Math.hypot(state.x, state.y) > 230) { state = { ...state, x: state.x * 0.88, y: state.y * 0.88 }; trail = []; }
      update(); draw();
    }, 30);
    reset();
  };
  const initSpectrum = (view: HTMLElement) => {
    const slider = query<HTMLInputElement>(view, '[data-spectrum-wavelength]'), swatch = query<HTMLElement>(view, '[data-spectrum-swatch]');
    let reading: Doors98SpectrumReading = calculateDoors98Spectrum(Number(slider.value));
    const colour = (wavelength: number) => {
      let red = 0, green = 0, blue = 0;
      if (wavelength < 440) { red = -(wavelength - 440) / 60; blue = 1; }
      else if (wavelength < 490) { green = (wavelength - 440) / 50; blue = 1; }
      else if (wavelength < 510) { green = 1; blue = -(wavelength - 510) / 20; }
      else if (wavelength < 580) { red = (wavelength - 510) / 70; green = 1; }
      else if (wavelength < 645) { red = 1; green = -(wavelength - 645) / 65; }
      else red = 1;
      const factor = wavelength < 420 ? 0.3 + 0.7 * (wavelength - 380) / 40 : wavelength > 645 ? 0.3 + 0.7 * (700 - wavelength) / 55 : 1;
      const component = (value: number) => Math.round(255 * Math.pow(Math.max(0, value * factor), 0.8));
      return 'rgb(' + component(red) + ',' + component(green) + ',' + component(blue) + ')';
    };
    const update = () => {
      reading = calculateDoors98Spectrum(Number(slider.value));
      text(view, '[data-spectrum-wavelength-out]', reading.wavelengthNm + ' nm');
      text(view, '[data-spectrum-frequency]', reading.frequencyThz.toFixed(2) + ' THz');
      text(view, '[data-spectrum-energy]', reading.photonEnergyEv.toFixed(3) + ' eV');
      text(view, '[data-spectrum-wave]', reading.wavelengthNm + ' nm');
      text(view, '[data-spectrum-joules]', reading.photonEnergyJoules.toExponential(3) + ' J');
      swatch.style.background = 'linear-gradient(90deg,#683b91,' + colour(reading.wavelengthNm) + ',#e9ba52)';
      swatch.style.setProperty('--selected-band', colour(reading.wavelengthNm));
    };
    listen(view, '[data-spectrum-wavelength]', 'input', update);
    listen(view, '[data-spectrum-copy]', 'click', async () => { try { await clipboard('Wavelength: ' + reading.wavelengthNm + ' nm\nFrequency: ' + reading.frequencyThz.toFixed(3) + ' THz\nPhoton energy: ' + reading.photonEnergyEv.toFixed(5) + ' eV\nEnergy per photon: ' + reading.photonEnergyJoules.toExponential(6) + ' J'); text(view, '[data-spectrum-status]', 'READING COPIED'); } catch (error) { text(view, '[data-spectrum-status]', String(error)); } });
    listen(view, '[data-spectrum-export]', 'click', () => {
      const rows = ['wavelength_nm,frequency_THz,photon_energy_eV'];
      for (let nm = 380; nm <= 700; nm += 10) { const item = calculateDoors98Spectrum(nm); rows.push(nm + ',' + item.frequencyThz.toFixed(6) + ',' + item.photonEnergyEv.toFixed(6)); }
      download(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), 'spectral-readings.csv');
      text(view, '[data-spectrum-status]', '33 READINGS EXPORTED LOCALLY');
    });
    update();
  };
  const initMolecule = (view: HTMLElement) => {
    const presets: Record<string, Record<string, number>> = {
      water: { H: 2, O: 1 }, 'carbon-dioxide': { C: 1, O: 2 }, methane: { C: 1, H: 4 },
      ammonia: { N: 1, H: 3 }, ethanol: { C: 2, H: 6, O: 1 }, glucose: { C: 6, H: 12, O: 6 },
    };
    let composition: Record<string, number> = { ...presets.water };
    const render = () => {
      const result = calculateDoors98Molecule(composition);
      text(view, '[data-molecule-formula]', result.formula);
      text(view, '[data-molecule-mass]', result.mass.toFixed(3) + ' g/mol');
      text(view, '[data-molecule-count]', String(result.atomCount));
      text(view, '[data-molecule-elements]', String(result.elementCount));
      text(view, '[data-molecule-composition]', result.elements.map(item => item.key + ' ' + item.count).join(' · ') || 'EMPTY');
    };
    view.querySelectorAll<HTMLButtonElement>('[data-molecule-preset]').forEach(button => listen(view, '[data-molecule-preset="' + button.dataset.moleculePreset + '"]', 'click', () => { composition = { ...presets[button.dataset.moleculePreset ?? 'water'] }; render(); }));
    view.querySelectorAll<HTMLButtonElement>('[data-molecule-add]').forEach(button => listen(view, '[data-molecule-add="' + button.dataset.moleculeAdd + '"]', 'click', () => {
      const key = button.dataset.moleculeAdd ?? '';
      if (!(key in ATOMIC_MASS)) return;
      composition[key] = (composition[key] ?? 0) + 1; render();
    }));
    listen(view, '[data-molecule-reset]', 'click', () => { composition = {}; render(); });
    render();
  };
  const initCells = (view: HTMLElement) => {
    const columns = 20, rows = 12, grid = query<HTMLElement>(view, '[data-life-grid]'), rule = query<HTMLSelectElement>(view, '[data-life-rule]');
    let cells: Uint8Array<ArrayBufferLike> = new Uint8Array(columns * rows);
    let generation = 0, running = false;
    const render = () => {
      text(view, '[data-life-generation]', String(generation));
      text(view, '[data-life-population]', String(cells.reduce((sum, item) => sum + item, 0)));
      grid.querySelectorAll<HTMLButtonElement>('[data-life-cell]').forEach((button, index) => { button.classList.toggle('alive', Boolean(cells[index])); button.setAttribute('aria-pressed', String(Boolean(cells[index]))); });
    };
    const stop = () => { running = false; text(view, '[data-life-run]', 'Run simulation'); };
    const step = () => { cells = stepDoors98Life(cells, columns, rows, rule.value as Doors98LifeRule); generation += 1; render(); };
    grid.replaceChildren(...Array.from({ length: cells.length }, (_, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'd98-life-cell';
      button.dataset.lifeCell = String(index); button.setAttribute('aria-label', 'Cell ' + (index + 1)); button.setAttribute('aria-pressed', 'false'); return button;
    }));
    listen(view, '[data-life-grid]', 'click', event => {
      const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-life-cell]') : null;
      if (!target || !grid.contains(target)) return;
      const index = Number(target.dataset.lifeCell); cells[index] = cells[index] ? 0 : 1; target.setAttribute('aria-pressed', String(Boolean(cells[index]))); render();
    });
    listen(view, '[data-life-run]', 'click', () => { running = !running; text(view, '[data-life-run]', running ? 'Pause simulation' : 'Run simulation'); });
    listen(view, '[data-life-step]', 'click', () => { stop(); step(); });
    listen(view, '[data-life-random]', 'click', () => { stop(); cells = Uint8Array.from(cells, () => Math.random() < 0.28 ? 1 : 0); generation = 0; render(); });
    listen(view, '[data-life-clear]', 'click', () => { stop(); cells.fill(0); generation = 0; render(); });
    listen(view, '[data-life-rule]', 'change', stop);
    interval(() => { if (running) step(); }, 140);
    render();
  };
  const initProbability = (view: HTMLElement) => {
    const mode = query<HTMLSelectElement>(view, '[data-prob-mode]'), trials = query<HTMLInputElement>(view, '[data-prob-trials]');
    const render = () => {
      const count = Number(trials.value);
      text(view, '[data-prob-trials-out]', count.toLocaleString());
    };
    const clear = () => { query<HTMLElement>(view, '[data-prob-bars]').replaceChildren(); text(view, '[data-prob-total]', '0'); text(view, '[data-prob-observed]', '-'); text(view, '[data-prob-expected]', '-'); };
    const run = () => {
      const result = simulateDoors98Probability(mode.value as Doors98ProbabilityMode, Number(trials.value));
      text(view, '[data-prob-total]', result.trials.toLocaleString());
      text(view, '[data-prob-observed]', (result.observed * 100).toFixed(2) + '%');
      text(view, '[data-prob-expected]', (result.expected * 100).toFixed(2) + '%');
      const rows = result.labels.map((label, index) => {
        const row = document.createElement('div'), name = document.createElement('span'), track = document.createElement('i'), fill = document.createElement('b'), value = document.createElement('strong');
        row.className = 'd98-prob-row'; name.textContent = label;
        const percentage = ((result.counts[index] ?? 0) / result.trials) * 100;
        fill.style.width = percentage.toFixed(2) + '%'; track.append(fill); value.textContent = percentage.toFixed(1) + '%';
        row.append(name, track, value); return row;
      });
      query<HTMLElement>(view, '[data-prob-bars]').replaceChildren(...rows);
    };
    listen(view, '[data-prob-trials]', 'input', render);
    listen(view, '[data-prob-mode]', 'change', clear);
    listen(view, '[data-prob-run]', 'click', run);
    listen(view, '[data-prob-clear]', 'click', clear);
    render(); run();
  };
  const initSignal = (view: HTMLElement) => {
    const canvas = query<HTMLCanvasElement>(view, '[data-scope-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Signal Scope canvas is unavailable.');
    const wave = query<HTMLSelectElement>(view, '[data-scope-wave]'), frequency = query<HTMLInputElement>(view, '[data-scope-frequency]');
    const amplitude = query<HTMLInputElement>(view, '[data-scope-amplitude]'), rate = query<HTMLSelectElement>(view, '[data-scope-rate]');
    let phase = 0, frozen = false;
    const val = (t: number) => doors98WaveValue(wave.value as 'sine' | 'square' | 'triangle' | 'saw', t);
    const draw = () => {
      const width = canvas.width, height = canvas.height, middle = height / 2, a = Number(amplitude.value) / 100;
      ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#e7e5d8'; ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#c5c8ba'; for (let i = 0; i <= 10; i += 1) { const x = i * width / 10; ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, height - 12); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(0, middle); ctx.lineTo(width, middle); ctx.strokeStyle = '#7f9385'; ctx.stroke();
      ctx.beginPath(); for (let x = 0; x < width; x += 1) { const y = middle - val(x / width * Math.PI * 4 + phase) * a * height * 0.39; if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.strokeStyle = '#526f63'; ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 64; i += 1) { const x = i / 63 * width, y = middle - val(i / 63 * Math.PI * 4 + phase) * a * height * 0.39; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fillStyle = '#a16e5b'; ctx.fill(); }
    };
    const update = () => {
      const f = Number(frequency.value), a = Number(amplitude.value) / 100, sampleRate = Number(rate.value), nyquist = sampleRate / 2;
      text(view, '[data-scope-frequency-out]', f + ' Hz'); text(view, '[data-scope-amplitude-out]', a.toFixed(2));
      text(view, '[data-scope-period]', (1000 / f).toFixed(3) + ' ms'); text(view, '[data-scope-nyquist]', (nyquist / 1000).toFixed(2) + ' kHz');
      text(view, '[data-scope-status]', f < nyquist / 2 ? 'RESOLVED' : f < nyquist ? 'NEAR LIMIT' : 'ALIASING RISK'); draw();
    };
    const sampleCsv = () => ['sample,time_seconds,value', ...Array.from({ length: 512 }, (_, index) => {
      const time = index / Number(rate.value); return index + ',' + time.toFixed(8) + ',' + (val(2 * Math.PI * Number(frequency.value) * time) * Number(amplitude.value) / 100).toFixed(8);
    })].join('\n');
    [wave, frequency, amplitude, rate].forEach(element => listen(view, element === wave ? '[data-scope-wave]' : element === frequency ? '[data-scope-frequency]' : element === amplitude ? '[data-scope-amplitude]' : '[data-scope-rate]', 'input', update));
    listen(view, '[data-scope-freeze]', 'click', (_event, button) => { frozen = !frozen; button.textContent = frozen ? 'Resume trace' : 'Freeze trace'; });
    listen(view, '[data-scope-export]', 'click', () => { download(new Blob([sampleCsv()], { type: 'text/csv;charset=utf-8' }), 'signal-samples.csv'); text(view, '[data-scope-status]', '512 SAMPLES EXPORTED'); });
    interval(() => { if (!frozen) { phase += Number(frequency.value) * 0.0002; draw(); } }, 30);
    update();
  };
  const initWeather = (view: HTMLElement) => {
    const canvas = query<HTMLCanvasElement>(view, '[data-weather-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Weather Station canvas is unavailable.');
    const room = query<HTMLSelectElement>(view, '[data-weather-room]'), hour = query<HTMLInputElement>(view, '[data-weather-hour]');
    let phase = 0;
    const update = () => {
      const h = Number(hour.value), index = room.selectedIndex, bases = [17.4, 19.2, 16.8, 14.1, 21.3];
      const temperature = (bases[index] ?? bases[0] ?? 17.4) + Math.sin(h / 24 * Math.PI * 2) * 3.7;
      const pressure = 1008 + Math.sin(h / 8 + index) * 5.8;
      const humidity = Math.min(88, Math.max(22, 55 + Math.cos(h / 5 + index) * 17));
      const wind = Math.min(8.6, Math.max(0.4, 1.2 + Math.abs(Math.sin(h / 3 + index)) * 4.8));
      const visibility = Math.min(20, Math.max(2, 21 - humidity * 0.13 - wind * 0.45));
      text(view, '[data-weather-temp]', temperature.toFixed(1) + '°');
      text(view, '[data-weather-label]', temperature < 13 ? 'COLD AIR / GLASS SURFACE' : temperature > 23 ? 'WARM / CEILING HUMIDITY' : 'OVERCAST INSIDE THE BUILDING');
      text(view, '[data-weather-pressure]', pressure.toFixed(1) + ' hPa'); text(view, '[data-weather-humidity]', humidity.toFixed(0) + '%');
      text(view, '[data-weather-wind]', wind.toFixed(1) + ' m/s'); text(view, '[data-weather-visibility]', visibility.toFixed(1) + ' km');
      text(view, '[data-weather-phase]', String(h).padStart(2, '0') + ':00 · ' + ['NORTH', 'RECEPTION', 'GLASS', 'ROOM 09', 'OUTSIDE'][index]);
      phase = h + index; draw();
    };
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#e6e7dc'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#bdc5b8'; for (let y = 20; y < canvas.height; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
      ctx.beginPath(); for (let x = 0; x < canvas.width; x += 1) { const y = canvas.height / 2 + Math.sin(x * 0.035 + phase * 0.45) * 22 + Math.sin(x * 0.009 - phase) * 13; if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.strokeStyle = '#647d70'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#a36e5c'; ctx.fillRect((phase * 23) % canvas.width, 8, 2, canvas.height - 16);
    };
    listen(view, '[data-weather-update]', 'click', update); listen(view, '[data-weather-room]', 'change', update); listen(view, '[data-weather-hour]', 'input', update); update();
  };
  const initAfterimage = (view: HTMLElement) => {
    const canvas = query<HTMLCanvasElement>(view, '[data-afterimage-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Afterimage Lab canvas is unavailable.');
    const structure = query<HTMLSelectElement>(view, '[data-afterimage-structure]'), density = query<HTMLInputElement>(view, '[data-afterimage-density]'), drift = query<HTMLInputElement>(view, '[data-afterimage-drift]'), palette = query<HTMLSelectElement>(view, '[data-afterimage-palette]');
    const colours: Record<string, readonly [string, string, string, string]> = { mineral: ['#243c43','#a9c7b6','#d9ca9e','#7a8b78'], bruise: ['#241d38','#6f597e','#c1a2bc','#e4c9be'], signal: ['#111d2a','#ec6d5e','#dbd88d','#78d5c7'], oxide: ['#332d27','#9a5c43','#d3a76b','#697d72'], lunar: ['#272d37','#c2c9ce','#8c9cb1','#d6c3a0'] };
    let seed = 0x19a8, phase = 0;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const render = () => {
      seed = 0x19a8; const c = colours[palette.value] ?? ['#243c43', '#a9c7b6', '#d9ca9e', '#7a8b78'];
      const background = c[0] ?? '#243c43';
      const lineColour = c[2] ?? '#d9ca9e';
      const count = Number(density.value), warp = Number(drift.value) / 100;
      ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2, cy = canvas.height / 2, mode = structure.value;
      for (let i = 0; i < count; i += 1) {
        const angle = random() * Math.PI * 2, radius = random() * Math.min(canvas.width, canvas.height) * 0.46;
        const offset = (random() - 0.5) * warp * 90, x = cx + Math.cos(angle) * radius + offset, y = cy + Math.sin(angle) * radius + offset;
        const colour = c[1 + Math.floor(random() * 3)] ?? c[1] ?? '#a9c7b6';
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle + phase); ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.globalAlpha = 0.18 + random() * 0.55; ctx.lineWidth = 1 + random() * 4;
        if (mode === 'rings') { ctx.beginPath(); ctx.ellipse(0, 0, 8 + random() * 48, 5 + random() * 24, random() * 2, 0, Math.PI * 2); ctx.stroke(); }
        else if (mode === 'petals') { ctx.beginPath(); ctx.ellipse(0, 0, 4 + random() * 8, 12 + random() * 30, 0, 0, Math.PI * 2); ctx.fill(); }
        else if (mode === 'orbit') { ctx.beginPath(); ctx.arc(0, 0, 4 + random() * 18, -0.7, Math.PI * 1.2); ctx.stroke(); }
        else { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(6 + random() * 36, -8 - random() * 40); ctx.lineTo(-8 - random() * 28, 6 + random() * 26); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = lineColour + '66'; ctx.lineWidth = 1;
      for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.arc(cx, cy, 36 + i * 42 + phase * 3, 0, Math.PI * 2); ctx.stroke(); }
    };
    const generate = () => { seed = (Date.now() >>> 0) ^ Math.floor(Math.random() * 0xffffffff); phase = random() * 6; render(); };
    [structure, density, drift, palette].forEach(element => listen(view, element === structure ? '[data-afterimage-structure]' : element === density ? '[data-afterimage-density]' : element === drift ? '[data-afterimage-drift]' : '[data-afterimage-palette]', 'input', render));
    listen(view, '[data-afterimage-generate]', 'click', generate);
    listen(view, '[data-afterimage-save]', 'click', () => {
      canvas.toBlob(async blob => {
        if (!blob) { text(view, '[data-afterimage-status]', 'PNG EXPORT FAILED'); return; }
        try {
          const saved = await options.saveArtifact?.(new File([blob], 'afterimage-plate.png', { type: 'image/png' }));
          if (saved) text(view, '[data-afterimage-status]', 'PLATE SAVED AS A NEW VERIFIED KEY');
          else { download(blob, 'afterimage-plate.png'); text(view, '[data-afterimage-status]', 'DOWNLOADED LOCALLY / VAULT SAVE UNAVAILABLE'); }
        } catch (error) { text(view, '[data-afterimage-status]', 'SAVE FAILED / ' + String(error).slice(0, 130)); }
      }, 'image/png');
    });
    generate();
  };
  const initDataForge = (view: HTMLElement) => {
    const mode = query<HTMLSelectElement>(view, '[data-data-mode]'), source = query<HTMLTextAreaElement>(view, '[data-data-source]');
    const output = query<HTMLElement>(view, '[data-data-result]');
    const run = (action: 'format' | 'minify') => {
      try { const result = transformDoors98Data(source.value, mode.value as 'json' | 'csv', action); output.textContent = result; text(view, '[data-data-status]', 'VALID ' + mode.value.toUpperCase() + ' / ' + result.length.toLocaleString() + ' CHARACTERS'); }
      catch (error) { output.textContent = ''; text(view, '[data-data-status]', 'FORMAT STOPPED / ' + String(error).slice(0, 180)); }
    };
    listen(view, '[data-data-format]', 'click', () => run('format'));
    listen(view, '[data-data-minify]', 'click', () => run('minify'));
    listen(view, '[data-data-export]', 'click', () => {
      try { const result = transformDoors98Data(source.value, mode.value as 'json' | 'csv', 'format'); download(new Blob([result], { type: mode.value === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }), mode.value === 'json' ? 'formatted-data.json' : 'formatted-data.csv'); text(view, '[data-data-status]', 'EXPORTED LOCALLY'); }
      catch (error) { text(view, '[data-data-status]', 'EXPORT STOPPED / ' + String(error).slice(0, 160)); }
    });
    listen(view, '[data-data-save]', 'click', async () => {
      try {
        const body = transformDoors98Data(source.value, mode.value as 'json' | 'csv', 'format');
        const saved = await options.saveArtifact?.(new File([body], mode.value === 'json' ? 'formatted-data.json' : 'formatted-data.csv', { type: mode.value === 'json' ? 'application/json' : 'text/csv' }));
        text(view, '[data-data-status]', saved ? 'SAVED AS A NEW VERIFIED KEY / ORIGINAL INPUT PRESERVED' : 'SAVE UNAVAILABLE / EXPORT A LOCAL COPY INSTEAD');
      } catch (error) { text(view, '[data-data-status]', 'SAVE STOPPED / ' + String(error).slice(0, 160)); }
    });
    const onModeChange = () => { output.textContent = ''; text(view, '[data-data-status]', 'READY / INPUT IS NOT CHANGED UNTIL YOU EXPORT OR SAVE'); };
    mode.addEventListener('change', onModeChange);
    cleanups.push(() => mode.removeEventListener('change', onModeChange));
  };
  const initChecksum = (view: HTMLElement) => {
    const select = query<HTMLSelectElement>(view, '[data-hash-key]');
    const fileInput = query<HTMLInputElement>(view, '[data-hash-file]');
    const result = query<HTMLElement>(view, '[data-hash-result]'), status = query<HTMLElement>(view, '[data-hash-status]');
    const refresh = () => {
      const fragment = document.createDocumentFragment(), placeholder = document.createElement('option');
      placeholder.value = ''; placeholder.textContent = 'Choose a key from C:'; fragment.append(placeholder);
      for (const key of options.listKeyRingFiles?.() ?? []) { const option = document.createElement('option'); option.value = key.id; option.textContent = key.name + ' · ' + key.sizeBytes.toLocaleString() + ' bytes'; fragment.append(option); }
      select.replaceChildren(fragment);
    };
    let lastHash = '', lastName = '';
    const digest = async (blob: Blob, name: string) => {
      if (blob.size > 100 * 1024 * 1024) { status.textContent = 'FILE TOO LARGE / 100 MB MAXIMUM'; return; }
      if (!crypto.subtle) { status.textContent = 'WEB CRYPTO UNAVAILABLE / USE HTTPS OR LOCALHOST'; return; }
      status.textContent = 'READING FILE / CALCULATING SHA-256';
      try {
        const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        lastHash = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''); lastName = name;
        result.textContent = lastHash; status.textContent = 'SHA-256 COMPLETE / ' + name + ' / ' + blob.size.toLocaleString() + ' BYTES';
      } catch (error) { status.textContent = 'DIGEST FAILED / ' + String(error).slice(0, 160); }
    };
    listen(view, '[data-hash-run]', 'click', async () => {
      const key = select.value;
      if (!key || !options.readKeyRingFile) { status.textContent = 'CHOOSE A KEY FROM C: OR SELECT A FILE FROM THIS DEVICE.'; return; }
      try {
        const item = options.listKeyRingFiles?.().find(candidate => candidate.id === key);
        if (!item) throw new Error('The Key Ring entry no longer exists.');
        await digest(await options.readKeyRingFile(key), item.name);
      } catch (error) { status.textContent = 'KEY READ FAILED / ' + String(error).slice(0, 160); }
    });
    listen(view, '[data-hash-file]', 'change', async () => { const file = fileInput.files?.[0]; if (file) await digest(file, file.name); });
    listen(view, '[data-hash-copy]', 'click', async () => { if (!lastHash) return; try { await clipboard(lastHash); status.textContent = 'HASH COPIED'; } catch (error) { status.textContent = String(error); } });
    listen(view, '[data-hash-save]', 'click', async () => {
      if (!lastHash) return;
      try {
        const saved = await options.saveArtifact?.(new File([lastHash + '  ' + lastName + '\n'], lastName.replace(/[^a-z0-9._-]/gi, '_') + '.SHA256.TXT', { type: 'text/plain' }));
        status.textContent = saved ? 'HASH REPORT SAVED AS A NEW KEY' : 'SAVE UNAVAILABLE / COPY OR DOWNLOAD THE HASH';
        if (!saved) download(new Blob([lastHash + '  ' + lastName + '\n'], { type: 'text/plain' }), 'checksum.sha256.txt');
      } catch (error) { status.textContent = 'SAVE FAILED / ' + String(error).slice(0, 150); }
    });
    select.addEventListener('focus', refresh);
    cleanups.push(() => select.removeEventListener('focus', refresh));
    refresh();
  };
  const initChart = (view: HTMLElement) => {
    const source = query<HTMLTextAreaElement>(view, '[data-chart-source]'), canvas = query<HTMLCanvasElement>(view, '[data-chart-canvas]'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Chart Room canvas is unavailable.');
    const kind = query<HTMLSelectElement>(view, '[data-chart-kind]'), title = query<HTMLInputElement>(view, '[data-chart-title]');
    let data: Doors98ChartData | null = null, svg = '';
    const draw = () => {
      const chartData = parseDoors98Chart(source.value);
      const chartSvg = createDoors98ChartSvg(chartData, title.value, kind.value as 'bar' | 'line');
      data = chartData;
      svg = chartSvg;
      const values = chartData.values, labels = chartData.labels;
      const width = canvas.width, height = canvas.height, left = 64, top = 84, plotWidth = 800, plotHeight = 320;
      const min = Math.min(0, ...values), max = Math.max(0, ...values), span = Math.max(1, max - min), y = (value: number) => top + plotHeight - (value - min) / span * plotHeight, baseline = y(0);
      ctx.clearRect(0, 0, width, height); ctx.fillStyle = '#f3f1e6'; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#3a5145'; ctx.font = 'bold 24px Arial'; ctx.fillText(title.value.slice(0, 64), 44, 42);
      ctx.strokeStyle = '#bdc7b7'; for (let i = 0; i < 5; i += 1) { const gy = top + i * plotHeight / 4; ctx.beginPath(); ctx.moveTo(left, gy); ctx.lineTo(left + plotWidth, gy); ctx.stroke(); }
      ctx.fillStyle = '#637d6b'; ctx.strokeStyle = '#637d6b';
      if (kind.value === 'bar') {
        const step = plotWidth / values.length, barWidth = Math.max(2, step * 0.62);
        values.forEach((value, index) => { const x = left + index * step + (step - barWidth) / 2, barY = y(value); ctx.fillRect(x, Math.min(barY, baseline), barWidth, Math.max(1, Math.abs(baseline - barY))); });
      } else {
        ctx.beginPath(); values.forEach((value, index) => { const x = left + index * plotWidth / Math.max(1, values.length - 1); if (!index) ctx.moveTo(x, y(value)); else ctx.lineTo(x, y(value)); }); ctx.lineWidth = 4; ctx.stroke();
      }
      ctx.fillStyle = '#526457'; ctx.font = '12px Arial'; labels.forEach((label, index) => { const x = kind.value === 'bar' ? left + (index + 0.5) * plotWidth / values.length : left + index * plotWidth / Math.max(1, values.length - 1); ctx.save(); ctx.translate(x, top + plotHeight + 24); ctx.rotate(-Math.PI / 4); ctx.fillText(label.slice(0, 20), 0, 0); ctx.restore(); });
      text(view, '[data-chart-status]', 'CHART READY / ' + values.length + ' DATA POINTS');
    };
    listen(view, '[data-chart-draw]', 'click', () => { try { draw(); } catch (error) { data = null; svg = ''; text(view, '[data-chart-status]', 'CHART ERROR / ' + String(error).slice(0, 180)); } });
    listen(view, '[data-chart-svg]', 'click', () => { try { if (!svg) draw(); download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'chart-room.svg'); } catch (error) { text(view, '[data-chart-status]', 'SVG EXPORT STOPPED / ' + String(error).slice(0, 160)); } });
    listen(view, '[data-chart-c-save]', 'click', async () => {
      try { if (!svg) draw(); const saved = await options.saveArtifact?.(new File([svg], 'chart-room.svg', { type: 'image/svg+xml' })); text(view, '[data-chart-status]', saved ? 'SAVED AS A NEW VERIFIED KEY' : 'SAVE UNAVAILABLE / USE SVG OR PNG EXPORT'); }
      catch (error) { text(view, '[data-chart-status]', 'SAVE STOPPED / ' + String(error).slice(0, 160)); }
    });
    listen(view, '[data-chart-png]', 'click', () => { if (!data) { try { draw(); } catch (error) { text(view, '[data-chart-status]', 'PNG EXPORT STOPPED / ' + String(error).slice(0, 150)); return; } } canvas.toBlob(blob => { if (blob) download(blob, 'chart-room.png'); }, 'image/png'); });
    listen(view, '[data-chart-source]', 'input', () => { data = null; svg = ''; text(view, '[data-chart-status]', 'INPUT CHANGED / DRAW TO VALIDATE THE DATA'); });
    listen(view, '[data-chart-kind]', 'change', () => { data = null; svg = ''; });
    listen(view, '[data-chart-title]', 'input', () => { data = null; svg = ''; });
    try { draw(); } catch (error) { text(view, '[data-chart-status]', 'READY / ' + String(error).slice(0, 120)); }
  };
  const init: Record<Doors98ScienceLabId, (view: HTMLElement) => void> = {
    'pendulum-lab': initPendulum, 'orbit-desk': initOrbit, 'spectral-lab': initSpectrum,
    'molecule-desk': initMolecule, 'cellular-desk': initCells, 'probability-desk': initProbability,
    'signal-scope': initSignal, 'weather-station': initWeather, 'afterimage-lab': initAfterimage,
    'data-forge': initDataForge, 'checksum-lab': initChecksum, 'chart-room': initChart,
  };
  const has = (id: string): id is Doors98ScienceLabId => (DOORS98_SCIENCE_LABS_IDS as readonly string[]).includes(id);
  const close = async () => { cleanups.splice(0).forEach(dispose => dispose()); active = ''; paused = false; };
  return {
    has,
    async open(id) { if (!has(id)) throw new Error('Unknown Doors98 Science Lab: ' + id); await close(); active = id; init[id](viewFor(id)); },
    close,
    pause(id) { if (active === id) paused = true; },
    resume(id) { if (active === id) paused = false; },
    async save() { /* Science Lab experiments are session-local unless explicitly exported. */ },
    async dispose() { await close(); },
  };
}
