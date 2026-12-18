"""Train the maintenance model from a labeled CSV or reproducible synthetic data."""

import argparse
from pathlib import Path
import sys

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai.maintenance.dataset import create_synthetic_dataset
from app.ai.maintenance.train import train_models


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, help="Labeled training CSV (omit to use synthetic data)")
    parser.add_argument("--output-dir", type=Path, default=Path("ml_models/maintenance"))
    parser.add_argument("--dataset-version", default=None)
    parser.add_argument("--synthetic-rows", type=int, default=2400)
    parser.add_argument("--random-state", type=int, default=42)
    parser.add_argument(
        "--write-synthetic-csv",
        action="store_true",
        help="Save the generated demo dataset under ml_models/datasets/",
    )
    args = parser.parse_args()
    if args.csv:
        dataset = pd.read_csv(args.csv)
        report = train_models(
            dataset,
            args.output_dir,
            dataset_version=args.dataset_version or f"csv-{args.csv.stem}",
            synthetic=False,
            random_state=args.random_state,
        )
    else:
        dataset = create_synthetic_dataset(args.synthetic_rows, args.random_state)
        if args.write_synthetic_csv:
            dataset_path = Path("ml_models/datasets/synthetic_maintenance.csv")
            dataset_path.parent.mkdir(parents=True, exist_ok=True)
            dataset.to_csv(dataset_path, index=False)
            print(f"Synthetic demonstration data written to {dataset_path}")
        report = train_models(
            dataset,
            args.output_dir,
            dataset_version=args.dataset_version or "synthetic-v1",
            synthetic=True,
            random_state=args.random_state,
        )
    print(pd.Series(report["metrics"]["risk_level"]).to_string())
    print(f"Model: {report['model_version']}")
    print(f"Synthetic data: {report['synthetic_data']}")
    print(f"Report: {args.output_dir / 'evaluation_report.json'}")


if __name__ == "__main__":
    main()
