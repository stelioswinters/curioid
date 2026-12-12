export type Rgb = readonly [number, number, number];
export type Oklab = readonly [number, number, number];

export interface OklabColor {
  readonly hex: string;
  readonly rgb: Rgb;
  readonly count: number;
  readonly lab: Oklab;
}

export interface CanvasSamplingOptions {
  readonly maxSide?: number;
  readonly maxSamples?: number;
  readonly alphaThreshold?: number;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const linear = (value: number) => {
    const channel = clamp(Number(value) / 255, 0, 1);
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };
  r = linear(r);
  g = linear(g);
  b = linear(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073968378 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function oklabToRgb(L: number, a: number, b: number): Rgb {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const gamma = (value: number) => {
    const channel = clamp(value, 0, 1);
    return Math.round(255 * (channel <= 0.0031308 ? 12.92 * channel : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055));
  };
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

interface PaletteSample {
  readonly lab: [number, number, number];
}

export function clusterPalette(rgbPixels: readonly (readonly number[])[], maxColors = 8, iterations = 8): OklabColor[] {
  const samples: PaletteSample[] = [];
  for (const pixel of Array.isArray(rgbPixels) ? rgbPixels : []) {
    if (!Array.isArray(pixel) || pixel.length < 3) continue;
    const red = Number(pixel[0]);
    const green = Number(pixel[1]);
    const blue = Number(pixel[2]);
    if (![red, green, blue].every(value => Number.isFinite(value) && value >= 0 && value <= 255)) continue;
    samples.push({ lab: rgbToOklab(red, green, blue) });
    if (samples.length >= 4096) break;
  }
  if (!samples.length) return [];

  const target = Math.max(1, Math.min(12, Math.floor(Number(maxColors) || 8)));
  const rounds = Math.max(1, Math.min(16, Math.floor(Number(iterations) || 8)));
  const mean: [number, number, number] = [0, 0, 0];
  for (const item of samples) {
    mean[0] += item.lab[0] / samples.length;
    mean[1] += item.lab[1] / samples.length;
    mean[2] += item.lab[2] / samples.length;
  }

  const centers: [number, number, number][] = [mean];
  while (centers.length < target) {
    let farthest: [number, number, number] | null = null;
    let best = -1;
    for (const item of samples) {
      let nearest = Infinity;
      for (const center of centers) {
        const distance =
          (item.lab[0] - center[0]) ** 2 +
          (item.lab[1] - center[1]) ** 2 +
          (item.lab[2] - center[2]) ** 2;
        if (distance < nearest) nearest = distance;
      }
      if (nearest > best) {
        best = nearest;
        farthest = item.lab;
      }
    }
    if (!farthest || best < 1e-7) break;
    centers.push([farthest[0], farthest[1], farthest[2]]);
  }

  let counts = new Array<number>(centers.length).fill(0);
  for (let pass = 0; pass < rounds; pass++) {
    const sums: [number, number, number][] = centers.map(() => [0, 0, 0]);
    counts = new Array<number>(centers.length).fill(0);
    for (const item of samples) {
      let chosen = 0;
      let best = Infinity;
      for (let index = 0; index < centers.length; index++) {
        const center = centers[index];
        if (!center) continue;
        const lab = item.lab;
        const distance =
          (lab[0] - center[0]) ** 2 +
          (lab[1] - center[1]) ** 2 +
          (lab[2] - center[2]) ** 2;
        if (distance < best) {
          best = distance;
          chosen = index;
        }
      }
      const count = counts[chosen];
      const sum = sums[chosen];
      if (count === undefined || !sum) throw new Error('Palette clustering reached an invalid center index.');
      counts[chosen] = count + 1;
      sum[0] += item.lab[0];
      sum[1] += item.lab[1];
      sum[2] += item.lab[2];
    }
    for (let index = 0; index < centers.length; index++) {
      const count = counts[index] ?? 0;
      const center = centers[index];
      const sum = sums[index];
      if (count > 0 && center && sum) {
        centers[index] = [sum[0] / count, sum[1] / count, sum[2] / count];
      }
    }
  }

  return centers.map((lab, index): OklabColor | null => {
    const count = counts[index] ?? 0;
    if (count < 1) return null;
    const rgb = oklabToRgb(lab[0], lab[1], lab[2]);
    const hex = '#' + rgb.map(value => value.toString(16).padStart(2, '0')).join('');
    return { hex, rgb, count, lab: [lab[0], lab[1], lab[2]] };
  }).filter((item): item is OklabColor => item !== null).sort((a, b) => b.count - a.count);
}

export function sampleCanvasPixels(source: CanvasImageSource, options: CanvasSamplingOptions = {}): Rgb[] {
  if (!source) return [];
  const sized = source as CanvasImageSource & {
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const sourceWidth = Number(sized.videoWidth || sized.naturalWidth || sized.width);
  const sourceHeight = Number(sized.videoHeight || sized.naturalHeight || sized.height);
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) return [];

  const maxSide = Math.max(16, Math.min(256, Math.floor(Number(options.maxSide) || 64)));
  const maxSamples = Math.max(64, Math.min(4096, Math.floor(Number(options.maxSamples) || 1024)));
  const alphaThreshold = Math.max(0, Math.min(255, Math.floor(Number(options.alphaThreshold ?? 40))));
  const scale = Math.min(1, maxSide / sourceWidth, maxSide / sourceHeight);
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  let canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  try {
    if (typeof OffscreenCanvas === 'function') canvas = new OffscreenCanvas(width, height);
  } catch {
    // Fall back to an HTML canvas if OffscreenCanvas construction is unavailable.
  }
  if (!canvas && typeof document !== 'undefined') {
    const element = document.createElement('canvas');
    element.width = width;
    element.height = height;
    canvas = element;
  }
  if (!canvas) return [];

  let context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
  try {
    context = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  } catch {
    context = null;
  }
  if (!context) return [];

  let data: Uint8ClampedArray;
  try {
    context.drawImage(source, 0, 0, width, height);
    data = context.getImageData(0, 0, width, height).data;
  } catch (error) {
    throw new Error(`Image pixels could not be sampled locally: ${String((error as Error)?.message || error).slice(0, 160)}`);
  }

  const stride = Math.max(1, Math.ceil(Math.sqrt((width * height) / maxSamples)));
  const pixels: Rgb[] = [];
  for (let y = 0; y < height && pixels.length < maxSamples; y += stride) {
    for (let x = 0; x < width && pixels.length < maxSamples; x += stride) {
      const offset = (y * width + x) * 4;
      const alpha = data[offset + 3];
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      if (alpha === undefined || red === undefined || green === undefined || blue === undefined || alpha < alphaThreshold) continue;
      pixels.push([red, green, blue]);
    }
  }
  return pixels;
}

export const CURIOID_COLOR_API = Object.freeze({
  version: '1.0.0',
  rgbToOklab,
  oklabToRgb,
  clusterPalette,
  sampleCanvasPixels,
});
