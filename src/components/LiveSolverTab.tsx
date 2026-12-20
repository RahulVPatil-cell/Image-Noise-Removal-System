import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { SAMPLE_IMAGES } from '../data/projectData';
import {
  addSyntheticNoise,
  applyDenoisingFilter,
  buildResidualDiffMap,
  computeMetrics,
  type DenoisingMetrics,
  type FilterMethod,
  type NoiseType,
} from '../utils/denoisingEngine';

const FILTER_OPTIONS: {
  id: FilterMethod;
  tier: string;
  label: string;
  desc: string;
}[] = [
  { id: 'box_mean', tier: 'Baseline', label: 'Box Mean Filter', desc: 'Uniform k×k linear averaging baseline.' },
  { id: 'median', tier: 'Traditional', label: 'Median Rank-Order', desc: 'Discards Salt & Pepper extreme impulses.' },
  { id: 'bilateral', tier: 'Traditional', label: 'Bilateral Filter', desc: 'Spatial × range Gaussian edge preservation.' },
  { id: 'adaptive_wiener', tier: 'Advanced', label: 'Adaptive Wiener', desc: 'Local variance shrinkage for speckle & shot.' },
  { id: 'nlm', tier: 'Advanced', label: 'Non-Local Means', desc: 'Patch similarity weighting across search window.' },
  { id: 'wavelet_soft', tier: 'Advanced', label: 'Wavelet Soft Thresh.', desc: 'Multi-scale detail shrinkage (BayesShrink style).' },
];

const NOISE_OPTIONS: {
  id: NoiseType;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
}[] = [
  { id: 'gaussian', label: 'Gaussian (AWGN)', unit: 'σ', min: 5, max: 60, step: 1, defaultVal: 25 },
  { id: 'salt_pepper', label: 'Salt & Pepper', unit: '%', min: 1, max: 15, step: 0.5, defaultVal: 5 },
  { id: 'speckle', label: 'Multiplicative Speckle', unit: 'var', min: 0.01, max: 0.12, step: 0.01, defaultVal: 0.04 },
  { id: 'poisson', label: 'Poisson Shot', unit: 'lvl', min: 10, max: 80, step: 2, defaultVal: 36 },
];

const PROC_W = 420;
const PROC_H = 315;

export function LiveSolverTab() {
  const [selectedSampleId, setSelectedSampleId] = useState(SAMPLE_IMAGES[0].id);
  const [customSrc, setCustomSrc] = useState<string | null>(null);
  const [noiseType, setNoiseType] = useState<NoiseType>('gaussian');
  const [noiseIntensity, setNoiseIntensity] = useState(25);
  const [noiseSeed, setNoiseSeed] = useState(4019);
  const [filterMethod, setFilterMethod] = useState<FilterMethod>('bilateral');
  const [kernelSize, setKernelSize] = useState<3 | 5 | 7>(5);
  const [sigmaSpace, setSigmaSpace] = useState(2.2);
  const [sigmaRange, setSigmaRange] = useState(42);
  const [strength, setStrength] = useState(24);
  const [viewMode, setViewMode] = useState<'split' | 'noisy' | 'denoised' | 'clean' | 'residual'>('split');
  const [splitPos, setSplitPos] = useState(50);

  const [cleanData, setCleanData] = useState<ImageData | null>(null);
  const [noisyData, setNoisyData] = useState<ImageData | null>(null);
  const [denoisedData, setDenoisedData] = useState<ImageData | null>(null);
  const [residualData, setResidualData] = useState<ImageData | null>(null);
  const [noisyMetrics, setNoisyMetrics] = useState<DenoisingMetrics | null>(null);
  const [denoisedMetrics, setDenoisedMetrics] = useState<DenoisingMetrics | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeNoiseSpec = useMemo(
    () => NOISE_OPTIONS.find((n) => n.id === noiseType) ?? NOISE_OPTIONS[0],
    [noiseType]
  );

  const activeSample = useMemo(
    () => SAMPLE_IMAGES.find((s) => s.id === selectedSampleId) ?? SAMPLE_IMAGES[0],
    [selectedSampleId]
  );

  const imageSrc = customSrc ?? activeSample.src;

  // Load image into normalized offscreen ImageData buffer
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = PROC_W;
      off.height = PROC_H;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      // Cover-fit image preserving aspect ratio
      const scale = Math.max(PROC_W / img.width, PROC_H / img.height);
      const sw = img.width * scale;
      const sh = img.height * scale;
      ctx.drawImage(img, (PROC_W - sw) / 2, (PROC_H - sh) / 2, sw, sh);
      setCleanData(ctx.getImageData(0, 0, PROC_W, PROC_H));
    };
    img.src = imageSrc;
  }, [imageSrc]);

  // Inject deterministic synthetic noise whenever clean image or noise params change
  useEffect(() => {
    if (!cleanData) return;
    const noisy = addSyntheticNoise(cleanData, {
      type: noiseType,
      intensity: noiseIntensity,
      seed: noiseSeed,
    });
    setNoisyData(noisy);
    setNoisyMetrics(computeMetrics(cleanData, noisy));
  }, [cleanData, noiseType, noiseIntensity, noiseSeed]);

  // Apply real client-side denoising filter asynchronously via micro-timer so UI stays crisp
  useEffect(() => {
    if (!cleanData || !noisyData) return;
    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      const { image: out, runtimeMs } = applyDenoisingFilter(noisyData, {
        method: filterMethod,
        kernelSize,
        sigmaSpace,
        sigmaRange,
        strength,
      });
      setDenoisedData(out);
      setResidualData(buildResidualDiffMap(cleanData, out));
      setDenoisedMetrics(computeMetrics(cleanData, out, noisyData, runtimeMs));
      setIsProcessing(false);
    }, 15);
    return () => window.clearTimeout(timer);
  }, [cleanData, noisyData, filterMethod, kernelSize, sigmaSpace, sigmaRange, strength]);

  // Render composite preview canvas (split curtain or full view)
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !cleanData || !noisyData || !denoisedData || !residualData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const putOff = (img: ImageData) => {
      const c = document.createElement('canvas');
      c.width = PROC_W;
      c.height = PROC_H;
      c.getContext('2d')?.putImageData(img, 0, 0);
      return c;
    };

    if (viewMode === 'clean') {
      ctx.putImageData(cleanData, 0, 0);
    } else if (viewMode === 'noisy') {
      ctx.putImageData(noisyData, 0, 0);
    } else if (viewMode === 'denoised') {
      ctx.putImageData(denoisedData, 0, 0);
    } else if (viewMode === 'residual') {
      ctx.putImageData(residualData, 0, 0);
    } else {
      const leftC = putOff(noisyData);
      const rightC = putOff(denoisedData);
      const splitX = Math.round((splitPos / 100) * PROC_W);
      ctx.clearRect(0, 0, PROC_W, PROC_H);
      ctx.drawImage(rightC, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, PROC_H);
      ctx.clip();
      ctx.drawImage(leftC, 0, 0);
      ctx.restore();

      // Crisp split divider line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, PROC_H);
      ctx.stroke();

      ctx.font = '600 10px "IBM Plex Sans", sans-serif';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(10, 10, 56, 20);
      ctx.fillRect(PROC_W - 76, 10, 66, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('NOISY', 22, 23);
      ctx.fillText('DENOISED', PROC_W - 68, 23);
    }
  }, [cleanData, noisyData, denoisedData, residualData, viewMode, splitPos]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCustomSrc(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = () => {
    if (!denoisedData) return;
    const c = document.createElement('canvas');
    c.width = PROC_W;
    c.height = PROC_H;
    c.getContext('2d')?.putImageData(denoisedData, 0, 0);
    const link = document.createElement('a');
    link.download = `denoised_${filterMethod}_${noiseType}.png`;
    link.href = c.toDataURL('image/png');
    link.click();
  };

  const handleNoiseTypeChange = (id: NoiseType) => {
    setNoiseType(id);
    const spec = NOISE_OPTIONS.find((n) => n.id === id);
    if (spec) setNoiseIntensity(spec.defaultVal);
  };

  const psnrGain =
    denoisedMetrics && noisyMetrics
      ? +(denoisedMetrics.psnr - noisyMetrics.psnr).toFixed(2)
      : 0;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs text-slate-500">
            Client-Side HTML5 Canvas Engine · Zero Server Calls
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Live Image Denoising Solver
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Inject calibrated synthetic noise into bundled natural photographs or upload your own image, run six real spatial and patch-based filters in the browser, and evaluate live PSNR, SSIM, RMSE, and edge preservation.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Photo
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export PNG
          </button>
        </div>
      </div>

      {/* Main Asymmetric Split Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Column */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {/* Natural Scene Gallery */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Sample Photograph
              </h2>
              {customSrc && (
                <button
                  type="button"
                  onClick={() => setCustomSrc(null)}
                  className="text-xs text-blue-700 hover:underline cursor-pointer"
                >
                  Use bundled samples
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {SAMPLE_IMAGES.map((s) => {
                const active = !customSrc && selectedSampleId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setCustomSrc(null);
                      setSelectedSampleId(s.id);
                    }}
                    title={s.name}
                    className={`rounded-lg overflow-hidden border-2 transition-colors cursor-pointer aspect-[4/3] bg-slate-100 ${
                      active ? 'border-blue-700' : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={s.src}
                      alt={s.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500">
              {customSrc ? 'Custom uploaded image' : `${activeSample.name} — ${activeSample.description}`}
            </p>
          </div>

          <hr className="border-slate-100" />

          {/* Synthetic Noise Injector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Synthetic Noise Model
              </h2>
              <button
                type="button"
                onClick={() => setNoiseSeed((s) => s + 17)}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reseed
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {NOISE_OPTIONS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => handleNoiseTypeChange(n.id)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium text-left border transition-colors cursor-pointer ${
                    noiseType === n.id
                      ? 'bg-blue-50 border-blue-700 text-blue-800'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600">Noise Intensity ({activeNoiseSpec.unit})</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {noiseIntensity}
                </span>
              </div>
              <input
                type="range"
                min={activeNoiseSpec.min}
                max={activeNoiseSpec.max}
                step={activeNoiseSpec.step}
                value={noiseIntensity}
                onChange={(e) => setNoiseIntensity(Number(e.target.value))}
                className="lab-slider w-full"
              />
            </label>
          </div>

          <hr className="border-slate-100" />

          {/* Denoising Algorithm Selection */}
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Denoising Algorithm
            </h2>
            <div className="space-y-1.5">
              {FILTER_OPTIONS.map((f) => {
                const active = filterMethod === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMethod(f.id)}
                    className={`w-full px-3 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-medium">
                      <span>{f.label}</span>
                      <span
                        className={`text-[11px] font-mono ${
                          active ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        {f.tier}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {f.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Context-specific Hyperparameters */}
            {(filterMethod === 'box_mean' ||
              filterMethod === 'median' ||
              filterMethod === 'bilateral' ||
              filterMethod === 'adaptive_wiener') && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Kernel Window</span>
                  <div className="flex gap-1 bg-slate-100 p-0.5 rounded-md">
                    {([3, 5, 7] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKernelSize(k)}
                        className={`px-2 py-0.5 rounded text-xs font-mono cursor-pointer ${
                          kernelSize === k
                            ? 'bg-white text-slate-900 font-semibold shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {k}×{k}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {filterMethod === 'bilateral' && (
              <div className="space-y-2.5 pt-1">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Spatial Sigma (σs)</span>
                    <span className="font-mono tabular-nums text-slate-900">{sigmaSpace.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={5}
                    step={0.1}
                    value={sigmaSpace}
                    onChange={(e) => setSigmaSpace(Number(e.target.value))}
                    className="lab-slider w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Range Sigma (σr)</span>
                    <span className="font-mono tabular-nums text-slate-900">{sigmaRange}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={2}
                    value={sigmaRange}
                    onChange={(e) => setSigmaRange(Number(e.target.value))}
                    className="lab-slider w-full"
                  />
                </label>
              </div>
            )}

            {(filterMethod === 'adaptive_wiener' ||
              filterMethod === 'nlm' ||
              filterMethod === 'wavelet_soft') && (
              <label className="block space-y-1 pt-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">
                    {filterMethod === 'nlm'
                      ? 'Patch Bandwidth (h)'
                      : filterMethod === 'wavelet_soft'
                      ? 'Soft Threshold (T)'
                      : 'Noise Var. Estimate'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-900">{strength}</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={60}
                  step={1}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                  className="lab-slider w-full"
                />
              </label>
            )}
          </div>
        </aside>

        {/* Right Stage: Interactive Canvas + Quantitative Metrics */}
        <div className="lg:col-span-8 space-y-5">
          {/* View Mode Segmented Switch */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                {(
                  [
                    ['split', 'Split Compare'],
                    ['noisy', 'Noisy'],
                    ['denoised', 'Denoised'],
                    ['clean', 'Original'],
                    ['residual', 'Error Heatmap'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setViewMode(key)}
                    className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                      viewMode === key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {isProcessing
                  ? 'Computing filter...'
                  : `${PROC_W} × ${PROC_H} px · ${denoisedMetrics?.runtimeMs ?? 0} ms`}
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <canvas
                ref={displayCanvasRef}
                width={PROC_W}
                height={PROC_H}
                className="w-full h-auto block"
              />
            </div>

            {viewMode === 'split' && (
              <label className="flex items-center gap-3 text-xs text-slate-600">
                <span className="whitespace-nowrap">Curtain Position</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  className="lab-slider flex-1"
                />
                <span className="font-mono tabular-nums text-slate-900 w-9 text-right">
                  {splitPos}%
                </span>
              </label>
            )}

            {viewMode === 'residual' && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Amplified absolute error |Clean − Denoised| × 4.5</span>
                <span className="inline-flex items-center gap-2 font-mono text-[11px]">
                  <span className="w-24 h-2.5 rounded-sm bg-gradient-to-r from-slate-50 via-blue-600 to-red-600 border border-slate-200" />
                  0 → 56+ intensity err
                </span>
              </div>
            )}
          </div>

          {/* Live Quantitative Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Denoised PSNR</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-teal-700">
                {denoisedMetrics ? `${denoisedMetrics.psnr.toFixed(2)}` : '—'}
                <span className="text-xs font-normal text-slate-400 ml-1">dB</span>
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
                {psnrGain >= 0 ? `+${psnrGain.toFixed(2)}` : psnrGain.toFixed(2)} dB vs noisy
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Structural Sim. (SSIM)</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-blue-700">
                {denoisedMetrics ? denoisedMetrics.ssim.toFixed(3) : '—'}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
                Noisy: {noisyMetrics ? noisyMetrics.ssim.toFixed(3) : '—'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Pixel Error (RMSE)</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                {denoisedMetrics ? denoisedMetrics.rmse.toFixed(2) : '—'}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
                MSE: {denoisedMetrics ? denoisedMetrics.mse.toFixed(1) : '—'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Edge Preservation</div>
              <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                {denoisedMetrics ? denoisedMetrics.epi.toFixed(3) : '—'}
              </div>
              <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
                Noise cut: {denoisedMetrics ? `${denoisedMetrics.noiseReductionPct.toFixed(1)}%` : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
