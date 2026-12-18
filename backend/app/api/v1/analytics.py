from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_user
from app.models.core import (
    Enquiry,
    FinancialCategory,
    MaintenanceExpense,
    MaintenanceRequest,
    OwnerExpense,
    OwnerIncomeRecord,
    Payment,
    Property,
    RentalContract,
    User,
)

router = APIRouter()


def _month_expr(db: Session, column):
    dialect = db.bind.dialect.name if db.bind else "postgresql"
    if dialect == "sqlite":
        return func.strftime("%Y-%m", column)
    return func.to_char(column, "YYYY-MM")


def _recent_months(count: int) -> list[tuple[str, str, date, date]]:
    """Return chronological (YYYY-MM, short_label, month_start, month_end) tuples."""
    today = date.today()
    items = []
    for delta in range(count - 1, -1, -1):
        total = today.year * 12 + (today.month - 1) - delta
        y, m = total // 12, (total % 12) + 1
        start = date(y, m, 1)
        next_total = total + 1
        ny, nm = next_total // 12, (next_total % 12) + 1
        end = date(ny, nm, 1) - timedelta(days=1)
        items.append((f"{y:04d}-{m:02d}", start.strftime("%b %y"), start, end))
    return items


@router.get("/owner/finance-report")
def owner_finance_report(
    months: int = Query(12, ge=1, le=24),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")

    buckets = _recent_months(months)
    bucket_keys = {b[0] for b in buckets}
    window_start = buckets[0][2]

    properties = db.scalars(select(Property).where(Property.owner_id == user.id)).all()
    paid_payments = db.scalars(
        select(Payment).where(Payment.owner_id == user.id, Payment.payment_status == "PAID")
    ).all()
    paid_payment_ids = {p.id for p in paid_payments}

    income_records = db.scalars(
        select(OwnerIncomeRecord).where(OwnerIncomeRecord.owner_id == user.id)
    ).all()
    owner_expenses = db.execute(
        select(OwnerExpense, FinancialCategory.name)
        .outerjoin(FinancialCategory, OwnerExpense.category_id == FinancialCategory.id)
        .where(OwnerExpense.owner_id == user.id)
    ).all()
    maint_expenses = db.execute(
        select(MaintenanceExpense, MaintenanceRequest.property_id)
        .join(MaintenanceRequest, MaintenanceExpense.maintenance_id == MaintenanceRequest.id)
        .where(MaintenanceRequest.owner_id == user.id)
    ).all()
    contracts = db.scalars(
        select(RentalContract).where(RentalContract.owner_id == user.id)
    ).all()

    monthly_income: dict[str, float] = {k: 0.0 for k in bucket_keys}
    monthly_expenses: dict[str, float] = {k: 0.0 for k in bucket_keys}
    prop_income: dict[str, float] = {p.id: 0.0 for p in properties}
    prop_expenses: dict[str, float] = {p.id: 0.0 for p in properties}
    category_totals: dict[str, float] = {}
    sale_income_total = 0.0

    for pay in paid_payments:
        amt = float(pay.amount or 0)
        eff_date = pay.payment_date or pay.due_date or (pay.created_at.date() if pay.created_at else date.today())
        key = eff_date.strftime("%Y-%m")
        if pay.payment_type == "SALE_BOOKING":
            if eff_date >= window_start:
                sale_income_total += amt
        else:
            if key in monthly_income:
                monthly_income[key] += amt
        if eff_date >= window_start and pay.property_id in prop_income:
            prop_income[pay.property_id] += amt

    prop_purpose_map = {p.id: (p.purpose or "").upper() for p in properties}

    for rec in income_records:
        if rec.payment_id and rec.payment_id in paid_payment_ids:
            continue
        amt = float(rec.amount or 0)
        key = rec.transaction_date.strftime("%Y-%m")
        is_sale_prop = prop_purpose_map.get(rec.property_id) == "SALE"
        if is_sale_prop:
            if rec.transaction_date >= window_start:
                sale_income_total += amt
        else:
            if key in monthly_income:
                monthly_income[key] += amt
        if rec.transaction_date >= window_start and rec.property_id and rec.property_id in prop_income:
            prop_income[rec.property_id] += amt

    for exp, cat_name in owner_expenses:
        amt = float(exp.amount or 0)
        key = exp.transaction_date.strftime("%Y-%m")
        if key in monthly_expenses:
            monthly_expenses[key] += amt
        if exp.transaction_date >= window_start:
            label = cat_name or "Operating & upkeep"
            category_totals[label] = category_totals.get(label, 0.0) + amt
            if exp.property_id and exp.property_id in prop_expenses:
                prop_expenses[exp.property_id] += amt

    for mexp, prop_id in maint_expenses:
        amt = float(mexp.amount or 0)
        eff_date = mexp.created_at.date() if mexp.created_at else date.today()
        key = eff_date.strftime("%Y-%m")
        if key in monthly_expenses:
            monthly_expenses[key] += amt
        if eff_date >= window_start:
            category_totals["Maintenance & repairs"] = category_totals.get("Maintenance & repairs", 0.0) + amt
            if prop_id and prop_id in prop_expenses:
                prop_expenses[prop_id] += amt

    monthly_series = [
        {
            "key": key,
            "month": label,
            "income": round(monthly_income[key], 2),
            "expenses": round(monthly_expenses[key], 2),
            "net": round(monthly_income[key] - monthly_expenses[key], 2),
        }
        for key, label, _, _ in buckets
    ]

    rent_props = [p for p in properties if (p.purpose or "").upper() == "RENT"]
    total_rent_props = len(rent_props) or len(properties)
    current_month_key = date.today().strftime("%Y-%m")
    current_occupied = sum(1 for p in rent_props if (p.status or "").upper() == "OCCUPIED")

    occupancy_series = []
    for key, label, m_start, m_end in buckets:
        if total_rent_props == 0:
            occ_count = 0
            occ_pct = 0.0
        elif key == current_month_key:
            occ_count = current_occupied
            occ_pct = round((occ_count / total_rent_props) * 100, 1)
        else:
            occ_prop_ids = {
                c.property_id
                for c in contracts
                if c.contract_status in {"ACTIVE", "EXPIRED", "TERMINATED", "COMPLETED"}
                and c.start_date <= m_end
                and c.end_date >= m_start
            }
            occ_count = len(occ_prop_ids)
            occ_pct = round((occ_count / total_rent_props) * 100, 1)
        occupancy_series.append(
            {
                "key": key,
                "month": label,
                "occupied": occ_count,
                "total": total_rent_props,
                "occupancy": min(occ_pct, 100.0),
            }
        )

    expenses_breakdown = sorted(
        [{"name": name, "value": round(val, 2)} for name, val in category_totals.items() if val > 0],
        key=lambda x: x["value"],
        reverse=True,
    )

    property_profit = [
        {
            "property_id": p.id,
            "property": p.title,
            "title": p.title,
            "income": round(prop_income[p.id], 2),
            "expenses": round(prop_expenses[p.id], 2),
            "profit": round(prop_income[p.id] - prop_expenses[p.id], 2),
            "status": p.status,
            "purpose": p.purpose,
        }
        for p in properties
    ]

    total_income = round(sum(item["income"] for item in monthly_series), 2)
    total_expenses = round(sum(item["expenses"] for item in monthly_series), 2)

    return {
        "success": True,
        "message": "Owner finance report",
        "data": {
            "monthly": monthly_series,
            "expenses": expenses_breakdown,
            "property_profit": property_profit,
            "occupancy": occupancy_series,
            "total_income": total_income,
            "total_expenses": total_expenses,
            "net_income": round(total_income - total_expenses, 2),
            "sale_income": round(sale_income_total, 2),
        },
        "meta": {"months": months, "property_count": len(properties)},
    }


@router.get("/owner/dashboard")
def owner_dashboard(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")
    properties = db.scalar(select(func.count(Property.id)).where(Property.owner_id == user.id)) or 0
    income = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.owner_id == user.id, Payment.payment_status == "PAID"
        )
    )
    return {
        "success": True,
        "message": "Owner dashboard",
        "data": {"properties": properties, "collected_income": str(income)},
        "meta": None,
    }


@router.get("/owner/income")
def income(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")
    month_col = _month_expr(db, Payment.payment_date)
    rows = db.execute(
        select(month_col, func.sum(Payment.amount))
        .where(Payment.owner_id == user.id, Payment.payment_status == "PAID")
        .group_by(month_col)
    ).all()
    return {
        "success": True,
        "message": "Owner income",
        "data": [{"month": r[0], "amount": str(r[1])} for r in rows],
        "meta": None,
    }


@router.get("/owner/expenses")
def expenses(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")
    owner_exp = db.scalar(
        select(func.coalesce(func.sum(OwnerExpense.amount), 0)).where(OwnerExpense.owner_id == user.id)
    )
    maint_exp = db.scalar(
        select(func.coalesce(func.sum(MaintenanceExpense.amount), 0))
        .join(MaintenanceRequest, MaintenanceExpense.maintenance_id == MaintenanceRequest.id)
        .where(MaintenanceRequest.owner_id == user.id)
    )
    rows = db.scalars(
        select(OwnerExpense).where(OwnerExpense.owner_id == user.id).order_by(OwnerExpense.transaction_date.desc())
    ).all()
    return {
        "success": True,
        "message": "Owner expenses",
        "data": {
            "maintenance_expenses": str(maint_exp or 0),
            "owner_expenses": str(owner_exp or 0),
            "items": [
                {
                    "id": e.id,
                    "property_id": e.property_id,
                    "amount": str(e.amount),
                    "description": e.description,
                    "transaction_date": e.transaction_date.isoformat(),
                    "receipt_reference": e.receipt_reference,
                }
                for e in rows
            ],
        },
        "meta": None,
    }


@router.get("/owner/occupancy")
def occupancy(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")
    total = db.scalar(select(func.count(Property.id)).where(Property.owner_id == user.id)) or 0
    occupied = (
        db.scalar(select(func.count(Property.id)).where(Property.owner_id == user.id, Property.status == "OCCUPIED")) or 0
    )
    rate = round(occupied / total * 100, 2) if total else 0
    return {
        "success": True,
        "message": "Occupancy",
        "data": {"total": total, "occupied": occupied, "occupancy_percent": rate},
        "meta": None,
    }


@router.get("/owner/property-profitability")
def profitability(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role not in {"OWNER", "ADMIN"}:
        raise HTTPException(403, "Owner access required")
    properties = db.scalars(select(Property).where(Property.owner_id == user.id)).all()
    data = []
    for p in properties:
        inc = db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.property_id == p.id, Payment.payment_status == "PAID"
            )
        )
        extra_inc = db.scalar(
            select(func.coalesce(func.sum(OwnerIncomeRecord.amount), 0)).where(
                OwnerIncomeRecord.property_id == p.id, OwnerIncomeRecord.payment_id.is_(None)
            )
        )
        exp = db.scalar(
            select(func.coalesce(func.sum(OwnerExpense.amount), 0)).where(OwnerExpense.property_id == p.id)
        )
        maint = db.scalar(
            select(func.coalesce(func.sum(MaintenanceExpense.amount), 0))
            .join(MaintenanceRequest, MaintenanceExpense.maintenance_id == MaintenanceRequest.id)
            .where(MaintenanceRequest.property_id == p.id)
        )
        total_inc = float(inc or 0) + float(extra_inc or 0)
        total_exp = float(exp or 0) + float(maint or 0)
        data.append(
            {
                "property_id": p.id,
                "title": p.title,
                "net_collected": str(round(total_inc, 2)),
                "expenses": str(round(total_exp, 2)),
                "profit": str(round(total_inc - total_exp, 2)),
            }
        )
    return {"success": True, "message": "Property profitability", "data": data, "meta": None}


@router.get("/tenant/dashboard")
def tenant_dashboard(db: Session = Depends(get_db), user=Depends(get_current_user)):
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.tenant_id == user.id, Payment.payment_status == "PAID"
        )
    )
    pending = db.scalar(
        select(func.count(Payment.id)).where(
            Payment.tenant_id == user.id, Payment.payment_status == "VERIFICATION_PENDING"
        )
    )
    return {
        "success": True,
        "message": "Tenant dashboard",
        "data": {"paid": str(paid), "pending_verification": pending},
        "meta": None,
    }


@router.get("/tenant/payment-history")
def tenant_history(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = db.scalars(select(Payment).where(Payment.tenant_id == user.id).order_by(Payment.created_at.desc())).all()
    return {
        "success": True,
        "message": "Tenant payment history",
        "data": [{c.name: getattr(p, c.name) for c in p.__table__.columns} for p in rows],
        "meta": None,
    }


@router.get("/buyer/dashboard")
def buyer_dashboard(db: Session = Depends(get_db), user=Depends(get_current_user)):
    saved = db.scalar(select(func.count(Enquiry.id)).where(Enquiry.user_id == user.id))
    return {"success": True, "message": "Buyer dashboard", "data": {"enquiries": saved}, "meta": None}


@router.get("/admin/dashboard")
def admin_dashboard(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "ADMIN":
        raise HTTPException(403, "Admin access required")
    return {
        "success": True,
        "message": "Admin dashboard",
        "data": {
            "users": db.scalar(select(func.count(User.id))),
            "properties": db.scalar(select(func.count(Property.id))),
            "rentals": db.scalar(select(func.count(RentalContract.id))),
        },
        "meta": None,
    }


@router.get("/admin/user-growth")
def user_growth(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "ADMIN":
        raise HTTPException(403, "Admin access required")
    month_col = _month_expr(db, User.created_at)
    rows = db.execute(select(month_col, func.count(User.id)).group_by(month_col)).all()
    return {"success": True, "message": "User growth", "data": [{"month": r[0], "users": r[1]} for r in rows], "meta": None}


@router.get("/admin/property-statistics")
def property_statistics(db: Session = Depends(get_db), user=Depends(get_current_user)):
    if user.role != "ADMIN":
        raise HTTPException(403, "Admin access required")
    rows = db.execute(select(Property.approval_status, func.count(Property.id)).group_by(Property.approval_status)).all()
    return {
        "success": True,
        "message": "Property statistics",
        "data": [{"approval_status": r[0], "count": r[1]} for r in rows],
        "meta": None,
    }
