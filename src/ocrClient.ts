import { parseOcrExtraction, type OcrExtraction } from './ocrTypes'

export async function extractQuestionFromImage(file: File): Promise<OcrExtraction> {
  const form = new FormData()
  form.append('image', file, file.name)

  const response = await fetch('/api/ocr', { method: 'POST', body: form })
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The image extraction service returned an unreadable response.')
  }

  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null &&
      'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : 'Image extraction failed. Please try again.'
    throw new Error(message)
  }

  return parseOcrExtraction(payload)
}
