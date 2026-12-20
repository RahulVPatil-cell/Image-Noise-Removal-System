#!/usr/bin/env python3
"""Exports trained Image Noise Removal System artifacts strictly from ZIP to web/model_data.js."""
import csv
import io
import json
import zipfile
from pathlib import Path

ZIP_PATH = Path("dataset/Image_Noise_Removal_System.zip")
OUT_PATH = Path("web/model_data.js")

def main():
    if not ZIP_PATH.exists():
        raise FileNotFoundError(f"Missing ZIP dataset: {ZIP_PATH}")
    with zipfile.ZipFile(ZIP_PATH, "r") as zf:
        with zf.open("metadata.csv") as fh:
            rows = list(csv.DictReader(io.TextIOWrapper(fh, "utf-8")))
        benchmarks = json.loads(zf.read("calibration/filter_benchmarks.json").decode("utf-8"))

    payload = {
        "meta": {
            "title": "Image Noise Removal System",
            "course": "DSC4019 Digital Image Processing",
            "student": "Rahul V Patil",
            "regNo": "20262DSC0001",
            "university": "Presidency University",
            "kaggleUrl": "https://www.kaggle.com/datasets/tarunpathak/natural-images-with-synthetic-noise",
        },
        "points": [
            {
                "id": r["id"],
                "category": r["category"],
                "noiseType": r["noise_type"],
                "split": r["split"],
                "clusterId": int(r["cluster_id"]),
                "pca": [float(r["pca_1"]), float(r["pca_2"]), float(r["pca_3"])],
                "noisyPsnr": float(r["noisy_psnr_db"]),
                "baselinePsnr": float(r["baseline_psnr_db"]),
                "traditionalPsnr": float(r["traditional_psnr_db"]),
                "advancedPsnr": float(r["advanced_psnr_db"]),
                "ssim": float(r["ssim_advanced"]),
            }
            for r in rows
        ],
        "benchmarks": benchmarks["benchmarks"],
        "features": benchmarks["featureContributions"],
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text("window.MODEL_DATA = " + json.dumps(payload, indent=2) + ";\n", encoding="utf-8")
    print(f"Exported {len(payload['points'])} records to {OUT_PATH} (offline file:// ready).")

if __name__ == "__main__":
    main()
