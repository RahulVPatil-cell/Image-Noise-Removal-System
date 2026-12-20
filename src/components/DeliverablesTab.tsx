import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  Terminal,
} from 'lucide-react';
import {
  PROJECT_META,
  RUN_COMMANDS,
  VIVA_QA,
} from '../data/projectData';

interface DeliverableItem {
  key: string;
  label: string;
  relPath: string;
  category: string;
  note: string;
  exists: boolean;
  sizeLabel: string;
  downloadUrl: string;
}

interface ZipSummary {
  zipPath: string;
  sizeKb: number;
  entryCount: number;
  cleanImageCount: number;
  metadataRowCount: number;
  extractedToDisk: boolean;
  kaggleUrl: string;
}

interface ZipEntry {
  name: string;
  date: string;
}

export function DeliverablesTab() {
  const [items, setItems] = useState<DeliverableItem[]>([]);
  const [zipSummary, setZipSummary] = useState<ZipSummary | null>(null);
  const [zipEntries, setZipEntries] = useState<ZipEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openViva, setOpenViva] = useState<number | null>(0);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/deliverables').then((r) => r.json()),
      fetch('/api/dataset/summary').then((r) => r.json()),
      fetch('/api/dataset/entries').then((r) => r.json()),
    ])
      .then(([delRes, sumRes, entRes]) => {
        if (!alive) return;
        setItems(delRes.items ?? []);
        if (!sumRes.error) setZipSummary(sumRes);
        setZipEntries(entRes.entries ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const copyCommand = async (key: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  const categories = ['All', 'Dataset', 'Notebook', 'Report', 'Presentation', 'Web Studio', 'Code & Docs'];
  const filteredItems =
    categoryFilter === 'All' ? items : items.filter((i) => i.category === categoryFilter);

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="text-xs text-slate-500">
            {PROJECT_META.courseCode} · {PROJECT_META.studentName} · {PROJECT_META.registrationNo} · {PROJECT_META.university}
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Deliverables, Dataset & Deployment
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Download every generated academic deliverable—including the ZIP-only dataset archive, Jupyter Notebook, editable DOCX report, 35-page PDF report, 15-slide PPTX deck, and offline web bundle—plus copy-ready commands for Jupyter, VS Code, Kaggle, and GitHub.
          </p>
        </div>

        <a
          href="/api/deliverables/all-bundle"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download Complete Project ZIP
        </a>
      </div>

      {/* Downloadable Deliverables Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Generated Project Files
          </h2>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-32 rounded-xl bg-slate-100 border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => (
              <div
                key={item.key}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{item.category}</span>
                    <span className="font-mono tabular-nums">{item.sizeLabel}</span>
                  </div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {item.label}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.note}</p>
                  <p className="text-[11px] font-mono text-slate-400 truncate">{item.relPath}</p>
                </div>

                <a
                  href={item.downloadUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-medium text-slate-800 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download File
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* In-Memory ZIP Archive Inspector */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start gap-3">
            <FileArchive className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                In-Memory ZIP Dataset Inspector
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Read live via Express JSZip — zero files extracted to disk
              </p>
            </div>
          </div>

          {zipSummary ? (
            <dl className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums border-t border-slate-100 pt-4">
              <div>
                <dt className="font-sans text-slate-500">Archive Size</dt>
                <dd className="text-base font-semibold text-slate-900">
                  {(zipSummary.sizeKb / 1024).toFixed(2)} MB
                </dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500">ZIP Entries</dt>
                <dd className="text-base font-semibold text-slate-900">{zipSummary.entryCount}</dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500">Clean Photos</dt>
                <dd className="text-base font-semibold text-teal-700">{zipSummary.cleanImageCount}</dd>
              </div>
              <div>
                <dt className="font-sans text-slate-500">Metadata Rows</dt>
                <dd className="text-base font-semibold text-blue-700">{zipSummary.metadataRowCount}</dd>
              </div>
            </dl>
          ) : (
            <div className="text-xs text-slate-500">Loading archive metadata...</div>
          )}

          <div className="pt-2 border-t border-slate-100 text-xs space-y-2">
            <div className="text-slate-600">
              Source Reference Dataset (swap in full Kaggle archive using <span className="font-mono text-slate-900">scripts/fetch_kaggle_dataset.py</span>):
            </div>
            <a
              href={PROJECT_META.kaggleUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-blue-700 font-medium hover:underline break-all"
            >
              {PROJECT_META.kaggleSlug}
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
            Archive Contents ({zipEntries.length} members inside dataset/Image_Noise_Removal_System.zip)
          </h3>
          <div className="max-h-[240px] overflow-y-auto clean-scroll border border-slate-100 rounded-lg divide-y divide-slate-100">
            {zipEntries.map((entry) => (
              <div
                key={entry.name}
                className="flex items-center justify-between px-3 py-2 text-xs font-mono"
              >
                <span className="text-slate-800 truncate">{entry.name}</span>
                <span className="text-slate-400 text-[11px] shrink-0 ml-4">
                  {entry.date.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Run & Deploy Commands (Jupyter, VS Code, Kaggle, GitHub) */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-slate-900" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Run & Deploy Commands (Kaggle · Jupyter · VS Code · GitHub)
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {RUN_COMMANDS.map((section) => (
            <div
              key={section.id}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  {section.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{section.subtitle}</p>
              </div>
              <div className="space-y-2.5">
                {section.commands.map((c, idx) => {
                  const key = `${section.id}-${idx}`;
                  const copied = copiedKey === key;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="text-[11px] text-slate-600">{c.label}</div>
                      <div className="flex items-start justify-between gap-2 bg-slate-900 text-slate-100 rounded-lg px-3 py-2 font-mono text-[11px]">
                        <code className="overflow-x-auto clean-scroll whitespace-pre-wrap break-all">
                          {c.cmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCommand(key, c.cmd)}
                          aria-label={`Copy command: ${c.label}`}
                          className="shrink-0 p-1 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Viva Q&A Accordion */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Viva Voce Defense Bank ({VIVA_QA.length} Q&A)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Key theoretical, mathematical, and architectural questions for DSC4019 examination
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {VIVA_QA.map((item, idx) => {
            const isOpen = openViva === idx;
            return (
              <div key={idx} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenViva(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-medium text-blue-700">
                      Q{idx + 1} · {item.topic}
                    </div>
                    <div className="text-sm font-medium text-slate-900">{item.q}</div>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-4xl">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
