import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { getSavedProperties, toggleFavourite } from '../../services/userService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import PropertyGrid from '../../components/property/PropertyGrid'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import LoadingState from '../../components/common/LoadingState'
import { notify } from '../../components/common/Toast'

export default function SavedProperties() {
  usePageTitle('Saved properties')
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [refreshKey, setRefreshKey] = useState(0)
  const { data: properties = [], loading } = useApi(() => getSavedProperties(user.id), [user.id, refreshKey])

  const remove = async (property) => {
    const response = await toggleFavourite(user.id, property.id)
    if (response.success) {
      await refreshUser()
      notify.success('Removed from saved', response.message)
      setRefreshKey((value) => value + 1)
    }
  }

  return (
    <div>
      <PageHeader
        title="Saved properties"
        subtitle="Your shortlist of approved homes and commercial spaces."
        breadcrumbs={[{ label: 'Buyer', href: '/user/dashboard' }, { label: 'Saved properties' }]}
        actions={<Button onClick={() => navigate('/user/discover')}>Discover more</Button>}
      />
      {loading ? (
        <LoadingState variant="cards" rows={3} />
      ) : properties.length ? (
        <PropertyGrid
          properties={properties}
          hrefFor={(property) => `/user/properties/${property.id}`}
          savedIds={properties.map((property) => property.id)}
          onSave={remove}
        />
      ) : (
        <div className="card">
          <EmptyState
            icon={Heart}
            title="Your shortlist is empty"
            description="Tap the heart on any property card to save it here for comparison."
            action={<Button onClick={() => navigate('/user/discover')}>Browse properties</Button>}
          />
        </div>
      )}
    </div>
  )
}
