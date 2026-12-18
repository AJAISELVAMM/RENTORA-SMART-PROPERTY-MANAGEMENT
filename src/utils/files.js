import imageCompression from 'browser-image-compression'

export const IMAGE_LIMIT = 5 * 1024 * 1024
export const PDF_LIMIT = 10 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
export const PDF_TYPES = ['application/pdf']

function inferMimeFromFile(file) {
  const rawType = (file?.type || '').toLowerCase().trim()
  if (rawType && rawType !== 'application/octet-stream') return rawType
  const name = (file?.name || '').toLowerCase()
  if (name.endsWith('.pdf')) return 'application/pdf'
  if (name.endsWith('.png')) return 'image/png'
  if (name.endsWith('.webp')) return 'image/webp'
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg'
  return rawType
}

export function validateImage(file) {
  if (!file) return 'Please choose an image.'
  const mime = inferMimeFromFile(file)
  if (!IMAGE_TYPES.includes(mime)) return `${file.name} is not a supported image. Use JPG, PNG, or WEBP.`
  if (file.size > IMAGE_LIMIT) return `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Each image must be 5 MB or smaller.`
  return null
}

export function validatePdf(file) {
  if (!file) return 'Please choose a PDF.'
  const mime = inferMimeFromFile(file)
  if (!PDF_TYPES.includes(mime)) return `${file.name} is not a PDF. Only PDF files are supported here.`
  if (file.size > PDF_LIMIT) return `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Each PDF must be 10 MB or smaller.`
  return null
}

export function validateAnyDocument(file) {
  if (!file) return 'Please choose a file.'
  const mime = inferMimeFromFile(file)
  const isImage = IMAGE_TYPES.includes(mime)
  const isPdf = PDF_TYPES.includes(mime)
  if (!isImage && !isPdf) return `${file.name} is not supported. Use JPG, PNG, WEBP or PDF.`
  if (isImage && file.size > IMAGE_LIMIT) return `${file.name} exceeds the 5 MB image limit.`
  if (isPdf && file.size > PDF_LIMIT) return `${file.name} exceeds the 10 MB PDF limit.`
  return null
}

export async function compressImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) return file
  try {
    return await imageCompression(file, {
      maxSizeMB: 0.35,
      maxWidthOrHeight: 1600,
      useWebWorker: true,
      initialQuality: 0.82,
    })
  } catch (error) {
    console.warn('Image compression failed; using original file.', error)
    return file
  }
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export async function prepareImage(file) {
  const error = validateImage(file)
  if (error) throw new Error(error)
  const compressed = await compressImage(file)
  const dataUrl = await fileToDataUrl(compressed)
  return {
    file: compressed,
    dataUrl,
    name: compressed.name,
    size: compressed.size,
    originalSize: file.size,
    type: compressed.type || file.type,
  }
}

export function formatBytes(bytes = 0) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} bytes`
}
