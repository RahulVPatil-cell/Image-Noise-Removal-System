# In-Depth Code Explanation — Image Noise Removal System

**Course:** DSC4019 Digital Image Processing
**Student:** Rahul V Patil (20262DSC0001) · Presidency University

## 1. Architecture Overview
- `dataset/Image_Noise_Removal_System.zip`: Strictly ZIP-resident data store containing natural photographs, `metadata.csv` (180 stratified records), 80/20 splits, and calibration JSONs.
- `Image_Noise_Removal_System_DSC_4019.ipynb`: End-to-end Python notebook reading strictly in memory via `zipfile.ZipFile`, training Baseline OLS, Traditional Median/Bilateral + K-Means/Decision Tree, and Advanced NLM/Wiener/Ensemble pipelines.
- `src/utils/denoisingEngine.ts`: Real client-side HTML5 Canvas image denoising engine supporting 4 synthetic noise injectors, 6 spatial/frequency filters, residual difference heatmap rendering, and live PSNR/SSIM/MSE/RMSE/EPI metrics.
- `server.ts`: Express backend serving API endpoints directly from the ZIP archive in memory (`/api/dataset/summary`, `/api/dataset/entries`, `/api/deliverables/download/:key`, `/api/deliverables/all-bundle`).
- `web/`: Standalone offline HTML/CSS/JS bundle operating over `file://` via global `window.MODEL_DATA` in `web/model_data.js`.
