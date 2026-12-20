# Presentation Speaker Notes — 15-Slide Deck

**Student:** Rahul V Patil (20262DSC0001) · Presidency University

- Slide 1 (Cover): Greet the panel and state project title, course DSC4019, and key scope.
- Slide 2 (Agenda): Preview the 6 sections—problem, ZIP dataset, 3 denoising tiers, benchmarks, interactive studio, and conclusion.
- Slide 3 (Problem): Explain why thermal grain, Salt & Pepper spikes, and speckle hurt edge sharpness.
- Slide 4 (Dataset): Highlight zero-extraction ZIP handling and stratified 80/20 splitting (144 train / 36 test).
- Slide 5 (Noise Models): Walk through the four exact mathematical equations.
- Slide 6 (Tier 1 Baseline): Contrast uniform Box Mean variance reduction against edge blur.
- Slide 7 (Tier 2 Traditional): Explain Median breakdown point and Bilateral spatial+range Gaussian product.
- Slide 8 (Tier 3 Advanced): Detail patch-based Non-Local Means self-similarity and Ensemble regression.
- Slide 9 (Benchmarks): Emphasize +14.8 dB gain on Salt & Pepper and +9.9 dB on Gaussian σ=25.
- Slide 10 (Convergence): Note smooth RMSE descent from 4.52 dB to 0.82 dB over 24 epochs.
- Slide 11 (Feature Weights): Highlight FFT High-Frequency Ratio (24.8%) and Laplacian Variance (21.4%).
- Slide 12 (Web Studio): Demo Tab 1 (3D PCA), Tab 2 (Live Solver), Tab 3 (Kernel Heatmap), Tab 4 (Analytics).
- Slide 13 (Commands): Point examiners to one-line Kaggle, Jupyter, VS Code, and GitHub commands.
- Slide 14 (Checklist): Confirm ZIP, .ipynb, .docx, 35-page .pdf, 15-slide .pptx, and offline web/ deliverables.
- Slide 15 (Conclusion): Summarize core takeaways and future deep-learning roadmap (DnCNN / SwinIR).
