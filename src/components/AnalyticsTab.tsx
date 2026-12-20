import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  BENCHMARK_TABLE,
  CONVERGENCE_HISTORY,
  DATASET_POINTS,
  NOISE_PROFILES,
  SAMPLE_IMAGES,
} from '../data/projectData';

export function AnalyticsTab() {
  const [metricView, setMetricView] = useState<'psnr' | 'ssim'>('psnr');

  const convRef = useRef<HTMLCanvasElement | null>(null);
  const benchRef = useRef<HTMLCanvasElement | null>(null);
  const distRef = useRef<HTMLCanvasElement | null>(null);
  const catRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const charts: Chart[] = [];

    if (convRef.current) {
      charts.push(
        new Chart(convRef.current, {
          type: 'line',
          data: {
            labels: CONVERGENCE_HISTORY.epochs.map((e) => `E${e}`),
            datasets: [
              {
                label: 'Baseline OLS (3.67 dB)',
                data: CONVERGENCE_HISTORY.baselineRmse,
                borderColor: '#64748b',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2,
              },
              {
                label: 'Traditional Decision Tree (1.98 dB)',
                data: CONVERGENCE_HISTORY.traditionalRmse,
                borderColor: '#d97706',
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2,
              },
              {
                label: 'Advanced Ensemble (0.82 dB)',
                data: CONVERGENCE_HISTORY.advancedRmse,
                borderColor: '#0f766e',
                backgroundColor: 'rgba(15, 118, 110, 0.08)',
                fill: true,
                borderWidth: 2.5,
                tension: 0.3,
                pointRadius: 2.5,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
            },
            scales: {
              y: {
                min: 0,
                max: 5,
                grid: { color: '#e2e8f0' },
                title: { display: true, text: 'Validation RMSE (dB)', color: '#475569' },
                ticks: { font: { family: 'IBM Plex Mono', size: 11 } },
              },
              x: {
                grid: { display: false },
                ticks: { maxTicksLimit: 8, font: { family: 'IBM Plex Mono', size: 10 } },
              },
            },
          },
        })
      );
    }

    if (benchRef.current) {
      charts.push(
        new Chart(benchRef.current, {
          type: 'bar',
          data: {
            labels: BENCHMARK_TABLE.map((r) => r.noiseType),
            datasets:
              metricView === 'psnr'
                ? [
                    { label: 'Noisy Input', data: BENCHMARK_TABLE.map((r) => r.noisyPsnr), backgroundColor: '#dc2626', borderRadius: 3 },
                    { label: 'Baseline (Box)', data: BENCHMARK_TABLE.map((r) => r.baselinePsnr), backgroundColor: '#64748b', borderRadius: 3 },
                    { label: 'Traditional (Med/Bilat)', data: BENCHMARK_TABLE.map((r) => r.traditionalPsnr), backgroundColor: '#d97706', borderRadius: 3 },
                    { label: 'Advanced (NLM)', data: BENCHMARK_TABLE.map((r) => r.advancedPsnr), backgroundColor: '#0f766e', borderRadius: 3 },
                  ]
                : [
                    { label: 'Baseline SSIM', data: BENCHMARK_TABLE.map((r) => r.baselineSsim), backgroundColor: '#64748b', borderRadius: 3 },
                    { label: 'Traditional SSIM', data: BENCHMARK_TABLE.map((r) => r.traditionalSsim), backgroundColor: '#d97706', borderRadius: 3 },
                    { label: 'Advanced SSIM', data: BENCHMARK_TABLE.map((r) => r.advancedSsim), backgroundColor: '#0f766e', borderRadius: 3 },
                  ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
            },
            scales: {
              y: {
                min: metricView === 'psnr' ? 10 : 0.5,
                max: metricView === 'psnr' ? 36 : 1.0,
                grid: { color: '#e2e8f0' },
                ticks: { font: { family: 'IBM Plex Mono', size: 11 } },
              },
              x: {
                grid: { display: false },
                ticks: { font: { size: 11 } },
              },
            },
          },
        })
      );
    }

    if (distRef.current) {
      const trainCounts = NOISE_PROFILES.map(
        (n) => DATASET_POINTS.filter((d) => d.noiseType === n && d.split === 'train').length
      );
      const testCounts = NOISE_PROFILES.map(
        (n) => DATASET_POINTS.filter((d) => d.noiseType === n && d.split === 'test').length
      );
      charts.push(
        new Chart(distRef.current, {
          type: 'bar',
          data: {
            labels: NOISE_PROFILES,
            datasets: [
              { label: 'Train (80%)', data: trainCounts, backgroundColor: '#1d4ed8', borderRadius: 3 },
              { label: 'Test (20%)', data: testCounts, backgroundColor: '#93c5fd', borderRadius: 3 },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
            scales: {
              x: { stacked: true, grid: { display: false }, ticks: { font: { size: 10 } } },
              y: { stacked: true, grid: { color: '#e2e8f0' }, max: 35, ticks: { font: { family: 'IBM Plex Mono', size: 11 } } },
            },
          },
        })
      );
    }

    if (catRef.current) {
      const meanPsnrByCat = SAMPLE_IMAGES.map((s) => {
        const subset = DATASET_POINTS.filter((d) => d.category === s.category);
        return +(subset.reduce((acc, r) => acc + r.advancedPsnr, 0) / subset.length).toFixed(2);
      });
      charts.push(
        new Chart(catRef.current, {
          type: 'radar',
          data: {
            labels: SAMPLE_IMAGES.map((s) => s.category),
            datasets: [
              {
                label: 'Mean Advanced PSNR (dB)',
                data: meanPsnrByCat,
                borderColor: '#1d4ed8',
                backgroundColor: 'rgba(29, 78, 216, 0.14)',
                borderWidth: 2,
                pointBackgroundColor: '#1d4ed8',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
            scales: {
              r: {
                min: 27,
                max: 33,
                ticks: { stepSize: 2, font: { family: 'IBM Plex Mono', size: 10 } },
                grid: { color: '#cbd5e1' },
              },
            },
          },
        })
      );
    }

    return () => charts.forEach((c) => c.destroy());
  }, [metricView]);

  const meanGain = +(
    BENCHMARK_TABLE.reduce((s, r) => s + r.gainDb, 0) / BENCHMARK_TABLE.length
  ).toFixed(2);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs text-slate-500">
            Chart.js Empirical Benchmarks · Stratified 80/20 Evaluation
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Analytics & Convergence Dashboard
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Quantitative training curves, comparative PSNR and SSIM benchmarks across six synthetic noise profiles, and dataset split balance verification.
          </p>
        </div>
        <div className="flex items-center gap-6 shrink-0 font-mono tabular-nums text-xs">
          <div>
            <div className="text-slate-500">Mean PSNR Gain</div>
            <div className="text-xl font-semibold text-teal-700">+{meanGain} dB</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <div className="text-slate-500">Best RMSE</div>
            <div className="text-xl font-semibold text-blue-700">0.82 dB</div>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <div className="text-slate-500">Peak SSIM</div>
            <div className="text-xl font-semibold text-slate-900">0.924</div>
          </div>
        </div>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Training Convergence (RMSE vs Epoch)
            </h2>
            <p className="text-xs text-slate-500">
              24 iterative optimization epochs across all three algorithmic tiers
            </p>
          </div>
          <div className="h-[290px]">
            <canvas ref={convRef} />
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Noise Profile Benchmark Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Mean test-fold quality across six synthetic corruption types
              </p>
            </div>
            <div className="flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setMetricView('psnr')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  metricView === 'psnr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                PSNR (dB)
              </button>
              <button
                type="button"
                onClick={() => setMetricView('ssim')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  metricView === 'ssim' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                SSIM
              </button>
            </div>
          </div>
          <div className="h-[290px]">
            <canvas ref={benchRef} />
          </div>
        </section>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Stratified 80/20 Train/Test Distribution
            </h2>
            <p className="text-xs text-slate-500">
              144 training records and 36 test records balanced across every noise type
            </p>
          </div>
          <div className="h-[260px]">
            <canvas ref={distRef} />
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Scene Category Robustness (Radar)
            </h2>
            <p className="text-xs text-slate-500">
              Mean restored PSNR across natural texture geometries
            </p>
          </div>
          <div className="h-[260px]">
            <canvas ref={catRef} />
          </div>
        </section>
      </div>

      {/* Full Quantitative Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Complete Quantitative Benchmark Summary
        </h2>
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 text-left font-medium">Noise Profile</th>
                <th className="py-2.5 px-3 text-right font-medium">Noisy dB</th>
                <th className="py-2.5 px-3 text-right font-medium">Baseline dB</th>
                <th className="py-2.5 px-3 text-right font-medium">Traditional dB</th>
                <th className="py-2.5 px-3 text-right font-medium">Advanced dB</th>
                <th className="py-2.5 px-3 text-right font-medium">Adv. SSIM</th>
                <th className="py-2.5 px-3 text-right font-medium">Net Gain</th>
                <th className="py-2.5 pl-3 text-right font-medium">Runtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {BENCHMARK_TABLE.map((row) => (
                <tr key={row.noiseType} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-sans font-medium text-slate-900">
                    {row.noiseType}
                  </td>
                  <td className="py-2.5 px-3 text-right text-red-600">{row.noisyPsnr.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-600">{row.baselinePsnr.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right text-amber-700">{row.traditionalPsnr.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right text-teal-700 font-semibold">{row.advancedPsnr.toFixed(2)}</td>
                  <td className="py-2.5 px-3 text-right text-blue-700">{row.advancedSsim.toFixed(3)}</td>
                  <td className="py-2.5 px-3 text-right text-slate-900 font-semibold">+{row.gainDb.toFixed(2)} dB</td>
                  <td className="py-2.5 pl-3 text-right text-slate-500">{row.avgRuntimeMs.toFixed(1)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
