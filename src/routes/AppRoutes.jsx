import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import PublicLayout from '../layouts/PublicLayout'
import AdminLayout from '../layouts/AdminLayout'
import OwnerLayout from '../layouts/OwnerLayout'
import UserLayout from '../layouts/UserLayout'
import ProtectedRoute, { PublicOnlyRoute } from './ProtectedRoute'
import RoleRoute from './RoleRoute'
import TenancyRoute from './TenancyRoute'
import BrandLogo from '../components/common/BrandLogo'

const Home = lazy(() => import('../pages/public/Home'))
const PublicProperties = lazy(() => import('../pages/public/Properties'))
const PublicPropertyDetails = lazy(() => import('../pages/public/PropertyDetailsPage'))
const About = lazy(() => import('../pages/public/About'))
const Contact = lazy(() => import('../pages/public/Contact'))
const Login = lazy(() => import('../pages/public/Login'))
const Register = lazy(() => import('../pages/public/Register'))
const ResetPassword = lazy(() => import('../pages/public/ResetPassword'))

const AdminDashboard = lazy(() => import('../pages/admin/Dashboard'))
const AdminUsers = lazy(() => import('../pages/admin/UserManagement'))
const AdminProperties = lazy(() => import('../pages/admin/PropertyManagement'))
const AdminEnquiries = lazy(() => import('../pages/admin/EnquiriesReports'))
const AdminPayments = lazy(() => import('../pages/admin/PaymentMonitoring'))
const AdminAnalytics = lazy(() => import('../pages/admin/AnalyticsReports'))
const AdminStorage = lazy(() => import('../pages/admin/StorageManagement'))
const AdminSettings = lazy(() => import('../pages/admin/Settings'))

const OwnerDashboard = lazy(() => import('../pages/owner/Dashboard'))
const OwnerProperties = lazy(() => import('../pages/owner/MyProperties'))
const OwnerAddProperty = lazy(() => import('../pages/owner/AddProperty'))
const OwnerEditProperty = lazy(() => import('../pages/owner/EditProperty'))
const OwnerPropertyDetail = lazy(() => import('../pages/owner/PropertyDetail'))
const OwnerTenants = lazy(() => import('../pages/owner/TenantsBuyers'))
const OwnerEnquiries = lazy(() => import('../pages/owner/Enquiries'))
const OwnerPayments = lazy(() => import('../pages/owner/RentPayments'))
const OwnerMaintenance = lazy(() => import('../pages/owner/Maintenance'))
const OwnerInspections = lazy(() => import('../pages/owner/Inspections'))
const OwnerDocuments = lazy(() => import('../pages/owner/Documents'))
const OwnerAgreements = lazy(() => import('../pages/owner/Agreements'))
const OwnerFinance = lazy(() => import('../pages/owner/Finance'))
const OwnerSettings = lazy(() => import('../pages/owner/Settings'))
const OwnerRentalManagement = lazy(() => import('../pages/owner/RentalManagement'))

const UserDashboard = lazy(() => import('../pages/user/Dashboard'))
const UserDiscover = lazy(() => import('../pages/user/Discover'))
const UserPropertyDetail = lazy(() => import('../pages/user/PropertyDetail'))
const UserMyProperty = lazy(() => import('../pages/user/MyProperty'))
const UserMyRentals = lazy(() => import('../pages/user/MyRentals'))
const UserEnquiries = lazy(() => import('../pages/user/Enquiries'))
const UserPayments = lazy(() => import('../pages/user/RentPayments'))
const UserMaintenance = lazy(() => import('../pages/user/Maintenance'))
const UserDocuments = lazy(() => import('../pages/user/Documents'))
const UserSaved = lazy(() => import('../pages/user/SavedProperties'))
const UserSettings = lazy(() => import('../pages/user/Settings'))

const VisitsPage = lazy(() => import('../pages/purchase/VisitsPage'))
const PurchaseWorkspace = lazy(() => import('../pages/purchase/PurchaseWorkspace'))

const Unauthorized = lazy(() => import('../pages/errors/Unauthorized'))
const NotFound = lazy(() => import('../pages/errors/NotFound'))

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-app">
      <div className="text-center">
        <BrandLogo className="mx-auto h-14 w-14" />
        <div className="relative mx-auto mt-3 h-9 w-9">
          <div className="absolute inset-0 rounded-full border-2 border-line" />
          <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-accent" />
        </div>
        <p className="mt-3 text-xs font-medium text-muted">Loading workspace…</p>
      </div>
    </div>
  )
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="/properties" element={<PublicProperties />} />
          <Route path="/properties/:id" element={<PublicPropertyDetails />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
        </Route>

        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/forgot-password" element={<PublicOnlyRoute><Login initialForgotOpen /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
        <Route path="/reset-password" element={<PublicOnlyRoute><ResetPassword /></PublicOnlyRoute>} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <RoleRoute roles={['admin']}>
                <AdminLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="properties" element={<AdminProperties />} />
          <Route path="enquiries" element={<AdminEnquiries />} />
          <Route path="payments" element={<AdminPayments />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="storage" element={<AdminStorage />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        <Route
          path="/owner"
          element={
            <ProtectedRoute>
              <RoleRoute roles={['owner']}>
                <OwnerLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/owner/dashboard" replace />} />
          <Route path="dashboard" element={<OwnerDashboard />} />
          <Route path="properties" element={<OwnerProperties />} />
          <Route path="properties/new" element={<OwnerAddProperty />} />
          <Route path="properties/:id" element={<OwnerPropertyDetail />} />
          <Route path="properties/:id/edit" element={<OwnerEditProperty />} />
          <Route path="tenants" element={<OwnerTenants />} />
          <Route path="enquiries" element={<OwnerEnquiries />} />
          <Route path="visits" element={<VisitsPage roleMode="owner" />} />
          <Route path="purchases" element={<PurchaseWorkspace roleMode="owner" section="purchases" />} />
          <Route path="sale-agreements" element={<PurchaseWorkspace roleMode="owner" section="agreements" />} />
          <Route path="signatures" element={<PurchaseWorkspace roleMode="owner" section="signatures" />} />
          <Route path="purchase-payments" element={<PurchaseWorkspace roleMode="owner" section="payments" />} />
          <Route path="registration" element={<PurchaseWorkspace roleMode="owner" section="registration" />} />
          <Route path="sales-history" element={<PurchaseWorkspace roleMode="owner" section="history" />} />
          <Route path="payments" element={<OwnerPayments />} />
          <Route path="maintenance" element={<OwnerMaintenance />} />
          <Route path="inspections" element={<OwnerInspections />} />
          <Route path="documents" element={<OwnerDocuments />} />
          <Route path="agreements" element={<OwnerAgreements />} />
          <Route path="finance" element={<OwnerFinance />} />
          <Route path="rental-management" element={<OwnerRentalManagement />} />
          <Route path="settings" element={<OwnerSettings />} />
        </Route>

        <Route
          path="/user"
          element={
            <ProtectedRoute>
              <RoleRoute roles={['tenant', 'buyer']}>
                <UserLayout />
              </RoleRoute>
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/user/dashboard" replace />} />
          <Route path="dashboard" element={<UserDashboard />} />
          <Route path="discover" element={<UserDiscover />} />
          <Route path="properties/:id" element={<UserPropertyDetail />} />
          <Route path="my-property" element={<UserMyProperty />} />
          <Route path="rentals" element={<UserMyRentals />} />
          <Route path="enquiries" element={<UserEnquiries />} />
          <Route path="visits" element={<VisitsPage roleMode="buyer" />} />
          <Route path="purchases" element={<PurchaseWorkspace roleMode="buyer" section="purchases" />} />
          <Route path="sale-agreements" element={<PurchaseWorkspace roleMode="buyer" section="agreements" />} />
          <Route path="signatures" element={<PurchaseWorkspace roleMode="buyer" section="signatures" />} />
          <Route path="purchase-payments" element={<PurchaseWorkspace roleMode="buyer" section="payments" />} />
          <Route path="registration" element={<PurchaseWorkspace roleMode="buyer" section="registration" />} />
          <Route path="purchase-history" element={<PurchaseWorkspace roleMode="buyer" section="history" />} />
          <Route path="saved" element={<UserSaved />} />
          <Route path="payments" element={<TenancyRoute><UserPayments /></TenancyRoute>} />
          <Route path="maintenance" element={<TenancyRoute><UserMaintenance /></TenancyRoute>} />
          <Route path="documents" element={<UserDocuments />} />
          <Route path="settings" element={<UserSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
