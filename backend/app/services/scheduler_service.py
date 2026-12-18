from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal
import logging
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.date import DateTrigger
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models.core import (
    Notification,
    Property,
    RentBillingRecord,
    RentalAgreement,
    RentalContract,
    User,
)
from app.services.rental_service import (
    BILLABLE_AGREEMENT_STATUSES,
    activate_agreement_and_contract,
    app_today,
    ensure_billing_records_for_contract,
    has_completed_or_signed_successor_renewal,
    record_agreement_status_change,
    sync_billing_record_totals,
)

logger = logging.getLogger(__name__)

_scheduler: BackgroundScheduler | None = None
_last_run_summary: dict | None = None


def _get_timezone() -> ZoneInfo:
    settings = get_settings()
    try:
        return ZoneInfo(settings.app_timezone)
    except Exception:
        return ZoneInfo("UTC")


def create_notification_once(
    db: Session,
    *,
    user_id: str,
    recipient_role: str | None,
    title: str,
    message: str,
    notification_type: str,
    reference_type: str | None = None,
    reference_id: str | None = None,
    tenancy_id: str | None = None,
    property_id: str | None = None,
    agreement_id: str | None = None,
    billing_period: str | None = None,
    event_key: str | None = None,
    scheduled_date: date | None = None,
    dedupe_key: str | None = None,
    metadata_json: dict | None = None,
) -> Notification | None:
    """Create a Notification row idempotently using dedupe_key unique constraint."""
    if dedupe_key:
        existing = db.scalar(select(Notification).where(Notification.dedupe_key == dedupe_key))
        if existing:
            return None

    notif = Notification(
        user_id=user_id,
        recipient_role=recipient_role,
        tenancy_id=tenancy_id,
        property_id=property_id,
        agreement_id=agreement_id,
        billing_period=billing_period,
        event_key=event_key,
        scheduled_date=scheduled_date,
        dedupe_key=dedupe_key,
        metadata_json=metadata_json,
        title=title,
        message=message,
        notification_type=notification_type,
        reference_type=reference_type,
        reference_id=reference_id,
    )
    try:
        with db.begin_nested():
            db.add(notif)
            db.flush()
        return notif
    except IntegrityError:
        return None


def _rent_milestone_for_delta(days_until_due: int) -> tuple[str, int, str, str] | None:
    """Return (event_key, offset_days_from_due, tenant_title, owner_event_key_and_title) for due date delta."""
    if 3 <= days_until_due <= 5:
        return ("RENT_DUE_MINUS_5", -5, "Rent payment reminder", "normal")
    if 1 <= days_until_due <= 2:
        return ("RENT_DUE_MINUS_2", -2, "Upcoming rent due reminder", "normal")
    if days_until_due == 0:
        return ("RENT_DUE_TODAY", 0, "Rent payment is due today", "high")
    if -2 <= days_until_due <= -1:
        return ("RENT_OVERDUE_PLUS_1", 1, "Rent payment overdue", "high")
    if days_until_due <= -3:
        return ("RENT_OVERDUE_PLUS_3", 3, "Pending rent reminder", "high")
    return None


def process_rent_billing_for_date(db: Session, run_date: date) -> int:
    """Generate/refresh monthly RentBillingRecord rows for all active tenancies with valid agreements."""
    contracts = db.scalars(
        select(RentalContract).where(RentalContract.contract_status == "ACTIVE")
    ).all()
    processed = 0
    for contract in contracts:
        ensure_billing_records_for_contract(db, contract, as_of_date=run_date, commit=False)
        processed += 1
    return processed


def process_rent_due_notifications(db: Session, run_date: date) -> int:
    """Generate idempotent rent due and overdue notifications for Tenants and Owners."""
    records = db.scalars(
        select(RentBillingRecord)
        .join(RentalContract, RentBillingRecord.rental_contract_id == RentalContract.id)
        .where(
            RentalContract.contract_status != "TERMINATED",
            RentBillingRecord.billing_status != "PAID",
        )
    ).all()

    created_count = 0
    props_cache: dict[str, Property | None] = {}
    users_cache: dict[str, User | None] = {}

    for rec in records:
        sync_billing_record_totals(db, rec, as_of_date=run_date)
        if rec.billing_status == "PAID" or Decimal(str(rec.outstanding_amount or 0)) <= 0:
            continue

        if rec.rental_agreement_id:
            ag = db.get(RentalAgreement, rec.rental_agreement_id)
            if ag and ag.agreement_status == "TERMINATED":
                continue

        days_until_due = (rec.due_date - run_date).days
        milestone = _rent_milestone_for_delta(days_until_due)
        if not milestone:
            continue

        event_key, offset_days, tenant_title, priority = milestone
        scheduled_d = rec.due_date + timedelta(days=offset_days)

        if rec.property_id not in props_cache:
            props_cache[rec.property_id] = db.get(Property, rec.property_id)
        if rec.owner_id not in users_cache:
            users_cache[rec.owner_id] = db.get(User, rec.owner_id)
        if rec.tenant_id not in users_cache:
            users_cache[rec.tenant_id] = db.get(User, rec.tenant_id)

        prop = props_cache[rec.property_id]
        owner = users_cache[rec.owner_id]
        tenant = users_cache[rec.tenant_id]
        prop_name = prop.title if prop else "Property"
        owner_name = owner.full_name if owner else "Property Owner"
        tenant_name = tenant.full_name if tenant else "Tenant"
        due_str = rec.due_date.strftime("%d %B %Y")
        rent_amt = float(rec.outstanding_amount or rec.rent_amount or 0)
        pay_route = f"/user/rentals?tab=pay-rent&rentalId={rec.rental_contract_id}&period={rec.billing_period}"

        tenant_msg = (
            f"{tenant_title} for {prop_name} (Owner: {owner_name}) — {rec.billing_month_label}: "
            f"INR {rent_amt:,.2f} due on {due_str} (Status: {rec.billing_status})."
        )
        tenant_dedupe = f"{rec.tenant_id}:{event_key}:{rec.rental_contract_id}:{rec.billing_period}"
        if create_notification_once(
            db,
            user_id=rec.tenant_id,
            recipient_role="TENANT",
            title=tenant_title,
            message=tenant_msg,
            notification_type="RENT_DUE",
            reference_type="billing",
            reference_id=rec.id,
            tenancy_id=rec.rental_contract_id,
            property_id=rec.property_id,
            agreement_id=rec.rental_agreement_id,
            billing_period=rec.billing_period,
            event_key=event_key,
            scheduled_date=scheduled_d,
            dedupe_key=tenant_dedupe,
            metadata_json={
                "property_id": rec.property_id,
                "property_name": prop_name,
                "owner_id": rec.owner_id,
                "owner_name": owner_name,
                "billing_period": rec.billing_period,
                "billing_month_label": rec.billing_month_label,
                "rent_amount": float(rec.rent_amount or 0),
                "outstanding_amount": rent_amt,
                "due_date": rec.due_date.isoformat(),
                "payment_status": rec.billing_status,
                "priority": priority,
                "primary_route": pay_route,
                "actions": [
                    {"label": "Pay Rent", "action": "pay_rent", "route": pay_route},
                ],
            },
        ):
            created_count += 1

        # Owner notifications: Tenant rent payment pending (on -5d or due today) & Rent overdue (+1d, +3d)
        if event_key in {"RENT_DUE_MINUS_5", "RENT_DUE_TODAY"}:
            owner_key = "OWNER_RENT_PENDING"
            owner_title = "Tenant rent payment pending"
            owner_msg = (
                f"Rent payment pending for {prop_name} from Tenant {tenant_name} — "
                f"{rec.billing_month_label}: INR {rent_amt:,.2f} due on {due_str} (Status: {rec.billing_status})."
            )
            owner_dedupe = f"{rec.owner_id}:{owner_key}:{rec.rental_contract_id}:{rec.billing_period}"
            if create_notification_once(
                db,
                user_id=rec.owner_id,
                recipient_role="OWNER",
                title=owner_title,
                message=owner_msg,
                notification_type="RENT_DUE",
                reference_type="billing",
                reference_id=rec.id,
                tenancy_id=rec.rental_contract_id,
                property_id=rec.property_id,
                agreement_id=rec.rental_agreement_id,
                billing_period=rec.billing_period,
                event_key=owner_key,
                scheduled_date=scheduled_d,
                dedupe_key=owner_dedupe,
                metadata_json={
                    "property_id": rec.property_id,
                    "property_name": prop_name,
                    "tenant_id": rec.tenant_id,
                    "tenant_name": tenant_name,
                    "billing_period": rec.billing_period,
                    "billing_month_label": rec.billing_month_label,
                    "rent_amount": float(rec.rent_amount or 0),
                    "outstanding_amount": rent_amt,
                    "due_date": rec.due_date.isoformat(),
                    "payment_status": rec.billing_status,
                    "priority": "normal",
                    "primary_route": "/owner/rental-management?tab=tenants",
                    "actions": [
                        {"label": "View Tenancy", "action": "view_tenancy", "route": "/owner/rental-management?tab=tenants"},
                    ],
                },
            ):
                created_count += 1
        elif event_key in {"RENT_OVERDUE_PLUS_1", "RENT_OVERDUE_PLUS_3"}:
            owner_key = "OWNER_RENT_OVERDUE_PLUS_1" if event_key == "RENT_OVERDUE_PLUS_1" else "OWNER_RENT_OVERDUE_PLUS_3"
            owner_title = "Rent overdue"
            owner_msg = (
                f"Rent is overdue for {prop_name} from Tenant {tenant_name} — "
                f"{rec.billing_month_label}: INR {rent_amt:,.2f} was due on {due_str} (Status: {rec.billing_status})."
            )
            owner_dedupe = f"{rec.owner_id}:{owner_key}:{rec.rental_contract_id}:{rec.billing_period}"
            if create_notification_once(
                db,
                user_id=rec.owner_id,
                recipient_role="OWNER",
                title=owner_title,
                message=owner_msg,
                notification_type="RENT_DUE",
                reference_type="billing",
                reference_id=rec.id,
                tenancy_id=rec.rental_contract_id,
                property_id=rec.property_id,
                agreement_id=rec.rental_agreement_id,
                billing_period=rec.billing_period,
                event_key=owner_key,
                scheduled_date=scheduled_d,
                dedupe_key=owner_dedupe,
                metadata_json={
                    "property_id": rec.property_id,
                    "property_name": prop_name,
                    "tenant_id": rec.tenant_id,
                    "tenant_name": tenant_name,
                    "billing_period": rec.billing_period,
                    "billing_month_label": rec.billing_month_label,
                    "rent_amount": float(rec.rent_amount or 0),
                    "outstanding_amount": rent_amt,
                    "due_date": rec.due_date.isoformat(),
                    "payment_status": rec.billing_status,
                    "priority": "high",
                    "primary_route": "/owner/rental-management?tab=payments",
                    "actions": [
                        {"label": "Review Payments", "action": "view_payments", "route": "/owner/rental-management?tab=payments"},
                    ],
                },
            ):
                created_count += 1

    return created_count


def _expiry_milestone_for_delta(days_left: int) -> tuple[str, int, str, str] | None:
    if 16 <= days_left <= 30:
        return ("AGREEMENT_EXPIRY_MINUS_30", -30, "Rental agreement expires in 30 days", "normal")
    if 8 <= days_left <= 15:
        return ("AGREEMENT_EXPIRY_MINUS_15", -15, "Agreement renewal reminder", "normal")
    if 4 <= days_left <= 7:
        return ("AGREEMENT_EXPIRY_MINUS_7", -7, "Agreement expires soon", "high")
    if 1 <= days_left <= 3:
        return ("AGREEMENT_EXPIRY_MINUS_3", -3, "Final expiry reminder", "high")
    if days_left == 0:
        return ("AGREEMENT_EXPIRY_TODAY", 0, "Rental agreement expires today", "high")
    if days_left < 0:
        return ("AGREEMENT_EXPIRED", 1, "Rental agreement expired", "high")
    return None


def process_agreement_expiries(db: Session, run_date: date) -> dict[str, int]:
    """Activate scheduled renewals, update ACTIVE/EXPIRING_SOON/EXPIRED statuses, and emit expiry reminders."""
    settings = get_settings()
    activated_renewals = 0
    expiring_soon_updates = 0
    expired_updates = 0
    notifications_created = 0

    # 1. Activate dual-signed renewal agreements whose start_date has arrived
    if settings.renewal_activation_mode.upper() == "ON_START_DATE":
        pending_renewals = db.scalars(
            select(RentalAgreement).where(
                RentalAgreement.agreement_status == "SIGNED",
                RentalAgreement.previous_agreement_id.is_not(None),
                RentalAgreement.start_date <= run_date,
            )
        ).all()
        for ag in pending_renewals:
            contract = db.get(RentalContract, ag.rental_contract_id)
            if not contract:
                continue
            new_st = activate_agreement_and_contract(db, ag, contract, as_of_date=run_date)
            if new_st in BILLABLE_AGREEMENT_STATUSES:
                activated_renewals += 1
                prop = db.get(Property, contract.property_id)
                prop_name = prop.title if prop else "Property"
                create_notification_once(
                    db,
                    user_id=contract.tenant_id,
                    recipient_role="TENANT",
                    title="Renewed rental agreement is now ACTIVE",
                    message=f"Your renewed rental agreement ({ag.agreement_number}) for {prop_name} is now active.",
                    notification_type="AGREEMENT",
                    reference_type="agreement",
                    reference_id=ag.id,
                    tenancy_id=contract.id,
                    property_id=contract.property_id,
                    agreement_id=ag.id,
                    event_key="RENEWAL_ACTIVATED",
                    scheduled_date=run_date,
                    dedupe_key=f"{contract.tenant_id}:RENEWAL_ACTIVATED:{ag.id}",
                    metadata_json={
                        "property_id": contract.property_id,
                        "property_name": prop_name,
                        "agreement_id": ag.id,
                        "primary_route": f"/user/rentals?tab=agreements&agreementId={ag.id}",
                    },
                )
                create_notification_once(
                    db,
                    user_id=contract.owner_id,
                    recipient_role="OWNER",
                    title="Renewed rental agreement is now ACTIVE",
                    message=f"The renewed rental agreement ({ag.agreement_number}) for {prop_name} is now active.",
                    notification_type="AGREEMENT",
                    reference_type="agreement",
                    reference_id=ag.id,
                    tenancy_id=contract.id,
                    property_id=contract.property_id,
                    agreement_id=ag.id,
                    event_key="OWNER_RENEWAL_ACTIVATED",
                    scheduled_date=run_date,
                    dedupe_key=f"{contract.owner_id}:OWNER_RENEWAL_ACTIVATED:{ag.id}",
                    metadata_json={
                        "property_id": contract.property_id,
                        "property_name": prop_name,
                        "agreement_id": ag.id,
                        "primary_route": f"/owner/rental-management?tab=agreements&agreementId={ag.id}",
                    },
                )

    # 2. Monitor active / expiring / renewal-in-progress agreements
    agreements = db.scalars(
        select(RentalAgreement).where(
            RentalAgreement.agreement_status.in_(
                ["ACTIVE", "EXPIRING_SOON", "RENEWAL_REQUESTED", "RENEWAL_PENDING"]
            )
        )
    ).all()

    reminder_window = max(1, int(settings.agreement_expiry_reminder_days or 30))

    for ag in agreements:
        contract = db.get(RentalContract, ag.rental_contract_id)
        if not contract or contract.contract_status == "TERMINATED":
            continue

        days_left = (ag.end_date - run_date).days
        renewed_already = has_completed_or_signed_successor_renewal(db, ag.id)

        if days_left < 0:
            if record_agreement_status_change(
                db,
                ag,
                "EXPIRED",
                action_note=f"Agreement expired on {ag.end_date.isoformat()}",
            ):
                expired_updates += 1
            if contract.contract_status == "ACTIVE":
                contract.contract_status = "EXPIRED"
        elif days_left <= reminder_window and ag.agreement_status == "ACTIVE" and not renewed_already:
            if record_agreement_status_change(
                db,
                ag,
                "EXPIRING_SOON",
                action_note=f"Agreement entered {reminder_window}-day expiry reminder window",
            ):
                expiring_soon_updates += 1

        if renewed_already:
            # Obsolete expiry reminders are skipped once renewal is signed/active
            continue

        milestone = _expiry_milestone_for_delta(days_left)
        if not milestone:
            continue

        event_key, offset_days, title, priority = milestone
        scheduled_d = ag.end_date + timedelta(days=offset_days)
        prop = db.get(Property, contract.property_id)
        owner = db.get(User, contract.owner_id)
        tenant = db.get(User, contract.tenant_id)
        prop_name = prop.title if prop else "Property"
        owner_name = owner.full_name if owner else "Property Owner"
        tenant_name = tenant.full_name if tenant else "Tenant"
        expiry_str = ag.end_date.strftime("%d %B %Y")

        if days_left > 0:
            tenant_msg = (
                f"Your rental agreement for {prop_name} will expire on {expiry_str}. "
                "Please contact the Owner if you want to renew your agreement."
            )
            owner_msg = f"The rental agreement for {prop_name} with Tenant {tenant_name} will expire on {expiry_str}."
        elif days_left == 0:
            tenant_msg = (
                f"Your rental agreement for {prop_name} expires today ({expiry_str}). "
                "Please contact the Owner if you want to renew your agreement."
            )
            owner_msg = f"The rental agreement for {prop_name} with Tenant {tenant_name} expires today ({expiry_str})."
        else:
            tenant_msg = (
                f"Your rental agreement for {prop_name} expired on {expiry_str}. "
                "Please contact the Owner if you want to renew your agreement."
            )
            owner_msg = f"The rental agreement for {prop_name} with Tenant {tenant_name} expired on {expiry_str}."

        tenant_actions = [
            {"label": "View Agreement", "action": "view_agreement", "route": f"/user/rentals?tab=agreements&agreementId={ag.id}"},
            {"label": "Request Renewal", "action": "request_renewal", "route": f"/user/rentals?tab=rentals&renewAgreementId={ag.id}"},
            {"label": "Contact Owner", "action": "contact_owner", "route": f"/user/rentals?tab=rentals&contactOwner={ag.id}"},
        ]
        owner_actions = [
            {"label": "View Agreement", "action": "view_agreement", "route": f"/owner/rental-management?tab=agreements&agreementId={ag.id}"},
            {"label": "Initiate Renewal", "action": "initiate_renewal", "route": f"/owner/rental-management?tab=agreements&renewAgreementId={ag.id}"},
            {"label": "Contact Tenant", "action": "contact_tenant", "route": f"/owner/rental-management?tab=tenants&tenancyId={contract.id}"},
        ]

        if create_notification_once(
            db,
            user_id=contract.tenant_id,
            recipient_role="TENANT",
            title=title,
            message=tenant_msg,
            notification_type="EXPIRY",
            reference_type="agreement",
            reference_id=ag.id,
            tenancy_id=contract.id,
            property_id=contract.property_id,
            agreement_id=ag.id,
            event_key=event_key,
            scheduled_date=scheduled_d,
            dedupe_key=f"{contract.tenant_id}:{event_key}:{ag.id}",
            metadata_json={
                "property_id": contract.property_id,
                "property_name": prop_name,
                "owner_id": contract.owner_id,
                "owner_name": owner_name,
                "owner_email": owner.email if owner else None,
                "owner_phone": owner.phone if owner else None,
                "agreement_id": ag.id,
                "agreement_number": ag.agreement_number,
                "expiry_date": ag.end_date.isoformat(),
                "agreement_status": ag.agreement_status,
                "priority": priority,
                "primary_route": f"/user/rentals?tab=agreements&agreementId={ag.id}",
                "actions": tenant_actions,
            },
        ):
            notifications_created += 1

        if create_notification_once(
            db,
            user_id=contract.owner_id,
            recipient_role="OWNER",
            title=title,
            message=owner_msg,
            notification_type="EXPIRY",
            reference_type="agreement",
            reference_id=ag.id,
            tenancy_id=contract.id,
            property_id=contract.property_id,
            agreement_id=ag.id,
            event_key=f"OWNER_{event_key}",
            scheduled_date=scheduled_d,
            dedupe_key=f"{contract.owner_id}:OWNER_{event_key}:{ag.id}",
            metadata_json={
                "property_id": contract.property_id,
                "property_name": prop_name,
                "tenant_id": contract.tenant_id,
                "tenant_name": tenant_name,
                "tenant_email": tenant.email if tenant else None,
                "tenant_phone": tenant.phone if tenant else None,
                "agreement_id": ag.id,
                "agreement_number": ag.agreement_number,
                "expiry_date": ag.end_date.isoformat(),
                "agreement_status": ag.agreement_status,
                "priority": priority,
                "primary_route": f"/owner/rental-management?tab=agreements&agreementId={ag.id}",
                "actions": owner_actions,
            },
        ):
            notifications_created += 1

    return {
        "activated_renewals": activated_renewals,
        "expiring_soon_updates": expiring_soon_updates,
        "expired_updates": expired_updates,
        "expiry_notifications_created": notifications_created,
    }


def run_daily_rental_automation(
    db: Session | None = None,
    *,
    run_date: date | None = None,
) -> dict:
    """Execute daily billing, rent due reminders, and agreement expiry processing."""
    global _last_run_summary
    effective_date = run_date or app_today()
    owns_session = db is None
    session = db or SessionLocal()
    try:
        expiry_stats = process_agreement_expiries(session, effective_date)
        contracts_billed = process_rent_billing_for_date(session, effective_date)
        rent_notifications = process_rent_due_notifications(session, effective_date)
        session.commit()
        summary = {
            "run_date": effective_date.isoformat(),
            "timezone": str(_get_timezone()),
            "contracts_billed": contracts_billed,
            "rent_notifications_created": rent_notifications,
            **expiry_stats,
            "completed_at": datetime.utcnow().isoformat(),
        }
        _last_run_summary = summary
        logger.info("Daily rental automation completed: %s", summary)
        return summary
    except Exception:
        session.rollback()
        logger.exception("Daily rental automation failed")
        raise
    finally:
        if owns_session:
            session.close()


def _scheduled_job_entrypoint():
    try:
        run_daily_rental_automation()
    except Exception:
        logger.exception("Scheduled rental automation job encountered an error")


def start_scheduler() -> None:
    global _scheduler
    settings = get_settings()
    if not settings.scheduler_enabled:
        logger.info("Background scheduler is disabled by configuration")
        return
    if _scheduler is not None and _scheduler.running:
        return

    tz = _get_timezone()
    scheduler = BackgroundScheduler(timezone=tz)
    scheduler.add_job(
        _scheduled_job_entrypoint,
        trigger=CronTrigger(
            hour=settings.scheduler_daily_hour,
            minute=settings.scheduler_daily_minute,
            timezone=tz,
        ),
        id="daily_rental_automation",
        replace_existing=True,
        coalesce=True,
        max_instances=1,
        misfire_grace_time=3600,
    )
    # Run an immediate catch-up pass shortly after startup so missed runs during downtime are handled automatically.
    scheduler.add_job(
        _scheduled_job_entrypoint,
        trigger=DateTrigger(run_date=datetime.now(tz) + timedelta(seconds=2), timezone=tz),
        id="startup_rental_automation_catchup",
        replace_existing=True,
        max_instances=1,
    )
    scheduler.start()
    _scheduler = scheduler
    logger.info(
        "Rentora APScheduler started (timezone=%s, daily=%02d:%02d)",
        tz,
        settings.scheduler_daily_hour,
        settings.scheduler_daily_minute,
    )


def shutdown_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        try:
            _scheduler.shutdown(wait=False)
        except Exception:
            logger.exception("Failed shutting down scheduler cleanly")
        _scheduler = None


def get_scheduler_status() -> dict:
    settings = get_settings()
    jobs = []
    if _scheduler is not None and _scheduler.running:
        for job in _scheduler.get_jobs():
            jobs.append(
                {
                    "id": job.id,
                    "next_run_time": job.next_run_time.isoformat() if job.next_run_time else None,
                }
            )
    return {
        "enabled": settings.scheduler_enabled,
        "running": bool(_scheduler is not None and _scheduler.running),
        "timezone": settings.app_timezone,
        "daily_schedule": f"{settings.scheduler_daily_hour:02d}:{settings.scheduler_daily_minute:02d}",
        "jobs": jobs,
        "last_run": _last_run_summary,
    }
