"""Display the last persisted maintenance-model evaluation without retraining."""

import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai.maintenance.evaluate import load_evaluation_report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, default=Path("ml_models/maintenance"))
    args = parser.parse_args()
    report = load_evaluation_report(args.model_dir)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
