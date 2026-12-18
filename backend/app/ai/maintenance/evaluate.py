"""Read-only access to the persisted holdout evaluation report."""

from pathlib import Path

from app.ai.maintenance.train import evaluate_saved_model


def load_evaluation_report(model_directory: str | Path) -> dict:
    return evaluate_saved_model(model_directory)
