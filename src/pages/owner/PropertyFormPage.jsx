import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowLeft,
  Building2,
  Check,
  Compass,
  FileText,
  IndianRupee,
  Info,
  Layers3,
  MapPin,
  Ruler,
  Save,
  Send,
  Sprout,
  Wrench,
} from 'lucide-react'
import {
  EMPTY_LAND_CATEGORY,
  amenityOptions,
  approvalStatusOptions,
  documentAvailabilityOptions,
  furnishingOptions,
  landAreaUnitOptions,
  landFacingOptions,
  landPhotoCategories,
  landTypeOptions,
  legalDisputeOptions,
  ownershipTypeOptions,
  propertyCategories,
  propertyTypes,
  roadTypeOptions,
  waterAvailabilityOptions,
} from '../../data/mock/properties'
import { propertySchema } from '../../validations'
import { createProperty, getProperty, updateProperty } from '../../services/propertyService'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Textarea from '../../components/common/Textarea'
import Button from '../../components/common/Button'
import RoomPhotoUploader from '../../components/property/RoomPhotoUploader'
import PropertyMapPicker from '../../components/property/PropertyMapPicker'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import { StatusBadge } from '../../components/common/Badge'
import { notify } from '../../components/common/Toast'
import { formatDate } from '../../utils/format'

const yesNoOptions = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
]

const boolToSelect = (val) => (val === true ? 'true' : val === false ? 'false' : '')

const defaults = {
  title: '',
  category: '',
  type: '',
  purpose: 'Rent',
  description: '',
  bhk: '2 BHK',
  bedrooms: 2,
  bathrooms: 2,
  area: '',
  furnishing: 'Unfurnished',
  floor: 0,
  totalFloors: 0,
  parking: 0,
  facing: 'East',
  propertyAge: '',
  monthlyRent: '',
  maximumOccupancy: '',
  securityDeposit: '',
  maintenanceCharges: 0,
  rentDueDay: 5,
  sellingPrice: '',
  negotiable: false,
  status: 'AVAILABLE',
  availableFrom: new Date().toISOString().slice(0, 10),
  address: '',
  fullAddress: '',
  locality: '',
  city: '',
  district: '',
  state: 'Tamil Nadu',
  country: '',
  pincode: '',
  landmark: '',
  lat: 13.0827,
  lng: 80.2707,

  // Empty Land / Plot fields
  landType: '',
  landArea: '',
  areaUnit: 'Sq.ft',
  landLength: '',
  landWidth: '',
  cornerPlot: '',
  roadAccess: '',
  roadWidth: '',
  roadType: '',
  nearbyMainRoad: '',
  waterAvailability: '',
  electricityAvailability: '',
  drainageAvailability: '',
  boundaryWall: '',
  fencing: '',
  streetLights: '',
  pattaAvailable: '',
  dtcpApproval: '',
  cmdaApproval: '',
  ecAvailable: '',
  ownershipType: '',
  legalDispute: '',
  documentAvailability: '',
  surveyNumber: '',
  subDivisionNumber: '',
  layoutApprovalNumber: '',
  soilType: '',
  irrigationAvailability: '',
  borewellAvailable: '',
  openWellAvailable: '',
  waterSource: '',
  agriculturalAccessRoad: '',
  electricityConnection: '',
}

function Section({ title, description, icon: Icon, children }) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-2.5 border-b border-line pb-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><Icon className="h-4 w-4" /></span>
        <div>
          <h2 className="font-display text-[14px] font-bold text-ink">{title}</h2>
          <p className="mt-0.5 text-[10.5px] text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

export default function PropertyFormPage({ mode = 'create' }) {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const isEdit = mode === 'edit'
  usePageTitle(isEdit ? 'Edit property' : 'Add property')
  const [images, setImages] = useState([])
  const [amenities, setAmenities] = useState([])
  const [property, setProperty] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMode, setSaveMode] = useState('submit')
  const [mediaDirty, setMediaDirty] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    getValues,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(propertySchema), defaultValues: defaults, mode: 'onTouched' })
  const category = watch('category')
  const landType = watch('landType')
  const purpose = watch('purpose')
  const lat = watch('lat')
  const lng = watch('lng')
  const description = watch('description') || ''
  const isLand = category === EMPTY_LAND_CATEGORY
  const isAgricultural = isLand && landType === 'Agricultural'

  useEffect(() => {
    if (!isEdit) return
    let active = true
    setLoading(true)
    getProperty(id, { includePrivate: true })
      .then((response) => {
        if (!active) return
        if (!response.success) {
          setError(response.message)
          return
        }
        if (response.data.ownerId && response.data.ownerId !== user.id && user.role !== 'admin') {
          setError('You do not have permission to edit this property.')
          return
        }
        const data = response.data
        setProperty(data)
        setImages(data.images || [])
        setAmenities(data.amenities || [])
        reset({
          ...defaults,
          title: data.title,
          category: data.category,
          type: data.type,
          purpose: data.purpose,
          description: data.description,
          bhk: data.bhk || '—',
          bedrooms: data.bedrooms,
          bathrooms: data.bathrooms,
          area: data.area,
          furnishing: data.furnishing,
          floor: data.floor,
          totalFloors: data.totalFloors,
          parking: data.parking,
          facing: data.facing || (data.category === EMPTY_LAND_CATEGORY ? '' : 'East'),
          propertyAge: data.propertyAge || '',
          monthlyRent: data.monthlyRent || '',
          maximumOccupancy: data.maximumOccupancy || '',
          securityDeposit: data.securityDeposit || '',
          maintenanceCharges: data.maintenanceCharges || 0,
          rentDueDay: data.rentDueDay || 5,
          sellingPrice: data.sellingPrice || '',
          negotiable: data.negotiable || false,
          status: String(data.status || 'Available').toUpperCase().replace(/ /g, '_'),
          availableFrom: data.availableFrom || defaults.availableFrom,
          address: data.location.address,
          fullAddress: data.location.fullAddress || data.location.address,
          locality: data.location.locality || '',
          city: data.location.city,
          district: data.location.district || '',
          state: data.location.state,
          country: data.location.country || '',
          pincode: data.location.pincode,
          landmark: data.location.landmark,
          lat: data.location.lat ?? defaults.lat,
          lng: data.location.lng ?? defaults.lng,
          landType: data.landType || '',
          landArea: data.landArea ?? '',
          areaUnit: data.areaUnit || 'Sq.ft',
          landLength: data.landLength ?? '',
          landWidth: data.landWidth ?? '',
          cornerPlot: boolToSelect(data.cornerPlot),
          roadAccess: boolToSelect(data.roadAccess),
          roadWidth: data.roadWidth ?? '',
          roadType: data.roadType || '',
          nearbyMainRoad: data.nearbyMainRoad || '',
          waterAvailability: data.waterAvailability || '',
          electricityAvailability: boolToSelect(data.electricityAvailability),
          drainageAvailability: boolToSelect(data.drainageAvailability),
          boundaryWall: boolToSelect(data.boundaryWall),
          fencing: boolToSelect(data.fencing),
          streetLights: boolToSelect(data.streetLights),
          pattaAvailable: boolToSelect(data.pattaAvailable),
          dtcpApproval: data.dtcpApproval || '',
          cmdaApproval: data.cmdaApproval || '',
          ecAvailable: boolToSelect(data.ecAvailable),
          ownershipType: data.ownershipType || '',
          legalDispute: data.legalDispute || '',
          documentAvailability: data.documentAvailability || '',
          surveyNumber: data.surveyNumber || '',
          subDivisionNumber: data.subDivisionNumber || '',
          layoutApprovalNumber: data.layoutApprovalNumber || '',
          soilType: data.soilType || '',
          irrigationAvailability: boolToSelect(data.irrigationAvailability),
          borewellAvailable: boolToSelect(data.borewellAvailable),
          openWellAvailable: boolToSelect(data.openWellAvailable),
          waterSource: data.waterSource || '',
          agriculturalAccessRoad: boolToSelect(data.agriculturalAccessRoad),
          electricityConnection: boolToSelect(data.electricityConnection),
        })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isEdit, reset, user.id, user.role])

  const handleCategoryChange = (nextCategory) => {
    if (nextCategory === EMPTY_LAND_CATEGORY) {
      setValue('purpose', 'Sale', { shouldValidate: true, shouldDirty: true })
      if (!isEdit) {
        setValue('facing', '', { shouldDirty: true })
        setValue('areaUnit', getValues('areaUnit') || 'Sq.ft', { shouldDirty: true })
      }
      const currentLandType = getValues('landType')
      setValue('type', currentLandType ? `${currentLandType} Plot` : 'Plot', { shouldDirty: true })
    } else if (!isEdit && !getValues('facing')) {
      setValue('facing', 'East', { shouldDirty: true })
    }
  }

  const toggleAmenity = (amenity) => {
    setMediaDirty(true)
    setAmenities((current) =>
      current.includes(amenity) ? current.filter((item) => item !== amenity) : [...current, amenity],
    )
  }

  const handleImagesChange = (nextImages) => {
    setMediaDirty(true)
    setImages(nextImages)
  }

  const primaryIntent = isEdit && property?.approvalStatus === 'Rejected' ? 'submit' : 'publish'

  const submit = async (values, intent = primaryIntent) => {
    setSaveMode(intent)
    setError('')
    if (intent !== 'draft' && !images.length) {
      const msg = isLand
        ? 'Add at least one land / plot photo before publishing the listing.'
        : 'Add at least one room photo before publishing the listing.'
      setError(msg)
      notify.error('Cover photo required', msg)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const payload = {
      ...values,
      images,
      amenities: isLand ? [] : amenities,
      intent,
      onUploadProgress: ({ current, total, fileName }) => {
        setUploadStatus(`Uploading photo ${current} of ${total}: ${fileName}`)
      },
    }
    setSaving(true)
    setUploadStatus('')
    const response = isEdit
      ? await updateProperty(id, payload, user.id)
      : await createProperty(user.id, payload)
    setSaving(false)
    setUploadStatus('')
    if (response.success) {
      setMediaDirty(false)
      notify.success(isEdit ? 'Property updated' : intent === 'draft' ? 'Draft saved' : 'Property published', response.message)
      navigate(isEdit ? `/owner/properties/${id}` : '/owner/properties')
    } else {
      setError(response.message)
      notify.error('Could not save property', response.message)
    }
  }

  const saveDraft = () => {
    const values = getValues()
    if (!values.title.trim()) {
      notify.error('Add a title first', 'A title is needed to identify your draft.')
      setValue('title', values.title, { shouldValidate: true })
      return
    }
    if (!values.category || (values.category !== EMPTY_LAND_CATEGORY && !values.type)) {
      notify.error('Complete basic details', 'Choose a category and property type before saving a draft.')
      return
    }
    submit(values, 'draft')
  }

  if (loading) return <LoadingState message="Loading property details…" />
  if (error && !property && isEdit) return <ErrorState title="Property cannot be edited" message={error} />

  return (
    <div>
      <PageHeader
        title={isEdit ? (isLand ? 'Edit land / plot' : 'Edit property') : (isLand ? 'Add empty land / plot' : 'Add a new property')}
        subtitle={
          isLand
            ? 'List an Empty Land / Plot with dimensions, facilities, location coordinates, and owner-provided legal declarations.'
            : isEdit
            ? 'Update listing details, photos and location. Relevant changes may require admin re-review.'
            : 'Create a complete listing with pricing, a verified map location and room-wise photos.'
        }
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'My properties', href: '/owner/properties' }, { label: isEdit ? 'Edit' : 'Add property' }]}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate(isEdit ? `/owner/properties/${id}` : '/owner/properties')}><ArrowLeft className="h-4 w-4" /> Cancel</Button>
            {!isEdit ? <Button variant="secondary" onClick={saveDraft} disabled={saving}><Save className="h-4 w-4" /> Save draft</Button> : null}
            <Button onClick={handleSubmit((values) => submit(values, primaryIntent))} loading={saving && saveMode !== 'draft'}><Send className="h-4 w-4" /> {isEdit ? (property?.approvalStatus === 'Rejected' ? 'Fix & resubmit' : 'Save & publish') : 'Save & publish'}</Button>
          </>
        }
      />

      {isEdit && property ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3">
          <span className="text-[10.5px] text-muted">Current listing status:</span>
          <StatusBadge status={property.approvalStatus} />
          <StatusBadge status={property.status} />
          {property.rejectionReason ? <span className="text-[10px] text-danger">Rejected: {property.rejectionReason}</span> : null}
          <span className="ml-auto text-[9.5px] text-muted">Last updated {formatDate(property.updatedAt)}</span>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-[11px] font-medium text-danger" role="alert">{error}</div>
      ) : null}

      <form onSubmit={handleSubmit((values) => submit(values, primaryIntent))} className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]" noValidate>
        <div className="space-y-4">
          <Section
            title={isLand ? 'Empty land – basic details' : 'Basic information'}
            description={isLand ? 'Enter plot title, land type, total area, and listing summary.' : 'Describe the property and its core characteristics.'}
            icon={isLand ? Compass : Building2}
          >
            <div className="space-y-4">
              <Input
                label={isLand ? 'Plot Title' : 'Property title'}
                required
                placeholder={isLand ? 'e.g. Residential Plot near OMR Main Road' : 'e.g. Spacious 2 BHK apartment in Velachery'}
                error={errors.title?.message}
                {...register('title')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  name="category"
                  control={control}
                  render={({ field }) => (
                    <Select
                      key="property-category-select"
                      label="Property category"
                      required
                      placeholder="Select category"
                      options={propertyCategories}
                      error={errors.category?.message}
                      name={field.name}
                      ref={field.ref}
                      value={field.value ?? ''}
                      onBlur={field.onBlur}
                      onChange={(event) => {
                        const nextCategory = event.target.value
                        field.onChange(nextCategory)
                        handleCategoryChange(nextCategory)
                      }}
                    />
                  )}
                />
                {isLand ? (
                  <Controller
                    name="landType"
                    control={control}
                    render={({ field }) => (
                      <Select
                        key="land-type-select"
                        label="Land Type"
                        required
                        placeholder="Select land type"
                        options={landTypeOptions}
                        error={errors.landType?.message}
                        name={field.name}
                        ref={field.ref}
                        value={field.value ?? ''}
                        onBlur={field.onBlur}
                        onChange={(event) => {
                          const nextLand = event.target.value
                          field.onChange(nextLand)
                          setValue('type', nextLand ? `${nextLand} Plot` : 'Plot', { shouldDirty: true, shouldValidate: true })
                        }}
                      />
                    )}
                  />
                ) : (
                  <Select
                    key="property-type-select"
                    label="Property type"
                    required
                    placeholder="Select type"
                    options={propertyTypes}
                    error={errors.type?.message}
                    {...register('type')}
                  />
                )}
              </div>

              <div>
                <p className="label">Listing purpose <span className="text-danger">*</span></p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'Rent', label: 'For rent' },
                    { value: 'Sale', label: 'For sale' },
                    { value: 'Sale & Rent', label: 'Sale & Rent' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setValue('purpose', opt.value, { shouldValidate: true, shouldDirty: true })}
                      className={`rounded-xl border px-3 py-2.5 text-[11.5px] font-semibold transition ${purpose === opt.value ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-muted hover:border-accent/30'}`}
                      aria-pressed={purpose === opt.value}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {errors.purpose ? <p className="field-error">{errors.purpose.message}</p> : null}
              </div>

              {isLand ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Total Land Area"
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    placeholder="e.g. 2400"
                    error={errors.landArea?.message}
                    {...register('landArea')}
                  />
                  <Select
                    label="Area Unit"
                    required
                    placeholder="Select area unit"
                    options={landAreaUnitOptions}
                    error={errors.areaUnit?.message}
                    {...register('areaUnit')}
                  />
                </div>
              ) : null}

              <Textarea
                label="Description"
                required={!isLand}
                rows={isLand ? 4 : 5}
                placeholder={
                  isLand
                    ? 'Describe the plot surroundings, frontage, development potential, and nearby landmarks.'
                    : 'Describe the layout, neighbourhood, recent improvements and what makes the property suitable for the target tenant or buyer.'
                }
                error={errors.description?.message}
                hint={isLand ? `${description.length}/2000 characters · optional` : `${description.length}/2000 characters · minimum 40`}
                {...register('description')}
              />

              {!isLand ? (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Select label="BHK" options={['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK', '—']} {...register('bhk')} />
                    <Input label="Bedrooms" type="number" min={0} max={30} error={errors.bedrooms?.message} {...register('bedrooms')} />
                    <Input label="Bathrooms" type="number" min={0} max={30} error={errors.bathrooms?.message} {...register('bathrooms')} />
                    <Input label="Area (sq.ft)" type="number" required min={100} error={errors.area?.message} {...register('area')} />
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <Select label="Furnishing" options={furnishingOptions} error={errors.furnishing?.message} {...register('furnishing')} />
                    <Input label="Floor" type="number" min={0} error={errors.floor?.message} {...register('floor')} />
                    <Input label="Total floors" type="number" min={0} error={errors.totalFloors?.message} {...register('totalFloors')} />
                    <Input label="Parking spaces" type="number" min={0} error={errors.parking?.message} {...register('parking')} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Select key="building-facing-select" label="Facing" options={['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West']} {...register('facing')} />
                    <Input label="Property age" placeholder="e.g. 5 years" {...register('propertyAge')} />
                  </div>
                </>
              ) : null}
            </div>
          </Section>

          <Section title="Pricing & availability" description="Set the commercial terms for this listing." icon={IndianRupee}>
            <div className="space-y-4">
              {(purpose === 'Rent' || purpose === 'Sale & Rent') ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Monthly rent (₹)" type="number" required placeholder="24000" error={errors.monthlyRent?.message} {...register('monthlyRent')} />
                  <Input label="Security deposit (₹)" type="number" placeholder="96000" error={errors.securityDeposit?.message} {...register('securityDeposit')} />
                  {!isLand ? (
                    <>
                      <Input label="Maximum occupancy (optional)" type="number" min={1} max={100} placeholder="e.g. 5 members" error={errors.maximumOccupancy?.message} hint="Leave blank if no limit is set." {...register('maximumOccupancy')} />
                      <Input label="Maintenance charges (₹/month)" type="number" placeholder="1800" {...register('maintenanceCharges')} />
                      <Input label="Rent due day" type="number" min={1} max={28} error={errors.rentDueDay?.message} hint="A day between 1 and 28." {...register('rentDueDay')} />
                    </>
                  ) : null}
                </div>
              ) : null}

              {(purpose === 'Sale' || purpose === 'Sale & Rent') ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label={isLand ? 'Expected Sale Price (₹)' : 'Selling price (₹)'}
                    type="number"
                    required
                    placeholder={isLand ? '2500000' : '6500000'}
                    error={errors.sellingPrice?.message}
                    {...register('sellingPrice')}
                  />
                  <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-line px-3 py-2.5 text-[11.5px] text-ink">
                    <input type="checkbox" className="h-4 w-4 rounded border-line text-accent focus:ring-accent/30" {...register('negotiable')} />
                    Price is negotiable
                  </label>
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Available from" type="date" required {...register('availableFrom')} />
                {isEdit && property?.status !== 'Sold' ? (
                  <Select
                    label="Availability status"
                    options={[
                      { value: 'AVAILABLE', label: 'Available' },
                      { value: 'RESERVED', label: 'Reserved' },
                      { value: 'WITHDRAWN', label: 'Withdrawn' },
                      ...((purpose === 'Rent' || purpose === 'Sale & Rent') ? [{ value: 'RENTED', label: 'Rented' }] : []),
                    ]}
                    {...register('status')}
                  />
                ) : null}
              </div>
            </div>
            <div className="mt-3 flex gap-2 rounded-lg border border-accent/15 bg-accent-soft/60 p-2.5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <p className="text-[9.5px] leading-relaxed text-muted">Prices are displayed in INR. No payment or booking is processed through this form.</p>
            </div>
          </Section>

          {isLand ? (
            <>
              <Section title="Land dimensions & road access" description="Specify plot measurements, facing direction, and road connectivity." icon={Ruler}>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Input label="Length (ft)" type="number" step="any" min="0" placeholder="e.g. 60" error={errors.landLength?.message} {...register('landLength')} />
                  <Input label="Width (ft)" type="number" step="any" min="0" placeholder="e.g. 40" error={errors.landWidth?.message} {...register('landWidth')} />
                  <Select key="land-facing-select" label="Facing" placeholder="Select facing" options={landFacingOptions} error={errors.facing?.message} {...register('facing')} />
                  <Select label="Corner Plot" placeholder="Select" options={yesNoOptions} {...register('cornerPlot')} />
                  <Select label="Road Access" placeholder="Select" options={yesNoOptions} {...register('roadAccess')} />
                  <Input label="Road Width (ft)" type="number" step="any" min="0" placeholder="e.g. 30" error={errors.roadWidth?.message} {...register('roadWidth')} />
                  <Select label="Road Type" placeholder="Select road type" options={roadTypeOptions} className="sm:col-span-2 lg:col-span-1" {...register('roadType')} />
                </div>
              </Section>

              <Section title="Land facilities" description="Indicate available utilities and boundary infrastructure." icon={Wrench}>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Select label="Water Availability" placeholder="Select water availability" options={waterAvailabilityOptions} {...register('waterAvailability')} />
                  <Select label="Electricity Availability" placeholder="Select" options={yesNoOptions} {...register('electricityAvailability')} />
                  <Select label="Drainage Availability" placeholder="Select" options={yesNoOptions} {...register('drainageAvailability')} />
                  <Select label="Boundary Wall" placeholder="Select" options={yesNoOptions} {...register('boundaryWall')} />
                  <Select label="Fencing" placeholder="Select" options={yesNoOptions} {...register('fencing')} />
                  <Select label="Street Lights" placeholder="Select" options={yesNoOptions} {...register('streetLights')} />
                </div>
              </Section>

              {isAgricultural ? (
                <Section title="Agricultural land details" description="Additional details specific to agricultural plots and farmland." icon={Sprout}>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Input label="Soil Type" placeholder="e.g. Red Loamy Soil" {...register('soilType')} />
                    <Select label="Irrigation Availability" placeholder="Select" options={yesNoOptions} {...register('irrigationAvailability')} />
                    <Select label="Borewell Available" placeholder="Select" options={yesNoOptions} {...register('borewellAvailable')} />
                    <Select label="Open Well Available" placeholder="Select" options={yesNoOptions} {...register('openWellAvailable')} />
                    <Input label="Water Source" placeholder="e.g. Canal / Borewell / River" {...register('waterSource')} />
                    <Select label="Agricultural Access Road" placeholder="Select" options={yesNoOptions} {...register('agriculturalAccessRoad')} />
                    <Select label="Electricity Connection" placeholder="Select" options={yesNoOptions} {...register('electricityConnection')} />
                  </div>
                </Section>
              ) : null}

              <Section
                title="Legal & approval details"
                description="Owner-provided declarations only. No document file upload is required here."
                icon={FileText}
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Select label="Patta Available" placeholder="Select" options={yesNoOptions} {...register('pattaAvailable')} />
                  <Select label="DTCP Approval" placeholder="Select" options={approvalStatusOptions} {...register('dtcpApproval')} />
                  <Select label="CMDA Approval" placeholder="Select" options={approvalStatusOptions} {...register('cmdaApproval')} />
                  <Select label="EC Available" placeholder="Select" options={yesNoOptions} {...register('ecAvailable')} />
                  <Select label="Land Ownership Type" placeholder="Select" options={ownershipTypeOptions} {...register('ownershipType')} />
                  <Select label="Legal Dispute" placeholder="Select" options={legalDisputeOptions} {...register('legalDispute')} />
                  <Select label="Document Availability" placeholder="Select" options={documentAvailabilityOptions} {...register('documentAvailability')} />
                  <Input label="Survey Number" placeholder="e.g. 142/3A" {...register('surveyNumber')} />
                  <Input label="Sub-Division Number" placeholder="e.g. 3A1" {...register('subDivisionNumber')} />
                  <Input label="Layout Approval Number (Optional)" placeholder="e.g. DTCP/L/2024/108" className="sm:col-span-2 lg:col-span-3" {...register('layoutApprovalNumber')} />
                </div>
                <div className="mt-3 flex gap-2 rounded-lg border border-line bg-surface2/70 p-2.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                  <p className="text-[9.5px] leading-relaxed text-muted">
                    These values are recorded as Owner-provided declarations and displayed on the listing without an automated verification badge.
                  </p>
                </div>
              </Section>
            </>
          ) : null}

          <Section
            title={isLand ? 'Land images' : 'Room-wise photos'}
            description={
              isLand
                ? 'Upload a cover image along with front view, road view, boundary view, and surrounding area photos.'
                : 'Add a cover photo and organise every image by room.'
            }
            icon={Layers3}
          >
            <RoomPhotoUploader
              images={images}
              onChange={handleImagesChange}
              max={15}
              categories={isLand ? landPhotoCategories : undefined}
              dropLabel={isLand ? 'Drop land photos or click to browse' : 'Drop room photos or click to browse'}
              categoryLabel={isLand ? 'Photo view' : 'Room category'}
            />
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Location" description="Search, use your current location or place the pin manually." icon={MapPin}>
            <div className="space-y-3">
              <Input label="Address" required placeholder={isLand ? 'Plot no., street / road name' : 'Building, street and locality'} error={errors.address?.message} {...register('address')} />
              <div className="grid grid-cols-2 gap-3">
                <Input label={isLand ? 'Village / Locality' : 'Locality'} placeholder="Neighbourhood / Village" {...register('locality')} />
                <Input label={isLand ? 'City / Town' : 'City'} required placeholder="Chennai" error={errors.city?.message} {...register('city')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="District" placeholder="District" {...register('district')} />
                <Input label="PIN Code" required placeholder="600042" error={errors.pincode?.message} {...register('pincode')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="State" required error={errors.state?.message} {...register('state')} />
                <Input label="Country" placeholder="India" {...register('country')} />
              </div>
              {isLand ? (
                <Input label="Nearby Main Road (Optional)" placeholder="e.g. OMR / NH-45" {...register('nearbyMainRoad')} />
              ) : (
                <Input label="Landmark" placeholder="Near metro station" {...register('landmark')} />
              )}
              <div className="grid grid-cols-2 gap-3">
                <Input label="Latitude" type="number" step="any" error={errors.lat?.message} {...register('lat')} />
                <Input label="Longitude" type="number" step="any" error={errors.lng?.message} {...register('lng')} />
              </div>
              <input type="hidden" {...register('fullAddress')} />
              <PropertyMapPicker
                value={{ lat, lng }}
                onChange={({ lat: nextLat, lng: nextLng }) => {
                  setValue('lat', nextLat, { shouldValidate: true, shouldDirty: true })
                  setValue('lng', nextLng, { shouldValidate: true, shouldDirty: true })
                }}
                onPlaceSelect={(place) => {
                  setValue('address', place.address || '', { shouldValidate: true, shouldDirty: true })
                  setValue('fullAddress', place.fullAddress || place.address || '', { shouldDirty: true })
                  setValue('locality', place.locality || '', { shouldDirty: true })
                  setValue('city', place.city || '', { shouldValidate: true, shouldDirty: true })
                  setValue('district', place.district || '', { shouldDirty: true })
                  setValue('state', place.state || '', { shouldValidate: true, shouldDirty: true })
                  setValue('country', place.country || '', { shouldDirty: true })
                  if (place.pincode) {
                    setValue('pincode', place.pincode, { shouldValidate: true, shouldDirty: true })
                  }
                  setValue('landmark', place.landmark || '', { shouldDirty: true })
                }}
              />
              {(errors.lat || errors.lng) ? <p className="field-error">Choose a valid location on the map.</p> : null}
            </div>
          </Section>

          {!isLand ? (
            <Section title="Amenities" description="Select everything available at the property." icon={Check}>
              <div className="flex flex-wrap gap-1.5">
                {amenityOptions.map((amenity) => {
                  const selected = amenities.includes(amenity)
                  return (
                    <button
                      key={amenity}
                      type="button"
                      onClick={() => toggleAmenity(amenity)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition ${selected ? 'border-accent/30 bg-accent-soft text-accent' : 'border-line bg-surface text-muted hover:border-accent/25'}`}
                      aria-pressed={selected}
                    >
                      {selected ? <Check className="h-2.5 w-2.5" /> : null} {amenity}
                    </button>
                  )
                })}
              </div>
              <p className="mt-3 text-[9.5px] text-muted">{amenities.length} amenities selected</p>
            </Section>
          ) : null}

          <Section title="Review checklist" description="What the admin team will look for." icon={Info}>
            <ul className="space-y-2.5">
              {(isLand
                ? [
                    ['Plot title and address', Boolean(watch('title')?.trim()) && Boolean(watch('address')?.trim())],
                    ['Land type, total area & unit', Boolean(watch('landType')) && Number(watch('landArea')) > 0 && Boolean(watch('areaUnit'))],
                    ['Valid expected sale price', purpose === 'Rent' ? Number(watch('monthlyRent')) > 0 : Number(watch('sellingPrice')) > 0],
                    ['At least one land photo', images.length > 0],
                    ['Map location placed & PIN code', Boolean(watch('lat')) && Boolean(watch('lng')) && /^\d{6}$/.test(String(watch('pincode') || ''))],
                  ]
                : [
                    ['Descriptive title and full address', Boolean(watch('title')) && Boolean(watch('address'))],
                    ['At least one room photo', images.length > 0],
                    [
                      'Valid pricing',
                      purpose === 'Sale & Rent'
                        ? Number(watch('monthlyRent')) > 0 && Number(watch('sellingPrice')) > 0
                        : purpose === 'Rent'
                        ? Number(watch('monthlyRent')) > 0
                        : Number(watch('sellingPrice')) > 0,
                    ],
                    ['Map location placed', Boolean(watch('lat')) && Boolean(watch('lng'))],
                    ['Description of 40+ characters', description.length >= 40],
                  ]
              ).map(([label, passed]) => (
                <li key={label} className="flex items-center gap-2 text-[10.5px]">
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full ${passed ? 'bg-success-soft text-success' : 'bg-surface2 text-muted'}`}><Check className="h-2.5 w-2.5" /></span>
                  <span className={passed ? 'text-ink' : 'text-muted'}>{label}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-line pt-3 text-[9px] leading-relaxed text-muted">
              Published listings marked Available appear immediately in matching Buyer and Tenant searches. Drafts and Withdrawn listings remain private.
            </div>
          </Section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-3.5 xl:col-span-2">
          <p className="text-[9.5px] text-muted">{uploadStatus || 'Images are validated, compressed, and stored securely when you save.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" type="button" onClick={() => navigate(isEdit ? `/owner/properties/${id}` : '/owner/properties')}>Cancel</Button>
            {!isEdit ? <Button variant="secondary" type="button" onClick={saveDraft} disabled={saving}><Save className="h-4 w-4" /> Save draft</Button> : null}
            <Button type="submit" loading={saving} disabled={!isDirty && !mediaDirty && isEdit}><Send className="h-4 w-4" /> {isEdit ? 'Save changes' : 'Submit listing'}</Button>
          </div>
        </div>
      </form>
    </div>
  )
}
