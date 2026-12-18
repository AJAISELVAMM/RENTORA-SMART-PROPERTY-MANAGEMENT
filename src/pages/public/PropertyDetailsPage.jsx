import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { getProperty, getSimilarProperties, trackPropertyView } from '../../services/propertyService'
import { toggleFavourite } from '../../services/userService'
import PropertyDetails from '../../components/property/PropertyDetails'
import EnquiryModal from '../../components/property/EnquiryModal'
import Button from '../../components/common/Button'
import ErrorState from '../../components/common/ErrorState'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'
import { notify } from '../../components/common/Toast'

function DetailsSkeleton() {
  return (
    <div className="container-page py-8">
      <div className="skeleton h-4 w-40" />
      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="skeleton h-[420px] w-full rounded-2xl" />
          <div className="mt-3 flex gap-2">
            {Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-16 w-24 rounded-xl" />)}
          </div>
          <div className="skeleton mt-6 h-7 w-2/3" />
          <div className="skeleton mt-2 h-4 w-1/2" />
          <div className="skeleton mt-5 h-24 w-full" />
        </div>
        <div className="skeleton h-80 w-full rounded-2xl" />
      </div>
    </div>
  )
}

export default function PublicPropertyDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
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
    Promise.all([getProperty(id), getSimilarProperties(id, 3)])
      .then(([propertyResponse, similarResponse]) => {
        if (!active) return
        if (!propertyResponse.success || propertyResponse.data.approvalStatus !== 'Approved') {
          setError('This property is unavailable or not published.')
          return
        }
        setProperty(propertyResponse.data)
        setSimilar(similarResponse.data || [])
        trackPropertyView(id)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const isSaved = Boolean(user?.savedPropertyIds?.includes(id))

  const handleSave = async () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    if (!['tenant', 'buyer'].includes(user.role)) {
      notify.info('Saved properties are available to tenant and buyer accounts.', 'Sign in with a tenant or buyer account to use this feature.')
      return
    }
    const response = await toggleFavourite(user.id, id)
    if (response.success) {
      await refreshUser()
      notify.success(response.data.saved ? 'Property saved' : 'Property removed', response.message)
    }
  }

  const handleEnquire = (intent = 'enquiry') => {
    setEnquiryIntent(intent)
    if (!user) {
      navigate('/login', { state: { from: location.pathname, intent: 'enquire' } })
      return
    }
    if (!['tenant', 'buyer'].includes(user.role)) {
      notify.info('Enquiries use a tenant or buyer account', 'Sign in with a tenant or buyer account to contact the owner.')
      return
    }
    setEnquiryOpen(true)
  }

  if (loading) return <DetailsSkeleton />

  if (error || !property) {
    return (
      <div className="container-page py-12">
        <div className="card mx-auto max-w-2xl">
          <ErrorState
            title="Property not available"
            message={error || 'The listing could not be found.'}
          />
          <div className="flex justify-center pb-8">
            <Button variant="secondary" onClick={() => navigate('/properties')}>
              <ArrowLeft className="h-4 w-4" /> Back to properties
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-app">
      <div className="border-b border-line bg-surface">
        <div className="container-page flex items-center justify-between gap-3 py-3.5">
          <Link to="/properties" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted transition hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to all properties
          </Link>
          <span className="hidden items-center gap-1.5 text-[10px] text-muted sm:inline-flex">
            <ShieldAlert className="h-3.5 w-3.5 text-warning" /> Approved listing · verify property details before committing
          </span>
        </div>
      </div>
      <div className="container-page py-6 sm:py-7">
        <PropertyDetails
          property={property}
          similar={similar}
          isSaved={isSaved}
          onToggleSave={handleSave}
          onEnquire={() => handleEnquire('enquiry')}
          onScheduleVisit={() => handleEnquire('visit')}
          variant="public"
          similarHrefFor={(item) => `/properties/${item.id}`}
        />
      </div>
      {user ? (
        <EnquiryModal
          open={enquiryOpen}
          onClose={() => setEnquiryOpen(false)}
          property={property}
          user={user}
          intent={enquiryIntent}
          onSubmitted={() => {}}
        />
      ) : null}
    </div>
  )
}
