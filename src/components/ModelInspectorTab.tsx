import { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { ArrowUpDown } from 'lucide-react';
import {
  DATASET_POINTS,
  FEATURE_CONTRIBUTIONS,
} from '../data/projectData';

type KernelType = 'box' | 'gaussian' | 'bilateral' | 'laplacian';

function computeKernelMatrix(
  type: KernelType,
  size: 3 | 5 | 7,
  sigmaSpace: number,
  edgeStep: number
): number[][] {
  const half = Math.floor(size / 2);
  const matrix: number[][] = [];
  let sum = 0;

  for (let y = -half; y <= half; y++) {
    const row: number[] = [];
    for (let x = -half; x <= half; x++) {
      let w = 0;
      if (type === 'box') {
        w = 1;
      } else if (type === 'gaussian') {
        w = Math.exp(-(x * x + y * y) / (2 * sigmaSpace * sigmaSpace));
      } else if (type === 'bilateral') {
        // Simulate vertical intensity edge on right half (x > 0)
        const dI = x > 0 ? edgeStep : 0;
        const gs = Math.exp(-(x * x + y * y) / (2 * sigmaSpace * sigmaSpace));
        const gr = Math.exp(-(dI * dI) / (2 * 35 * 35));
        w = gs * gr;
      } else {
        // Laplacian sharpening / noise variance detector
        if (x === 0 && y === 0) w = size * size - 1;
        else w = -1;
      }
      row.push(w);
      sum += type === 'laplacian' ? 0 : w;
    }
    matrix.push(row);
  }

  if (type !== 'laplacian' && sum > 0) {
    return matrix.map((r) => r.map((v) => v / sum));
  }
  return matrix;
}

export function ModelInspectorTab() {
  const [kernelType, setKernelType] = useState<KernelType>('bilateral');
  const [kernelSize, setKernelSize] = useState<3 | 5 | 7>(5);
  const [sigmaSpace, setSigmaSpace] = useState(1.6);
  const [edgeStep, setEdgeStep] = useState(55);
  const [modelView, setModelView] = useState<'ensembleWeight' | 'treeWeight' | 'baselineWeight'>('ensembleWeight');
  const [sortBy, setSortBy] = useState<'residualError' | 'advancedPsnr' | 'noisyPsnr'>('residualError');
  const [sortAsc, setSortAsc] = useState(true);
  const [splitOnlyTest, setSplitOnlyTest] = useState(true);

  const chartRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstance = useRef<Chart | null>(null);

  const kernel = useMemo(
    () => computeKernelMatrix(kernelType, kernelSize, sigmaSpace, edgeStep),
    [kernelType, kernelSize, sigmaSpace, edgeStep]
  );

  const maxKernelVal = useMemo(() => {
    const flat = kernel.flat().map((v) => Math.abs(v));
    return Math.max(0.001, ...flat);
  }, [kernel]);

  // Render Chart.js horizontal feature contribution chart
  useEffect(() => {
    const canvas = chartRef.current;
    if (!canvas) return;
    if (chartInstance.current) chartInstance.current.destroy();

    const colorMap = {
      ensembleWeight: '#0f766e',
      treeWeight: '#d97706',
      baselineWeight: '#64748b',
    };

    chartInstance.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: FEATURE_CONTRIBUTIONS.map((f) => f.feature),
        datasets: [
          {
            label:
              modelView === 'ensembleWeight'
                ? 'Advanced Ensemble Weight (%)'
                : modelView === 'treeWeight'
                ? 'Traditional Decision Tree Weight (%)'
                : 'Baseline OLS Weight (%)',
            data: FEATURE_CONTRIBUTIONS.map((f) => +(f[modelView] * 100).toFixed(1)),
            backgroundColor: colorMap[modelView],
            borderRadius: 4,
            barThickness: 18,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.parsed.x}% attribution weight`,
            },
          },
        },
        scales: {
          x: {
            min: 0,
            max: 30,
            grid: { color: '#e2e8f0' },
            ticks: {
              callback: (v) => `${v}%`,
              color: '#475569',
              font: { family: 'IBM Plex Mono', size: 11 },
            },
          },
          y: {
            grid: { display: false },
            ticks: { color: '#0f172a', font: { family: 'IBM Plex Sans', size: 12 } },
          },
        },
      },
    });

    return () => {
      chartInstance.current?.destroy();
      chartInstance.current = null;
    };
  }, [modelView]);

  const topRows = useMemo(() => {
    const base = splitOnlyTest
      ? DATASET_POINTS.filter((d) => d.split === 'test')
      : DATASET_POINTS;
    return [...base]
      .sort((a, b) => (sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy]))
      .slice(0, 14);
  }, [splitOnlyTest, sortBy, sortAsc]);

  const toggleSort = (col: 'residualError' | 'advancedPsnr' | 'noisyPsnr') => {
    if (sortBy === col) setSortAsc((v) => !v);
    else {
      setSortBy(col);
      setSortAsc(col === 'residualError');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="border-b border-slate-200 pb-5 space-y-1.5 max-w-2xl">
        <div className="text-xs text-slate-500">
          Kernel Inspection · Feature Attribution · Prediction Diagnostics
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Model & Kernel Inspector
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Inspect how spatial and bilateral range kernels weight neighboring pixels across an intensity edge, compare feature importance weights across all three modeling tiers, and audit Top-N prediction residuals.
        </p>
      </div>

      {/* Top Row: Kernel Heatmap + Feature Contribution Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Filter Kernel Matrix */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Spatial Weight Kernel Heatmap
            </h2>
            <div className="flex gap-1 bg-slate-100 p-0.5 rounded-md text-xs">
              {([3, 5, 7] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKernelSize(k)}
                  className={`px-2 py-0.5 rounded font-mono cursor-pointer ${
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

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {(
              [
                ['box', 'Box Mean (Baseline)'],
                ['gaussian', 'Gaussian Spatial'],
                ['bilateral', 'Bilateral (Edge Step)'],
                ['laplacian', 'Laplacian (High-Pass)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKernelType(k)}
                className={`px-2.5 py-1.5 rounded-lg border font-medium cursor-pointer ${
                  kernelType === k
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Heatmap Grid */}
          <div
            className="grid gap-1 my-1"
            style={{ gridTemplateColumns: `repeat(${kernelSize}, minmax(0, 1fr))` }}
          >
            {kernel.flatMap((row, rIdx) =>
              row.map((val, cIdx) => {
                const ratio = Math.min(1, Math.abs(val) / maxKernelVal);
                const bg =
                  val < 0
                    ? `rgba(220, 38, 38, ${0.12 + ratio * 0.65})`
                    : `rgba(29, 78, 216, ${0.06 + ratio * 0.85})`;
                const textLight = ratio > 0.52;
                return (
                  <div
                    key={`${rIdx}-${cIdx}`}
                    className="aspect-square rounded flex items-center justify-center font-mono tabular-nums text-[10px] border border-slate-200/70"
                    style={{
                      backgroundColor: bg,
                      color: textLight ? '#ffffff' : '#0f172a',
                    }}
                  >
                    {kernelType === 'laplacian' ? val.toFixed(0) : val.toFixed(3)}
                  </div>
                );
              })
            )}
          </div>

          {/* Kernel Parameter Controls */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
            {(kernelType === 'gaussian' || kernelType === 'bilateral') && (
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Spatial Bandwidth (σs)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {sigmaSpace.toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={3.5}
                  step={0.1}
                  value={sigmaSpace}
                  onChange={(e) => setSigmaSpace(Number(e.target.value))}
                  className="lab-slider w-full"
                />
              </label>
            )}
            {kernelType === 'bilateral' && (
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Simulated Right-Edge Δ Intensity</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    +{edgeStep}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={140}
                  step={5}
                  value={edgeStep}
                  onChange={(e) => setEdgeStep(Number(e.target.value))}
                  className="lab-slider w-full"
                />
              </label>
            )}
            <p className="text-[11px] text-slate-500">
              {kernelType === 'bilateral'
                ? 'Right-half columns drop near zero across a strong intensity boundary, preventing edge blur.'
                : kernelType === 'laplacian'
                ? 'High-pass second-derivative operator accentuating sharp impulses and fine edges.'
                : kernelType === 'box'
                ? 'Uniform averaging assigns identical weight to edge and interior neighbors.'
                : 'Radially symmetric Gaussian decay weighted purely by spatial Euclidean distance.'}
            </p>
          </div>
        </section>

        {/* Feature Attribution Chart.js Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Engineered Feature Weight Contributions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Relative attribution driving blind noise-sigma and PSNR prediction
              </p>
            </div>
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  ['baselineWeight', 'Baseline'],
                  ['treeWeight', 'Traditional'],
                  ['ensembleWeight', 'Advanced'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModelView(key)}
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                    modelView === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[290px] w-full">
            <canvas ref={chartRef} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-slate-900">Dominant Signal Cue</div>
              <div className="text-slate-600">
                FFT High-Frequency Ratio (24.8%) separates broadband sensor noise from smooth sky and river gradients.
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-slate-900">Blind Noise Estimator</div>
              <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-800">
                sigma_hat = median(|W_HH|) / 0.6745
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Top-N Prediction / Error Inspector Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Top-N Prediction & Residual Inspector
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare actual Advanced NLM PSNR against Ensemble-predicted PSNR across the stratified split
            </p>
          </div>
          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setSplitOnlyTest(true)}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                splitOnlyTest ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Test Split (n=36)
            </button>
            <button
              type="button"
              onClick={() => setSplitOnlyTest(false)}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                !splitOnlyTest ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All Samples (n=180)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 text-left font-medium">ID</th>
                <th className="py-2.5 px-3 text-left font-medium">Scene</th>
                <th className="py-2.5 px-3 text-left font-medium">Noise Profile</th>
                <th className="py-2.5 px-3 text-left font-medium">Split</th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('noisyPsnr')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Noisy dB
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('advancedPsnr')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Actual Adv. dB
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right font-medium">Predicted dB</th>
                <th className="py-2.5 pl-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort('residualError')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Abs. Error
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-blue-700">{row.id}</td>
                  <td className="py-2.5 px-3 text-slate-900">{row.category}</td>
                  <td className="py-2.5 px-3 text-slate-600">{row.noiseType}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-500">{row.split}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-600">
                    {row.noisyPsnr.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700 font-semibold">
                    {row.advancedPsnr.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {row.predictedPsnr.toFixed(2)}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-medium text-slate-900">
                    ±{row.residualError.toFixed(2)} dB
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
