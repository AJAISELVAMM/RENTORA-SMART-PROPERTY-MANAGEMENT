"""Dataset generation and validation for the maintenance classifier."""

from __future__ import annotations

import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "property_type",
    "property_age",
    "maintenance_category",
    "previous_maintenance_count",
    "previous_complaint_count",
    "days_since_last_maintenance",
    "issue_frequency",
    "priority",
    "equipment_age",
    "previous_repair_cost",
]
CATEGORICAL_COLUMNS = ["property_type", "maintenance_category", "priority"]
NUMERIC_COLUMNS = [column for column in FEATURE_COLUMNS if column not in CATEGORICAL_COLUMNS]
TARGET_COLUMN = "risk_level"
CATEGORY_TARGET_COLUMN = "target_category"
VALID_RISK_LEVELS = {"LOW", "MODERATE", "HIGH"}
VALID_CATEGORIES = {
    "PLUMBING", "ELECTRICAL", "HVAC", "STRUCTURAL", "APPLIANCE", "GENERAL"
}


def create_synthetic_dataset(rows: int = 2400, random_state: int = 42) -> pd.DataFrame:
    """Create reproducible demonstration data; labels are simulated, not historical."""
    if rows < 120:
        raise ValueError("Synthetic dataset must contain at least 120 rows")
    rng = np.random.default_rng(random_state)
    categories = np.array(["PLUMBING", "ELECTRICAL", "HVAC", "STRUCTURAL", "APPLIANCE", "GENERAL"])
    maintenance_category = rng.choice(categories, rows)
    priority = rng.choice(["LOW", "MEDIUM", "HIGH"], rows, p=[0.48, 0.39, 0.13])
    age = rng.integers(0, 81, rows)
    history = rng.poisson(2.2, rows)
    complaints = rng.poisson(1.4, rows)
    days_since = rng.integers(0, 1501, rows)
    frequency = np.round(rng.gamma(1.4, 0.7, rows), 2)
    equipment_age = np.maximum(0, age - rng.integers(0, 18, rows))
    repair_cost = np.round(rng.lognormal(7.5, 1.0, rows), 2)
    property_type = rng.choice(
        ["Apartment", "House", "Villa", "Commercial"], rows,
        p=[0.48, 0.3, 0.14, 0.08],
    )
    risk_signal = (
        age / 45
        + history / 8
        + complaints / 6
        + days_since / 1800
        + frequency / 3
        + (priority == "HIGH") * 0.75
        + (priority == "MEDIUM") * 0.2
        + equipment_age / 60
        + np.log1p(repair_cost) / 14
        + rng.normal(0, 0.32, rows)
    )
    risk = np.where(risk_signal >= 3.5, "HIGH", np.where(risk_signal >= 2.0, "MODERATE", "LOW"))
    next_category = maintenance_category.copy()
    urgent = (priority == "HIGH") | (risk == "HIGH")
    next_category[urgent & (age % 3 == 0)] = "STRUCTURAL"
    next_category[urgent & (age % 3 == 1)] = "ELECTRICAL"
    next_category[urgent & (age % 3 == 2)] = "PLUMBING"
    return pd.DataFrame({
        "property_type": property_type,
        "property_age": age,
        "maintenance_category": maintenance_category,
        "previous_maintenance_count": history,
        "previous_complaint_count": complaints,
        "days_since_last_maintenance": days_since,
        "issue_frequency": frequency,
        "priority": priority,
        "equipment_age": equipment_age,
        "previous_repair_cost": repair_cost,
        "risk_level": risk,
        "target_category": next_category,
    })


def validate_training_data(data: pd.DataFrame) -> pd.DataFrame:
    """Validate training columns and values, returning a normalized copy."""
    required = set(FEATURE_COLUMNS + [TARGET_COLUMN])
    missing = sorted(required - set(data.columns))
    if missing:
        raise ValueError(f"Dataset is missing required columns: {', '.join(missing)}")
    if len(data) < 30:
        raise ValueError("Dataset must contain at least 30 rows")
    frame = data.copy()
    for column in CATEGORICAL_COLUMNS:
        if frame[column].isna().any():
            raise ValueError(f"Dataset contains missing values in {column}")
        frame[column] = frame[column].astype(str).str.strip()
        if (frame[column] == "").any():
            raise ValueError(f"Dataset contains blank values in {column}")
    for column in NUMERIC_COLUMNS:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
        if frame[column].isna().any() or not np.isfinite(frame[column]).all():
            raise ValueError(f"Dataset contains missing or invalid values in {column}")
        if (frame[column] < 0).any():
            raise ValueError(f"Dataset values in {column} cannot be negative")
    frame[TARGET_COLUMN] = frame[TARGET_COLUMN].astype(str).str.strip().str.upper()
    invalid_risks = set(frame[TARGET_COLUMN]) - VALID_RISK_LEVELS
    if invalid_risks:
        raise ValueError(f"Invalid risk labels: {', '.join(sorted(invalid_risks))}")
    if frame[TARGET_COLUMN].nunique() < 2:
        raise ValueError("Training data must include at least two risk levels")
    if CATEGORY_TARGET_COLUMN not in frame.columns:
        frame[CATEGORY_TARGET_COLUMN] = frame["maintenance_category"].str.upper()
    else:
        frame[CATEGORY_TARGET_COLUMN] = frame[CATEGORY_TARGET_COLUMN].astype(str).str.strip().str.upper()
        if (frame[CATEGORY_TARGET_COLUMN] == "").any():
            raise ValueError("Dataset contains blank target categories")
    return frame
