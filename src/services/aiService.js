import { delay, getDb, ok } from './api'
import {
  agreementAnalysisSample,
  assistantSampleReplies,
  maintenancePredictions,
} from '../data/mock/ai'

export async function getPredictions(ownerId) {
  await delay(220)
  const db = getDb()
  const properties = db.properties.filter((property) => property.ownerId === ownerId)
  const items = maintenancePredictions
    .filter((prediction) => properties.some((property) => property.id === prediction.propertyId))
    .map((prediction) => ({
      ...prediction,
      property: properties.find((property) => property.id === prediction.propertyId),
      disclaimer: 'Sample prediction for UI demonstration only. Not produced by a live trained model.',
    }))
  return ok(items, `${items.length} sample risk insights loaded.`)
}

export async function analyzeAgreement({ fileName = 'sample-agreement.pdf' } = {}) {
  await delay(700)
  // This is explicitly a sample extraction. No PDF parsing or AI model runs in this demo.
  return ok(
    {
      ...agreementAnalysisSample,
      fileName,
      analysisLabel: 'Demo sample extraction — not a live AI analysis',
      analyzedAt: new Date().toISOString(),
    },
    'Sample agreement analysis loaded. Review the disclaimer before using any output.',
  )
}

export async function compareInspectionPhotos({ before, after, room }) {
  await delay(450)
  if (!before || !after) {
    return ok(
      {
        available: false,
        before,
        after,
        room,
        message: 'Add both a before and an after photo to prepare the comparison.',
      },
      'Both photos are required.',
    )
  }
  return ok(
    {
      available: false,
      before,
      after,
      room,
      message:
        'Computer-vision comparison is not connected in this frontend demo. The photos are displayed side by side for manual review; no AI difference score is being generated.',
      integrationNote: 'OpenCV / AI comparison endpoint placeholder',
    },
    'Comparison prepared for manual review. Automated analysis is not available.',
  )
}

export async function assistantReply(question = '') {
  await delay(500)
  const q = question.toLowerCase()
  let reply = assistantSampleReplies.default
  if (q.includes('agreement') || q.includes('lease') || q.includes('sign')) reply = assistantSampleReplies.agreement
  else if (q.includes('payment') || q.includes('rent') || q.includes('upi') || q.includes('cash')) reply = assistantSampleReplies.payment
  else if (q.includes('document') || q.includes('sale') || q.includes('ownership')) reply = assistantSampleReplies.documents
  else if (q.includes('visit') || q.includes('enquir')) reply = assistantSampleReplies.visit
  return ok({
    reply,
    label: 'Demo assistant · sample response',
    disclaimer: 'This demo assistant does not provide legal, financial or valuation advice.',
  })
}
