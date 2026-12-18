import { delay, fail, getDb, ok, sanitizeUser } from './api'
import { nextId, writeDb } from '../utils/storage'
import { resolveMediaUrl } from './apiConfig'
import apiClient, { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, refreshAccessToken } from './http'

function hasBackendAuthSession() {
  if (typeof window === 'undefined') return false
  return Boolean(window.localStorage.getItem(ACCESS_TOKEN_KEY) || window.localStorage.getItem(REFRESH_TOKEN_KEY))
}

async function ensureBackendAccessToken() {
  if (typeof window === 'undefined') return null
  let token = window.localStorage.getItem(ACCESS_TOKEN_KEY)
  if (!token && window.localStorage.getItem(REFRESH_TOKEN_KEY)) {
    token = await refreshAccessToken()
  }
  return token
}

function normalizeStatus(status) {
  const map = {
    AVAILABLE: 'Available',
    OCCUPIED: 'Occupied',
    RENTED: 'Rented',
    RESERVED: 'Reserved',
    WITHDRAWN: 'Withdrawn',
    SOLD: 'Sold',
    DRAFT: 'Draft',
    REJECTED: 'Rejected',
    PENDING_APPROVAL: 'Pending Approval',
  }
  const key = String(status || '').toUpperCase()
  return map[key] || status || 'Available'
}

function normalizeApproval(status) {
  const map = {
    APPROVED: 'Approved',
    PUBLISHED: 'Approved',
    PENDING: 'Pending',
    PENDING_APPROVAL: 'Pending',
    REJECTED: 'Rejected',
    DRAFT: 'Draft',
  }
  const key = String(status || '').toUpperCase()
  return map[key] || status || 'Approved'
}

function mapPurposeFromBackend(raw) {
  const upper = String(raw || '').toUpperCase()
  if (upper === 'RENT') return 'Rent'
  if (upper === 'BOTH') return 'Sale & Rent'
  return 'Sale'
}

function mapPurposeToBackend(raw) {
  const upper = String(raw || '').trim().toUpperCase()
  if (upper === 'RENT') return 'RENT'
  if (upper === 'BOTH' || upper === 'SALE & RENT' || upper === 'SALE_AND_RENT') return 'BOTH'
  if (upper === 'SALE') return 'SALE'
  return undefined
}

export function mapBackendProperty(property) {
  if (!property) return null
  const images =
    Array.isArray(property.images) && property.images.length
      ? property.images.map((img, index) => ({
          id: img.id || `img-${property.id}-${index}`,
          url: resolveMediaUrl(img.url || img.image_url) || '/images/apartment-2.jpg',
          room: img.room || img.room_category || 'Exterior',
          order: img.order ?? img.display_order ?? index,
          isCover: Boolean(img.isCover ?? img.is_cover ?? index === 0),
        }))
      : []

  const coverImage = images.find((image) => image.isCover)?.url || images[0]?.url || '/images/apartment-2.jpg'
  const approx = property.approx_location || {}
  const hasPrivateLocation = Boolean(property.address || property.full_address || property.latitude != null)
  const location = hasPrivateLocation
    ? {
        address: property.address || property.full_address || '',
        fullAddress: property.full_address || property.address || '',
        locality: property.locality || '',
        city: property.city || '',
        district: property.district || '',
        state: property.state || '',
        country: property.country || 'India',
        pincode: property.pincode || '',
        landmark: property.landmark || property.locality || property.city || '',
        lat: property.latitude != null ? Number(property.latitude) : undefined,
        lng: property.longitude != null ? Number(property.longitude) : undefined,
      }
    : {
        address: [property.locality, property.city].filter(Boolean).join(', ') || property.city || '',
        fullAddress: [property.locality, property.city, property.state].filter(Boolean).join(', '),
        locality: property.locality || '',
        city: property.city || '',
        district: property.district || '',
        state: property.state || '',
        country: property.country || 'India',
        pincode: '',
        landmark: approx.landmark || property.locality || property.city || '',
        lat: approx.lat != null ? Number(approx.lat) : undefined,
        lng: approx.lng != null ? Number(approx.lng) : undefined,
      }

  const purpose = mapPurposeFromBackend(property.purpose)
  const monthlyRent = Number(property.monthly_rent || 0)
  const sellingPrice = Number(property.selling_price || 0)
  const isLand = property.category === 'Empty Land / Plot'

  return {
    id: property.id,
    ownerId: property.owner_id || null,
    title: property.title,
    category: property.category || 'Residential',
    type: property.property_type || 'Apartment',
    purpose,
    description: property.description || '',
    bhk: property.bedrooms ? `${property.bedrooms} BHK` : '—',
    bedrooms: Number(property.bedrooms || 0),
    bathrooms: Number(property.bathrooms || 0),
    area: Number(property.area_sqft || 0),
    furnishing: isLand ? '' : (property.furnishing || 'Semi-furnished'),
    floor: property.floor_number ?? 0,
    totalFloors: property.total_floors ?? 1,
    parking: property.parking ? 1 : 0,
    facing: property.facing || (isLand ? '' : 'East'),
    propertyAge: isLand ? '' : '3 years',
    amenities: Array.isArray(property.amenities) ? property.amenities : [],
    monthlyRent,
    securityDeposit: Number(property.security_deposit || 0),
    maintenanceCharges: Number(property.maintenance_charge || 0),
    sellingPrice,
    negotiable: false,
    rentDueDay: 5,
    maximumOccupancy: property.maximum_occupancy ?? null,
    availableFrom: property.availability_date || (property.created_at ? String(property.created_at).slice(0, 10) : ''),
    price: purpose === 'Rent' ? monthlyRent : sellingPrice,
    location,
    landType: property.land_type || '',
    landArea: property.land_area != null ? Number(property.land_area) : null,
    areaUnit: property.area_unit || '',
    landLength: property.land_length != null ? Number(property.land_length) : null,
    landWidth: property.land_width != null ? Number(property.land_width) : null,
    cornerPlot: property.corner_plot ?? null,
    roadAccess: property.road_access ?? null,
    roadWidth: property.road_width != null ? Number(property.road_width) : null,
    roadType: property.road_type || '',
    nearbyMainRoad: property.nearby_main_road || approx.nearby_main_road || '',
    waterAvailability: property.water_availability || '',
    electricityAvailability: property.electricity_availability ?? null,
    drainageAvailability: property.drainage_availability ?? null,
    boundaryWall: property.boundary_wall ?? null,
    fencing: property.fencing ?? null,
    streetLights: property.street_lights ?? null,
    pattaAvailable: property.patta_available ?? null,
    dtcpApproval: property.dtcp_approval || '',
    cmdaApproval: property.cmda_approval || '',
    ecAvailable: property.ec_available ?? null,
    ownershipType: property.ownership_type || '',
    legalDispute: property.legal_dispute || '',
    documentAvailability: property.document_availability || '',
    surveyNumber: property.survey_number || '',
    subDivisionNumber: property.sub_division_number || '',
    layoutApprovalNumber: property.layout_approval_number || '',
    soilType: property.soil_type || '',
    irrigationAvailability: property.irrigation_availability ?? null,
    borewellAvailable: property.borewell_available ?? null,
    openWellAvailable: property.open_well_available ?? null,
    waterSource: property.water_source || '',
    agriculturalAccessRoad: property.agricultural_access_road ?? null,
    electricityConnection: property.electricity_connection ?? null,
    status: normalizeStatus(property.status),
    approvalStatus: normalizeApproval(property.approval_status),
    coverImage,
    images,
    owner: property.owner_summary || null,
    tenant: property.tenant_summary || null,
    tenantId: property.tenant_summary?.id || null,
    enquiriesCount: Number(property.enquiries_count || 0),
    views: Number(property.views || 0),
    featured: false,
    createdAt: property.created_at ? String(property.created_at).slice(0, 10) : '',
    updatedAt: property.updated_at ? String(property.updated_at).slice(0, 10) : '',
  }
}

function ownerSummary(db, ownerId) {
  const owner = db.users.find((user) => user.id === ownerId)
  if (!owner) return null
  return {
    id: owner.id,
    name: owner.name,
    verified: owner.verified,
    memberSince: owner.joinedAt,
    city: owner.city,
    responseTime: 'Usually responds within a day',
  }
}

function enrich(db, property) {
  return {
    ...property,
    owner: ownerSummary(db, property.ownerId),
    coverImage: property.images?.find((image) => image.isCover)?.url || property.images?.[0]?.url || '/images/apartment-2.jpg',
  }
}

const inFlightPropertyLists = new Map()

export async function listProperties(filters = {}) {
  const token = localStorage.getItem('rentora_access_token')
  if (filters.adminView && token) {
    try {
      const response = await apiClient.get('/admin/properties')
      if (response?.success) {
        let items = response.data.map(mapBackendProperty)
        if (filters.purpose && filters.purpose !== 'all') {
          items = items.filter((item) => item.purpose === filters.purpose)
        }
        if (filters.category && filters.category !== 'all') {
          items = items.filter((item) => item.category === filters.category)
        }
        const sorters = {
          newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
          'price-low': (a, b) => a.price - b.price,
          'price-high': (a, b) => b.price - a.price,
          title: (a, b) => a.title.localeCompare(b.title),
        }
        items = [...items].sort(sorters[filters.sort] || sorters.newest)
        return ok(items, `${items.length} properties loaded.`)
      }
    } catch {
      // Fallback handled below if backend unavailable
    }
  }
  if (filters.ownerId && token) {
    try {
      const response = await apiClient.get('/properties/my-properties')
      if (response?.success) {
        let items = response.data.map(mapBackendProperty)
        if (filters.purpose && filters.purpose !== 'all') {
          items = items.filter((item) => item.purpose === filters.purpose)
        }
        if (filters.search) {
          const q = filters.search.toLowerCase()
          items = items.filter((item) =>
            [item.title, item.description, item.location?.city, item.location?.address, item.type, item.category, item.landType]
              .join(' ')
              .toLowerCase()
              .includes(q),
          )
        }
        const sorters = {
          newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
          'price-low': (a, b) => a.price - b.price,
          'price-high': (a, b) => b.price - a.price,
          title: (a, b) => a.title.localeCompare(b.title),
        }
        items = [...items].sort(sorters[filters.sort] || sorters.newest)
        return ok(items, `${items.length} properties loaded.`)
      }
    } catch {
      // Fallback handled below if backend unavailable
    }
  }

  try {
    const isPlusBhk = String(filters.bhk || '').includes('+')
    const bhkNum = filters.bhk && filters.bhk !== 'all' ? Number(String(filters.bhk).replace(/\D/g, '')) : undefined
    const params = {
      purpose: filters.purpose && filters.purpose !== 'all' ? mapPurposeToBackend(filters.purpose) || filters.purpose : undefined,
      city: filters.city && filters.city !== 'all' ? filters.city : undefined,
      district: filters.district && filters.district !== 'all' ? filters.district : undefined,
      locality: filters.locality && filters.locality !== 'all' ? filters.locality : undefined,
      location_query: filters.locationQuery && String(filters.locationQuery).trim() ? String(filters.locationQuery).trim() : undefined,
      category: filters.category && filters.category !== 'all' ? filters.category : undefined,
      property_type: filters.type && filters.type !== 'all' ? filters.type : undefined,
      land_type: filters.landType && filters.landType !== 'all' ? filters.landType : undefined,
      search: filters.search && String(filters.search).trim() ? String(filters.search).trim() : undefined,
      min_price: filters.minPrice || undefined,
      max_price: filters.maxPrice || undefined,
      min_area: filters.minArea || undefined,
      bedrooms: !isPlusBhk && bhkNum ? bhkNum : undefined,
      min_bedrooms: isPlusBhk && bhkNum ? bhkNum : undefined,
      furnishing: filters.furnishing && filters.furnishing !== 'all' ? filters.furnishing : undefined,
      available_from: filters.availableFrom || undefined,
      sort:
        filters.sort === 'price-low'
          ? 'price_low'
          : filters.sort === 'price-high'
          ? 'price_high'
          : filters.sort === 'area'
          ? 'area'
          : filters.sort === 'title'
          ? 'title'
          : 'created_at',
      page_size: 100,
    }
    const cacheKey = JSON.stringify({ t: token ? token.slice(-16) : '', params })
    let pending = inFlightPropertyLists.get(cacheKey)
    if (!pending) {
      pending = apiClient.get('/properties', { params }).finally(() => {
        inFlightPropertyLists.delete(cacheKey)
      })
      inFlightPropertyLists.set(cacheKey, pending)
    }
    const response = await pending
    if (response?.success) {
      let items = response.data.map(mapBackendProperty)
      if (filters.maxArea) items = items.filter((item) => item.area <= Number(filters.maxArea))
      return ok(items, `${items.length} properties loaded.`)
    }
  } catch {
    // Fallback below if backend unavailable
  }
  await delay()
  const db = getDb()
  let items = db.properties.map((property) => enrich(db, property))
  const {
    ownerId,
    tenantId,
    buyerId,
    approvalStatus,
    status,
    reported,
    purpose,
    category,
    type,
    city,
    bhk,
    furnishing,
    minPrice,
    maxPrice,
    minArea,
    maxArea,
    featured,
    search,
    sort = 'newest',
    publicOnly = false,
  } = filters

  if (ownerId) items = items.filter((item) => item.ownerId === ownerId)
  if (tenantId) items = items.filter((item) => item.tenantId === tenantId)
  if (buyerId) items = items.filter((item) => item.buyerId === buyerId)
  if (approvalStatus && approvalStatus !== 'all') {
    if (Array.isArray(approvalStatus)) items = items.filter((item) => approvalStatus.includes(item.approvalStatus))
    else items = items.filter((item) => item.approvalStatus === approvalStatus)
  }
  if (status && status !== 'all') {
    if (Array.isArray(status)) items = items.filter((item) => status.includes(item.status))
    else items = items.filter((item) => item.status === status)
  }
  if (reported) items = items.filter((item) => item.reported)
  if (purpose && purpose !== 'all') items = items.filter((item) => item.purpose === purpose)
  if (category && category !== 'all') items = items.filter((item) => item.category === category)
  if (type && type !== 'all') items = items.filter((item) => item.type === type)
  if (city && city !== 'all') items = items.filter((item) => item.location?.city?.toLowerCase() === city.toLowerCase())
  if (bhk && bhk !== 'all') items = items.filter((item) => item.bhk === bhk)
  if (furnishing && furnishing !== 'all') items = items.filter((item) => item.furnishing === furnishing)
  if (minPrice) items = items.filter((item) => item.price >= Number(minPrice))
  if (maxPrice) items = items.filter((item) => item.price <= Number(maxPrice))
  if (minArea) items = items.filter((item) => item.area >= Number(minArea))
  if (maxArea) items = items.filter((item) => item.area <= Number(maxArea))
  if (featured) items = items.filter((item) => item.featured)
  if (publicOnly) {
    items = items.filter(
      (item) =>
        item.approvalStatus === 'Approved' &&
        !['Sold', 'Rejected', 'Draft'].includes(item.status) &&
        !item.suspicious,
    )
  }
  if (search) {
    const q = search.toLowerCase()
    items = items.filter((item) =>
      [item.title, item.description, item.location.city, item.location.address, item.location.landmark, item.type, item.bhk]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }
  const sorters = {
    newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    oldest: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    'price-low': (a, b) => a.price - b.price,
    'price-high': (a, b) => b.price - a.price,
    area: (a, b) => b.area - a.area,
    popular: (a, b) => (b.views || 0) - (a.views || 0),
    title: (a, b) => a.title.localeCompare(b.title),
  }
  items = [...items].sort(sorters[sort] || sorters.newest)
  return ok(items, `${items.length} properties loaded.`)
}

export async function getProperty(id, { includePrivate = false } = {}) {
  try {
    const response = await apiClient.get(`/properties/${id}`)
    if (response?.success) {
      return ok(mapBackendProperty(response.data))
    }
  } catch (error) {
    if (error?.status === 404 || error?.status === 403) {
      return fail(error.message || 'Property not found.', 'NOT_FOUND')
    }
  }
  await delay()
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  const owner = db.users.find((user) => user.id === property.ownerId)
  const tenant = property.tenantId ? db.users.find((user) => user.id === property.tenantId) : null
  const enriched = enrich(db, property)
  return ok({
    ...enriched,
    owner: includePrivate ? sanitizeUser(owner) : enriched.owner,
    tenant: includePrivate && tenant ? sanitizeUser(tenant) : null,
    agreements: includePrivate ? db.agreements.filter((agreement) => agreement.propertyId === id) : [],
    maintenance: includePrivate ? db.maintenance.filter((item) => item.propertyId === id) : [],
    documents: includePrivate ? db.documents.filter((item) => item.propertyId === id) : [],
  })
}

export async function getSimilarProperties(id, limit = 3) {
  try {
    const current = await getProperty(id)
    const listRes = await listProperties({ publicOnly: true })
    if (listRes?.success && current?.success) {
      const target = current.data
      const similar = listRes.data
        .filter(
          (item) =>
            item.id !== id &&
            (item.location?.city === target.location?.city || item.category === target.category),
        )
        .slice(0, limit)
      return ok(similar)
    }
  } catch {}
  await delay(100)
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return ok([])
  const similar = db.properties
    .filter(
      (item) =>
        item.id !== id &&
        item.approvalStatus === 'Approved' &&
        !['Sold', 'Rejected'].includes(item.status) &&
        (item.location.city === property.location.city || item.category === property.category),
    )
    .slice(0, limit)
    .map((item) => enrich(db, item))
  return ok(similar)
}

async function uploadSinglePropertyImage(propertyId, item, index) {
  let file = item?.file
  if (!(file instanceof File) && typeof item?.url === 'string' && item.url.startsWith('data:')) {
    const res = await fetch(item.url)
    const blob = await res.blob()
    file = new File([blob], item.name || `photo-${index + 1}.jpg`, { type: blob.type || 'image/jpeg' })
  }
  if (!(file instanceof File)) return null
  const formData = new FormData()
  formData.append('file', file)
  formData.append('room_category', item.room || 'Other')
  formData.append('is_cover', item.isCover ? 'true' : 'false')
  formData.append('display_order', String(index))
  const response = await apiClient.post(`/properties/${propertyId}/images`, formData)
  return response?.data || null
}

async function syncPropertyImages(propertyId, desiredImages = [], existingImages = [], onUploadProgress = null) {
  const desired = Array.isArray(desiredImages) ? desiredImages : []
  const desiredExistingIds = new Set(desired.filter((item) => !item.file && typeof item.url === 'string' && !item.url.startsWith('data:')).map((item) => item.id))

  for (const existing of existingImages || []) {
    if (existing?.id && !desiredExistingIds.has(existing.id)) {
      await apiClient.delete(`/properties/${propertyId}/images/${existing.id}`)
    }
  }

  const pendingUploads = desired.filter((item) => item.file instanceof File || (typeof item?.url === 'string' && item.url.startsWith('data:')))
  let uploadedCount = 0
  const uploadedIdMap = new Map()
  for (let idx = 0; idx < desired.length; idx += 1) {
    const item = desired[idx]
    const needsUpload = item.file instanceof File || (typeof item?.url === 'string' && item.url.startsWith('data:'))
    if (!needsUpload) continue
    uploadedCount += 1
    onUploadProgress?.({ current: uploadedCount, total: pendingUploads.length, fileName: item.name || `Photo ${uploadedCount}` })
    const saved = await uploadSinglePropertyImage(propertyId, item, idx)
    if (!saved?.id) {
      throw new Error(`Could not upload photo "${item.name || idx + 1}".`)
    }
    uploadedIdMap.set(item.id, saved.id)
  }

  const orderedPayload = desired
    .map((item, idx) => {
      const realId = uploadedIdMap.get(item.id) || item.id
      if (!realId || String(realId).startsWith('img-')) return null
      return {
        id: realId,
        room_category: item.room || 'Other',
        is_cover: Boolean(item.isCover),
        display_order: idx,
      }
    })
    .filter(Boolean)

  if (orderedPayload.length) {
    await apiClient.put(`/properties/${propertyId}/images/reorder`, { items: orderedPayload })
  }
}

function toOptionalBool(value) {
  if (value === true || value === 'true' || value === 'Yes') return true
  if (value === false || value === 'false' || value === 'No') return false
  return null
}

function toOptionalNum(value) {
  if (value === '' || value === undefined || value === null) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function toOptionalStr(value) {
  if (value === undefined || value === null) return null
  const cleaned = String(value).trim()
  return cleaned || null
}

function buildBackendPropertyBody(payload, { isUpdate = false } = {}) {
  const isLand = payload.category === 'Empty Land / Plot'
  const floorNum = payload.floor !== '' && payload.floor != null ? Number(payload.floor) : undefined
  const totalFloorsNum =
    payload.totalFloors !== '' && payload.totalFloors != null ? Number(payload.totalFloors) : undefined
  const backendPurpose = payload.purpose ? mapPurposeToBackend(payload.purpose) : isUpdate ? undefined : 'SALE'
  const includesRent = backendPurpose === 'RENT' || backendPurpose === 'BOTH'
  const includesSale = backendPurpose === 'SALE' || backendPurpose === 'BOTH'

  const base = {
    title: payload.title,
    description: isLand ? toOptionalStr(payload.description) : payload.description,
    category: payload.category,
    property_type: isLand ? (payload.landType ? `${payload.landType} Plot` : payload.type || 'Plot') : payload.type,
    purpose: backendPurpose,
    bedrooms: isLand ? 0 : payload.bedrooms !== undefined ? Number(payload.bedrooms || 0) : undefined,
    bathrooms: isLand ? 0 : payload.bathrooms !== undefined ? Number(payload.bathrooms || 0) : undefined,
    area_sqft: isLand ? undefined : payload.area !== undefined ? Number(payload.area || 0) : undefined,
    furnishing: isLand ? null : payload.furnishing,
    floor_number: isLand ? null : floorNum,
    total_floors: isLand
      ? null
      : totalFloorsNum !== undefined && floorNum !== undefined
      ? Math.max(floorNum, totalFloorsNum)
      : totalFloorsNum,
    parking: isLand ? false : payload.parking !== undefined ? Boolean(payload.parking) : undefined,
    monthly_rent:
      includesRent && payload.monthlyRent !== undefined && payload.monthlyRent !== ''
        ? Number(payload.monthlyRent || 0)
        : isUpdate
        ? includesRent ? undefined : null
        : null,
    security_deposit:
      includesRent && payload.securityDeposit !== undefined && payload.securityDeposit !== ''
        ? Number(payload.securityDeposit || 0)
        : isUpdate
        ? includesRent ? undefined : null
        : null,
    selling_price:
      includesSale && payload.sellingPrice !== undefined && payload.sellingPrice !== ''
        ? Number(payload.sellingPrice || 0)
        : isUpdate
        ? includesSale ? undefined : null
        : null,
    maintenance_charge:
      !isLand && payload.maintenanceCharges !== '' && payload.maintenanceCharges != null
        ? Number(payload.maintenanceCharges)
        : undefined,
    maximum_occupancy:
      !isLand && includesRent && payload.maximumOccupancy !== '' && payload.maximumOccupancy != null
        ? Number(payload.maximumOccupancy)
        : isUpdate
        ? null
        : undefined,
    availability_date: payload.availableFrom || undefined,
    address: payload.address,
    full_address: payload.fullAddress,
    locality: payload.locality,
    city: payload.city,
    district: payload.district,
    state: payload.state,
    country: payload.country || 'India',
    pincode: payload.pincode,
    landmark: payload.landmark || undefined,
    latitude: payload.lat !== undefined && payload.lat !== '' ? Number(payload.lat) : undefined,
    longitude: payload.lng !== undefined && payload.lng !== '' ? Number(payload.lng) : undefined,
    amenities: Array.isArray(payload.amenities) ? payload.amenities : isUpdate ? undefined : [],
    intent: payload.intent || (isUpdate ? undefined : 'publish'),
    status: isUpdate && payload.status ? String(payload.status).toUpperCase().replace(/ /g, '_') : undefined,
    facing: toOptionalStr(payload.facing),
  }

  if (isLand) {
    const isAgri = payload.landType === 'Agricultural'
    Object.assign(base, {
      land_type: toOptionalStr(payload.landType),
      land_area: toOptionalNum(payload.landArea),
      area_unit: toOptionalStr(payload.areaUnit),
      land_length: toOptionalNum(payload.landLength),
      land_width: toOptionalNum(payload.landWidth),
      corner_plot: toOptionalBool(payload.cornerPlot),
      road_access: toOptionalBool(payload.roadAccess),
      road_width: toOptionalNum(payload.roadWidth),
      road_type: toOptionalStr(payload.roadType),
      nearby_main_road: toOptionalStr(payload.nearbyMainRoad),
      water_availability: toOptionalStr(payload.waterAvailability),
      electricity_availability: toOptionalBool(payload.electricityAvailability),
      drainage_availability: toOptionalBool(payload.drainageAvailability),
      boundary_wall: toOptionalBool(payload.boundaryWall),
      fencing: toOptionalBool(payload.fencing),
      street_lights: toOptionalBool(payload.streetLights),
      patta_available: toOptionalBool(payload.pattaAvailable),
      dtcp_approval: toOptionalStr(payload.dtcpApproval),
      cmda_approval: toOptionalStr(payload.cmdaApproval),
      ec_available: toOptionalBool(payload.ecAvailable),
      ownership_type: toOptionalStr(payload.ownershipType),
      legal_dispute: toOptionalStr(payload.legalDispute),
      document_availability: toOptionalStr(payload.documentAvailability),
      survey_number: toOptionalStr(payload.surveyNumber),
      sub_division_number: toOptionalStr(payload.subDivisionNumber),
      layout_approval_number: toOptionalStr(payload.layoutApprovalNumber),
      soil_type: isAgri ? toOptionalStr(payload.soilType) : null,
      irrigation_availability: isAgri ? toOptionalBool(payload.irrigationAvailability) : null,
      borewell_available: isAgri ? toOptionalBool(payload.borewellAvailable) : null,
      open_well_available: isAgri ? toOptionalBool(payload.openWellAvailable) : null,
      water_source: isAgri ? toOptionalStr(payload.waterSource) : null,
      agricultural_access_road: isAgri ? toOptionalBool(payload.agriculturalAccessRoad) : null,
      electricity_connection: isAgri ? toOptionalBool(payload.electricityConnection) : null,
    })
  }

  return base
}

export async function createProperty(ownerId, payload) {
  if (hasBackendAuthSession()) {
    const token = await ensureBackendAccessToken()
    if (!token) {
      return fail('Your session has expired. Please sign in again.', 'SESSION_EXPIRED')
    }
    try {
      const response = await apiClient.post('/properties', buildBackendPropertyBody(payload, { isUpdate: false }))
      if (response?.success) {
        const createdId = response.data.id
        if (Array.isArray(payload.images) && payload.images.length) {
          await syncPropertyImages(createdId, payload.images, [], payload.onUploadProgress)
        }
        const refreshed = await getProperty(createdId, { includePrivate: true })
        if (refreshed?.success) {
          return ok(refreshed.data, payload.intent === 'draft' ? 'Draft saved.' : 'Property submitted for approval.')
        }
        return ok(mapBackendProperty(response.data), 'Property saved.')
      }
      return fail(response?.message || 'Could not create property.', 'CREATE_FAILED')
    } catch (error) {
      return fail(error.message || 'Could not create property.', error.code || 'CREATE_FAILED')
    }
  }
  await delay(500)
  const db = getDb()
  if (!payload.title || !payload.category || !payload.type || !payload.purpose) {
    return fail('Please complete the required property fields.', 'VALIDATION_ERROR')
  }
  const isDraft = payload.intent === 'draft'
  const property = {
    id: nextId('p'),
    ownerId,
    title: payload.title,
    category: payload.category,
    type: payload.type,
    purpose: payload.purpose,
    description: payload.description || '',
    bhk: payload.bhk || '—',
    bedrooms: Number(payload.bedrooms) || 0,
    bathrooms: Number(payload.bathrooms) || 0,
    area: Number(payload.area) || 0,
    furnishing: payload.furnishing || 'Unfurnished',
    floor: Number(payload.floor) || 0,
    totalFloors: Number(payload.totalFloors) || 0,
    parking: Number(payload.parking) || 0,
    facing: payload.facing || 'East',
    propertyAge: payload.propertyAge || '—',
    amenities: payload.amenities || [],
    ...(payload.purpose === 'Rent'
      ? {
          monthlyRent: Number(payload.monthlyRent) || 0,
          maximumOccupancy: payload.maximumOccupancy ? Number(payload.maximumOccupancy) : null,
          securityDeposit: Number(payload.securityDeposit) || 0,
          maintenanceCharges: Number(payload.maintenanceCharges) || 0,
          rentDueDay: Number(payload.rentDueDay) || 5,
          price: Number(payload.monthlyRent) || 0,
        }
      : {
          sellingPrice: Number(payload.sellingPrice) || 0,
          negotiable: Boolean(payload.negotiable),
          price: Number(payload.sellingPrice) || 0,
        }),
    availableFrom: payload.availableFrom || new Date().toISOString().slice(0, 10),
    location: {
      address: payload.address || '',
      fullAddress: payload.fullAddress || payload.address || '',
      locality: payload.locality || '',
      city: payload.city || '',
      district: payload.district || '',
      state: payload.state || 'Tamil Nadu',
      country: payload.country || '',
      pincode: payload.pincode || '',
      landmark: payload.landmark || '',
      lat: Number(payload.lat) || 13.0827,
      lng: Number(payload.lng) || 80.2707,
    },
    images: payload.images || [],
    status: isDraft ? 'Draft' : 'Pending Approval',
    approvalStatus: isDraft ? 'Draft' : 'Pending',
    featured: false,
    views: 0,
    enquiriesCount: 0,
    createdAt: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  writeDb({ ...db, properties: [property, ...db.properties] })
  return ok(property, isDraft ? 'Draft saved successfully.' : 'Property submitted for approval.')
}

export async function updateProperty(id, payload, userId) {
  if (hasBackendAuthSession()) {
    const token = await ensureBackendAccessToken()
    if (!token) {
      return fail('Your session has expired. Please sign in again.', 'SESSION_EXPIRED')
    }
    try {
      const response = await apiClient.put(`/properties/${id}`, buildBackendPropertyBody(payload, { isUpdate: true }))
      if (response?.success) {
        if (Array.isArray(payload.images)) {
          await syncPropertyImages(id, payload.images, response.data.images || [], payload.onUploadProgress)
        }
        const refreshed = await getProperty(id, { includePrivate: true })
        if (refreshed?.success) {
          return ok(refreshed.data, 'Property updated successfully.')
        }
        return ok(mapBackendProperty(response.data), 'Property updated successfully.')
      }
      return fail(response?.message || 'Could not update property.', 'UPDATE_FAILED')
    } catch (error) {
      return fail(error.message || 'Could not update property.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(400)
  const db = getDb()
  const existing = db.properties.find((item) => item.id === id)
  if (!existing) return fail('Property not found.', 'NOT_FOUND')
  if (userId && existing.ownerId !== userId) return fail('You do not have permission to edit this property.', 'FORBIDDEN')
  const isDraft = payload.intent === 'draft'
  const shouldResubmit = payload.intent === 'submit' && ['Rejected', 'Draft'].includes(existing.approvalStatus)
  const price = payload.purpose === 'Rent' ? Number(payload.monthlyRent) || 0 : Number(payload.sellingPrice) || 0
  const updated = {
    ...existing,
    title: payload.title ?? existing.title,
    category: payload.category ?? existing.category,
    type: payload.type ?? existing.type,
    purpose: payload.purpose ?? existing.purpose,
    description: payload.description ?? existing.description,
    bhk: payload.bhk ?? existing.bhk,
    bedrooms: Number(payload.bedrooms ?? existing.bedrooms),
    bathrooms: Number(payload.bathrooms ?? existing.bathrooms),
    area: Number(payload.area ?? existing.area),
    furnishing: payload.furnishing ?? existing.furnishing,
    floor: Number(payload.floor ?? existing.floor),
    totalFloors: Number(payload.totalFloors ?? existing.totalFloors),
    parking: Number(payload.parking ?? existing.parking),
    facing: payload.facing ?? existing.facing,
    propertyAge: payload.propertyAge ?? existing.propertyAge,
    amenities: payload.amenities ?? existing.amenities,
    monthlyRent: payload.purpose === 'Rent' ? Number(payload.monthlyRent) || 0 : undefined,
    maximumOccupancy: payload.purpose === 'Rent' && payload.maximumOccupancy !== '' && payload.maximumOccupancy != null ? Number(payload.maximumOccupancy) : null,
    securityDeposit: payload.purpose === 'Rent' ? Number(payload.securityDeposit) || 0 : undefined,
    maintenanceCharges: payload.purpose === 'Rent' ? Number(payload.maintenanceCharges) || 0 : undefined,
    rentDueDay: payload.purpose === 'Rent' ? Number(payload.rentDueDay) || 5 : undefined,
    sellingPrice: payload.purpose === 'Sale' ? Number(payload.sellingPrice) || 0 : undefined,
    negotiable: payload.purpose === 'Sale' ? Boolean(payload.negotiable) : undefined,
    price,
    availableFrom: payload.availableFrom ?? existing.availableFrom,
    location: {
      address: payload.address ?? existing.location.address,
      fullAddress: payload.fullAddress ?? existing.location.fullAddress ?? payload.address ?? existing.location.address,
      locality: payload.locality ?? existing.location.locality ?? '',
      city: payload.city ?? existing.location.city,
      district: payload.district ?? existing.location.district ?? '',
      state: payload.state ?? existing.location.state,
      country: payload.country ?? existing.location.country ?? '',
      pincode: payload.pincode ?? existing.location.pincode,
      landmark: payload.landmark ?? existing.location.landmark,
      lat: payload.lat !== undefined ? Number(payload.lat) : existing.location.lat,
      lng: payload.lng !== undefined ? Number(payload.lng) : existing.location.lng,
    },
    images: payload.images ?? existing.images,
    status: isDraft ? 'Draft' : shouldResubmit ? 'Pending Approval' : existing.status,
    approvalStatus: isDraft ? 'Draft' : shouldResubmit ? 'Pending' : existing.approvalStatus,
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, isDraft ? 'Draft updated.' : shouldResubmit ? 'Property resubmitted for approval.' : 'Property updated successfully.')
}

export async function deleteProperty(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.delete(`/properties/${id}`)
      if (response?.success) return ok(null, 'Property deleted.')
    } catch (error) {
      return fail(error.message || 'Could not delete property.', error.code || 'DELETE_FAILED')
    }
  }
  await delay(300)
  const db = getDb()
  writeDb({ ...db, properties: db.properties.filter((item) => item.id !== id) })
  return ok(null, 'Property deleted.')
}

export async function markPropertySold(id, payload = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/mark-sold`, payload)
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Property marked as SOLD.')
      }
    } catch (error) {
      return fail(error.message || 'Could not complete sale.', error.code || 'MARK_SOLD_FAILED')
    }
  }
  await delay(250)
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  if (property.status === 'Sold') return fail('Property is already marked as SOLD.', 'ALREADY_SOLD')
  const updated = { ...property, status: 'Sold', updatedAt: new Date().toISOString().slice(0, 10) }
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, 'Property marked as SOLD.')
}

export async function approveProperty(id, reviewerName = 'Arjun Mehta') {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/approve`)
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Listing approved and published.')
      }
    } catch (error) {
      return fail(error.message || 'Could not approve listing.', error.code || 'APPROVE_FAILED')
    }
  }
  await delay(300)
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  const nextStatus =
    ['Draft', 'Rejected', 'Pending Approval'].includes(property.status) ? 'Available' : property.status
  const updated = {
    ...property,
    approvalStatus: 'Approved',
    status: nextStatus,
    rejectionReason: '',
    approvedBy: reviewerName,
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, 'Listing approved and published.')
}

export async function rejectProperty(id, reason, reviewerName = 'Arjun Mehta') {
  if (!reason?.trim()) return fail('Please add a rejection reason.', 'VALIDATION_ERROR')
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/reject`, null, {
        params: { reason: reason.trim() },
      })
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Listing rejected.')
      }
    } catch (error) {
      return fail(error.message || 'Could not reject listing.', error.code || 'REJECT_FAILED')
    }
  }
  await delay(300)
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  const updated = {
    ...property,
    approvalStatus: 'Rejected',
    status: 'Rejected',
    rejectionReason: reason.trim(),
    reviewedBy: reviewerName,
    reviewedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString().slice(0, 10),
  }
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, 'Listing rejected. The owner can review the reason.')
}

export async function markPropertySuspicious(id, suspicious = true) {
  await delay(200)
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  const updated = { ...property, suspicious, flaggedAt: new Date().toISOString() }
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, suspicious ? 'Listing marked for review.' : 'Suspicious flag removed.')
}

export async function trackPropertyView(id) {
  const db = getDb()
  const property = db.properties.find((item) => item.id === id)
  if (!property) return
  writeDb({ ...db, properties: db.properties.map((item) => (item.id === id ? { ...item, views: (item.views || 0) + 1 } : item)) })
}

export async function getPropertyStats() {
  const res = await listProperties({ publicOnly: true })
  const properties = res?.success ? res.data : getDb().properties
  return ok({
    total: properties.length,
    available: properties.filter((item) => item.status === 'Available' || item.status === 'Pending Approval').length,
    occupied: properties.filter((item) => item.status === 'Occupied').length,
    sold: properties.filter((item) => item.status === 'Sold').length,
    rentListings: properties.filter((item) => item.purpose === 'Rent').length,
    saleListings: properties.filter((item) => item.purpose === 'Sale').length,
    pendingApprovals: properties.filter((item) => item.approvalStatus === 'Pending').length,
    rejected: properties.filter((item) => item.approvalStatus === 'Rejected').length,
    reported: properties.filter((item) => item.reported).length,
    drafts: properties.filter((item) => item.status === 'Draft').length,
  })
}

export async function getOwnerPropertyStats(ownerId) {
  const res = await listProperties({ ownerId })
  const properties = res?.success ? res.data : getDb().properties.filter((item) => item.ownerId === ownerId)
  return ok({
    total: properties.length,
    available: properties.filter((item) => item.status === 'Available').length,
    occupied: properties.filter((item) => item.status === 'Occupied').length,
    sold: properties.filter((item) => item.status === 'Sold').length,
    drafts: properties.filter((item) => item.status === 'Draft').length,
    pending: properties.filter((item) => item.approvalStatus === 'Pending').length,
    properties,
  })
}

export async function publishProperty(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/publish`)
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Property published.')
      }
    } catch (error) {
      return fail(error.message || 'Could not publish property.', error.code || 'PUBLISH_FAILED')
    }
  }
  return fail('Authentication required.', 'AUTH_REQUIRED')
}

export async function withdrawProperty(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/withdraw`)
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Property withdrawn.')
      }
    } catch (error) {
      return fail(error.message || 'Could not withdraw property.', error.code || 'WITHDRAW_FAILED')
    }
  }
  return fail('Authentication required.', 'AUTH_REQUIRED')
}

export async function markPropertyRented(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/properties/${id}/mark-rented`)
      if (response?.success) {
        return ok(mapBackendProperty(response.data), response.message || 'Property marked as RENTED.')
      }
    } catch (error) {
      return fail(error.message || 'Could not mark property as rented.', error.code || 'MARK_RENTED_FAILED')
    }
  }
  return fail('Authentication required.', 'AUTH_REQUIRED')
}

export async function getCities(purpose = 'all') {
  const res = await listProperties({ publicOnly: true, purpose })
  const items = res?.success ? res.data : getDb().properties
  return ok([...new Set(items.map((property) => property.location?.city).filter(Boolean))].sort())
}

export async function getDistricts(purpose = 'all') {
  const res = await listProperties({ publicOnly: true, purpose })
  const items = res?.success ? res.data : getDb().properties
  return ok([...new Set(items.map((property) => property.location?.district).filter(Boolean))].sort())
}
