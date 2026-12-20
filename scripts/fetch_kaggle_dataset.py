#!/usr/bin/env python3
"""Downloads tarunpathak/natural-images-with-synthetic-noise directly into dataset/Image_Noise_Removal_System.zip."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

SLUG = "tarunpathak/natural-images-with-synthetic-noise"
DATASET_DIR = Path("dataset")
TARGET_ZIP = DATASET_DIR / "Image_Noise_Removal_System.zip"

def main():
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    if shutil.which("kaggle") is None:
        print("ERROR: Kaggle CLI not found. Run: pip install kaggle")
        sys.exit(1)
    print(f"Downloading {SLUG} into {DATASET_DIR}/ (no extraction)...")
    subprocess.run(
        ["kaggle", "datasets", "download", "-d", SLUG, "-p", str(DATASET_DIR)],
        check=True,
    )
    downloaded = DATASET_DIR / f"{SLUG.split('/')[1]}.zip"
    if downloaded.exists():
        if TARGET_ZIP.exists():
            TARGET_ZIP.unlink()
        downloaded.rename(TARGET_ZIP)
        print(f"✓ Saved strictly as ZIP: {TARGET_ZIP} ({TARGET_ZIP.stat().st_size / (1024*1024):.2f} MB)")
    else:
        print("Check dataset/ folder for downloaded archive name.")

if __name__ == "__main__":
    main()
