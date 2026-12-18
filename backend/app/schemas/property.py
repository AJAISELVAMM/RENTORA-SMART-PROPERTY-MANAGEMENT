from datetime import date
from decimal import Decimal
import re
from pydantic import BaseModel, Field, field_validator, model_validator

EMPTY_LAND_CATEGORY = "Empty Land / Plot"

LAND_TYPES = {"Residential", "Commercial", "Agricultural", "Industrial"}
AREA_UNITS = {"Cent", "Acre", "Sq.ft", "Sq.m"}
FACING_OPTIONS = {"North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"}
ROAD_TYPES = {"Tar Road", "Concrete Road", "Mud Road", "Other"}
WATER_OPTIONS = {"Borewell", "Open Well", "Corporation Water", "Other", "Not Available"}
APPROVAL_OPTIONS = {"Approved", "Not Approved", "Not Applicable"}
OWNERSHIP_TYPES = {"Individual", "Joint", "Company"}
LEGAL_DISPUTE_OPTIONS = {"Yes", "No", "Not Disclosed"}
DOCUMENT_AVAILABILITY_OPTIONS = {"Available", "Not Available"}

AREA_TO_SQFT = {
    "Sq.ft": Decimal("1"),
    "Sq.m": Decimal("10.7639"),
    "Cent": Decimal("435.6"),
    "Acre": Decimal("43560"),
}

PINCODE_RE = re.compile(r"^\d{6}$")

PURPOSE_ALIASES = {
    "RENT": "RENT",
    "SALE": "SALE",
    "BOTH": "BOTH",
    "SALE & RENT": "BOTH",
    "SALE_AND_RENT": "BOTH",
    "RENT & SALE": "BOTH",
    "RENT_AND_SALE": "BOTH",
}


def normalize_purpose(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(str(value).strip().upper().split())
    return PURPOSE_ALIASES.get(cleaned, cleaned)


def convert_area_to_sqft(land_area: Decimal | float | None, area_unit: str | None) -> float | None:
    if land_area is None or not area_unit:
        return None
    factor = AREA_TO_SQFT.get(area_unit)
    if factor is None:
        return None
    return float(round(Decimal(str(land_area)) * factor, 2))


def _clean_opt_str(v: str | None) -> str | None:
    if v is None:
        return None
    cleaned = str(v).strip()
    return cleaned if cleaned else None


def _validate_choice(value: str | None, allowed: set[str], label: str) -> str | None:
    cleaned = _clean_opt_str(value)
    if cleaned is None:
        return None
    if cleaned not in allowed:
        raise ValueError(f"{label} must be one of: {', '.join(sorted(allowed))}")
    return cleaned


class PropertyBaseFields(BaseModel):
    description: str | None = None
    category: str = "Residential"
    property_type: str = "Apartment"
    bedrooms: int = Field(default=0, ge=0, le=30)
    bathrooms: int = Field(default=0, ge=0, le=30)
    area_sqft: float | None = Field(default=None, ge=0)
    furnishing: str | None = None
    floor_number: int | None = Field(default=None, ge=0)
    total_floors: int | None = Field(default=None, ge=0)
    parking: bool = False
    monthly_rent: Decimal | None = Field(default=None, ge=0)
    security_deposit: Decimal | None = Field(default=None, ge=0)
    selling_price: Decimal | None = Field(default=None, ge=0)
    maintenance_charge: Decimal | None = Field(default=None, ge=0)
    address: str | None = None
    full_address: str | None = None
    locality: str | None = None
    city: str | None = None
    district: str | None = None
    state: str | None = None
    country: str | None = None
    pincode: str | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    availability_date: date | None = None
    maximum_occupancy: int | None = Field(default=None, ge=1, le=100)
    landmark: str | None = None
    amenities: list[str] | None = None
    intent: str | None = None
    status: str | None = None

    # Empty Land / Plot fields
    land_type: str | None = None
    land_area: Decimal | None = Field(default=None, ge=0)
    area_unit: str | None = None
    land_length: Decimal | None = Field(default=None, ge=0)
    land_width: Decimal | None = Field(default=None, ge=0)
    facing: str | None = None
    corner_plot: bool | None = None
    road_access: bool | None = None
    road_width: Decimal | None = Field(default=None, ge=0)
    road_type: str | None = None
    nearby_main_road: str | None = Field(default=None, max_length=255)
    water_availability: str | None = None
    electricity_availability: bool | None = None
    drainage_availability: bool | None = None
    boundary_wall: bool | None = None
    fencing: bool | None = None
    street_lights: bool | None = None
    patta_available: bool | None = None
    dtcp_approval: str | None = None
    cmda_approval: str | None = None
    ec_available: bool | None = None
    ownership_type: str | None = None
    legal_dispute: str | None = None
    document_availability: str | None = None
    survey_number: str | None = Field(default=None, max_length=100)
    sub_division_number: str | None = Field(default=None, max_length=100)
    layout_approval_number: str | None = Field(default=None, max_length=100)
    soil_type: str | None = Field(default=None, max_length=100)
    irrigation_availability: bool | None = None
    borewell_available: bool | None = None
    open_well_available: bool | None = None
    water_source: str | None = Field(default=None, max_length=150)
    agricultural_access_road: bool | None = None
    electricity_connection: bool | None = None

    @field_validator("land_type")
    @classmethod
    def check_land_type(cls, v: str | None) -> str | None:
        return _validate_choice(v, LAND_TYPES, "land_type")

    @field_validator("area_unit")
    @classmethod
    def check_area_unit(cls, v: str | None) -> str | None:
        return _validate_choice(v, AREA_UNITS, "area_unit")

    @field_validator("facing")
    @classmethod
    def check_facing(cls, v: str | None) -> str | None:
        return _validate_choice(v, FACING_OPTIONS, "facing")

    @field_validator("road_type")
    @classmethod
    def check_road_type(cls, v: str | None) -> str | None:
        return _validate_choice(v, ROAD_TYPES, "road_type")

    @field_validator("water_availability")
    @classmethod
    def check_water_availability(cls, v: str | None) -> str | None:
        return _validate_choice(v, WATER_OPTIONS, "water_availability")

    @field_validator("dtcp_approval")
    @classmethod
    def check_dtcp_approval(cls, v: str | None) -> str | None:
        return _validate_choice(v, APPROVAL_OPTIONS, "dtcp_approval")

    @field_validator("cmda_approval")
    @classmethod
    def check_cmda_approval(cls, v: str | None) -> str | None:
        return _validate_choice(v, APPROVAL_OPTIONS, "cmda_approval")

    @field_validator("ownership_type")
    @classmethod
    def check_ownership_type(cls, v: str | None) -> str | None:
        return _validate_choice(v, OWNERSHIP_TYPES, "ownership_type")

    @field_validator("legal_dispute")
    @classmethod
    def check_legal_dispute(cls, v: str | None) -> str | None:
        return _validate_choice(v, LEGAL_DISPUTE_OPTIONS, "legal_dispute")

    @field_validator("document_availability")
    @classmethod
    def check_document_availability(cls, v: str | None) -> str | None:
        return _validate_choice(v, DOCUMENT_AVAILABILITY_OPTIONS, "document_availability")

    @field_validator(
        "nearby_main_road",
        "survey_number",
        "sub_division_number",
        "layout_approval_number",
        "soil_type",
        "water_source",
        "address",
        "full_address",
        "locality",
        "city",
        "district",
        "state",
        "country",
        "pincode",
        "landmark",
    )
    @classmethod
    def clean_optional_strings(cls, v: str | None) -> str | None:
        return _clean_opt_str(v)


class PropertyCreate(PropertyBaseFields):
    title: str = Field(min_length=2, max_length=200)
    purpose: str = "SALE"

    @field_validator("purpose")
    @classmethod
    def validate_purpose(cls, v: str) -> str:
        norm = normalize_purpose(v)
        if norm not in {"RENT", "SALE", "BOTH"}:
            raise ValueError("purpose must be RENT, SALE, or BOTH")
        return norm

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Plot / property title cannot be empty")
        return cleaned

    @model_validator(mode="after")
    def validate_empty_land_requirements(self):
        if self.category == EMPTY_LAND_CATEGORY:
            if not self.purpose:
                self.purpose = "SALE"
            if self.land_type and (not self.property_type or self.property_type == "Apartment"):
                self.property_type = f"{self.land_type} Plot"
            if self.pincode and not PINCODE_RE.match(self.pincode):
                raise ValueError("PIN code must be a valid 6-digit number")
            is_draft = (self.intent or "").lower() == "draft"
            if not is_draft:
                if not self.land_type:
                    raise ValueError("Land type is mandatory for Empty Land / Plot")
                if self.land_area is None or self.land_area <= 0:
                    raise ValueError("Total land area must be greater than zero")
                if not self.area_unit:
                    raise ValueError("Area unit is mandatory for Empty Land / Plot")
                if self.purpose in {"SALE", "BOTH"} and (self.selling_price is None or self.selling_price <= 0):
                    raise ValueError("Expected sale price must be greater than zero")
                if self.purpose in {"RENT", "BOTH"} and (self.monthly_rent is None or self.monthly_rent <= 0):
                    raise ValueError("Monthly rent must be greater than zero")
                if not self.address:
                    raise ValueError("Address is required for Empty Land / Plot")
                if not self.city:
                    raise ValueError("City / Town is required for Empty Land / Plot")
                if not self.state:
                    raise ValueError("State is required for Empty Land / Plot")
                if not self.pincode or not PINCODE_RE.match(self.pincode):
                    raise ValueError("A valid 6-digit PIN code is required for Empty Land / Plot")
            if self.land_area is not None and self.area_unit:
                self.area_sqft = convert_area_to_sqft(self.land_area, self.area_unit)
        return self


class PropertyUpdate(PropertyBaseFields):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    purpose: str | None = None
    category: str | None = None
    property_type: str | None = None
    bedrooms: int | None = Field(default=None, ge=0, le=30)
    bathrooms: int | None = Field(default=None, ge=0, le=30)
    parking: bool | None = None

    @field_validator("purpose")
    @classmethod
    def validate_update_purpose(cls, v: str | None) -> str | None:
        if v is None:
            return None
        norm = normalize_purpose(v)
        if norm not in {"RENT", "SALE", "BOTH"}:
            raise ValueError("purpose must be RENT, SALE, or BOTH")
        return norm

    @field_validator("title")
    @classmethod
    def update_title_not_blank(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Plot / property title cannot be empty")
        return cleaned

    @model_validator(mode="after")
    def validate_update_fields(self):
        if self.pincode is not None and not PINCODE_RE.match(self.pincode):
            raise ValueError("PIN code must be a valid 6-digit number")
        if self.land_area is not None and self.land_area <= 0:
            raise ValueError("Total land area must be greater than zero")
        if self.category == EMPTY_LAND_CATEGORY and self.selling_price is not None and self.selling_price <= 0:
            raise ValueError("Expected sale price must be greater than zero")
        if self.land_area is not None and self.area_unit:
            self.area_sqft = convert_area_to_sqft(self.land_area, self.area_unit)
        return self
