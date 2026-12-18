import { z } from 'zod'

const mobileRegex = /^[6-9]\d{9}$/

export const loginSchema = z.object({
  email: z.string().min(1, 'Email is required.').email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  remember: z.boolean().optional(),
})

export const registerSchema = z
  .object({
    name: z.string().min(3, 'Enter your full name.').max(60, 'Name is too long.'),
    email: z.string().min(1, 'Email is required.').email('Enter a valid email address.'),
    phone: z
      .string()
      .min(10, 'Enter a 10-digit mobile number.')
      .regex(/^(\+91\s?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[a-z]/, 'Include at least one lowercase letter.')
      .regex(/\d/, 'Include at least one number.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    role: z.enum(['tenant', 'buyer', 'owner'], { message: 'Choose an account type.' }),
    terms: z.boolean().refine((value) => value === true, { message: 'You must accept the terms to create an account.' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

const optPositiveNum = (label) =>
  z.preprocess(
    (value) => (value === '' || value === undefined || value === null ? undefined : Number(value)),
    z
      .number({ invalid_type_error: `${label} must be a valid number.` })
      .positive(`${label} must be greater than zero.`)
      .optional(),
  )

const optNonNegativeNum = (label) =>
  z.preprocess(
    (value) => (value === '' || value === undefined || value === null ? undefined : Number(value)),
    z
      .number({ invalid_type_error: `${label} must be a valid number.` })
      .min(0, `${label} cannot be negative.`)
      .optional(),
  )

export const propertySchema = z
  .object({
    title: z.string().trim().min(2, 'Enter a title of at least 2 characters.'),
    category: z.string().min(1, 'Choose a property category.'),
    type: z.string().optional(),
    purpose: z.enum(['Rent', 'Sale', 'Sale & Rent'], { message: 'Choose Rent, Sale, or Sale & Rent.' }),
    description: z.string().optional().default(''),
    bhk: z.string().optional(),
    bedrooms: optNonNegativeNum('Bedrooms'),
    bathrooms: optNonNegativeNum('Bathrooms'),
    area: optNonNegativeNum('Area'),
    furnishing: z.string().optional(),
    floor: optNonNegativeNum('Floor'),
    totalFloors: optNonNegativeNum('Total floors'),
    parking: optNonNegativeNum('Parking'),
    facing: z.string().optional(),
    propertyAge: z.string().optional(),
    monthlyRent: optNonNegativeNum('Monthly rent'),
    securityDeposit: optNonNegativeNum('Security deposit'),
    maintenanceCharges: optNonNegativeNum('Maintenance charges'),
    rentDueDay: z.preprocess(
      (value) => (value === '' || value === undefined || value === null ? undefined : Number(value)),
      z.number().min(1).max(28).optional(),
    ),
    maximumOccupancy: z.preprocess(
      (value) => (value === '' || value === undefined || value === null ? undefined : Number(value)),
      z.number().int().min(1, 'Enter at least one member.').max(100).optional(),
    ),
    sellingPrice: optNonNegativeNum('Selling price'),
    negotiable: z.boolean().optional(),
    availableFrom: z.string().optional(),
    address: z.string().trim().min(5, 'Enter the property address.'),
    fullAddress: z.string().optional(),
    locality: z.string().optional(),
    city: z.string().trim().min(2, 'Enter the city or town.'),
    district: z.string().optional(),
    state: z.string().trim().min(2, 'Enter the state.'),
    country: z.string().optional(),
    pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code.'),
    landmark: z.string().optional(),
    lat: z.coerce.number({ invalid_type_error: 'Enter a valid latitude.' }).min(-90).max(90),
    lng: z.coerce.number({ invalid_type_error: 'Enter a valid longitude.' }).min(-180).max(180),

    // Empty Land / Plot fields
    landType: z.string().optional(),
    landArea: optPositiveNum('Total land area'),
    areaUnit: z.string().optional(),
    landLength: optPositiveNum('Length'),
    landWidth: optPositiveNum('Width'),
    cornerPlot: z.string().optional(),
    roadAccess: z.string().optional(),
    roadWidth: optPositiveNum('Road width'),
    roadType: z.string().optional(),
    nearbyMainRoad: z.string().optional(),
    waterAvailability: z.string().optional(),
    electricityAvailability: z.string().optional(),
    drainageAvailability: z.string().optional(),
    boundaryWall: z.string().optional(),
    fencing: z.string().optional(),
    streetLights: z.string().optional(),
    pattaAvailable: z.string().optional(),
    dtcpApproval: z.string().optional(),
    cmdaApproval: z.string().optional(),
    ecAvailable: z.string().optional(),
    ownershipType: z.string().optional(),
    legalDispute: z.string().optional(),
    documentAvailability: z.string().optional(),
    surveyNumber: z.string().optional(),
    subDivisionNumber: z.string().optional(),
    layoutApprovalNumber: z.string().optional(),
    soilType: z.string().optional(),
    irrigationAvailability: z.string().optional(),
    borewellAvailable: z.string().optional(),
    openWellAvailable: z.string().optional(),
    waterSource: z.string().optional(),
    agriculturalAccessRoad: z.string().optional(),
    electricityConnection: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const isLand = data.category === 'Empty Land / Plot'
    if (isLand) {
      if (!data.landType) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['landType'], message: 'Land type is mandatory.' })
      }
      if (!data.landArea || data.landArea <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['landArea'], message: 'Total land area must be greater than zero.' })
      }
      if (!data.areaUnit) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['areaUnit'], message: 'Area unit is mandatory.' })
      }
      if ((data.purpose === 'Sale' || data.purpose === 'Sale & Rent') && (!data.sellingPrice || data.sellingPrice <= 0)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['sellingPrice'], message: 'Expected sale price must be greater than zero.' })
      }
      if ((data.purpose === 'Rent' || data.purpose === 'Sale & Rent') && (!data.monthlyRent || data.monthlyRent <= 0)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['monthlyRent'], message: 'Monthly rent must be greater than zero.' })
      }
      return
    }

    if (data.title.trim().length < 10) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: 'Use a descriptive title of at least 10 characters.' })
    }
    if (!data.type) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['type'], message: 'Choose a property type.' })
    }
    if (!data.description || data.description.trim().length < 40) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['description'], message: 'Add a description of at least 40 characters.' })
    }
    if (!data.area || data.area < 100) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['area'], message: 'Area must be at least 100 sq.ft.' })
    }
    if (!data.furnishing) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['furnishing'], message: 'Choose furnishing.' })
    }
    if (data.bedrooms !== undefined && data.bedrooms > 30) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bedrooms'], message: 'Bedrooms cannot exceed 30.' })
    }
    if (data.bathrooms !== undefined && data.bathrooms > 30) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bathrooms'], message: 'Bathrooms cannot exceed 30.' })
    }
    if ((data.purpose === 'Rent' || data.purpose === 'Sale & Rent') && (!data.monthlyRent || data.monthlyRent <= 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['monthlyRent'], message: 'Monthly rent is required.' })
    }
    if ((data.purpose === 'Sale' || data.purpose === 'Sale & Rent') && (!data.sellingPrice || data.sellingPrice <= 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['sellingPrice'], message: 'Selling price is required.' })
    }
  })

export const enquirySchema = z.object({
  message: z.string().min(20, 'Tell the owner a little more (at least 20 characters).').max(700, 'Keep your message under 700 characters.'),
  preferredDate: z.string().optional(),
  adultCount: z.coerce.number().int().min(1, 'At least one adult is required.').optional(),
  childCount: z.coerce.number().int().min(0, 'Children cannot be negative.').optional(),
  occupancyType: z.enum(['Family', 'Bachelors', 'Working Professionals', 'Students', 'Other']).optional(),
  expectedMoveInDate: z.string().optional(),
  additionalRequirements: z.string().max(2000, 'Keep additional requirements under 2000 characters.').optional(),
})

export const maintenanceSchema = z.object({
  propertyId: z.string().min(1, 'Choose the property.'),
  category: z.string().min(1, 'Choose a category.'),
  title: z.string().min(6, 'Add a short title.').max(90, 'Title is too long.'),
  problemLocation: z.string().min(1, 'Choose the exact problem location.'),
  description: z.string().min(20, 'Describe the issue in at least 20 characters.').max(1200),
  priority: z.enum(['Low', 'Medium', 'High', 'Urgent']),
})

export const paymentSchema = z
  .object({
    propertyId: z.string().min(1, 'Choose a property.'),
    amount: z.coerce.number().min(1, 'Enter a valid amount.'),
    method: z.enum(['UPI', 'Cash', 'Other'], { message: 'Choose a payment method.' }),
    transactionRef: z.string().optional(),
    paymentDate: z.string().min(1, 'Choose the payment date.'),
    period: z.string().min(1, 'Choose the rent period.'),
    notes: z.string().max(300).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.method === 'UPI' && !data.transactionRef?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['transactionRef'], message: 'A UPI transaction reference is required.' })
    }
  })

export const agreementSchema = z
  .object({
    propertyId: z.string().min(1, 'Choose a property.'),
    tenantId: z.string().min(1, 'Choose a tenant.'),
    agreementType: z.string().min(1, 'Choose an agreement type.'),
    startDate: z.string().min(1, 'Choose a start date.'),
    endDate: z.string().min(1, 'Choose an end date.'),
    monthlyRent: z.coerce.number().min(1, 'Enter monthly rent.'),
    securityDeposit: z.coerce.number().min(0, 'Enter a valid deposit.'),
    rentDueDay: z.coerce.number().min(1, 'Between 1 and 28.').max(28, 'Between 1 and 28.'),
    noticePeriod: z.coerce.number().min(0, 'Enter notice days.').max(180, 'Keep notice under 180 days.'),
    maintenanceResponsibility: z.enum(['Owner', 'Tenant', 'Shared']),
  })
  .refine((data) => new Date(data.endDate) > new Date(data.startDate), {
    message: 'End date must be after the start date.',
    path: ['endDate'],
  })

export const contactSchema = z.object({
  name: z.string().min(3, 'Enter your name.'),
  email: z.string().email('Enter a valid email address.'),
  phone: z.string().regex(/^(\+91\s?)?[6-9]\d{9}$/, 'Enter a valid mobile number.'),
  subject: z.string().min(3, 'Choose a subject.'),
  message: z.string().min(20, 'Tell us how we can help (at least 20 characters).'),
})

export const scheduleVisitSchema = z.object({
  date: z.string().min(1, 'Choose a visit date and time.'),
  notes: z.string().max(400).optional(),
})

export const blockSchema = z.object({
  reason: z.string().min(5, 'Add a short reason.'),
})

export const settingsPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Z]/, 'Include an uppercase letter.')
      .regex(/[a-z]/, 'Include a lowercase letter.')
      .regex(/\d/, 'Include a number.'),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export { mobileRegex }

export const profileSchema = z.object({
  name: z.string().min(3, 'Enter your full name.').max(60, 'Name is too long.'),
  email: z.string().email('Enter a valid email address.').optional().or(z.literal('')),
  phone: z.string().regex(/^(\+91\s?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.'),
  address: z.string().max(500, 'Address is too long.').optional().or(z.literal('')),
  city: z.string().min(2, 'Enter your city.'),
  landmark: z.string().max(255, 'Landmark is too long.').optional().or(z.literal('')),
  bio: z.string().max(280, 'Keep your bio under 280 characters.').optional().or(z.literal('')),
})
