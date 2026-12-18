import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { getProperty, getSimilarProperties, trackPropertyView } from '../../services/propertyService'
import { toggleFavourite } from '../../services/userService'
import PropertyDetails from '../../components/property/PropertyDetails'
import EnquiryModal from '../../components/property/EnquiryModal'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import Button from '../../components/common/Button'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'
import { notify } from '../../components/common/Toast'

export default function UserPropertyDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [property, setProperty] = useState(null)
  const [similar, setSimilar] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [enquiryOpen, setEnquiryOpen] = useState(false)
  const [enquiryIntent, setEnquiryIntent] = useState('enquiry')
  usePageTitle(property?.title || 'Property details')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setSimilar([])
    getProperty(id)
      .then((propertyResponse) => {
        if (!active) return
        if (!propertyResponse.success || propertyResponse.data.approvalStatus !== 'Approved') {
          setError('This property is not available or is not published.')
          return
        }
        setProperty(propertyResponse.data)
        trackPropertyView(id)
        getSimilarProperties(id, 3)
          .then((similarResponse) => {
            if (active && similarResponse?.success) setSimilar(similarResponse.data || [])
          })
          .catch(() => {})
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const saved = Boolean(user?.savedPropertyIds?.includes(id))

  const handleSave = async () => {
    const response = await toggleFavourite(user.id, id)
    if (response.success) {
      await refreshUser()
      notify.success(response.data.saved ? 'Saved to shortlist' : 'Removed from saved', response.message)
    } else notify.error('Could not update favourites', response.message)
  }

  if (loading) return <LoadingState message="Loading property details…" />
  if (error || !property) return <ErrorState title="Property not available" message={error} />

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/user/discover" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted transition hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Back to discover</Link>
        <span className="inline-flex items-center gap-1.5 text-[9.5px] text-muted"><ShieldAlert className="h-3.5 w-3.5 text-warning" /> Approved listing · verify details before committing</span>
      </div>
      <PropertyDetails
        property={property}
        similar={similar}
        isSaved={saved}
        onToggleSave={handleSave}
        onEnquire={() => { setEnquiryIntent('enquiry'); setEnquiryOpen(true) }}
        onScheduleVisit={() => { setEnquiryIntent('visit'); setEnquiryOpen(true) }}
        variant="user"
        similarHrefFor={(item) => `/user/properties/${item.id}`}
      />
      <EnquiryModal open={enquiryOpen} onClose={() => setEnquiryOpen(false)} property={property} user={user} intent={enquiryIntent} />
      <div className="mt-6 flex justify-center sm:hidden">
        <Button variant="secondary" onClick={() => navigate('/user/discover')}>Back to search</Button>
      </div>
    </div>
  )
}
