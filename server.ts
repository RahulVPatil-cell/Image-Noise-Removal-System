import fs from 'fs';
import path from 'path';
import express, { type Request, type Response } from 'express';
import JSZip from 'jszip';
import {
  PROJECT_META,
  DATASET_POINTS,
  BENCHMARK_TABLE,
  FEATURE_CONTRIBUTIONS,
  CONVERGENCE_HISTORY,
  RUN_COMMANDS,
} from './src/data/projectData.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.resolve(process.cwd());
const ZIP_PATH = path.join(ROOT, 'dataset', 'Image_Noise_Removal_System.zip');

interface DeliverableSpec {
  key: string;
  label: string;
  relPath: string;
  category: 'Dataset' | 'Notebook' | 'Report' | 'Presentation' | 'Web Studio' | 'Code & Docs';
  mime: string;
  note: string;
}

const DELIVERABLE_SPECS: DeliverableSpec[] = [
  {
    key: 'dataset-zip',
    label: 'Dataset Archive (ZIP-Only)',
    relPath: 'dataset/Image_Noise_Removal_System.zip',
    category: 'Dataset',
    mime: 'application/zip',
    note: 'Strictly in-memory archive with natural scenes, metadata.csv & 80/20 splits',
  },
  {
    key: 'notebook',
    label: 'Jupyter Notebook (nbformat v4.5)',
    relPath: 'Image_Noise_Removal_System_DSC_4019.ipynb',
    category: 'Notebook',
    mime: 'application/x-ipynb+json',
    note: '3-tier models, inline plots, PCA clustering, Top-N inspector & Viva Q&A',
  },
  {
    key: 'report-pdf',
    label: 'Academic Report (PDF · 35 Pages)',
    relPath: 'report/Image_Noise_Removal_System_Report.pdf',
    category: 'Report',
    mime: 'application/pdf',
    note: 'Strictly 35 pages (within 31–39 target), embedded vector charts & formulas',
  },
  {
    key: 'report-docx',
    label: 'Academic Report (Editable DOCX)',
    relPath: 'report/Image_Noise_Removal_System_Report.docx',
    category: 'Report',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    note: 'Presidency University cover, evaluation rubric, 8 chapters & tables',
  },
  {
    key: 'pptx',
    label: 'Widescreen Presentation (15 Slides)',
    relPath: 'presentation/Image_Noise_Removal_System_Presentation.pptx',
    category: 'Presentation',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    note: '16:9 deck with native bar/line charts, tables & presenter speaker notes',
  },
  {
    key: 'offline-html',
    label: 'Offline Web Studio (HTML)',
    relPath: 'web/index.html',
    category: 'Web Studio',
    mime: 'text/html',
    note: 'Standalone file:// dashboard with zero backend requirements',
  },
  {
    key: 'model-data-js',
    label: 'Offline Model Bundle (JS)',
    relPath: 'web/model_data.js',
    category: 'Web Studio',
    mime: 'application/javascript',
    note: 'Exported PCA coordinates, benchmarks & weights as global window.MODEL_DATA',
  },
  {
    key: 'export-py',
    label: 'export_web_model.py',
    relPath: 'export_web_model.py',
    category: 'Code & Docs',
    mime: 'text/x-python',
    note: 'Reads dataset ZIP strictly in memory & exports web/model_data.js',
  },
  {
    key: 'fetch-kaggle',
    label: 'scripts/fetch_kaggle_dataset.py',
    relPath: 'scripts/fetch_kaggle_dataset.py',
    category: 'Code & Docs',
    mime: 'text/x-python',
    note: 'Downloads tarunpathak/natural-images-with-synthetic-noise into ZIP',
  },
  {
    key: 'code-docs',
    label: 'IN_DEPTH_CODE_EXPLANATION.md',
    relPath: 'IN_DEPTH_CODE_EXPLANATION.md',
    category: 'Code & Docs',
    mime: 'text/markdown',
    note: 'Architecture walkthrough covering Python, TypeScript & offline bundles',
  },
  {
    key: 'speaker-notes',
    label: 'PRESENTATION_SPEAKER_NOTES.md',
    relPath: 'PRESENTATION_SPEAKER_NOTES.md',
    category: 'Code & Docs',
    mime: 'text/markdown',
    note: 'Slide-by-slide viva defense talking points for all 15 slides',
  },
  {
    key: 'requirements',
    label: 'requirements.txt',
    relPath: 'requirements.txt',
    category: 'Code & Docs',
    mime: 'text/plain',
    note: 'Pinned Python scientific, imaging, notebook & report dependencies',
  },
];

async function readZipInMemory(): Promise<JSZip | null> {
  if (!fs.existsSync(ZIP_PATH)) return null;
  const buf = fs.readFileSync(ZIP_PATH);
  return JSZip.loadAsync(buf);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, project: PROJECT_META.title, course: PROJECT_META.courseCode });
  });

  app.get('/api/model-data', (_req: Request, res: Response) => {
    res.json({
      meta: PROJECT_META,
      points: DATASET_POINTS,
      benchmarks: BENCHMARK_TABLE,
      features: FEATURE_CONTRIBUTIONS,
      convergence: CONVERGENCE_HISTORY,
    });
  });

  app.get('/api/run-commands', (_req: Request, res: Response) => {
    res.json({ sections: RUN_COMMANDS });
  });

  // Strictly in-memory ZIP summary (zero disk extraction)
  app.get('/api/dataset/summary', async (_req: Request, res: Response) => {
    try {
      const zip = await readZipInMemory();
      if (!zip) {
        res.status(404).json({ error: 'dataset/Image_Noise_Removal_System.zip not found. Run npm run generate.' });
        return;
      }
      const stat = fs.statSync(ZIP_PATH);
      const entries = Object.values(zip.files).filter((f) => !f.dir);
      const cleanImages = entries.filter((f) => f.name.startsWith('clean/'));
      const csvFile = zip.file('metadata.csv');
      const csvRows = csvFile ? (await csvFile.async('string')).trim().split('\n').length - 1 : 0;

      res.json({
        zipPath: PROJECT_META.zipPath,
        sizeBytes: stat.size,
        sizeKb: +(stat.size / 1024).toFixed(1),
        entryCount: entries.length,
        cleanImageCount: cleanImages.length,
        metadataRowCount: csvRows,
        extractedToDisk: false,
        kaggleUrl: PROJECT_META.kaggleUrl,
      });
    } catch (err) {
      res.status(500).json({ error: 'Failed reading dataset ZIP in memory', detail: String(err) });
    }
  });

  // Strictly in-memory ZIP member explorer
  app.get('/api/dataset/entries', async (req: Request, res: Response) => {
    try {
      const zip = await readZipInMemory();
      if (!zip) {
        res.status(404).json({ error: 'ZIP archive missing' });
        return;
      }
      const q = String(req.query.q || '').toLowerCase();
      const entries = Object.values(zip.files)
        .filter((f) => !f.dir && (!q || f.name.toLowerCase().includes(q)))
        .map((f) => ({
          name: f.name,
          date: f.date.toISOString(),
          comment: f.comment || '',
        }));
      res.json({ count: entries.length, entries });
    } catch (err) {
      res.status(500).json({ error: 'Failed listing ZIP entries', detail: String(err) });
    }
  });

  // List verified deliverables on disk
  app.get('/api/deliverables', (_req: Request, res: Response) => {
    const items = DELIVERABLE_SPECS.map((spec) => {
      const full = path.join(ROOT, spec.relPath);
      const exists = fs.existsSync(full);
      const sizeBytes = exists ? fs.statSync(full).size : 0;
      return {
        ...spec,
        exists,
        sizeBytes,
        sizeLabel:
          sizeBytes >= 1024 * 1024
            ? `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`
            : `${(sizeBytes / 1024).toFixed(1)} KB`,
        downloadUrl: `/api/deliverables/download/${spec.key}`,
      };
    });
    res.json({ meta: PROJECT_META, items });
  });

  // Safe allow-listed single deliverable download
  app.get('/api/deliverables/download/:key', (req: Request, res: Response) => {
    const spec = DELIVERABLE_SPECS.find((s) => s.key === req.params.key);
    if (!spec) {
      res.status(404).json({ error: 'Unknown deliverable key' });
      return;
    }
    const full = path.join(ROOT, spec.relPath);
    if (!fs.existsSync(full)) {
      res.status(404).json({ error: 'File not generated yet' });
      return;
    }
    res.setHeader('Content-Type', spec.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(spec.relPath)}"`);
    fs.createReadStream(full).pipe(res);
  });

  // Stream a complete master ZIP bundle of all deliverables strictly in memory
  app.get('/api/deliverables/all-bundle', async (_req: Request, res: Response) => {
    try {
      const bundle = new JSZip();
      for (const spec of DELIVERABLE_SPECS) {
        const full = path.join(ROOT, spec.relPath);
        if (fs.existsSync(full)) {
          bundle.file(spec.relPath, fs.readFileSync(full));
        }
      }
      const readmePath = path.join(ROOT, 'README.md');
      if (fs.existsSync(readmePath)) bundle.file('README.md', fs.readFileSync(readmePath));

      const buf = await bundle.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 5 } });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="DSC4019_Image_Noise_Removal_System_Complete.zip"');
      res.send(buf);
    } catch (err) {
      res.status(500).json({ error: 'Failed creating master bundle', detail: String(err) });
    }
  });

  // Serve Vite dev middleware in development or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Image Noise Removal System server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
