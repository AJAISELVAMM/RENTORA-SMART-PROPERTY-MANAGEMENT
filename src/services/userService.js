import { delay, fail, getDb, ok, sanitizeUser } from './api'
import { writeDb } from '../utils/storage'
import apiClient from './http'
import { listProperties, mapBackendProperty } from './propertyService'

export async function listUsers({ role, search = '', status = 'all', verified = 'all', sort = 'newest' } = {}) {
  await delay()
  const db = getDb()
  let users = db.users.filter((user) => user.role !== 'admin')
  if (role && role !== 'all') users = users.filter((user) => user.role === role)
  if (status !== 'all') users = users.filter((user) => user.status === status)
  if (verified !== 'all') users = users.filter((user) => String(user.verified) === String(verified))
  if (search) {
    const q = search.toLowerCase()
    users = users.filter(
      (user) =>
        user.name.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        user.phone.includes(search) ||
        user.city?.toLowerCase().includes(q),
    )
  }
  const sorters = {
    newest: (a, b) => new Date(b.joinedAt) - new Date(a.joinedAt),
    oldest: (a, b) => new Date(a.joinedAt) - new Date(b.joinedAt),
    name: (a, b) => a.name.localeCompare(b.name),
    active: (a, b) => new Date(b.lastActive) - new Date(a.lastActive),
  }
  users = [...users].sort(sorters[sort] || sorters.newest)
  return ok(users.map(sanitizeUser), `${users.length} users loaded.`)
}

export async function getUser(id) {
  await delay()
  const db = getDb()
  const user = db.users.find((item) => item.id === id)
  if (!user) return fail('User not found.', 'NOT_FOUND')
  const properties =
    user.role === 'owner'
      ? db.properties.filter((property) => property.ownerId === id)
      : db.properties.filter((property) => property.tenantId === id || property.buyerId === id)
  const enquiries = db.enquiries.filter((enquiry) => enquiry.userId === id || enquiry.ownerId === id)
  const agreements = db.agreements.filter((agreement) => agreement.tenantId === id || agreement.ownerId === id)
  const payments = db.payments.filter((payment) => payment.tenantId === id || payment.buyerId === id || payment.ownerId === id)
  return ok({
    user: sanitizeUser(user),
    properties,
    enquiries,
    agreements,
    payments,
    activity: db.activity.filter((activity) => activity.actor === user.name),
  })
}

export async function setUserStatus(id, status) {
  await delay()
  const db = getDb()
  const user = db.users.find((item) => item.id === id)
  if (!user) return fail('User not found.', 'NOT_FOUND')
  if (user.role === 'admin') return fail('Administrator accounts cannot be blocked from this screen.', 'PROTECTED_ACCOUNT')
  const nextStatus = status || (user.status === 'active' ? 'blocked' : 'active')
  writeDb({
    ...db,
    users: db.users.map((item) => (item.id === id ? { ...item, status: nextStatus } : item)),
  })
  return ok({ ...sanitizeUser(user), status: nextStatus }, `User ${nextStatus === 'active' ? 'unblocked' : 'blocked'} successfully.`)
}

export async function verifyUser(id) {
  await delay()
  const db = getDb()
  const user = db.users.find((item) => item.id === id)
  if (!user) return fail('User not found.', 'NOT_FOUND')
  writeDb({
    ...db,
    users: db.users.map((item) => (item.id === id ? { ...item, verified: true } : item)),
  })
  return ok({ ...sanitizeUser(user), verified: true }, 'User verified successfully.')
}

export async function toggleFavourite(userId, propertyId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const currentRes = await apiClient.get('/favourites')
      const ids = Array.isArray(currentRes?.data) ? currentRes.data : []
      const isSaved = ids.includes(propertyId)
      if (isSaved) {
        await apiClient.delete(`/favourites/${propertyId}`)
      } else {
        await apiClient.post(`/favourites/${propertyId}`)
      }
      const nextIds = isSaved ? ids.filter((id) => id !== propertyId) : [...ids, propertyId]
      return ok(
        { saved: !isSaved, savedPropertyIds: nextIds },
        isSaved ? 'Removed from saved properties.' : 'Saved to your shortlist.',
      )
    } catch (error) {
      return fail(error.message || 'Could not update saved properties.', error.code || 'FAVOURITE_ERROR')
    }
  }
  await delay(120)
  const db = getDb()
  const user = db.users.find((item) => item.id === userId)
  if (!user) return fail('Please sign in to save properties.', 'UNAUTHORIZED')
  const current = new Set(user.savedPropertyIds || [])
  const isSaved = current.has(propertyId)
  if (isSaved) current.delete(propertyId)
  else current.add(propertyId)
  writeDb({
    ...db,
    users: db.users.map((item) => (item.id === userId ? { ...item, savedPropertyIds: [...current] } : item)),
  })
  return ok({ saved: !isSaved, savedPropertyIds: [...current] }, isSaved ? 'Removed from saved properties.' : 'Saved to your properties.')
}

export async function getSavedProperties(userId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [favRes, propRes] = await Promise.all([apiClient.get('/favourites'), listProperties({ publicOnly: true })])
      const ids = new Set(Array.isArray(favRes?.data) ? favRes.data : [])
      const items = (propRes?.data || []).filter((property) => ids.has(property.id))
      return ok(items)
    } catch {
      return ok([])
    }
  }
  await delay()
  const db = getDb()
  const user = db.users.find((item) => item.id === userId)
  const ids = user?.savedPropertyIds || []
  return ok(db.properties.filter((property) => ids.includes(property.id)))
}

export async function getOwnerContacts(ownerId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [propsRes, rentalsRes, agreementsRes, enquiriesRes] = await Promise.all([
        apiClient.get('/properties/my-properties'),
        apiClient.get('/rentals'),
        apiClient.get('/agreements'),
        apiClient.get('/enquiries'),
      ])
      const properties = (propsRes?.data || []).map(mapBackendProperty)
      const rentals = rentalsRes?.data || []
      const agreements = agreementsRes?.data || []
      const enquiries = enquiriesRes?.data || []

      const tenants = rentals.map((r) => {
        const prop = properties.find((p) => p.id === r.property_id) || null
        const ag = agreements.find((a) => a.rental_contract_id === r.id) || null
        return {
          id: r.tenant_id,
          name: r.tenant_summary?.name || 'Tenant',
          email: r.tenant_summary?.email || '',
          phone: r.tenant_summary?.phone || '',
          verified: Boolean(r.tenant_summary?.verified),
          kind: 'Tenant',
          property: prop,
          agreement: ag,
          moveInDate: r.start_date || '',
          moveOutDate: r.end_date || '',
          deposit: Number(r.security_deposit || 0),
        }
      })

      const seenBuyers = new Set()
      const buyers = []
      for (const e of enquiries) {
        if (e.property_summary?.purpose === 'SALE' && e.user_id && !seenBuyers.has(e.user_id)) {
          seenBuyers.add(e.user_id)
          buyers.push({
            id: e.user_id,
            name: e.user_summary?.name || 'Buyer',
            email: e.user_summary?.email || '',
            phone: e.user_summary?.phone || '',
            kind: 'Buyer',
            property: properties.find((p) => p.id === e.property_id) || e.property_summary || null,
            agreement: null,
            enquiryStatus: e.status || '—',
          })
        }
      }
      return ok({ tenants, buyers, properties })
    } catch {}
  }
  await delay()
  const db = getDb()
  const properties = db.properties.filter((property) => property.ownerId === ownerId)
  const propertyIds = new Set(properties.map((property) => property.id))
  const tenantIds = new Set(properties.filter((property) => property.tenantId).map((property) => property.tenantId))
  const agreements = db.agreements.filter((agreement) => agreement.ownerId === ownerId)
  const buyerEnquiryUserIds = new Set(
    db.enquiries
      .filter((enquiry) => enquiry.ownerId === ownerId && enquiry.type === 'Buyer enquiry' && enquiry.userId)
      .map((enquiry) => enquiry.userId),
  )
  const tenants = db.users
    .filter((user) => tenantIds.has(user.id))
    .map((user) => {
      const property = db.properties.find((item) => item.tenantId === user.id && propertyIds.has(item.id))
      const agreement = agreements.find((item) => item.tenantId === user.id)
      return {
        ...sanitizeUser(user),
        kind: 'Tenant',
        property,
        agreement,
        moveInDate: agreement?.startDate || property?.availableFrom || '',
        moveOutDate: agreement?.endDate || '',
        deposit: agreement?.securityDeposit || property?.securityDeposit || 0,
      }
    })
  const buyers = db.users
    .filter((user) => buyerEnquiryUserIds.has(user.id))
    .map((user) => {
      const enquiry = db.enquiries.find((item) => item.userId === user.id && item.ownerId === ownerId)
      return {
        ...sanitizeUser(user),
        kind: 'Buyer',
        property: db.properties.find((property) => property.id === enquiry?.propertyId),
        agreement: null,
        enquiryStatus: enquiry?.status || '—',
      }
    })
  return ok({ tenants, buyers, properties })
}

export async function getAdminUserStats() {
  await delay()
  const db = getDb()
  const nonAdmin = db.users.filter((user) => user.role !== 'admin')
  return ok({
    total: nonAdmin.length,
    owners: nonAdmin.filter((user) => user.role === 'owner').length,
    tenants: nonAdmin.filter((user) => user.role === 'tenant').length,
    buyers: nonAdmin.filter((user) => user.role === 'buyer').length,
    blocked: nonAdmin.filter((user) => user.status === 'blocked').length,
    unverified: nonAdmin.filter((user) => !user.verified).length,
  })
}
