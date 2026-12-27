import { OCR_RESPONSE_SCHEMA, OCR_SYSTEM_PROMPT } from '../../src/ocrPrompt'
import { parseOcrExtraction } from '../../src/ocrTypes'
import { imageValidationMessage, validateImageFile } from '../../src/imageValidation'

interface Env {
  GEMINI_API_KEY?: string
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite'
const RATE_LIMIT_REQUESTS = 5
const RATE_LIMIT_WINDOW_MS = 60_000
const MAX_RATE_LIMIT_VISITORS = 10_000

type RateLimitBucket = { requests: number; expiresAt: number }
const rateLimitBuckets = new Map<string, RateLimitBucket>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  })
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

function errorMessage(value: unknown): string {
  return value instanceof Error ? value.message : 'The image could not be processed.'
}

function consumeVisitorRequest(visitor: string, now = Date.now()): number | undefined {
  const key = visitor.slice(0, 128) || 'unknown'
  let bucket = rateLimitBuckets.get(key)
  if (bucket?.expiresAt !== undefined && bucket.expiresAt <= now) {
    rateLimitBuckets.delete(key)
    bucket = undefined
  }

  if (!bucket) {
    if (rateLimitBuckets.size >= MAX_RATE_LIMIT_VISITORS) {
      for (const [currentKey, currentBucket] of rateLimitBuckets) {
        if (currentBucket.expiresAt <= now) rateLimitBuckets.delete(currentKey)
      }
      if (rateLimitBuckets.size >= MAX_RATE_LIMIT_VISITORS) return RATE_LIMIT_WINDOW_MS / 1000
    }
    bucket = { requests: 0, expiresAt: now + RATE_LIMIT_WINDOW_MS }
  }

  if (bucket.requests >= RATE_LIMIT_REQUESTS) {
    return Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000))
  }
  bucket.requests += 1
  rateLimitBuckets.set(key, bucket)
  return undefined
}

export async function onRequestPost({ request, env }: {
  request: Request
  env: Env
}): Promise<Response> {
  const origin = request.headers.get('Origin')
  if (origin !== new URL(request.url).origin) {
    return jsonResponse({ error: 'Requests must come from this app.' }, 403)
  }

  if (!env.GEMINI_API_KEY) {
    return jsonResponse({ error: 'Image extraction is not configured on this site.' }, 503)
  }

  const retryAfter = consumeVisitorRequest(request.headers.get('CF-Connecting-IP') ?? 'unknown')
  if (retryAfter !== undefined) {
    return jsonResponse(
      { error: 'Too many image extraction requests. Please try again later.' },
      429,
      { 'Retry-After': String(retryAfter) },
    )
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonResponse({ error: 'Choose an image to extract text from.' }, 400)
  }

  const entries = Array.from(form.entries())
  if (entries.length !== 1 || entries[0][0] !== 'image' || !(entries[0][1] instanceof File)) {
    return jsonResponse({ error: 'Choose an image to extract text from.' }, 400)
  }
  const image = entries[0][1]
  const validationError = await validateImageFile(image)
  if (validationError) {
    const status = validationError === 'unsupported' || validationError === 'invalid-content' ? 415 : 413
    return jsonResponse({ error: imageValidationMessage(validationError) }, status)
  }

  const imageBytes = new Uint8Array(await image.arrayBuffer())
  let geminiResponse: Response
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `${OCR_SYSTEM_PROMPT}\n\nResponse JSON schema:\n${JSON.stringify(OCR_RESPONSE_SCHEMA)}`,
            }],
          },
          contents: [{
            role: 'user',
            parts: [
              { text: 'Transcribe the question content in this image into the required fields.' },
              { inlineData: { mimeType: image.type, data: toBase64(imageBytes) } },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(45_000),
      },
    )
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return jsonResponse({ error: 'Gemini took too long to respond. Please try again.' }, 504)
    }
    return jsonResponse({ error: 'Could not reach the image extraction service. Please try again.' }, 502)
  }

  if (!geminiResponse.ok) {
    let providerMessage = ''
    let providerCode: number | undefined
    let providerStatus: string | undefined
    let providerReason: string | undefined
    const providerErrorText = await geminiResponse.text()
    try {
      const parsedError: unknown = JSON.parse(providerErrorText)
      if (isRecord(parsedError) && isRecord(parsedError.error)) {
        if (typeof parsedError.error.message === 'string') {
          providerMessage = parsedError.error.message
        }
        if (typeof parsedError.error.code === 'number' && Number.isSafeInteger(parsedError.error.code)) {
          providerCode = parsedError.error.code
        }
        if (typeof parsedError.error.status === 'string' &&
          /^[A-Z][A-Z0-9_]{0,63}$/.test(parsedError.error.status)) {
          providerStatus = parsedError.error.status
        }
        if (Array.isArray(parsedError.error.details)) {
          for (const detail of parsedError.error.details) {
            if (!isRecord(detail) || typeof detail.reason !== 'string') continue
            if (/^[A-Z][A-Z0-9_]{0,63}$/.test(detail.reason)) {
              providerReason = detail.reason
              break
            }
          }
        }
      }
    } catch {
      providerMessage = ''
    }

    const providerIssue =
      /api key[\s\S]{0,80}(?:not valid|invalid)|invalid api key/i.test(providerMessage)
        ? 'invalid-api-key'
        : /response.?schema|json schema/i.test(providerMessage)
          ? 'invalid-schema'
          : /model[\s\S]{0,80}(?:not found|unsupported)/i.test(providerMessage)
            ? 'invalid-model'
            : /mime|inlineData|image[\s\S]{0,80}(?:invalid|unsupported|not supported)/i.test(providerMessage)
              ? 'invalid-image'
              : 'other'
    console.warn('Gemini transcription request failed', {
      status: geminiResponse.status,
      providerCode,
      providerStatus,
      providerReason,
      providerIssue,
    })

    if (geminiResponse.status === 429) {
      return jsonResponse({ error: 'The image extraction service is busy or its free-tier limit was reached. Please try again later.' }, 429)
    }
    if (geminiResponse.status === 401 || geminiResponse.status === 403) {
      if (/bound service account is deleted or disabled/i.test(providerMessage)) {
        return jsonResponse({
          error: 'Google reports that this Gemini API key is bound to a deleted or disabled service account. Create a new key in an active Google AI Studio project, update the Cloudflare Pages GEMINI_API_KEY secret, and redeploy.',
        }, 503)
      }
      return jsonResponse({ error: 'The image extraction service key is invalid or unavailable.' }, 503)
    }
    if (providerReason === 'API_KEY_INVALID' || providerIssue === 'invalid-api-key') {
      return jsonResponse({ error: 'The image extraction service key is invalid or unavailable.' }, 503)
    }
    if (geminiResponse.status === 503) {
      return jsonResponse({ error: 'Gemini is temporarily unavailable. Please try again later.' }, 503)
    }
    return jsonResponse({ error: 'The image extraction service could not process this image.' }, 502)
  }

  let result: unknown
  try {
    result = await geminiResponse.json()
  } catch {
    return jsonResponse({ error: 'The image extraction service returned an invalid response.' }, 502)
  }

  if (!isRecord(result) || !Array.isArray(result.candidates)) {
    return jsonResponse({ error: 'The image extraction service returned no question text.' }, 502)
  }
  const candidate = result.candidates[0]
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) {
    return jsonResponse({ error: 'The image extraction service returned no question text.' }, 502)
  }

  const text = candidate.content.parts
    .filter((part): part is { text: string } =>
      isRecord(part) && typeof part.text === 'string',
    )
    .map(part => part.text)
    .join('')
  if (!text) {
    return jsonResponse({ error: 'The image extraction service could not read question text from this image.' }, 422)
  }

  let extracted: unknown
  try {
    extracted = JSON.parse(text)
  } catch {
    return jsonResponse({ error: 'The image extraction service returned invalid question data.' }, 502)
  }

  try {
    return jsonResponse(parseOcrExtraction(extracted))
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, 502)
  }
}
