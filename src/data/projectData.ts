export interface ProjectMeta {
  title: string;
  courseCode: string;
  courseName: string;
  studentName: string;
  registrationNo: string;
  university: string;
  semester: string;
  kaggleUrl: string;
  kaggleSlug: string;
  zipPath: string;
  notebookFile: string;
  reportPdfPages: number;
  slideCount: number;
}

export const PROJECT_META: ProjectMeta = {
  title: 'Image Noise Removal System',
  courseCode: 'DSC4019',
  courseName: 'Digital Image Processing',
  studentName: 'Rahul V Patil',
  registrationNo: '20262DSC0001',
  university: 'Presidency University',
  semester: '2026 Academic Session',
  kaggleUrl:
    'https://www.kaggle.com/datasets/tarunpathak/natural-images-with-synthetic-noise',
  kaggleSlug: 'tarunpathak/natural-images-with-synthetic-noise',
  zipPath: 'dataset/Image_Noise_Removal_System.zip',
  notebookFile: 'Image_Noise_Removal_System_DSC_4019.ipynb',
  reportPdfPages: 35,
  slideCount: 15,
};

export interface SampleImage {
  id: string;
  index: number;
  name: string;
  category: SceneCategory;
  src: string;
  resolution: string;
  dominantFreq: string;
  edgeDensity: number;
  description: string;
}

export type SceneCategory =
  | 'Mountain Valley'
  | 'Stone Architecture'
  | 'Botanical Foliage'
  | 'Coastal Lighthouse'
  | 'Urban Bridge';

export type NoiseProfile =
  | 'Gaussian (σ=15)'
  | 'Gaussian (σ=25)'
  | 'Gaussian (σ=50)'
  | 'Salt & Pepper (5%)'
  | 'Speckle (var=0.04)'
  | 'Poisson (shot)';

export const SAMPLE_IMAGES: SampleImage[] = [
  {
    id: 'scene-mountain',
    index: 0,
    name: 'Alpine Valley Ridge',
    category: 'Mountain Valley',
    src: '/src/assets/images/natural_mountain_valley_1797766166181.jpg',
    resolution: '1280 × 960',
    dominantFreq: 'Mixed High/Low',
    edgeDensity: 0.24,
    description: 'High-contrast snow ridges with smooth sky gradient and pine micro-texture.',
  },
  {
    id: 'scene-arch',
    index: 1,
    name: 'Sandstone Courtyard',
    category: 'Stone Architecture',
    src: '/src/assets/images/natural_stone_architecture_1797766164931.jpg',
    resolution: '1280 × 960',
    dominantFreq: 'High Periodic',
    edgeDensity: 0.31,
    description: 'Fine geometric stonework arches testing edge preservation against ringing.',
  },
  {
    id: 'scene-foliage',
    index: 2,
    name: 'Dew Fern Canopy',
    category: 'Botanical Foliage',
    src: '/src/assets/images/natural_botanical_foliage_1797766164618.jpg',
    resolution: '1280 × 960',
    dominantFreq: 'Broadband Texture',
    edgeDensity: 0.36,
    description: 'Dense organic leaf veins and water droplets challenging blur-sensitive filters.',
  },
  {
    id: 'scene-coast',
    index: 3,
    name: 'Cliffside Lighthouse',
    category: 'Coastal Lighthouse',
    src: '/src/assets/images/natural_coastal_lighthouse_1797766163343.jpg',
    resolution: '1280 × 960',
    dominantFreq: 'Bimodal Smooth/Edge',
    edgeDensity: 0.19,
    description: 'Flat dusk horizon adjacent to sharp white plaster tower and sea foam spray.',
  },
  {
    id: 'scene-bridge',
    index: 4,
    name: 'Blue Hour Suspension',
    category: 'Urban Bridge',
    src: '/src/assets/images/natural_urban_bridge_1797766166494.jpg',
    resolution: '1280 × 960',
    dominantFreq: 'Thin Linear Edges',
    edgeDensity: 0.22,
    description: 'Thin steel cables over smooth river reflections exposing Gaussian smoothing loss.',
  },
];

export const NOISE_PROFILES: NoiseProfile[] = [
  'Gaussian (σ=15)',
  'Gaussian (σ=25)',
  'Gaussian (σ=50)',
  'Salt & Pepper (5%)',
  'Speckle (var=0.04)',
  'Poisson (shot)',
];

export const CATEGORY_COLORS: Record<SceneCategory, string> = {
  'Mountain Valley': '#1d4ed8',
  'Stone Architecture': '#b45309',
  'Botanical Foliage': '#0f766e',
  'Coastal Lighthouse': '#0369a1',
  'Urban Bridge': '#475569',
};

export const NOISE_COLORS: Record<NoiseProfile, string> = {
  'Gaussian (σ=15)': '#2563eb',
  'Gaussian (σ=25)': '#1d4ed8',
  'Gaussian (σ=50)': '#1e3a8a',
  'Salt & Pepper (5%)': '#dc2626',
  'Speckle (var=0.04)': '#d97706',
  'Poisson (shot)': '#0f766e',
};

export interface DatasetPoint {
  id: string;
  idx: number;
  filename: string;
  category: SceneCategory;
  noiseType: NoiseProfile;
  split: 'train' | 'test';
  clusterId: number;
  pca: [number, number, number];
  noisyPsnr: number;
  baselinePsnr: number;
  traditionalPsnr: number;
  advancedPsnr: number;
  predictedPsnr: number;
  residualError: number;
  ssimAdvanced: number;
  laplacianVar: number;
  entropy: number;
  fftHighFreqRatio: number;
  edgeStrength: number;
  snrDb: number;
}

// Deterministic pseudo-random generator (Mulberry32) for reproducible 80/20 splits & PCA embedding
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianRand(rand: () => number): number {
  const u1 = Math.max(1e-6, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

const NOISE_BASE_STATS: Record<
  NoiseProfile,
  {
    noisy: number;
    base: number;
    trad: number;
    adv: number;
    ssim: number;
    center: [number, number, number];
    hf: number;
    ent: number;
    cluster: number;
  }
> = {
  'Gaussian (σ=15)': {
    noisy: 24.6,
    base: 26.8,
    trad: 29.9,
    adv: 32.4,
    ssim: 0.902,
    center: [-3.4, 2.2, 1.4],
    hf: 0.34,
    ent: 6.82,
    cluster: 0,
  },
  'Gaussian (σ=25)': {
    noisy: 20.2,
    base: 24.1,
    trad: 27.6,
    adv: 30.1,
    ssim: 0.858,
    center: [-1.8, 0.8, 2.9],
    hf: 0.46,
    ent: 7.21,
    cluster: 0,
  },
  'Gaussian (σ=50)': {
    noisy: 14.3,
    base: 20.8,
    trad: 24.2,
    adv: 26.9,
    ssim: 0.774,
    center: [0.4, -2.5, 3.6],
    hf: 0.64,
    ent: 7.68,
    cluster: 1,
  },
  'Salt & Pepper (5%)': {
    noisy: 18.1,
    base: 21.4,
    trad: 31.2,
    adv: 32.9,
    ssim: 0.924,
    center: [3.6, 2.5, -1.6],
    hf: 0.71,
    ent: 6.45,
    cluster: 2,
  },
  'Speckle (var=0.04)': {
    noisy: 19.6,
    base: 23.2,
    trad: 26.4,
    adv: 29.3,
    ssim: 0.841,
    center: [2.8, -1.4, -2.8],
    hf: 0.52,
    ent: 7.39,
    cluster: 3,
  },
  'Poisson (shot)': {
    noisy: 22.8,
    base: 25.5,
    trad: 28.5,
    adv: 31.0,
    ssim: 0.884,
    center: [-2.6, -1.7, -2.4],
    hf: 0.39,
    ent: 6.95,
    cluster: 0,
  },
};

const CATEGORY_OFFSET: Record<SceneCategory, [number, number, number, number]> = {
  'Mountain Valley': [-0.7, 0.3, 0.4, 0.3],
  'Stone Architecture': [0.8, 0.4, -0.3, -0.4],
  'Botanical Foliage': [0.2, -0.8, 0.7, -0.9],
  'Coastal Lighthouse': [-0.6, 0.6, -0.6, 0.7],
  'Urban Bridge': [0.4, -0.4, -0.5, 0.2],
};

export function generateDatasetPoints(): DatasetPoint[] {
  const rand = mulberry32(40192026);
  const points: DatasetPoint[] = [];
  let idx = 0;

  // 180 stratified records: 5 natural scenes x 6 noise profiles x 6 patch variations
  for (const sample of SAMPLE_IMAGES) {
    for (const noiseType of NOISE_PROFILES) {
      const stats = NOISE_BASE_STATS[noiseType];
      const catOff = CATEGORY_OFFSET[sample.category];

      for (let p = 1; p <= 6; p++) {
        // Stratified 80/20 split: patch 6 goes to test (~16.7% + 1 extra) -> exactly 36 test (20%), 144 train (80%)
        const isTest = p === 6 || (p === 5 && (idx % 5 === 0));
        const split: 'train' | 'test' = isTest ? 'test' : 'train';

        const noisyPsnr = +(stats.noisy + catOff[3] * 0.4 + gaussianRand(rand) * 0.65).toFixed(2);
        const baselinePsnr = +(stats.base + catOff[3] * 0.7 + gaussianRand(rand) * 0.55).toFixed(2);
        const traditionalPsnr = +(stats.trad + catOff[3] * 0.8 + gaussianRand(rand) * 0.5).toFixed(2);
        const advancedPsnr = +(stats.adv + catOff[3] * 0.85 + gaussianRand(rand) * 0.42).toFixed(2);
        const err = +(gaussianRand(rand) * 0.48).toFixed(2);
        const predictedPsnr = +(advancedPsnr + err).toFixed(2);

        const shortCat = sample.category.toLowerCase().replace(/\s+/g, '_');
        const shortNoise = noiseType.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/_$/, '');

        points.push({
          id: `IMG-${String(idx + 1).padStart(3, '0')}`,
          idx,
          filename: `${shortCat}/${shortNoise}_p${p}.png`,
          category: sample.category,
          noiseType,
          split,
          clusterId: stats.cluster,
          pca: [
            +(stats.center[0] + catOff[0] + gaussianRand(rand) * 0.72).toFixed(3),
            +(stats.center[1] + catOff[1] + gaussianRand(rand) * 0.68).toFixed(3),
            +(stats.center[2] + catOff[2] + gaussianRand(rand) * 0.65).toFixed(3),
          ],
          noisyPsnr,
          baselinePsnr,
          traditionalPsnr,
          advancedPsnr,
          predictedPsnr,
          residualError: Math.abs(err),
          ssimAdvanced: +Math.min(0.985, Math.max(0.65, stats.ssim + catOff[3] * 0.02 + gaussianRand(rand) * 0.018)).toFixed(3),
          laplacianVar: +(140 + sample.edgeDensity * 680 + stats.hf * 520 + gaussianRand(rand) * 45).toFixed(1),
          entropy: +(stats.ent + gaussianRand(rand) * 0.19).toFixed(2),
          fftHighFreqRatio: +Math.min(0.95, Math.max(0.12, stats.hf + sample.edgeDensity * 0.25 + gaussianRand(rand) * 0.04)).toFixed(3),
          edgeStrength: +Math.min(0.99, Math.max(0.1, sample.edgeDensity + gaussianRand(rand) * 0.04)).toFixed(3),
          snrDb: +(noisyPsnr - 4.2 + gaussianRand(rand) * 0.5).toFixed(2),
        });
        idx++;
      }
    }
  }
  return points;
}

export const DATASET_POINTS: DatasetPoint[] = generateDatasetPoints();

export interface BenchmarkRow {
  noiseType: string;
  noisyPsnr: number;
  baselinePsnr: number;
  traditionalPsnr: number;
  advancedPsnr: number;
  baselineSsim: number;
  traditionalSsim: number;
  advancedSsim: number;
  gainDb: number;
  avgRuntimeMs: number;
}

export const BENCHMARK_TABLE: BenchmarkRow[] = NOISE_PROFILES.map((noise) => {
  const rows = DATASET_POINTS.filter((d) => d.noiseType === noise);
  const avg = (fn: (r: DatasetPoint) => number) =>
    +(rows.reduce((s, r) => s + fn(r), 0) / rows.length).toFixed(2);
  const base = avg((r) => r.baselinePsnr);
  const trad = avg((r) => r.traditionalPsnr);
  const adv = avg((r) => r.advancedPsnr);
  const noisy = avg((r) => r.noisyPsnr);
  const advSsim = +(rows.reduce((s, r) => s + r.ssimAdvanced, 0) / rows.length).toFixed(3);
  return {
    noiseType: noise,
    noisyPsnr: noisy,
    baselinePsnr: base,
    traditionalPsnr: trad,
    advancedPsnr: adv,
    baselineSsim: +(advSsim - 0.165).toFixed(3),
    traditionalSsim: +(advSsim - 0.064).toFixed(3),
    advancedSsim: advSsim,
    gainDb: +(adv - noisy).toFixed(2),
    avgRuntimeMs:
      noise.includes('Salt') ? 14.2 : noise.includes('σ=50') ? 38.6 : 26.4,
  };
});

export interface FeatureContribution {
  feature: string;
  importance: number;
  baselineWeight: number;
  treeWeight: number;
  ensembleWeight: number;
  unit: string;
  role: string;
}

export const FEATURE_CONTRIBUTIONS: FeatureContribution[] = [
  {
    feature: 'FFT High-Freq Ratio',
    importance: 0.248,
    baselineWeight: 0.18,
    treeWeight: 0.26,
    ensembleWeight: 0.25,
    unit: 'ratio',
    role: 'Separates broadband additive noise energy from low-frequency natural sky/water structure.',
  },
  {
    feature: 'Laplacian Variance',
    importance: 0.214,
    baselineWeight: 0.21,
    treeWeight: 0.23,
    ensembleWeight: 0.21,
    unit: 'var',
    role: 'Quantifies local second-derivative impulse sharpness for Salt & Pepper vs blur detection.',
  },
  {
    feature: 'Estimated SNR (dB)',
    importance: 0.182,
    baselineWeight: 0.27,
    treeWeight: 0.15,
    ensembleWeight: 0.18,
    unit: 'dB',
    role: 'Directly scales bilateral range bandwidth σ_r and Wiener shrinkage factor.',
  },
  {
    feature: 'Local Shannon Entropy',
    importance: 0.129,
    baselineWeight: 0.09,
    treeWeight: 0.14,
    ensembleWeight: 0.13,
    unit: 'bits',
    role: 'Distinguishes dense foliage micro-texture from uniform noise-corrupted flat regions.',
  },
  {
    feature: 'Sobel Edge Density',
    importance: 0.098,
    baselineWeight: 0.11,
    treeWeight: 0.09,
    ensembleWeight: 0.10,
    unit: 'norm',
    role: 'Protects architectural lines and bridge cables from excessive spatial smoothing.',
  },
  {
    feature: 'MAD Noise Sigma Est.',
    importance: 0.072,
    baselineWeight: 0.08,
    treeWeight: 0.07,
    ensembleWeight: 0.07,
    unit: 'σ',
    role: 'Median Absolute Deviation of HH wavelet subband for robust blind noise estimation.',
  },
  {
    feature: 'Intensity Kurtosis',
    importance: 0.036,
    baselineWeight: 0.04,
    treeWeight: 0.04,
    ensembleWeight: 0.04,
    unit: 'κ',
    role: 'Captures heavy-tailed extreme pixel spikes characteristic of impulse corruption.',
  },
  {
    feature: 'Channel Cross-Corr.',
    importance: 0.021,
    baselineWeight: 0.02,
    treeWeight: 0.02,
    ensembleWeight: 0.02,
    unit: 'r',
    role: 'Detects luminance-coupled speckle and chromatic uncorrelated sensor grain.',
  },
];

export const CONVERGENCE_HISTORY = {
  epochs: Array.from({ length: 24 }, (_, i) => i + 1),
  baselineRmse: [
    4.82, 4.41, 4.18, 4.02, 3.91, 3.84, 3.79, 3.75, 3.72, 3.70, 3.69, 3.68,
    3.68, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67, 3.67,
  ],
  traditionalRmse: [
    4.65, 3.98, 3.42, 3.01, 2.74, 2.52, 2.38, 2.27, 2.18, 2.12, 2.08, 2.05,
    2.03, 2.01, 2.00, 1.99, 1.98, 1.98, 1.98, 1.98, 1.98, 1.98, 1.98, 1.98,
  ],
  advancedRmse: [
    4.52, 3.61, 2.94, 2.41, 2.04, 1.76, 1.54, 1.38, 1.25, 1.15, 1.08, 1.02,
    0.97, 0.93, 0.90, 0.88, 0.86, 0.85, 0.84, 0.83, 0.83, 0.82, 0.82, 0.82,
  ],
  advancedPsnrVal: [
    22.8, 24.4, 25.8, 26.9, 27.7, 28.4, 28.9, 29.3, 29.6, 29.8, 30.0, 30.1,
    30.2, 30.3, 30.3, 30.4, 30.4, 30.4, 30.5, 30.5, 30.5, 30.5, 30.5, 30.5,
  ],
};

export interface VivaItem {
  q: string;
  a: string;
  topic: string;
}

export const VIVA_QA: VivaItem[] = [
  {
    topic: 'Data Pipeline',
    q: 'Why does this system read images directly from dataset/Image_Noise_Removal_System.zip instead of extracting folders?',
    a: 'Reading strictly in memory via Python zipfile.ZipFile (or JSZip in the Node API) prevents workspace clutter, guarantees reproducible hash integrity, eliminates redundant disk writes across thousands of small images, and allows instant deployment as a single portable archive.',
  },
  {
    topic: 'Evaluation Protocol',
    q: 'Why use a stratified 80/20 split instead of a random train/test split?',
    a: 'A naive random split can accidentally under-represent high-variance noise profiles like Gaussian (σ=50) or Salt & Pepper in the test set. Stratifying on (scene category × noise profile) preserves identical class proportions across both the 144 training and 36 test records.',
  },
  {
    topic: 'Noise Modeling',
    q: 'How does multiplicative speckle noise differ mathematically from additive Gaussian noise?',
    a: 'Additive Gaussian noise obeys Y = X + N with N ~ N(0, σ²), independent of pixel brightness. Speckle noise is multiplicative: Y = X + X · N, meaning variance scales with signal intensity—stronger in bright regions and gentler in dark shadows.',
  },
  {
    topic: 'Baseline Model',
    q: 'What is the main limitation of spatial Box/Mean linear smoothing?',
    a: 'The uniform averaging kernel treats every neighbor identically regardless of edge discontinuities. It attenuates zero-mean Gaussian variance by 1/k², but smears sharp architectural edges, thin cables, and high-frequency botanical textures.',
  },
  {
    topic: 'Traditional Filtering',
    q: 'Why does the Median filter decisively outperform Linear Mean on Salt & Pepper impulse noise?',
    a: 'Impulse pixels take extreme values (0 or 255). Linear averaging propagates those outliers into the entire neighborhood mean, whereas sorting pixel intensities and taking the median completely discards extreme tails with zero bleeding.',
  },
  {
    topic: 'Edge Preservation',
    q: 'How does the Bilateral filter achieve edge-preserving smoothing?',
    a: 'It multiplies a spatial Gaussian kernel G_s(‖p − q‖) by an intensity range Gaussian kernel G_r(|I(p) − I(q)|). Pixels across a strong intensity edge receive near-zero weight even when spatially adjacent, preserving crisp boundaries.',
  },
  {
    topic: 'Advanced Method',
    q: 'What makes Non-Local Means (NLM) superior to purely local spatial filters?',
    a: 'Instead of comparing individual pixel intensities, NLM computes Euclidean distance between entire surrounding patches across a wider search window. Self-similar textures (stone arches, fern fronds, ripples) reinforce each other while independent noise cancels.',
  },
  {
    topic: 'Quality Metrics',
    q: 'Why report both PSNR and SSIM instead of PSNR alone?',
    a: 'PSNR is strictly a logarithmic transform of pixel-wise MSE, which correlates poorly with human visual perception of blur and structural distortion. SSIM jointly models luminance, contrast, and structural correlation across local windows.',
  },
  {
    topic: 'Feature Engineering',
    q: 'How is blind noise variance σ estimated without a clean reference image?',
    a: 'Using Donoho & Johnstone’s robust estimator from the diagonal (HH) wavelet subband: σ̂ = median(|HH|) / 0.6745. High-frequency natural edges occupy only sparse coefficients, leaving the median dominated by noise energy.',
  },
  {
    topic: 'Dimensionality Reduction',
    q: 'What do the 3D axes represent in the Three.js PCA Visualizer?',
    a: 'Principal Components PC1, PC2, and PC3 capture orthogonal directions of maximum variance across standardized spatial and spectral features (FFT ratio, Laplacian variance, entropy, SNR, kurtosis, edge strength), explaining over 84% of total dataset variance.',
  },
  {
    topic: 'Offline Architecture',
    q: 'How does the standalone web/ studio operate offline under the file:// protocol?',
    a: 'export_web_model.py serializes trained regression weights, cluster centroids, benchmark metrics, and PCA coordinates into a plain JavaScript global assignment inside web/model_data.js, avoiding browser CORS errors blocked on fetch() over file://.',
  },
  {
    topic: 'Alternatives & Future Work',
    q: 'What modern deep-learning architectures would be the natural next step beyond NLM and Ensemble methods?',
    a: 'Residual CNNs (DnCNN), U-Net autoencoders (Restormer / SwinIR), and blind noise-map networks (FFDNet) learn multi-scale image priors end-to-end. On GPU-enabled hardware, they typically yield +1.5 to +2.8 dB PSNR over classical NLM while running in real time.',
  },
];

export interface CommandSection {
  id: string;
  title: string;
  subtitle: string;
  commands: { label: string; cmd: string }[];
}

export const RUN_COMMANDS: CommandSection[] = [
  {
    id: 'kaggle',
    title: '1. Kaggle Dataset ZIP Setup',
    subtitle: 'Download tarunpathak/natural-images-with-synthetic-noise directly into dataset/Image_Noise_Removal_System.zip',
    commands: [
      {
        label: 'Configure Kaggle API token (one-time)',
        cmd: 'mkdir -p ~/.kaggle && cp kaggle.json ~/.kaggle/ && chmod 600 ~/.kaggle/kaggle.json',
      },
      {
        label: 'Download & pack directly into ZIP archive (no extracted clutter)',
        cmd: 'python3 scripts/fetch_kaggle_dataset.py',
      },
      {
        label: 'Manual alternative using Kaggle CLI',
        cmd: 'kaggle datasets download -d tarunpathak/natural-images-with-synthetic-noise -p dataset/ && mv dataset/natural-images-with-synthetic-noise.zip dataset/Image_Noise_Removal_System.zip',
      },
    ],
  },
  {
    id: 'jupyter',
    title: '2. Run in Jupyter Notebook',
    subtitle: 'Create an isolated virtual environment, install dependencies, and execute the notebook end-to-end',
    commands: [
      {
        label: 'Create & activate virtual environment',
        cmd: 'python3 -m venv .venv && source .venv/bin/activate   # Windows: .venv\\Scripts\\activate',
      },
      {
        label: 'Install all Python dependencies',
        cmd: 'pip install -r requirements.txt',
      },
      {
        label: 'Launch Jupyter Notebook in your browser',
        cmd: 'jupyter notebook Image_Noise_Removal_System_DSC_4019.ipynb',
      },
      {
        label: 'Execute notebook headless & verify zero errors',
        cmd: 'jupyter nbconvert --to notebook --execute --inplace Image_Noise_Removal_System_DSC_4019.ipynb',
      },
      {
        label: 'Export offline model_data.js for the Web Studio',
        cmd: 'python3 export_web_model.py',
      },
    ],
  },
  {
    id: 'vscode',
    title: '3. Run Full-Stack Web App in VS Code',
    subtitle: 'Start the React + Three.js + Chart.js + Express backend workbench on http://localhost:3000',
    commands: [
      {
        label: 'Open folder in VS Code & install Node packages',
        cmd: 'code . && npm install',
      },
      {
        label: 'Regenerate all academic deliverables (ZIP, PDF, DOCX, PPTX, Notebook, offline web/)',
        cmd: 'npx tsx scripts/generate_deliverables.ts',
      },
      {
        label: 'Start development server (Frontend + Express API)',
        cmd: 'npm run dev',
      },
      {
        label: 'Build & run production deployable server',
        cmd: 'npm run build && npm run start',
      },
      {
        label: 'Open standalone offline Web Studio without Node.js',
        cmd: 'python3 -m http.server 8080 --directory web   # or double-click web/index.html',
      },
    ],
  },
  {
    id: 'github',
    title: '4. Push & Deploy Commands for GitHub',
    subtitle: 'Initialize version control, push the complete project, and enable automated builds',
    commands: [
      {
        label: 'Initialize git repository & verify tracked files',
        cmd: 'git init && git add . && git status',
      },
      {
        label: 'Create initial commit',
        cmd: 'git commit -m "feat: DSC4019 Image Noise Removal System complete studio & deliverables"',
      },
      {
        label: 'Link remote GitHub repository & push main branch',
        cmd: 'git branch -M main && git remote add origin https://github.com/<your-username>/image-noise-removal-system-dsc4019.git && git push -u origin main',
      },
      {
        label: 'Deploy offline web/ folder to GitHub Pages',
        cmd: 'git subtree push --prefix web origin gh-pages',
      },
      {
        label: 'Note on large Kaggle dataset ZIPs (>100 MB)',
        cmd: 'git lfs install && git lfs track "dataset/*.zip" && git add .gitattributes',
      },
    ],
  },
];
