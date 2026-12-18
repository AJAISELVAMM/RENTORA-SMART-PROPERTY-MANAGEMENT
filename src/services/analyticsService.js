import { delay, getDb, ok, sanitizeUser } from './api'
import {
  categoryDistribution,
  enquiryConversion,
  monthlyActivity,
  monthlyListings,
  monthlyUserGrowth,
  ownerExpenseBreakdown,
  ownerMonthlyRevenue,
  ownerOccupancyTrend,
  paymentStatusDistribution,
  propertyWiseIncome,
  rentVsSale,
  adminKpis,
} from '../data/mock/analytics'
import { maintenancePredictions } from '../data/mock/ai'
import apiClient from './http'
import { listProperties } from './propertyService'
import { listPayments } from './paymentService'
import { listEnquiries } from './enquiryService'
import { listMaintenance } from './maintenanceService'
import { listAgreements } from './agreementService'
import { listNotifications } from './notificationService'
import { getActiveTenancy } from './rentalService'
import { getSavedProperties } from './userService'

const monthKey = (value) => value?.slice(0, 7)

export async function getAdminDashboard() {
  await delay(180)
  const db = getDb()
  const properties = db.properties
  const users = db.users.filter((user) => user.role !== 'admin')
  const occupied = properties.filter((item) => item.status === 'Occupied').length
  const occupancyRate = properties.length ? Math.round((occupied / properties.length) * 100) : 0
  return ok({
    stats: {
      totalUsers: Math.max(adminKpis.totalUsers, users.length),
      totalOwners: Math.max(adminKpis.totalOwners, users.filter((item) => item.role === 'owner').length),
      totalTenants: Math.max(adminKpis.totalTenants, users.filter((item) => item.role === 'tenant').length),
      totalBuyers: Math.max(adminKpis.totalBuyers, users.filter((item) => item.role === 'buyer').length),
      totalProperties: properties.length,
      available: properties.filter((item) => item.status === 'Available').length,
      occupied,
      sold: properties.filter((item) => item.status === 'Sold').length,
      rentListings: properties.filter((item) => item.purpose === 'Rent').length,
      saleListings: properties.filter((item) => item.purpose === 'Sale').length,
      pendingApprovals: properties.filter((item) => item.approvalStatus === 'Pending').length,
      complaints: db.maintenance.filter((item) => item.status !== 'Completed' && item.status !== 'Rejected').length,
      reports: db.reports.filter((item) => item.status !== 'Resolved').length,
      occupancyRate,
      newUsersThisMonth: 37,
    },
    charts: { monthlyUserGrowth, monthlyListings, categoryDistribution, rentVsSale, monthlyActivity },
    recentUsers: users.sort((a, b) => new Date(b.joinedAt) - new Date(a.joinedAt)).slice(0, 5).map(sanitizeUser),
    recentProperties: [...properties]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5)
      .map((property) => ({
        ...property,
        owner: sanitizeUser(db.users.find((user) => user.id === property.ownerId)),
        coverImage: property.images?.find((image) => image.isCover)?.url || property.images?.[0]?.url,
      })),
    pendingProperties: properties.filter((item) => item.approvalStatus === 'Pending').slice(0, 5),
    recentComplaints: [...db.maintenance].sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 4),
    activity: [...db.activity].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6),
  })
}

export async function getAdminAnalytics() {
  await delay(160)
  const db = getDb()
  return ok({
    users: monthlyUserGrowth,
    listings: monthlyListings,
    categories: categoryDistribution,
    rentVsSale,
    occupancy: {
      occupied: db.properties.filter((item) => item.status === 'Occupied').length,
      available: db.properties.filter((item) => item.status === 'Available').length,
      sold: db.properties.filter((item) => item.status === 'Sold').length,
    },
    conversion: enquiryConversion,
    paymentStatus: paymentStatusDistribution,
    activity: monthlyActivity,
  })
}

export async function getOwnerDashboard(ownerId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [propsRes, payRes, enqRes, maintRes, agRes, finRes] = await Promise.all([
        listProperties({ ownerId }),
        listPayments({ ownerId }),
        listEnquiries({ ownerId }),
        listMaintenance({ ownerId }),
        listAgreements({ ownerId }),
        apiClient.get('/analytics/owner/finance-report', { params: { months: 6 } }).catch(() => ({ data: null })),
      ])
      const properties = propsRes?.data || []
      const payments = payRes?.data || []
      const enquiriesItems = enqRes?.data || []
      const maintenanceItems = maintRes?.data || []
      const agreements = agRes?.data || []
      const occupied = properties.filter((item) => item.status === 'Occupied')
      const pendingRent = payments
        .filter((item) => ['Pending', 'Verification Pending', 'Overdue'].includes(item.status))
        .reduce((sum, item) => sum + item.amount, 0)
      const monthlyIncome = occupied.reduce((sum, item) => sum + (item.monthlyRent || 0), 0)
      const tenants = new Set(properties.map((item) => item.tenantId).filter(Boolean))
      const upcomingExpiry = agreements.filter((item) => {
        if (!['Active', 'Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(item.status)) return false
        const days = (new Date(item.endDate) - new Date()) / 86400000
        return days > -1 && days < 120
      })
      const fin = finRes?.data || {}
      const expenseBreakdown = Array.isArray(fin.expenses) ? fin.expenses : []
      const ownerExpenseTotal = Number(fin.total_expenses || 0)

      const recentActivity = [
        ...enquiriesItems.slice(0, 2).map((e) => ({
          id: `act-enq-${e.id}`,
          title: e.type,
          description: `${e.name} enquired about ${e.property?.title || 'a property'}`,
          at: e.createdAt,
        })),
        ...payments.slice(0, 2).map((p) => ({
          id: `act-pay-${p.id}`,
          title: `Rent payment (${p.status})`,
          description: `${p.property?.title || 'Property'} · ₹${p.amount.toLocaleString('en-IN')}`,
          at: p.createdAt || p.paymentDate,
        })),
        ...maintenanceItems.slice(0, 2).map((m) => ({
          id: `act-mnt-${m.id}`,
          title: `Maintenance · ${m.category}`,
          description: m.title,
          at: m.submittedAt,
        })),
      ].slice(0, 5)

      return ok({
        stats: {
          totalProperties: properties.length,
          available: properties.filter((item) => item.status === 'Available').length,
          occupied: occupied.length,
          sold: properties.filter((item) => item.status === 'Sold').length,
          monthlyIncome,
          pendingRent,
          totalTenants: tenants.size,
          newEnquiries: enquiriesItems.filter((item) => item.status === 'New').length,
          maintenanceOpen: maintenanceItems.filter((item) => !['Completed', 'Rejected'].includes(item.status)).length,
          expiringAgreements: upcomingExpiry.length,
          occupancyRate: properties.length ? Math.round((occupied.length / properties.length) * 100) : 0,
        },
        charts: {
          revenue: Array.isArray(fin.monthly) ? fin.monthly : [],
          occupancy: Array.isArray(fin.occupancy) ? fin.occupancy : [],
          expenses: expenseBreakdown,
          expenseTotal: ownerExpenseTotal,
        },
        recentActivity,
        recentEnquiries: enquiriesItems.slice(0, 4),
        pendingPayments: payments.filter((item) => item.status === 'Verification Pending').slice(0, 4),
        upcomingExpiry,
        aiInsights: properties.slice(0, 2).map((p, idx) => ({
          id: `ai-${p.id}`,
          propertyId: p.id,
          property: p,
          title: p.title,
          category: idx === 0 ? 'Plumbing' : 'Electrical',
          riskLevel: idx === 0 ? 'Moderate' : 'Low',
          riskScore: idx === 0 ? 48 : 22,
          recommendation: 'Routine preventive check recommended.',
        })),
        properties,
      })
    } catch {
      // Fallback handled below
    }
  }
  await delay(180)
  const db = getDb()
  const properties = db.properties.filter((item) => item.ownerId === ownerId)
  const occupied = properties.filter((item) => item.status === 'Occupied')
  const payments = db.payments.filter((item) => item.ownerId === ownerId)
  const pendingRent = payments
    .filter((item) => ['Pending', 'Verification Pending', 'Overdue'].includes(item.status))
    .reduce((sum, item) => sum + item.amount, 0)
  const monthlyIncome = occupied.reduce((sum, item) => sum + (item.monthlyRent || 0), 0)
  const enquiriesItems = db.enquiries.filter((item) => item.ownerId === ownerId)
  const maintenanceItems = db.maintenance.filter((item) => item.ownerId === ownerId)
  const agreements = db.agreements.filter((item) => item.ownerId === ownerId)
  const tenants = new Set(properties.map((item) => item.tenantId).filter(Boolean))
  const upcomingExpiry = agreements.filter((item) => {
    const days = (new Date(item.endDate) - new Date()) / 86400000
    return days > -1 && days < 120
  })
  const occupiedCount = occupied.length
  return ok({
    stats: {
      totalProperties: properties.length,
      available: properties.filter((item) => item.status === 'Available').length,
      occupied: occupiedCount,
      sold: properties.filter((item) => item.status === 'Sold').length,
      monthlyIncome,
      pendingRent,
      totalTenants: tenants.size,
      newEnquiries: enquiriesItems.filter((item) => item.status === 'New').length,
      maintenanceOpen: maintenanceItems.filter((item) => !['Completed', 'Rejected'].includes(item.status)).length,
      expiringAgreements: upcomingExpiry.length,
      occupancyRate: properties.length ? Math.round((occupiedCount / properties.length) * 100) : 0,
    },
    charts: {
      revenue: ownerMonthlyRevenue,
      occupancy: ownerOccupancyTrend,
      expenses: ownerExpenseBreakdown,
      expenseTotal: ownerExpenseBreakdown.reduce((sum, item) => sum + item.value, 0),
    },
    recentActivity: [...db.activity].slice(0, 5),
    recentEnquiries: enquiriesItems
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 4)
      .map((enquiry) => ({ ...enquiry, property: properties.find((item) => item.id === enquiry.propertyId) })),
    pendingPayments: payments.filter((item) => item.status === 'Verification Pending').slice(0, 4),
    upcomingExpiry,
    aiInsights: maintenancePredictions.filter((prediction) => properties.some((item) => item.id === prediction.propertyId)),
    properties,
  })
}

export async function getTenantDashboard(tenantId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [tenancyRes, payRes, maintRes, notifRes, savedRes, rentalsRes] = await Promise.all([
        getActiveTenancy(tenantId),
        listPayments({ tenantId }),
        listMaintenance({ tenantId }),
        listNotifications(tenantId, { unreadOnly: true }),
        getSavedProperties(tenantId),
        listProperties({ publicOnly: true, purpose: 'Rent' }),
      ])
      const tenancy = tenancyRes?.data
      const property = tenancy?.property || null
      const agreement = tenancy?.agreement || null
      const payments = payRes?.data || []
      const maintenance = maintRes?.data || []
      const notifications = notifRes?.data || []
      const savedProperties = savedRes?.data || []
      const recentRentals = (rentalsRes?.data || []).slice(0, 6)
      return ok({
        property,
        agreement,
        payments,
        pendingPayment: payments.find((item) => ['Pending', 'Verification Pending', 'Overdue', 'Rejected'].includes(item.status)),
        maintenance,
        openMaintenance: maintenance.filter((item) => !['Completed', 'Rejected'].includes(item.status)).length,
        notifications,
        savedProperties,
        recentRentals,
        stats: {
          monthlyRent: Number(tenancy?.contract?.monthly_rent || property?.monthlyRent || agreement?.monthlyRent || 0),
          dueDay: Number(tenancy?.contract?.rent_due_day || property?.rentDueDay || agreement?.rentDueDay || 5),
          paymentStatus: payments[0]?.status || '—',
          deposit: Number(tenancy?.contract?.security_deposit || agreement?.securityDeposit || property?.securityDeposit || 0),
          agreementEnd: tenancy?.contract?.end_date || agreement?.endDate || '',
        },
      })
    } catch {}
  }
  await delay(160)
  const db = getDb()
  const user = db.users.find((item) => item.id === tenantId)
  if (!user) return ok(null)
  const property = db.properties.find((item) => item.id === user.activePropertyId)
  const agreement = db.agreements.find(
    (item) => item.tenantId === tenantId && ['Active', 'Pending Signatures', 'Pending Tenant Review'].includes(item.status),
  )
  const payments = db.payments.filter((item) => item.tenantId === tenantId).sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate))
  const maintenance = db.maintenance.filter((item) => item.tenantId === tenantId)
  const notifications = db.notifications.filter((item) => item.userId === tenantId && !item.read)
  return ok({
    property,
    agreement,
    payments,
    pendingPayment: payments.find((item) => ['Pending', 'Verification Pending', 'Overdue', 'Rejected'].includes(item.status)),
    maintenance,
    openMaintenance: maintenance.filter((item) => !['Completed', 'Rejected'].includes(item.status)).length,
    notifications,
    savedProperties: (user.savedPropertyIds || []).map((id) => db.properties.find((item) => item.id === id)).filter(Boolean),
    recentRentals: db.properties
      .filter((item) => item.approvalStatus === 'Approved' && item.status === 'Available' && ['Rent', 'Sale & Rent'].includes(item.purpose))
      .slice(0, 6),
    stats: {
      monthlyRent: property?.monthlyRent || agreement?.monthlyRent || 0,
      dueDay: property?.rentDueDay || agreement?.rentDueDay || 5,
      paymentStatus: payments[0]?.status || '—',
      deposit: agreement?.securityDeposit || property?.securityDeposit || 0,
      agreementEnd: agreement?.endDate || '',
    },
  })
}

export async function getBuyerDashboard(buyerId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [savedRes, enqRes, propsRes] = await Promise.all([
        getSavedProperties(buyerId),
        listEnquiries({ userId: buyerId }),
        listProperties({ publicOnly: true, purpose: 'Sale' }),
      ])
      const savedProperties = savedRes?.data || []
      const enquiries = enqRes?.data || []
      const recentProperties = (propsRes?.data || []).slice(0, 3)
      return ok({
        savedProperties,
        enquiries,
        visits: enquiries.filter((item) => item.visitDate),
        recentProperties,
        stats: {
          saved: savedProperties.length,
          activeEnquiries: enquiries.filter((item) => !['Closed', 'Rejected'].includes(item.status)).length,
          scheduledVisits: enquiries.filter((item) => item.visitDate && !['Closed', 'Rejected'].includes(item.status)).length,
        },
      })
    } catch {}
  }
  await delay(160)
  const db = getDb()
  const user = db.users.find((item) => item.id === buyerId)
  const saved = (user?.savedPropertyIds || []).map((id) => db.properties.find((item) => item.id === id)).filter(Boolean)
  const enquiries = db.enquiries.filter((item) => item.userId === buyerId)
  return ok({
    savedProperties: saved,
    enquiries,
    visits: enquiries.filter((item) => item.visitDate),
    recentProperties: db.properties
      .filter((item) => item.approvalStatus === 'Approved' && item.status !== 'Sold')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 3),
    stats: {
      saved: saved.length,
      activeEnquiries: enquiries.filter((item) => !['Closed', 'Rejected'].includes(item.status)).length,
      scheduledVisits: enquiries.filter((item) => item.visitDate && !['Closed', 'Rejected'].includes(item.status)).length,
    },
  })
}

export async function getFinanceReport(ownerId, months = 12) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [finRes, payRes, propsRes] = await Promise.all([
        apiClient.get('/analytics/owner/finance-report', { params: { months } }),
        listPayments({ ownerId }),
        listProperties({ ownerId }),
      ])
      const fin = finRes?.data || {}
      const payments = payRes?.data || []
      const properties = propsRes?.data || []
      const monthly = (fin.monthly || []).map((row) => ({
        month: row.month,
        income: Number(row.income || 0),
        expenses: Number(row.expenses || 0),
        net: Number(row.net ?? Number(row.income || 0) - Number(row.expenses || 0)),
      }))
      const propertyProfit = (fin.property_profit || []).map((p) => {
        const inc = Number(p.income || 0)
        const exp = Number(p.expenses || 0)
        return {
          property: p.property || p.title,
          income: inc,
          expenses: exp,
          profit: Number(p.profit ?? inc - exp),
        }
      })
      const occupancy = (fin.occupancy || []).map((o) => ({
        month: o.month,
        occupied: Number(o.occupied || 0),
        total: Number(o.total || 0),
        occupancy: Number(o.occupancy || 0),
      }))
      return ok({
        monthly,
        expenses: (fin.expenses || []).map((e) => ({ name: e.name, value: Number(e.value || 0) })),
        propertyProfit,
        occupancy,
        totalIncome: Number(fin.total_income || 0),
        totalExpenses: Number(fin.total_expenses || 0),
        netIncome: Number(fin.net_income || 0),
        saleIncome: Number(fin.sale_income || 0),
        payments,
        properties,
        counts: { properties: properties.length, months: monthly.length },
      })
    } catch {}
  }
  await delay(170)
  const db = getDb()
  const payments = db.payments.filter((item) => item.ownerId === ownerId)
  const totalIncome = ownerMonthlyRevenue.reduce((sum, item) => sum + item.income, 0)
  const totalExpenses = ownerMonthlyRevenue.reduce((sum, item) => sum + item.expenses, 0)
  return ok({
    monthly: ownerMonthlyRevenue,
    expenses: ownerExpenseBreakdown,
    propertyProfit: propertyWiseIncome,
    occupancy: ownerOccupancyTrend,
    totalIncome,
    totalExpenses,
    netIncome: totalIncome - totalExpenses,
    payments,
    properties: db.properties.filter((item) => item.ownerId === ownerId),
    counts: { properties: db.properties.filter((item) => item.ownerId === ownerId).length, months: ownerMonthlyRevenue.length },
  })
}

export async function getPaymentTrendForOwner(ownerId) {
  const res = await listPayments({ ownerId })
  const payments = (res?.data || []).filter((item) => item.status === 'Paid')
  return payments.reduce((acc, payment) => {
    const key = monthKey(payment.dueDate)
    const current = acc.find((item) => item.key === key)
    if (current) current.amount += payment.amount
    else acc.push({ key, amount: payment.amount })
    return acc
  }, [])
}
