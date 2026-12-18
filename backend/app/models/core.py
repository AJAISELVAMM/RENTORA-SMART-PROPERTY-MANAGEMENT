import uuid
from datetime import datetime, date
from decimal import Decimal
from sqlalchemy import CheckConstraint, String, Boolean, Integer, Numeric, DateTime, Date, Text, ForeignKey, UniqueConstraint, Index, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def uid() -> str:
    return str(uuid.uuid4())


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)


class User(Base, TimestampMixin):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32))
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="TENANT", index=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime)
    upi_id: Mapped[str | None] = mapped_column(String(100))
    upi_qr_path: Mapped[str | None] = mapped_column(Text)


class OwnerPaymentSettings(Base, TimestampMixin):
    __tablename__ = "owner_payment_settings"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    upi_id: Mapped[str | None] = mapped_column(String(100))
    display_name: Mapped[str | None] = mapped_column(String(200))
    mobile_number: Mapped[str | None] = mapped_column(String(32))
    qr_storage_path: Mapped[str | None] = mapped_column(Text)
    instructions: Mapped[str | None] = mapped_column(Text)
    accepted_methods: Mapped[str] = mapped_column(String(200), default="UPI")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class UserRole(Base):
    __tablename__ = "user_roles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20), index=True)
    __table_args__ = (UniqueConstraint("user_id", "role", name="uq_user_role"),)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class EmailVerificationToken(Base):
    __tablename__ = "email_verification_tokens"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class UserProfile(Base, TimestampMixin):
    __tablename__ = "user_profiles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    avatar_url: Mapped[str | None] = mapped_column(Text)
    address: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str | None] = mapped_column(String(120))
    landmark: Mapped[str | None] = mapped_column(String(255))
    bio: Mapped[str | None] = mapped_column(Text)


class Property(Base, TimestampMixin):
    __tablename__ = "properties"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(30), default="Residential", index=True)
    property_type: Mapped[str] = mapped_column(String(50), default="Apartment")
    purpose: Mapped[str] = mapped_column(String(10), index=True)
    bedrooms: Mapped[int] = mapped_column(Integer, default=0)
    bathrooms: Mapped[int] = mapped_column(Integer, default=0)
    area_sqft: Mapped[float | None] = mapped_column(Numeric(12, 2))
    furnishing: Mapped[str | None] = mapped_column(String(30))
    floor_number: Mapped[int | None] = mapped_column(Integer)
    total_floors: Mapped[int | None] = mapped_column(Integer)
    parking: Mapped[bool] = mapped_column(Boolean, default=False)
    monthly_rent: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    security_deposit: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    selling_price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    maintenance_charge: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    address: Mapped[str | None] = mapped_column(Text)
    full_address: Mapped[str | None] = mapped_column(Text)
    locality: Mapped[str | None] = mapped_column(String(150))
    city: Mapped[str | None] = mapped_column(String(100), index=True)
    district: Mapped[str | None] = mapped_column(String(100))
    state: Mapped[str | None] = mapped_column(String(100), index=True)
    country: Mapped[str | None] = mapped_column(String(100))
    pincode: Mapped[str | None] = mapped_column(String(20))
    latitude: Mapped[float | None] = mapped_column(Numeric(10, 7))
    longitude: Mapped[float | None] = mapped_column(Numeric(10, 7))
    availability_date: Mapped[date | None] = mapped_column(Date)
    maximum_occupancy: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="AVAILABLE", index=True)
    approval_status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)
    land_type: Mapped[str | None] = mapped_column(String(30), index=True)
    land_area: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    area_unit: Mapped[str | None] = mapped_column(String(20))
    land_length: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    land_width: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    facing: Mapped[str | None] = mapped_column(String(30))
    corner_plot: Mapped[bool | None] = mapped_column(Boolean)
    road_access: Mapped[bool | None] = mapped_column(Boolean)
    road_width: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    road_type: Mapped[str | None] = mapped_column(String(30))
    nearby_main_road: Mapped[str | None] = mapped_column(String(255))
    water_availability: Mapped[str | None] = mapped_column(String(40))
    electricity_availability: Mapped[bool | None] = mapped_column(Boolean)
    drainage_availability: Mapped[bool | None] = mapped_column(Boolean)
    boundary_wall: Mapped[bool | None] = mapped_column(Boolean)
    fencing: Mapped[bool | None] = mapped_column(Boolean)
    street_lights: Mapped[bool | None] = mapped_column(Boolean)
    patta_available: Mapped[bool | None] = mapped_column(Boolean)
    dtcp_approval: Mapped[str | None] = mapped_column(String(30))
    cmda_approval: Mapped[str | None] = mapped_column(String(30))
    ec_available: Mapped[bool | None] = mapped_column(Boolean)
    ownership_type: Mapped[str | None] = mapped_column(String(30))
    legal_dispute: Mapped[str | None] = mapped_column(String(30))
    document_availability: Mapped[str | None] = mapped_column(String(30))
    survey_number: Mapped[str | None] = mapped_column(String(100))
    sub_division_number: Mapped[str | None] = mapped_column(String(100))
    layout_approval_number: Mapped[str | None] = mapped_column(String(100))
    soil_type: Mapped[str | None] = mapped_column(String(100))
    irrigation_availability: Mapped[bool | None] = mapped_column(Boolean)
    borewell_available: Mapped[bool | None] = mapped_column(Boolean)
    open_well_available: Mapped[bool | None] = mapped_column(Boolean)
    water_source: Mapped[str | None] = mapped_column(String(150))
    agricultural_access_road: Mapped[bool | None] = mapped_column(Boolean)
    electricity_connection: Mapped[bool | None] = mapped_column(Boolean)
    __table_args__ = (
        CheckConstraint("bedrooms >= 0", name="ck_properties_bedrooms_nonnegative"),
        CheckConstraint("bathrooms >= 0", name="ck_properties_bathrooms_nonnegative"),
        CheckConstraint("area_sqft IS NULL OR area_sqft >= 0", name="ck_properties_area_nonnegative"),
        CheckConstraint("land_area IS NULL OR land_area >= 0", name="ck_properties_land_area_nonnegative"),
        CheckConstraint("land_length IS NULL OR land_length >= 0", name="ck_properties_land_length_nonnegative"),
        CheckConstraint("land_width IS NULL OR land_width >= 0", name="ck_properties_land_width_nonnegative"),
        CheckConstraint("road_width IS NULL OR road_width >= 0", name="ck_properties_road_width_nonnegative"),
        CheckConstraint("monthly_rent IS NULL OR monthly_rent >= 0", name="ck_properties_monthly_rent_nonnegative"),
        CheckConstraint("security_deposit IS NULL OR security_deposit >= 0", name="ck_properties_security_deposit_nonnegative"),
        CheckConstraint("selling_price IS NULL OR selling_price >= 0", name="ck_properties_selling_price_nonnegative"),
        CheckConstraint("maintenance_charge IS NULL OR maintenance_charge >= 0", name="ck_properties_maintenance_charge_nonnegative"),
        CheckConstraint("latitude IS NULL OR latitude BETWEEN -90 AND 90", name="ck_properties_latitude_range"),
        CheckConstraint("longitude IS NULL OR longitude BETWEEN -180 AND 180", name="ck_properties_longitude_range"),
        CheckConstraint("maximum_occupancy IS NULL OR maximum_occupancy > 0", name="ck_properties_maximum_occupancy_positive"),
        CheckConstraint("floor_number IS NULL OR floor_number >= 0", name="ck_properties_floor_number_nonnegative"),
        CheckConstraint("total_floors IS NULL OR total_floors >= 0", name="ck_properties_total_floors_nonnegative"),
        CheckConstraint(
            "floor_number IS NULL OR total_floors IS NULL OR floor_number <= total_floors",
            name="ck_properties_floor_within_total",
        ),
    )


class PropertyImage(Base):
    __tablename__ = "property_images"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    image_url: Mapped[str] = mapped_column(Text)
    storage_path: Mapped[str] = mapped_column(Text)
    room_category: Mapped[str] = mapped_column(String(30), default="Other")
    is_cover: Mapped[bool] = mapped_column(Boolean, default=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0)
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (
        CheckConstraint("display_order >= 0", name="ck_property_images_display_order_nonnegative"),
        CheckConstraint("file_size >= 0", name="ck_property_images_file_size_nonnegative"),
    )


class PropertyAmenity(Base):
    __tablename__ = "property_amenities"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    __table_args__ = (UniqueConstraint("property_id", "name", name="uq_property_amenity"),)


class PropertyCategory(Base):
    __tablename__ = "property_categories"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(50), unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PropertyAvailability(Base):
    __tablename__ = "property_availability"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    available_from: Mapped[date | None] = mapped_column(Date)
    available_until: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(30), default="AVAILABLE")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PropertyStatusHistory(Base):
    __tablename__ = "property_status_history"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PropertyLocation(Base, TimestampMixin):
    __tablename__ = "property_locations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), unique=True)
    latitude: Mapped[float] = mapped_column(Numeric(10, 7))
    longitude: Mapped[float] = mapped_column(Numeric(10, 7))
    address: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str | None] = mapped_column(String(100))
    state: Mapped[str | None] = mapped_column(String(100))
    pincode: Mapped[str | None] = mapped_column(String(20))
    landmark: Mapped[str | None] = mapped_column(Text)
    location_accuracy: Mapped[float | None] = mapped_column(Numeric(10, 2))
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_property_locations_latitude_range"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_property_locations_longitude_range"),
        CheckConstraint(
            "location_accuracy IS NULL OR location_accuracy >= 0",
            name="ck_property_locations_accuracy_nonnegative",
        ),
    )


class Favourite(Base):
    __tablename__ = "favourites"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (UniqueConstraint("user_id", "property_id", name="uq_favourite"),)


class EnquiryStatusHistory(Base):
    __tablename__ = "enquiry_status_history"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    enquiry_id: Mapped[str] = mapped_column(ForeignKey("enquiries.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class RentalOccupancyDetails(Base, TimestampMixin):
    __tablename__ = "rental_occupancy_details"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    enquiry_id: Mapped[str | None] = mapped_column(ForeignKey("enquiries.id", ondelete="CASCADE"), unique=True)
    rental_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), unique=True)
    adult_count: Mapped[int] = mapped_column(Integer, default=0)
    child_count: Mapped[int] = mapped_column(Integer, default=0)
    total_members: Mapped[int] = mapped_column(Integer, default=0)
    occupancy_type: Mapped[str | None] = mapped_column(String(40))
    expected_move_in_date: Mapped[date | None] = mapped_column(Date)
    additional_requirements: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (
        CheckConstraint("adult_count >= 0", name="ck_rental_occupancy_adults_nonnegative"),
        CheckConstraint("child_count >= 0", name="ck_rental_occupancy_children_nonnegative"),
        CheckConstraint("total_members >= 0", name="ck_rental_occupancy_total_nonnegative"),
    )


class EnquiryMessage(Base, TimestampMixin):
    __tablename__ = "enquiry_messages"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    enquiry_id: Mapped[str] = mapped_column(ForeignKey("enquiries.id", ondelete="CASCADE"), index=True)
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(Text)


class Enquiry(Base, TimestampMixin):
    __tablename__ = "enquiries"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="NEW", index=True)
    visit_date: Mapped[datetime | None] = mapped_column(DateTime)
    visit_status: Mapped[str | None] = mapped_column(String(30), index=True)
    requested_visit_date: Mapped[date | None] = mapped_column(Date)
    requested_visit_time: Mapped[str | None] = mapped_column(String(20))
    confirmed_visit_date: Mapped[date | None] = mapped_column(Date)
    confirmed_visit_time: Mapped[str | None] = mapped_column(String(20))
    proposed_visit_date: Mapped[date | None] = mapped_column(Date)
    proposed_visit_time: Mapped[str | None] = mapped_column(String(20))
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    owner_message: Mapped[str | None] = mapped_column(Text)
    buyer_response: Mapped[str | None] = mapped_column(Text)
    visit_responded_at: Mapped[datetime | None] = mapped_column(DateTime)
    owner_notes: Mapped[str | None] = mapped_column(Text)
    adult_count: Mapped[int | None] = mapped_column(Integer)
    child_count: Mapped[int | None] = mapped_column(Integer)
    total_members: Mapped[int | None] = mapped_column(Integer)
    occupancy_type: Mapped[str | None] = mapped_column(String(40))
    expected_move_in_date: Mapped[date | None] = mapped_column(Date)
    additional_requirements: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (
        CheckConstraint("adult_count IS NULL OR adult_count >= 0", name="ck_enquiries_adults_nonnegative"),
        CheckConstraint("child_count IS NULL OR child_count >= 0", name="ck_enquiries_children_nonnegative"),
        CheckConstraint("total_members IS NULL OR total_members >= 0", name="ck_enquiries_total_nonnegative"),
    )


class RentalTenant(Base, TimestampMixin):
    __tablename__ = "rental_tenants"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    __table_args__ = (UniqueConstraint("rental_contract_id", "tenant_id", name="uq_rental_tenant"),)


class RentSchedule(Base, TimestampMixin):
    __tablename__ = "rent_schedules"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    due_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_rent_schedules_amount_nonnegative"),)


class RentPayment(Base, TimestampMixin):
    __tablename__ = "rent_payments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    payment_id: Mapped[str | None] = mapped_column(ForeignKey("payments.id", ondelete="SET NULL"), unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    due_date: Mapped[date | None] = mapped_column(Date)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_rent_payments_amount_nonnegative"),)


class RentPaymentEvent(Base):
    __tablename__ = "rent_payment_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rent_payment_id: Mapped[str] = mapped_column(ForeignKey("rent_payments.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class RentReminder(Base):
    __tablename__ = "rent_reminders"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    due_date: Mapped[date] = mapped_column(Date)
    reminder_at: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(20), default="PENDING")


class RentAdjustment(Base, TimestampMixin):
    __tablename__ = "rent_adjustments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    reason: Mapped[str] = mapped_column(Text)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_rent_adjustments_amount_nonnegative"),)


class RentalRequest(Base, TimestampMixin):
    __tablename__ = "rental_requests"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    visit_request_id: Mapped[str | None] = mapped_column(ForeignKey("enquiries.id", ondelete="SET NULL"), index=True)
    rental_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id", ondelete="SET NULL", use_alter=True, name="fk_rental_requests_contract_id"), index=True)
    rental_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL", use_alter=True, name="fk_rental_requests_agreement_id"), index=True)
    requested_rent: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    security_deposit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    rental_duration_months: Mapped[int] = mapped_column(Integer, default=11)
    expected_move_in_date: Mapped[date] = mapped_column(Date)
    rent_due_day: Mapped[int] = mapped_column(Integer, default=5)
    additional_message: Mapped[str | None] = mapped_column(Text)
    owner_notes: Mapped[str | None] = mapped_column(Text)
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="PENDING", index=True)
    terms_version: Mapped[int] = mapped_column(Integer, default=1)
    request_type: Mapped[str] = mapped_column(String(20), default="NEW", index=True)
    previous_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL", use_alter=True, name="fk_rental_requests_prev_agreement_id"), index=True)
    previous_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id", ondelete="SET NULL", use_alter=True, name="fk_rental_requests_prev_contract_id"), index=True)
    owner_responded_at: Mapped[datetime | None] = mapped_column(DateTime)
    tenant_responded_at: Mapped[datetime | None] = mapped_column(DateTime)
    __table_args__ = (
        CheckConstraint("requested_rent > 0", name="ck_rental_requests_rent_positive"),
        CheckConstraint("security_deposit >= 0", name="ck_rental_requests_deposit_nonnegative"),
        CheckConstraint("rental_duration_months > 0", name="ck_rental_requests_duration_positive"),
        CheckConstraint("rent_due_day BETWEEN 1 AND 28", name="ck_rental_requests_due_day_range"),
        CheckConstraint("terms_version > 0", name="ck_rental_requests_terms_version_positive"),
    )


class RentBillingRecord(Base, TimestampMixin):
    __tablename__ = "rent_billing_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    rental_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL"), index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    billing_period: Mapped[str] = mapped_column(String(7), index=True)
    billing_month_label: Mapped[str] = mapped_column(String(40))
    due_date: Mapped[date] = mapped_column(Date, index=True)
    rent_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    late_fee: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    paid_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    outstanding_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    billing_status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)
    __table_args__ = (
        UniqueConstraint("rental_contract_id", "billing_period", name="uq_rent_billing_contract_period"),
        CheckConstraint("rent_amount >= 0", name="ck_rent_billing_rent_nonnegative"),
        CheckConstraint("late_fee >= 0", name="ck_rent_billing_late_fee_nonnegative"),
        CheckConstraint("total_amount >= 0", name="ck_rent_billing_total_nonnegative"),
        CheckConstraint("paid_amount >= 0", name="ck_rent_billing_paid_nonnegative"),
        CheckConstraint("outstanding_amount >= 0", name="ck_rent_billing_outstanding_nonnegative"),
    )


class RentalContract(Base):
    __tablename__ = "rental_contracts"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    rental_request_id: Mapped[str | None] = mapped_column(ForeignKey("rental_requests.id", ondelete="SET NULL"), index=True)
    previous_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id", ondelete="SET NULL"), index=True)
    monthly_rent: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    security_deposit: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    rental_duration_months: Mapped[int | None] = mapped_column(Integer)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    rent_due_day: Mapped[int] = mapped_column(Integer)
    contract_status: Mapped[str] = mapped_column(String(20), default="ACTIVE", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (
        CheckConstraint("monthly_rent >= 0", name="ck_rental_contracts_rent_nonnegative"),
        CheckConstraint("security_deposit >= 0", name="ck_rental_contracts_deposit_nonnegative"),
        CheckConstraint("rent_due_day BETWEEN 1 AND 31", name="ck_rental_contracts_due_day_range"),
        CheckConstraint("start_date <= end_date", name="ck_rental_contracts_date_order"),
    )


class AgreementParticipant(Base, TimestampMixin):
    __tablename__ = "agreement_participants"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    __table_args__ = (UniqueConstraint("agreement_id", "user_id", "role", name="uq_agreement_participant"),)


class AgreementStatusHistory(Base):
    __tablename__ = "agreement_status_history"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AgreementTerms(Base, TimestampMixin):
    __tablename__ = "agreement_terms"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    terms: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (
        UniqueConstraint("agreement_id", "version", name="uq_agreement_terms_version"),
        CheckConstraint("version > 0", name="ck_agreement_terms_version_positive"),
    )


class RentalAgreement(Base, TimestampMixin):
    __tablename__ = "rental_agreements"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    rental_contract_id: Mapped[str] = mapped_column(ForeignKey("rental_contracts.id", ondelete="CASCADE"), index=True)
    previous_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL"), index=True)
    renewed_from_request_id: Mapped[str | None] = mapped_column(ForeignKey("rental_requests.id", ondelete="SET NULL", use_alter=True, name="fk_rental_agreements_renewed_req_id"), index=True)
    original_document_path: Mapped[str | None] = mapped_column(Text)
    draft_document_path: Mapped[str | None] = mapped_column(Text)
    final_signed_document_path: Mapped[str | None] = mapped_column(Text)
    agreement_status: Mapped[str] = mapped_column(String(30), default="DRAFT", index=True)
    owner_signature_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    tenant_signature_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    agreement_number: Mapped[str | None] = mapped_column(String(100), unique=True)
    agreement_type: Mapped[str] = mapped_column(String(40), default="Residential Rental Agreement")
    structured_terms: Mapped[dict | None] = mapped_column(JSON)
    version: Mapped[int] = mapped_column(Integer, default=1)
    change_request: Mapped[str | None] = mapped_column(Text)
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("version > 0", name="ck_rental_agreements_version_positive"),)


class AgreementEvent(Base):
    __tablename__ = "agreement_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(50))
    version: Mapped[int] = mapped_column(Integer, default=1)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AgreementVersion(Base, TimestampMixin):
    __tablename__ = "agreement_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer, index=True)
    document_hash: Mapped[str | None] = mapped_column(String(64))
    draft_document_path: Mapped[str | None] = mapped_column(Text)
    final_document_path: Mapped[str | None] = mapped_column(Text)
    content: Mapped[dict | None] = mapped_column(JSON)
    __table_args__ = (
        UniqueConstraint("agreement_id", "version", name="uq_agreement_version"),
        CheckConstraint("version > 0", name="ck_agreement_versions_version_positive"),
    )


class AgreementSignature(Base, TimestampMixin):
    __tablename__ = "agreement_signatures"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("rental_agreements.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    agreement_version: Mapped[int] = mapped_column(Integer)
    signature_path: Mapped[str] = mapped_column(Text)
    document_hash: Mapped[str | None] = mapped_column(String(64))
    signed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (
        UniqueConstraint("agreement_id", "user_id", "agreement_version", name="uq_agreement_signature_party"),
        CheckConstraint("agreement_version > 0", name="ck_agreement_signatures_version_positive"),
    )


class SaleTransaction(Base, TimestampMixin):
    __tablename__ = "sale_transactions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    seller_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    buyer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    agreed_sale_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    advance_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    balance_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    handover_date: Mapped[date | None] = mapped_column(Date)
    transaction_status: Mapped[str] = mapped_column(String(30), default="DRAFT", index=True)
    registration_status: Mapped[str] = mapped_column(String(30), default="NOT_STARTED", index=True)
    __table_args__ = (
        CheckConstraint("agreed_sale_price >= 0", name="ck_sale_transactions_price_nonnegative"),
        CheckConstraint("advance_amount >= 0", name="ck_sale_transactions_advance_nonnegative"),
        CheckConstraint("balance_amount >= 0", name="ck_sale_transactions_balance_nonnegative"),
    )


class SaleParticipant(Base):
    __tablename__ = "sale_participants"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    sale_transaction_id: Mapped[str] = mapped_column(ForeignKey("sale_transactions.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    __table_args__ = (UniqueConstraint("sale_transaction_id", "user_id", "role", name="uq_sale_participant"),)


class SalePaymentSchedule(Base, TimestampMixin):
    __tablename__ = "sale_payment_schedules"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    sale_transaction_id: Mapped[str] = mapped_column(ForeignKey("sale_transactions.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    due_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", index=True)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_sale_payment_schedules_amount_nonnegative"),)


class SalePaymentRecord(Base, TimestampMixin):
    __tablename__ = "sale_payment_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    sale_transaction_id: Mapped[str] = mapped_column(ForeignKey("sale_transactions.id", ondelete="CASCADE"), index=True)
    payment_id: Mapped[str | None] = mapped_column(ForeignKey("payments.id", ondelete="SET NULL"), unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_sale_payment_records_amount_nonnegative"),)


class SaleStatusHistory(Base):
    __tablename__ = "sale_status_history"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    sale_transaction_id: Mapped[str] = mapped_column(ForeignKey("sale_transactions.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class SaleAgreement(Base, TimestampMixin):
    __tablename__ = "sale_agreements"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    seller_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    buyer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    purchase_request_id: Mapped[str | None] = mapped_column(ForeignKey("purchase_requests.id", ondelete="SET NULL"), index=True)
    agreement_number: Mapped[str] = mapped_column(String(100), unique=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    terms_version: Mapped[int | None] = mapped_column(Integer)
    agreement_status: Mapped[str] = mapped_column(String(30), default="DRAFT", index=True)
    structured_terms: Mapped[dict] = mapped_column(JSON)
    draft_document_path: Mapped[str | None] = mapped_column(Text)
    final_document_path: Mapped[str | None] = mapped_column(Text)
    document_hash: Mapped[str | None] = mapped_column(String(64))
    buyer_approved: Mapped[bool] = mapped_column(Boolean, default=False)
    buyer_approved_at: Mapped[datetime | None] = mapped_column(DateTime)
    seller_signature_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    buyer_signature_status: Mapped[str] = mapped_column(String(20), default="PENDING")
    seller_signed_at: Mapped[datetime | None] = mapped_column(DateTime)
    buyer_signed_at: Mapped[datetime | None] = mapped_column(DateTime)
    change_request: Mapped[str | None] = mapped_column(Text)
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("version > 0", name="ck_sale_agreements_version_positive"),)


class SaleAgreementSignature(Base, TimestampMixin):
    __tablename__ = "sale_agreement_signatures"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    agreement_id: Mapped[str] = mapped_column(ForeignKey("sale_agreements.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String(20))
    agreement_version: Mapped[int] = mapped_column(Integer)
    signature_path: Mapped[str] = mapped_column(Text)
    document_hash: Mapped[str | None] = mapped_column(String(64))
    signed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (
        UniqueConstraint("agreement_id", "user_id", "agreement_version", name="uq_sale_agreement_signature_party"),
        CheckConstraint("agreement_version > 0", name="ck_sale_agreement_signatures_version_positive"),
    )


class PaymentSubmission(Base, TimestampMixin):
    __tablename__ = "payment_submissions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id", ondelete="CASCADE"), unique=True)
    screenshot_path: Mapped[str | None] = mapped_column(Text)
    utr_reference: Mapped[str | None] = mapped_column(String(200), index=True)
    submitted_by: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    submission_status: Mapped[str] = mapped_column(String(30), default="PENDING", index=True)


class Payment(Base, TimestampMixin):
    __tablename__ = "payments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    payment_reference: Mapped[str] = mapped_column(String(100), unique=True, default=lambda: f"RNT-PAY-{uuid.uuid4().hex[:12].upper()}", index=True)
    rental_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id"), index=True)
    rental_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL"), index=True)
    billing_record_id: Mapped[str | None] = mapped_column(ForeignKey("rent_billing_records.id", ondelete="SET NULL"), index=True)
    billing_period: Mapped[str | None] = mapped_column(String(20), index=True)
    rent_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    late_fee: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    tenant_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    buyer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    enquiry_id: Mapped[str | None] = mapped_column(ForeignKey("enquiries.id"), index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(10), default="INR")
    payment_purpose: Mapped[str] = mapped_column(String(50), default="Monthly Rent")
    payment_type: Mapped[str] = mapped_column(String(20), default="RENT")
    payment_method: Mapped[str] = mapped_column(String(20))
    transaction_reference: Mapped[str | None] = mapped_column(String(200), unique=True)
    payment_date: Mapped[date] = mapped_column(Date)
    due_date: Mapped[date | None] = mapped_column(Date)
    payment_status: Mapped[str] = mapped_column(String(30), default="PENDING", index=True)
    proof_document_path: Mapped[str | None] = mapped_column(Text)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime)
    verified_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_payments_amount_nonnegative"),)


class PaymentReceipt(Base):
    __tablename__ = "payment_receipts"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id", ondelete="CASCADE"), unique=True)
    receipt_number: Mapped[str] = mapped_column(String(100), unique=True)
    pdf_path: Mapped[str | None] = mapped_column(Text)
    generated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PaymentEvent(Base):
    __tablename__ = "payment_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    payment_id: Mapped[str] = mapped_column(ForeignKey("payments.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    event_type: Mapped[str] = mapped_column(String(50), index=True)
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    remarks: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MaintenanceRequest(Base, TimestampMixin):
    __tablename__ = "maintenance_requests"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    category: Mapped[str] = mapped_column(String(30))
    description: Mapped[str] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(String(20), default="MEDIUM")
    status: Mapped[str] = mapped_column(String(30), default="SUBMITTED", index=True)
    assigned_provider_name: Mapped[str | None] = mapped_column(String(200))
    problem_location: Mapped[str | None] = mapped_column(String(100))
    problem_description: Mapped[str | None] = mapped_column(Text)
    problem_images: Mapped[list | None] = mapped_column(JSON)
    worker_name: Mapped[str | None] = mapped_column(String(200))
    worker_mobile: Mapped[str | None] = mapped_column(String(32))
    assigned_service_category: Mapped[str | None] = mapped_column(String(30))
    expected_visit_date: Mapped[date | None] = mapped_column(Date)
    expected_visit_time: Mapped[str | None] = mapped_column(String(20))
    estimated_cost: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    actual_cost: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    assigned_at: Mapped[datetime | None] = mapped_column(DateTime)
    completion_notes: Mapped[str | None] = mapped_column(Text)
    completion_images: Mapped[list | None] = mapped_column(JSON)
    additional_notes: Mapped[str | None] = mapped_column(Text)
    owner_response: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (
        CheckConstraint("estimated_cost IS NULL OR estimated_cost >= 0", name="ck_maintenance_requests_estimated_cost_nonnegative"),
        CheckConstraint("actual_cost IS NULL OR actual_cost >= 0", name="ck_maintenance_requests_actual_cost_nonnegative"),
    )


class MaintenanceUpdate(Base):
    __tablename__ = "maintenance_updates"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MaintenanceImage(Base):
    __tablename__ = "maintenance_images"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), index=True)
    storage_path: Mapped[str] = mapped_column(Text)
    image_type: Mapped[str] = mapped_column(String(20), default="PROBLEM")
    file_size: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (CheckConstraint("file_size >= 0", name="ck_maintenance_images_file_size_nonnegative"),)


class MaintenanceAssignment(Base, TimestampMixin):
    __tablename__ = "maintenance_assignments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), unique=True)
    worker_name: Mapped[str] = mapped_column(String(200))
    worker_mobile: Mapped[str] = mapped_column(String(32))
    service_category: Mapped[str] = mapped_column(String(30))
    expected_visit_date: Mapped[date] = mapped_column(Date)
    expected_visit_time: Mapped[str] = mapped_column(String(20))
    estimated_cost: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    assignment_notes: Mapped[str | None] = mapped_column(Text)
    assigned_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (
        CheckConstraint("estimated_cost IS NULL OR estimated_cost >= 0", name="ck_maintenance_assignments_cost_nonnegative"),
    )


class MaintenanceStatusHistory(Base):
    __tablename__ = "maintenance_status_history"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    previous_status: Mapped[str | None] = mapped_column(String(30))
    new_status: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MaintenanceCompletionRecord(Base):
    __tablename__ = "maintenance_completion_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), unique=True)
    completion_notes: Mapped[str | None] = mapped_column(Text)
    completed_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MaintenanceExpense(Base):
    __tablename__ = "maintenance_expenses"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    maintenance_id: Mapped[str] = mapped_column(ForeignKey("maintenance_requests.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    description: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_maintenance_expenses_amount_nonnegative"),)


class DocumentAccessLog(Base):
    __tablename__ = "document_access_logs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class DocumentVersion(Base, TimestampMixin):
    __tablename__ = "document_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    storage_path: Mapped[str] = mapped_column(Text)
    file_hash: Mapped[str | None] = mapped_column(String(64))
    __table_args__ = (
        UniqueConstraint("document_id", "version", name="uq_document_version"),
        CheckConstraint("version > 0", name="ck_document_versions_version_positive"),
    )


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    property_id: Mapped[str | None] = mapped_column(ForeignKey("properties.id"))
    rental_contract_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id"))
    uploaded_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    document_type: Mapped[str] = mapped_column(String(50))
    storage_path: Mapped[str] = mapped_column(Text)
    file_name: Mapped[str] = mapped_column(Text)
    file_size: Mapped[int] = mapped_column(Integer)
    mime_type: Mapped[str] = mapped_column(String(100))
    is_private: Mapped[bool] = mapped_column(Boolean, default=True)
    expiry_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (CheckConstraint("file_size >= 0", name="ck_documents_file_size_nonnegative"),)


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recipient_role: Mapped[str | None] = mapped_column(String(20), index=True)
    tenancy_id: Mapped[str | None] = mapped_column(ForeignKey("rental_contracts.id", ondelete="SET NULL"), index=True)
    property_id: Mapped[str | None] = mapped_column(ForeignKey("properties.id", ondelete="SET NULL"), index=True)
    agreement_id: Mapped[str | None] = mapped_column(ForeignKey("rental_agreements.id", ondelete="SET NULL"), index=True)
    billing_period: Mapped[str | None] = mapped_column(String(20), index=True)
    event_key: Mapped[str | None] = mapped_column(String(80), index=True)
    scheduled_date: Mapped[date | None] = mapped_column(Date, index=True)
    dedupe_key: Mapped[str | None] = mapped_column(String(255), unique=True)
    metadata_json: Mapped[dict | None] = mapped_column(JSON)
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text)
    notification_type: Mapped[str] = mapped_column(String(50))
    reference_type: Mapped[str | None] = mapped_column(String(50))
    reference_id: Mapped[str | None] = mapped_column(String(36))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class DeviceToken(Base, TimestampMixin):
    __tablename__ = "device_tokens"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token: Mapped[str] = mapped_column(Text, unique=True)
    platform: Mapped[str | None] = mapped_column(String(30))
    device_id: Mapped[str | None] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class NotificationPreference(Base, TimestampMixin):
    __tablename__ = "notification_preferences"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    payment_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    maintenance_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    agreement_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    enquiry_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    rent_due_reminders: Mapped[bool] = mapped_column(Boolean, default=True)
    general_updates: Mapped[bool] = mapped_column(Boolean, default=True)


class StorageRecord(Base, TimestampMixin):
    __tablename__ = "storage_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    property_id: Mapped[str | None] = mapped_column(ForeignKey("properties.id", ondelete="SET NULL"))
    document_id: Mapped[str | None] = mapped_column(ForeignKey("documents.id", ondelete="SET NULL"))
    transaction_id: Mapped[str | None] = mapped_column(String(36), index=True)
    file_name: Mapped[str | None] = mapped_column(Text)
    storage_bucket: Mapped[str] = mapped_column(String(100))
    storage_path: Mapped[str] = mapped_column(Text)
    file_type: Mapped[str] = mapped_column(String(100))
    file_size: Mapped[int] = mapped_column(Integer)
    __table_args__ = (CheckConstraint("file_size >= 0", name="ck_storage_records_file_size_nonnegative"),)


class NotificationDeliveryLog(Base):
    __tablename__ = "notification_delivery_logs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    device_token_id: Mapped[str | None] = mapped_column(ForeignKey("device_tokens.id", ondelete="SET NULL"), index=True)
    category: Mapped[str] = mapped_column(String(50))
    reference_type: Mapped[str | None] = mapped_column(String(50))
    reference_id: Mapped[str | None] = mapped_column(String(36))
    status: Mapped[str] = mapped_column(String(20))
    error_message: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class FinancialCategory(Base):
    __tablename__ = "financial_categories"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    category_type: Mapped[str] = mapped_column(String(20))


class OwnerExpense(Base, TimestampMixin):
    __tablename__ = "owner_expenses"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    property_id: Mapped[str | None] = mapped_column(ForeignKey("properties.id"))
    category_id: Mapped[str | None] = mapped_column(ForeignKey("financial_categories.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    description: Mapped[str | None] = mapped_column(Text)
    transaction_date: Mapped[date] = mapped_column(Date)
    receipt_reference: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_owner_expenses_amount_nonnegative"),)


class PropertyExpense(Base, TimestampMixin):
    __tablename__ = "property_expenses"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    category_id: Mapped[str | None] = mapped_column(ForeignKey("financial_categories.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    description: Mapped[str | None] = mapped_column(Text)
    transaction_date: Mapped[date] = mapped_column(Date)
    receipt_reference: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_property_expenses_amount_nonnegative"),)


class OwnerIncomeRecord(Base, TimestampMixin):
    __tablename__ = "owner_income_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    property_id: Mapped[str | None] = mapped_column(ForeignKey("properties.id"))
    payment_id: Mapped[str | None] = mapped_column(ForeignKey("payments.id", ondelete="SET NULL"), unique=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    transaction_date: Mapped[date] = mapped_column(Date)
    __table_args__ = (CheckConstraint("amount >= 0", name="ck_owner_income_amount_nonnegative"),)


class FinancialReport(Base, TimestampMixin):
    __tablename__ = "financial_reports"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    report_type: Mapped[str] = mapped_column(String(50))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    storage_path: Mapped[str | None] = mapped_column(Text)
    __table_args__ = (CheckConstraint("period_start <= period_end", name="ck_financial_reports_period_order"),)


class UserVerification(Base, TimestampMixin):
    __tablename__ = "user_verifications"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    reviewer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(30), default="PENDING", index=True)
    notes: Mapped[str | None] = mapped_column(Text)


class PropertyApproval(Base, TimestampMixin):
    __tablename__ = "property_approvals"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id", ondelete="CASCADE"), index=True)
    reviewer_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(30), default="PENDING", index=True)
    notes: Mapped[str | None] = mapped_column(Text)


class UserReport(Base, TimestampMixin):
    __tablename__ = "user_reports"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    reporter_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    reported_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    report_type: Mapped[str] = mapped_column(String(50))
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="OPEN", index=True)


class AdminAction(Base):
    __tablename__ = "admin_actions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    admin_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(100))
    entity_type: Mapped[str] = mapped_column(String(50))
    entity_id: Mapped[str | None] = mapped_column(String(36))
    details: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PlatformSetting(Base, TimestampMixin):
    __tablename__ = "platform_settings"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    key: Mapped[str] = mapped_column(String(100), unique=True)
    value: Mapped[str] = mapped_column(Text)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(100), index=True)
    entity_type: Mapped[str] = mapped_column(String(50))
    entity_id: Mapped[str | None] = mapped_column(String(36))
    details: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AIPrediction(Base):
    __tablename__ = "ai_predictions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    prediction_type: Mapped[str] = mapped_column(String(50))
    input_summary: Mapped[str | None] = mapped_column(Text)
    result_json: Mapped[str | None] = mapped_column(Text)
    model_version: Mapped[str | None] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PurchaseRequest(Base, TimestampMixin):
    __tablename__ = "purchase_requests"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    enquiry_id: Mapped[str | None] = mapped_column(ForeignKey("enquiries.id", ondelete="SET NULL"), index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    buyer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    sale_transaction_id: Mapped[str | None] = mapped_column(ForeignKey("sale_transactions.id", ondelete="SET NULL"))
    sale_agreement_id: Mapped[str | None] = mapped_column(ForeignKey("sale_agreements.id", ondelete="SET NULL"))
    offered_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    current_agreed_price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    payment_method: Mapped[str] = mapped_column(String(30), default="FULL_PAYMENT")
    expected_purchase_date: Mapped[date | None] = mapped_column(Date)
    buyer_message: Mapped[str | None] = mapped_column(Text)
    owner_notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), default="PURCHASE_REQUESTED", index=True)
    __table_args__ = (CheckConstraint("offered_price > 0", name="ck_purchase_requests_offered_price_positive"),)


class PurchaseNegotiation(Base):
    __tablename__ = "purchase_negotiations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    purchase_request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id", ondelete="CASCADE"), index=True)
    proposed_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    proposer_role: Mapped[str] = mapped_column(String(20))
    proposed_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    message: Mapped[str | None] = mapped_column(Text)
    decision: Mapped[str] = mapped_column(String(30), default="OFFER")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (CheckConstraint("proposed_price > 0", name="ck_purchase_negotiations_price_positive"),)


class PurchaseTerms(Base, TimestampMixin):
    __tablename__ = "purchase_terms"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    purchase_request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    final_price: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    advance_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    remaining_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    payment_method: Mapped[str] = mapped_column(String(30), default="FULL_PAYMENT")
    payment_schedule: Mapped[str] = mapped_column(Text)
    expected_registration_date: Mapped[date] = mapped_column(Date)
    expected_possession_date: Mapped[date] = mapped_column(Date)
    additional_terms: Mapped[str | None] = mapped_column(Text)
    buyer_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    buyer_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    owner_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    owner_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (
        UniqueConstraint("purchase_request_id", "version", name="uq_purchase_terms_version"),
        CheckConstraint("version > 0", name="ck_purchase_terms_version_positive"),
        CheckConstraint("final_price > 0", name="ck_purchase_terms_final_price_positive"),
        CheckConstraint("advance_amount >= 0", name="ck_purchase_terms_advance_nonnegative"),
        CheckConstraint("remaining_balance >= 0", name="ck_purchase_terms_balance_nonnegative"),
    )


class SaleAgreementVersion(Base):
    __tablename__ = "sale_agreement_versions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    sale_agreement_id: Mapped[str] = mapped_column(ForeignKey("sale_agreements.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    agreement_number: Mapped[str] = mapped_column(String(100))
    structured_terms: Mapped[dict] = mapped_column(JSON)
    document_path: Mapped[str] = mapped_column(Text)
    document_hash: Mapped[str | None] = mapped_column(String(64))
    change_notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    __table_args__ = (
        UniqueConstraint("sale_agreement_id", "version", name="uq_sale_agreement_version"),
        CheckConstraint("version > 0", name="ck_sale_agreement_versions_positive"),
    )


class PropertyPayment(Base, TimestampMixin):
    __tablename__ = "property_payments"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    purchase_request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id", ondelete="CASCADE"), index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    buyer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    payment_stage: Mapped[str] = mapped_column(String(20), default="ADVANCE")
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    payment_method: Mapped[str] = mapped_column(String(30), default="UPI")
    utr_reference: Mapped[str | None] = mapped_column(String(200), index=True)
    payment_date: Mapped[date | None] = mapped_column(Date)
    screenshot_path: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="PENDING_VERIFICATION", index=True)
    verification_remarks: Mapped[str | None] = mapped_column(Text)
    verified_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime)
    receipt_number: Mapped[str | None] = mapped_column(String(100), unique=True)
    receipt_pdf_path: Mapped[str | None] = mapped_column(Text)
    loan_bank_name: Mapped[str | None] = mapped_column(String(200))
    loan_application_status: Mapped[str | None] = mapped_column(String(40))
    loan_disbursed_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_property_payments_amount_positive"),
        CheckConstraint("loan_disbursed_amount IS NULL OR loan_disbursed_amount >= 0", name="ck_property_payments_loan_nonnegative"),
    )


class RegistrationRecord(Base, TimestampMixin):
    __tablename__ = "registration_records"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    purchase_request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id", ondelete="CASCADE"), unique=True, index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    sale_deed_status: Mapped[str] = mapped_column(String(40), default="NOT_STARTED")
    appointment_date: Mapped[date | None] = mapped_column(Date)
    registration_status: Mapped[str] = mapped_column(String(40), default="REGISTRATION_PENDING", index=True)
    registration_office: Mapped[str | None] = mapped_column(String(255))
    registration_reference_number: Mapped[str | None] = mapped_column(String(120))
    proof_document_path: Mapped[str | None] = mapped_column(Text)
    proof_file_name: Mapped[str | None] = mapped_column(String(255))
    updated_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"))


class PossessionHandover(Base, TimestampMixin):
    __tablename__ = "possession_handover"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    purchase_request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id", ondelete="CASCADE"), unique=True, index=True)
    property_id: Mapped[str] = mapped_column(ForeignKey("properties.id"), index=True)
    handover_date: Mapped[date | None] = mapped_column(Date)
    owner_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    owner_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    owner_remarks: Mapped[str | None] = mapped_column(Text)
    buyer_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    buyer_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    buyer_remarks: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="POSSESSION_PENDING", index=True)
