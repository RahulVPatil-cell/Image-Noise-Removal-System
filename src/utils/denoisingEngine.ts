export type NoiseType =
  | 'gaussian'
  | 'salt_pepper'
  | 'speckle'
  | 'poisson';

export type FilterMethod =
  | 'none'
  | 'box_mean'
  | 'median'
  | 'bilateral'
  | 'adaptive_wiener'
  | 'nlm'
  | 'wavelet_soft';

export interface DenoisingMetrics {
  mse: number;
  rmse: number;
  mae: number;
  psnr: number;
  ssim: number;
  epi: number;
  runtimeMs: number;
  noiseReductionPct: number;
}

export interface NoiseParams {
  type: NoiseType;
  intensity: number; // Gaussian sigma (5-60), S&P % (1-15), Speckle var (0.01-0.12), Poisson scale (10-100)
  seed?: number;
}

export interface FilterParams {
  method: FilterMethod;
  kernelSize: 3 | 5 | 7;
  sigmaSpace: number;
  sigmaRange: number;
  strength: number; // For NLM h parameter / Wiener factor / Wavelet threshold
}

// Fast deterministic RNG so noise patterns remain comparable across filter changes
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function addSyntheticNoise(
  clean: ImageData,
  params: NoiseParams
): ImageData {
  const { width, height, data } = clean;
  const out = new Uint8ClampedArray(data.length);
  const rand = makeRng(params.seed ?? 4019);

  const gauss = () => {
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  const totalPixels = width * height;
  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];

    if (params.type === 'gaussian') {
      const sigma = params.intensity;
      out[p] = clampByte(r + gauss() * sigma);
      out[p + 1] = clampByte(g + gauss() * sigma);
      out[p + 2] = clampByte(b + gauss() * sigma);
    } else if (params.type === 'salt_pepper') {
      const prob = params.intensity / 100;
      const roll = rand();
      if (roll < prob * 0.5) {
        out[p] = 0;
        out[p + 1] = 0;
        out[p + 2] = 0;
      } else if (roll < prob) {
        out[p] = 255;
        out[p + 1] = 255;
        out[p + 2] = 255;
      } else {
        out[p] = r;
        out[p + 1] = g;
        out[p + 2] = b;
      }
    } else if (params.type === 'speckle') {
      // Multiplicative noise: Y = X + X * N(0, var)
      const std = Math.sqrt(params.intensity);
      const n = gauss() * std;
      out[p] = clampByte(r + r * n);
      out[p + 1] = clampByte(g + g * n);
      out[p + 2] = clampByte(b + b * n);
    } else {
      // Poisson shot-noise approximation scaled by photon intensity
      const scale = Math.max(8, 120 - params.intensity * 1.4);
      const nr = gauss() * Math.sqrt(Math.max(1, r) * (255 / scale));
      const ng = gauss() * Math.sqrt(Math.max(1, g) * (255 / scale));
      const nb = gauss() * Math.sqrt(Math.max(1, b) * (255 / scale));
      out[p] = clampByte(r + nr * 0.35);
      out[p + 1] = clampByte(g + ng * 0.35);
      out[p + 2] = clampByte(b + nb * 0.35);
    }
    out[p + 3] = a;
  }

  return new ImageData(out, width, height);
}

// Baseline: Spatial Box/Mean Linear Filter
function applyBoxMean(src: ImageData, kSize: number): Uint8ClampedArray {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data.length);
  const half = Math.floor(kSize / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, count = 0;
      for (let dy = -half; dy <= half; dy++) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -half; dx <= half; dx++) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const p = (ny * width + nx) * 4;
          sr += data[p];
          sg += data[p + 1];
          sb += data[p + 2];
          count++;
        }
      }
      const p = (y * width + x) * 4;
      out[p] = sr / count;
      out[p + 1] = sg / count;
      out[p + 2] = sb / count;
      out[p + 3] = data[p + 3];
    }
  }
  return out;
}

// Traditional: Median Rank-Order Filter (ideal for Salt & Pepper)
function applyMedian(src: ImageData, kSize: number): Uint8ClampedArray {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data.length);
  const half = Math.floor(kSize / 2);
  const len = kSize * kSize;
  const rs = new Uint8Array(len);
  const gs = new Uint8Array(len);
  const bs = new Uint8Array(len);
  const mid = Math.floor(len / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let k = 0;
      for (let dy = -half; dy <= half; dy++) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -half; dx <= half; dx++) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const p = (ny * width + nx) * 4;
          rs[k] = data[p];
          gs[k] = data[p + 1];
          bs[k] = data[p + 2];
          k++;
        }
      }
      rs.sort();
      gs.sort();
      bs.sort();
      const p = (y * width + x) * 4;
      out[p] = rs[mid];
      out[p + 1] = gs[mid];
      out[p + 2] = bs[mid];
      out[p + 3] = data[p + 3];
    }
  }
  return out;
}

// Traditional: Edge-Preserving Bilateral Filter
function applyBilateral(
  src: ImageData,
  kSize: number,
  sigmaSpace: number,
  sigmaRange: number
): Uint8ClampedArray {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data.length);
  const half = Math.floor(kSize / 2);
  const s2 = 2 * Math.max(0.5, sigmaSpace) ** 2;
  const r2 = 2 * Math.max(4, sigmaRange) ** 2;

  // Precompute spatial Gaussian lookup
  const spatial = new Float32Array(kSize * kSize);
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      spatial[(dy + half) * kSize + (dx + half)] = Math.exp(-(dx * dx + dy * dy) / s2);
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cp = (y * width + x) * 4;
      const cr = data[cp], cg = data[cp + 1], cb = data[cp + 2];
      let sr = 0, sg = 0, sb = 0, wSum = 0;

      for (let dy = -half; dy <= half; dy++) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        const rowOff = (dy + half) * kSize;
        for (let dx = -half; dx <= half; dx++) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const np = (ny * width + nx) * 4;
          const nr = data[np], ng = data[np + 1], nb = data[np + 2];
          const diff =
            (nr - cr) * (nr - cr) +
            (ng - cg) * (ng - cg) +
            (nb - cb) * (nb - cb);
          const w = spatial[rowOff + (dx + half)] * Math.exp(-diff / (3 * r2));
          sr += nr * w;
          sg += ng * w;
          sb += nb * w;
          wSum += w;
        }
      }
      out[cp] = clampByte(sr / wSum);
      out[cp + 1] = clampByte(sg / wSum);
      out[cp + 2] = clampByte(sb / wSum);
      out[cp + 3] = data[cp + 3];
    }
  }
  return out;
}

// Advanced 1: Adaptive Local Wiener Filter (Lee/Kuan local-variance shrinkage)
function applyAdaptiveWiener(
  src: ImageData,
  kSize: number,
  noiseVarHint: number
): Uint8ClampedArray {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data.length);
  const half = Math.floor(kSize / 2);
  const area = kSize * kSize;
  const nv = Math.max(12, noiseVarHint);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let mr = 0, mg = 0, mb = 0;
      let mr2 = 0, mg2 = 0, mb2 = 0;
      for (let dy = -half; dy <= half; dy++) {
        const ny = Math.min(height - 1, Math.max(0, y + dy));
        for (let dx = -half; dx <= half; dx++) {
          const nx = Math.min(width - 1, Math.max(0, x + dx));
          const np = (ny * width + nx) * 4;
          const r = data[np], g = data[np + 1], b = data[np + 2];
          mr += r; mg += g; mb += b;
          mr2 += r * r; mg2 += g * g; mb2 += b * b;
        }
      }
      mr /= area; mg /= area; mb /= area;
      const vr = Math.max(0, mr2 / area - mr * mr);
      const vg = Math.max(0, mg2 / area - mg * mg);
      const vb = Math.max(0, mb2 / area - mb * mb);

      const cp = (y * width + x) * 4;
      const kr = vr > nv ? (vr - nv) / vr : 0;
      const kg = vg > nv ? (vg - nv) / vg : 0;
      const kb = vb > nv ? (vb - nv) / vb : 0;

      out[cp] = clampByte(mr + kr * (data[cp] - mr));
      out[cp + 1] = clampByte(mg + kg * (data[cp + 1] - mg));
      out[cp + 2] = clampByte(mb + kb * (data[cp + 2] - mb));
      out[cp + 3] = data[cp + 3];
    }
  }
  return out;
}

// Advanced 2: Fast Patch-Based Non-Local Means (NLM)
function applyNonLocalMeans(
  src: ImageData,
  strength: number
): Uint8ClampedArray {
  const { width, height, data } = src;
  const out = new Uint8ClampedArray(data.length);
  const searchR = 3; // 7x7 search window for crisp interactive latency
  const patchR = 1;  // 3x3 patch descriptor
  const h2 = Math.max(30, strength * strength * 2.1);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0, sg = 0, sb = 0, wSum = 0;
      const cp = (y * width + x) * 4;

      for (let sy = -searchR; sy <= searchR; sy++) {
        const ny = Math.min(height - 1, Math.max(0, y + sy));
        for (let sx = -searchR; sx <= searchR; sx++) {
          const nx = Math.min(width - 1, Math.max(0, x + sx));
          // Compute 3x3 patch distance in RGB luminance-weighted space
          let dist = 0;
          for (let py = -patchR; py <= patchR; py++) {
            const cy1 = Math.min(height - 1, Math.max(0, y + py));
            const cy2 = Math.min(height - 1, Math.max(0, ny + py));
            for (let px = -patchR; px <= patchR; px++) {
              const cx1 = Math.min(width - 1, Math.max(0, x + px));
              const cx2 = Math.min(width - 1, Math.max(0, nx + px));
              const p1 = (cy1 * width + cx1) * 4;
              const p2 = (cy2 * width + cx2) * 4;
              const dr = data[p1] - data[p2];
              const dg = data[p1 + 1] - data[p2 + 1];
              const db = data[p1 + 2] - data[p2 + 2];
              dist += dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
            }
          }
          dist /= 9;
          const w = Math.exp(-dist / h2);
          const np = (ny * width + nx) * 4;
          sr += data[np] * w;
          sg += data[np + 1] * w;
          sb += data[np + 2] * w;
          wSum += w;
        }
      }
      out[cp] = clampByte(sr / wSum);
      out[cp + 1] = clampByte(sg / wSum);
      out[cp + 2] = clampByte(sb / wSum);
      out[cp + 3] = data[cp + 3];
    }
  }
  return out;
}

// Advanced 3: Multi-Scale Wavelet-Inspired Soft Thresholding (low/high decomposition)
function applyWaveletSoft(
  src: ImageData,
  threshold: number
): Uint8ClampedArray {
  // 2-level Haar-equivalent spatial decomposition with soft BayesShrink detail shrinkage
  const low1 = applyBoxMean(src, 3);
  const lowImg = new ImageData(new Uint8ClampedArray(low1), src.width, src.height);
  const low2 = applyBoxMean(lowImg, 5);
  const out = new Uint8ClampedArray(src.data.length);
  const t1 = Math.max(4, threshold * 0.85);
  const t2 = Math.max(3, threshold * 0.45);

  const softShrink = (v: number, t: number) => {
    if (v > t) return v - t;
    if (v < -t) return v + t;
    return 0;
  };

  for (let i = 0; i < src.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const orig = src.data[i + c];
      const l1 = low1[i + c];
      const l2 = low2[i + c];
      const detail1 = orig - l1;
      const detail2 = l1 - l2;
      out[i + c] = clampByte(l2 + softShrink(detail2, t2) + softShrink(detail1, t1));
    }
    out[i + 3] = src.data[i + 3];
  }
  return out;
}

export function applyDenoisingFilter(
  noisy: ImageData,
  params: FilterParams
): { image: ImageData; runtimeMs: number } {
  const t0 = performance.now();
  let buf: Uint8ClampedArray;

  switch (params.method) {
    case 'none':
      buf = new Uint8ClampedArray(noisy.data);
      break;
    case 'box_mean':
      buf = applyBoxMean(noisy, params.kernelSize);
      break;
    case 'median':
      buf = applyMedian(noisy, params.kernelSize);
      break;
    case 'bilateral':
      buf = applyBilateral(
        noisy,
        params.kernelSize,
        params.sigmaSpace,
        params.sigmaRange
      );
      break;
    case 'adaptive_wiener':
      buf = applyAdaptiveWiener(noisy, params.kernelSize, params.strength * params.strength * 0.9);
      break;
    case 'nlm':
      buf = applyNonLocalMeans(noisy, params.strength);
      break;
    case 'wavelet_soft':
      buf = applyWaveletSoft(noisy, params.strength);
      break;
    default:
      buf = new Uint8ClampedArray(noisy.data);
  }

  return {
    image: new ImageData(new Uint8ClampedArray(buf), noisy.width, noisy.height),
    runtimeMs: +(performance.now() - t0).toFixed(1),
  };
}

export function computeMetrics(
  clean: ImageData,
  candidate: ImageData,
  noisy?: ImageData,
  runtimeMs = 0
): DenoisingMetrics {
  const n = clean.width * clean.height;
  const cd = clean.data;
  const td = candidate.data;

  let sqErr = 0;
  let absErr = 0;
  let noisySqErr = 0;

  let muX = 0, muY = 0;
  const grayX = new Float32Array(n);
  const grayY = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const dr = cd[p] - td[p];
    const dg = cd[p + 1] - td[p + 1];
    const db = cd[p + 2] - td[p + 2];
    sqErr += dr * dr + dg * dg + db * db;
    absErr += Math.abs(dr) + Math.abs(dg) + Math.abs(db);

    if (noisy) {
      const nr = cd[p] - noisy.data[p];
      const ng = cd[p + 1] - noisy.data[p + 1];
      const nb = cd[p + 2] - noisy.data[p + 2];
      noisySqErr += nr * nr + ng * ng + nb * nb;
    }

    const gx = 0.299 * cd[p] + 0.587 * cd[p + 1] + 0.114 * cd[p + 2];
    const gy = 0.299 * td[p] + 0.587 * td[p + 1] + 0.114 * td[p + 2];
    grayX[i] = gx;
    grayY[i] = gy;
    muX += gx;
    muY += gy;
  }

  const mse = sqErr / (n * 3);
  const rmse = Math.sqrt(mse);
  const mae = absErr / (n * 3);
  const psnr = mse < 1e-6 ? 99.9 : 10 * Math.log10((255 * 255) / mse);

  // Global + structural SSIM proxy
  muX /= n;
  muY /= n;
  let varX = 0, varY = 0, covXY = 0;
  for (let i = 0; i < n; i++) {
    const dx = grayX[i] - muX;
    const dy = grayY[i] - muY;
    varX += dx * dx;
    varY += dy * dy;
    covXY += dx * dy;
  }
  varX /= n;
  varY /= n;
  covXY /= n;
  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;
  const ssim =
    ((2 * muX * muY + C1) * (2 * covXY + C2)) /
    ((muX * muX + muY * muY + C1) * (varX + varY + C2));

  // Edge Preservation Index (EPI) via horizontal/vertical gradient ratio
  const w = clean.width;
  let gradClean = 0, gradCand = 0;
  for (let y = 1; y < clean.height - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      const gcx = Math.abs(grayX[i + 1] - grayX[i - 1]) + Math.abs(grayX[i + w] - grayX[i - w]);
      const gtx = Math.abs(grayY[i + 1] - grayY[i - 1]) + Math.abs(grayY[i + w] - grayY[i - w]);
      gradClean += gcx;
      gradCand += gtx;
    }
  }
  const epi = gradClean > 0 ? Math.min(1, Math.max(0, 1 - Math.abs(gradClean - gradCand) / (gradClean * 1.4))) : 1;

  const noisyMse = noisy ? noisySqErr / (n * 3) : mse;
  const noiseReductionPct =
    noisyMse > 0 ? Math.max(-50, Math.min(99, ((noisyMse - mse) / noisyMse) * 100)) : 0;

  return {
    mse: +mse.toFixed(2),
    rmse: +rmse.toFixed(2),
    mae: +mae.toFixed(2),
    psnr: +psnr.toFixed(2),
    ssim: +Math.min(1, Math.max(0, ssim)).toFixed(3),
    epi: +epi.toFixed(3),
    runtimeMs,
    noiseReductionPct: +noiseReductionPct.toFixed(1),
  };
}

export function buildResidualDiffMap(
  clean: ImageData,
  denoised: ImageData
): ImageData {
  const out = new Uint8ClampedArray(clean.data.length);
  for (let i = 0; i < clean.data.length; i += 4) {
    const err =
      (Math.abs(clean.data[i] - denoised.data[i]) +
        Math.abs(clean.data[i + 1] - denoised.data[i + 1]) +
        Math.abs(clean.data[i + 2] - denoised.data[i + 2])) /
      3;
    const boosted = Math.min(255, err * 4.5);
    // Clean perceptual scientific heatmap (white -> cobalt -> amber -> crimson)
    if (boosted < 85) {
      const t = boosted / 85;
      out[i] = Math.round(248 - t * 219);
      out[i + 1] = Math.round(250 - t * 172);
      out[i + 2] = Math.round(252 - t * 36);
    } else if (boosted < 170) {
      const t = (boosted - 85) / 85;
      out[i] = Math.round(29 + t * 188);
      out[i + 1] = Math.round(78 + t * 41);
      out[i + 2] = Math.round(216 - t * 210);
    } else {
      const t = (boosted - 170) / 85;
      out[i] = Math.round(217 + t * 3);
      out[i + 1] = Math.round(119 - t * 81);
      out[i + 2] = Math.round(6 + t * 32);
    }
    out[i + 3] = 255;
  }
  return new ImageData(out, clean.width, clean.height);
}
