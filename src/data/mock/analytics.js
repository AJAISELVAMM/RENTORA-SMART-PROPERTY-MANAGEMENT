export const monthlyUserGrowth = [
  { month: 'Jan', users: 180, owners: 42, tenants: 96, buyers: 42 },
  { month: 'Feb', users: 208, owners: 49, tenants: 109, buyers: 50 },
  { month: 'Mar', users: 246, owners: 58, tenants: 128, buyers: 60 },
  { month: 'Apr', users: 271, owners: 64, tenants: 141, buyers: 66 },
  { month: 'May', users: 318, owners: 76, tenants: 165, buyers: 77 },
  { month: 'Jun', users: 354, owners: 84, tenants: 184, buyers: 86 },
  { month: 'Jul', users: 396, owners: 94, tenants: 207, buyers: 95 },
  { month: 'Aug', users: 441, owners: 105, tenants: 232, buyers: 104 },
  { month: 'Sep', users: 489, owners: 117, tenants: 256, buyers: 116 },
  { month: 'Oct', users: 536, owners: 128, tenants: 280, buyers: 128 },
  { month: 'Nov', users: 587, owners: 141, tenants: 306, buyers: 140 },
  { month: 'Dec', users: 624, owners: 149, tenants: 326, buyers: 149 },
]

export const monthlyListings = [
  { month: 'Jan', listings: 18, approved: 14, pending: 3 },
  { month: 'Feb', listings: 24, approved: 19, pending: 4 },
  { month: 'Mar', listings: 31, approved: 25, pending: 5 },
  { month: 'Apr', listings: 27, approved: 22, pending: 4 },
  { month: 'May', listings: 39, approved: 31, pending: 6 },
  { month: 'Jun', listings: 35, approved: 29, pending: 4 },
  { month: 'Jul', listings: 44, approved: 36, pending: 6 },
  { month: 'Aug', listings: 48, approved: 40, pending: 5 },
  { month: 'Sep', listings: 41, approved: 34, pending: 6 },
  { month: 'Oct', listings: 52, approved: 43, pending: 7 },
  { month: 'Nov', listings: 46, approved: 38, pending: 6 },
  { month: 'Dec', listings: 38, approved: 29, pending: 7 },
]

export const categoryDistribution = [
  { name: 'Residential', value: 58, color: '#1d4ed8' },
  { name: 'Commercial', value: 22, color: '#0f766e' },
  { name: 'Industrial', value: 9, color: '#b45309' },
  { name: 'PG / Hostel', value: 7, color: '#7c3aed' },
  { name: 'Other', value: 4, color: '#64748b' },
]

export const rentVsSale = [
  { name: 'For Rent', value: 62, color: '#2563eb' },
  { name: 'For Sale', value: 38, color: '#0f766e' },
]

export const monthlyActivity = [
  { month: 'Jul', enquiries: 168, maintenance: 34, payments: 112 },
  { month: 'Aug', enquiries: 194, maintenance: 41, payments: 128 },
  { month: 'Sep', enquiries: 181, maintenance: 36, payments: 121 },
  { month: 'Oct', enquiries: 226, maintenance: 47, payments: 143 },
  { month: 'Nov', enquiries: 243, maintenance: 39, payments: 156 },
  { month: 'Dec', enquiries: 198, maintenance: 45, payments: 139 },
]

export const enquiryConversion = [
  { stage: 'Enquiries', count: 1280 },
  { stage: 'Contacted', count: 892 },
  { stage: 'Visits', count: 418 },
  { stage: 'Negotiation', count: 206 },
  { stage: 'Closed', count: 121 },
]

export const paymentStatusDistribution = [
  { name: 'Paid', value: 68, color: '#15803d' },
  { name: 'Verification Pending', value: 14, color: '#d97706' },
  { name: 'Pending', value: 11, color: '#64748b' },
  { name: 'Overdue', value: 4, color: '#dc2626' },
  { name: 'Rejected', value: 3, color: '#be123c' },
]

export const ownerMonthlyRevenue = [
  { month: 'Jan', income: 142000, expenses: 18400 },
  { month: 'Feb', income: 142000, expenses: 12300 },
  { month: 'Mar', income: 154000, expenses: 26800 },
  { month: 'Apr', income: 154000, expenses: 14100 },
  { month: 'May', income: 154000, expenses: 21600 },
  { month: 'Jun', income: 169000, expenses: 19800 },
  { month: 'Jul', income: 169000, expenses: 24200 },
  { month: 'Aug', income: 193000, expenses: 17800 },
  { month: 'Sep', income: 193000, expenses: 28100 },
  { month: 'Oct', income: 193000, expenses: 16500 },
  { month: 'Nov', income: 193000, expenses: 22100 },
  { month: 'Dec', income: 217000, expenses: 19400 },
]

export const ownerExpenseBreakdown = [
  { name: 'Maintenance & repairs', value: 86400, color: '#0f766e' },
  { name: 'Property tax', value: 41200, color: '#1d4ed8' },
  { name: 'Insurance', value: 18600, color: '#7c3aed' },
  { name: 'Utilities & common area', value: 32400, color: '#b45309' },
  { name: 'Vendor services', value: 25300, color: '#64748b' },
]

export const ownerOccupancyTrend = [
  { month: 'Jul', occupancy: 67 },
  { month: 'Aug', occupancy: 67 },
  { month: 'Sep', occupancy: 75 },
  { month: 'Oct', occupancy: 75 },
  { month: 'Nov', occupancy: 83 },
  { month: 'Dec', occupancy: 83 },
]

export const propertyWiseIncome = [
  { property: 'Velachery 2 BHK', income: 288000, expenses: 31400, profit: 256600 },
  { property: 'Guindy Office', income: 900000, expenses: 96800, profit: 803200 },
  { property: 'T. Nagar Shop', income: 660000, expenses: 38200, profit: 621800 },
  { property: 'Ooty Villa', income: 0, expenses: 24800, profit: -24800 },
]

export const adminKpis = {
  totalUsers: 624,
  totalOwners: 149,
  totalTenants: 326,
  totalBuyers: 149,
  pendingApprovals: 2,
  totalComplaints: 5,
  monthlyActive: 487,
  newUsersThisMonth: 37,
}
