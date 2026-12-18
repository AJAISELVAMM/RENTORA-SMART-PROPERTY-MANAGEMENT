import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

// Buyer-only accounts must not access tenant rent or maintenance pages unless
// an active rental relationship exists on the account.
export default function TenancyRoute({ children }) {
  const { user } = useAuth()
  if (user?.role === 'buyer' && !user?.activePropertyId) {
    return <Navigate to="/user/dashboard" replace />
  }
  return children
}
