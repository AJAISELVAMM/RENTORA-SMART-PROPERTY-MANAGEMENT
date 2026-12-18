"""One-time loading and inference for trained maintenance models."""

from __future__ import annotations

from pathlib import Path

import joblib
import pandas as pd

from app.ai.maintenance.dataset import FEATURE_COLUMNS

_loaded_artifact: dict | None = None
_loaded_path: Path | None = None


def load_model(model_directory: str | Path) -> dict:
    global _loaded_artifact, _loaded_path
    path = Path(model_directory).expanduser().resolve()
    artifact_file = path / "model.joblib"
    artifact = joblib.load(artifact_file)
    _loaded_artifact = artifact
    _loaded_path = path
    return artifact["metadata"]


def unload_model() -> None:
    global _loaded_artifact, _loaded_path
    _loaded_artifact = None
    _loaded_path = None


def model_metadata() -> dict | None:
    return _loaded_artifact["metadata"] if _loaded_artifact else None


def predict_maintenance(features: dict) -> dict:
    if _loaded_artifact is None:
        raise RuntimeError("Maintenance model is not loaded")
    frame = pd.DataFrame([{column: features[column] for column in FEATURE_COLUMNS}])
    risk_model = _loaded_artifact["risk_model"]
    risk_level = str(risk_model.predict(frame)[0])
    probabilities = risk_model.predict_proba(frame)[0]
    probability_by_class = dict(zip(risk_model.classes_, probabilities))
    score = round(float(sum(
        probability_by_class.get(level, 0.0) * weight
        for level, weight in {"LOW": 0, "MODERATE": 50, "HIGH": 100}.items()
    )), 1)
    category = str(_loaded_artifact["category_model"].predict(frame)[0])
    recommendations = {
        "LOW": "Continue routine preventive checks and record new maintenance issues.",
        "MODERATE": "Arrange a targeted inspection and address recurring issues.",
        "HIGH": "Prioritize a qualified inspection; this prediction is not a diagnosis.",
    }
    return {
        "risk_score": score,
        "risk_level": risk_level,
        "predicted_category": category,
        "recommended_action": recommendations[risk_level],
        "class_probabilities": {
            str(label): round(float(value), 4)
            for label, value in zip(risk_model.classes_, probabilities)
        },
        "model": dict(_loaded_artifact["metadata"]),
        "disclaimer": "Model output is an estimate based on available data, not a property diagnosis.",
    }
