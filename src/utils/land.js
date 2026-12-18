import { EMPTY_LAND_CATEGORY } from '../data/mock/properties'

export function isEmptyLand(property) {
  return property?.category === EMPTY_LAND_CATEGORY
}

export function formatLandArea(property) {
  if (!property) return '—'
  if (isEmptyLand(property) && property.landArea != null && property.areaUnit) {
    return `${Number(property.landArea).toLocaleString('en-IN')} ${property.areaUnit}`
  }
  if (property.area != null && property.area > 0) {
    return `${Number(property.area).toLocaleString('en-IN')} sq.ft`
  }
  return '—'
}

export function formatYesNo(value) {
  if (value === true) return 'Yes'
  if (value === false) return 'No'
  return 'Not specified'
}

export function getLandOverviewRows(property) {
  if (!property) return []
  return [
    ['Land Type', property.landType || '—'],
    ['Total Land Area', formatLandArea(property)],
    ['Length', property.landLength != null ? `${Number(property.landLength).toLocaleString('en-IN')} ft` : '—'],
    ['Width', property.landWidth != null ? `${Number(property.landWidth).toLocaleString('en-IN')} ft` : '—'],
    ['Facing', property.facing || '—'],
    ['Corner Plot', formatYesNo(property.cornerPlot)],
    ['Road Access', formatYesNo(property.roadAccess)],
    ['Road Width', property.roadWidth != null ? `${Number(property.roadWidth).toLocaleString('en-IN')} ft` : '—'],
    ['Road Type', property.roadType || '—'],
    ['Nearby Main Road', property.nearbyMainRoad || '—'],
  ]
}

export function getLandFacilityRows(property) {
  if (!property) return []
  return [
    ['Water Availability', property.waterAvailability || 'Not specified'],
    ['Electricity Availability', formatYesNo(property.electricityAvailability)],
    ['Drainage Availability', formatYesNo(property.drainageAvailability)],
    ['Boundary Wall', formatYesNo(property.boundaryWall)],
    ['Fencing', formatYesNo(property.fencing)],
    ['Street Lights', formatYesNo(property.streetLights)],
  ]
}

export function getLandLegalRows(property) {
  if (!property) return []
  return [
    ['Patta Available', formatYesNo(property.pattaAvailable)],
    ['DTCP Approval', property.dtcpApproval || 'Not specified'],
    ['CMDA Approval', property.cmdaApproval || 'Not specified'],
    ['EC Available', formatYesNo(property.ecAvailable)],
    ['Land Ownership Type', property.ownershipType || 'Not specified'],
    ['Legal Dispute', property.legalDispute || 'Not specified'],
    ['Document Availability', property.documentAvailability || 'Not specified'],
    ['Survey Number', property.surveyNumber || '—'],
    ['Sub-Division Number', property.subDivisionNumber || '—'],
    ['Layout Approval Number', property.layoutApprovalNumber || '—'],
  ]
}

export function getAgriculturalRows(property) {
  if (!property || property.landType !== 'Agricultural') return []
  return [
    ['Soil Type', property.soilType || 'Not specified'],
    ['Irrigation Availability', formatYesNo(property.irrigationAvailability)],
    ['Borewell Available', formatYesNo(property.borewellAvailable)],
    ['Open Well Available', formatYesNo(property.openWellAvailable)],
    ['Water Source', property.waterSource || 'Not specified'],
    ['Agricultural Access Road', formatYesNo(property.agriculturalAccessRoad)],
    ['Electricity Connection', formatYesNo(property.electricityConnection)],
  ]
}
