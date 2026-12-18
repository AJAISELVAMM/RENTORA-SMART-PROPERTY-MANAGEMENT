import {
  LayoutDashboard,
  Users,
  Building2,
  MessageSquareWarning,
  CreditCard,
  ChartNoAxesCombined,
  HardDrive,
  Settings,
  UserRound,
  MessageSquare,
  Wrench,
  FileText,
  Landmark,
  Compass,
  Home,
  HeartHandshake,
  CalendarCheck,
  Sparkles,
  PenTool,
  FileCheck2,
  ClipboardCheck,
  History,
  BadgeIndianRupee,
  KeyRound,
} from 'lucide-react'

export const adminNav = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'User Management', to: '/admin/users', icon: Users },
  { label: 'Property Management', to: '/admin/properties', icon: Building2 },
  { label: 'Enquiries & Reports', to: '/admin/enquiries', icon: MessageSquareWarning },
  { label: 'Payment Monitoring', to: '/admin/payments', icon: CreditCard },
  { label: 'Analytics & Reports', to: '/admin/analytics', icon: ChartNoAxesCombined },
  { label: 'Storage Management', to: '/admin/storage', icon: HardDrive },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
]

export const ownerNav = [
  { label: 'Dashboard', to: '/owner/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'My Properties', to: '/owner/properties', icon: Building2, prefix: true },
  { label: 'Rental Management', to: '/owner/rental-management', icon: KeyRound },
  { label: 'Tenants & Buyers', to: '/owner/tenants', icon: Users },
  { label: 'Enquiries', to: '/owner/enquiries', icon: MessageSquare },
  { label: 'Visit Requests', to: '/owner/visits', icon: CalendarCheck },
  { label: 'Purchase Offers', to: '/owner/purchases', icon: BadgeIndianRupee },
  { label: 'Sale Agreements', to: '/owner/sale-agreements', icon: FileCheck2 },
  { label: 'E-Signatures', to: '/owner/signatures', icon: PenTool },
  { label: 'Payment Verification', to: '/owner/purchase-payments', icon: CreditCard },
  { label: 'Registration Management', to: '/owner/registration', icon: ClipboardCheck },
  { label: 'Sales History', to: '/owner/sales-history', icon: History },
  { label: 'Rent & Payments', to: '/owner/payments', icon: CreditCard },
  { label: 'Maintenance', to: '/owner/maintenance', icon: Wrench },
  { label: 'Documents', to: '/owner/documents', icon: FileText },
  { label: 'Finance & Reports', to: '/owner/finance', icon: Landmark },
  { label: 'Settings', to: '/owner/settings', icon: Settings },
]

export const tenantNav = [
  { label: 'Dashboard', to: '/user/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Discover Properties', to: '/user/discover', icon: Compass },
  { label: 'My Rentals', to: '/user/rentals', icon: KeyRound },
  { label: 'My Property', to: '/user/my-property', icon: Home },
  { label: 'Enquiries', to: '/user/enquiries', icon: MessageSquare },
  { label: 'Rent & Payments', to: '/user/payments', icon: CreditCard },
  { label: 'Maintenance', to: '/user/maintenance', icon: Wrench },
  { label: 'Documents', to: '/user/documents', icon: FileText },
  { label: 'Settings', to: '/user/settings', icon: Settings },
]

export const buyerNav = [
  { label: 'Dashboard', to: '/user/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Discover Properties', to: '/user/discover', icon: Compass },
  { label: 'My Property', to: '/user/my-property', icon: Home },
  { label: 'Enquiries', to: '/user/enquiries', icon: MessageSquare },
  { label: 'My Visits', to: '/user/visits', icon: CalendarCheck },
  { label: 'Purchase Requests', to: '/user/purchases', icon: BadgeIndianRupee },
  { label: 'My Agreements', to: '/user/sale-agreements', icon: FileCheck2 },
  { label: 'E-Signatures', to: '/user/signatures', icon: PenTool },
  { label: 'Payments', to: '/user/purchase-payments', icon: CreditCard },
  { label: 'Registration Tracking', to: '/user/registration', icon: ClipboardCheck },
  { label: 'Purchase History', to: '/user/purchase-history', icon: History },
  { label: 'Saved Properties', to: '/user/saved', icon: HeartHandshake },
  { label: 'Documents', to: '/user/documents', icon: FileText },
  { label: 'Settings', to: '/user/settings', icon: Settings },
]

export function navForRole(role, options = {}) {
  if (role === 'admin') return adminNav
  if (role === 'owner') return ownerNav
  if (role === 'tenant') return tenantNav
  if (role === 'buyer') return options.hasTenancy ? tenantNav : buyerNav
  return []
}

export function mobileNavForRole(role, options = {}) {
  if (role === 'admin') {
    return [adminNav[0], adminNav[1], adminNav[2], adminNav[5]]
  }
  if (role === 'owner') {
    return [ownerNav[0], ownerNav[1], ownerNav[4], ownerNav[5]]
  }
  if (role === 'tenant') {
    return [tenantNav[0], tenantNav[1], tenantNav[3], tenantNav[4]]
  }
  return [buyerNav[0], buyerNav[1], buyerNav[3], buyerNav[4]]
}

export const notificationsRouteMap = {
  admin: '/admin/dashboard',
  owner: '/owner/dashboard',
  tenant: '/user/dashboard',
  buyer: '/user/dashboard',
}

export const roleMeta = {
  admin: { label: 'Platform Admin', color: '#60a5fa' },
  owner: { label: 'Property Owner', color: '#34d399' },
  tenant: { label: 'Tenant', color: '#f472b6' },
  buyer: { label: 'Buyer', color: '#93c5fd' },
}

export const quickSearchLinks = {
  admin: [
    { label: 'Review pending properties', to: '/admin/properties', icon: Building2 },
    { label: 'Manage users', to: '/admin/users', icon: Users },
    { label: 'Payment monitoring', to: '/admin/payments', icon: CreditCard },
    { label: 'Storage alerts', to: '/admin/storage', icon: HardDrive },
  ],
  owner: [
    { label: 'Add a property', to: '/owner/properties/new', icon: Building2 },
    { label: 'Review agreements', to: '/owner/agreements', icon: FileText },
    { label: 'Verify payments', to: '/owner/payments', icon: CreditCard },
    { label: 'Maintenance requests', to: '/owner/maintenance', icon: Wrench },
    { label: 'AI risk overview', to: '/owner/maintenance?view=ai', icon: Sparkles },
  ],
  tenant: [
    { label: 'Discover rental homes', to: '/user/discover', icon: Compass },
    { label: 'Submit rent payment', to: '/user/payments', icon: CreditCard },
    { label: 'Raise maintenance request', to: '/user/maintenance', icon: Wrench },
    { label: 'Review agreement', to: '/user/documents', icon: FileText },
  ],
  buyer: [
    { label: 'Discover properties', to: '/user/discover', icon: Compass },
    { label: 'Scheduled visits', to: '/user/enquiries', icon: CalendarCheck },
    { label: 'Saved properties', to: '/user/saved', icon: HeartHandshake },
    { label: 'Your documents', to: '/user/documents', icon: FileText },
  ],
}
