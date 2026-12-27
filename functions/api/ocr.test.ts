import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost } from './ocr'

const extraction = {
  instruction: 'নিচের প্রশ্নগুলোর উত্তর দাও',
  body: '১। প্রশ্নটি লিখ।',
  marks: '৫',
  mcqOptions: [
    { label: 'ক', text: 'ঢাকা' },
    { label: 'খ', text: 'চট্টগ্রাম' },
  ],
  mcqStructure: {
    layout: 'single',
    sharedInstruction: '',
    items: [{
      number: '',
      label: '',
      body: '১। প্রশ্নটি লিখ।',
      marks: '৫',
      options: [
        { label: 'ক', text: 'ঢাকা' },
        { label: 'খ', text: 'চট্টগ্রাম' },
      ],
    }],
  },
  wordBankText: '',
  matchingTable: { headers: [], rows: [] },
  uncertainText: [],
}

const pngSignature = new Uint8Array(57)
pngSignature.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
pngSignature.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8)
pngSignature[19] = 1
pngSignature[23] = 1
pngSignature.set([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44], 45)
let requestSequence = 0

function requestWithImage(type = 'image/png', origin: string | null = 'https://qpm.example', ip?: string, bytes = pngSignature): Request {
  const form = new FormData()
  form.append('image', new File([bytes], 'question.png', { type }))
  const headers = new Headers({ 'CF-Connecting-IP': ip ?? `198.51.100.${++requestSequence}` })
  if (origin !== null) headers.set('Origin', origin)
  return new Request('https://qpm.example/api/ocr', {
    method: 'POST',
    headers,
    body: form,
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('/api/ocr', () => {
  it('requires a server-side Gemini key', async () => {
    const response = await onRequestPost({ request: requestWithImage(), env: {} })
    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toEqual({
      error: 'Image extraction is not configured on this site.',
    })
  })

  it('rejects cross-origin calls before contacting Gemini', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const request = new Request('https://qpm.example/api/ocr', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example' },
      body: new FormData(),
    })
    const response = await onRequestPost({ request, env: { GEMINI_API_KEY: 'test-key' } })
    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['missing', null],
    ['opaque', 'null'],
  ])('rejects %s origins before contacting Gemini', async (_, origin) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const response = await onRequestPost({
      request: requestWithImage('image/png', origin),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(response.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the image and app-specific instructions to Gemini and returns structured text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await onRequestPost({
      request: requestWithImage(),
      env: { GEMINI_API_KEY: 'server-only-key' },
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      ...extraction,
      matchingTable: null,
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/models/gemini-3.5-flash-lite:generateContent')
    expect(String(url)).not.toContain('server-only-key')
    expect(new Headers(init?.headers).get('x-goog-api-key')).toBe('server-only-key')
    const body = JSON.parse(String(init?.body))
    expect(body.systemInstruction.parts[0].text).toContain('Do not answer, solve, explain')
    expect(body.systemInstruction.parts[0].text).toContain('Never include or infer a correct answer')
    expect(body.systemInstruction.parts[0].text).toContain('multiple separately numbered MCQs')
    expect(body.systemInstruction.parts[0].text).toContain('one numbered question has a shared instruction')
    expect(body.contents[0].parts[1].inlineData.mimeType).toBe('image/png')
    expect(body.contents[0].parts[1].inlineData.data).toBe(btoa(String.fromCharCode(...pngSignature)))
    expect(body.generationConfig.responseMimeType).toBe('application/json')
    expect(body.generationConfig.responseSchema.required).toContain('mcqOptions')
    expect(body.generationConfig.responseSchema.properties.mcqOptions.type).toBe('ARRAY')
    expect(body.generationConfig.responseSchema.required).toContain('mcqStructure')
    expect(body.generationConfig.responseSchema.properties.mcqStructure.properties.items.type).toBe('ARRAY')
  })

  it('rejects unsupported image formats', async () => {
    const response = await onRequestPost({
      request: requestWithImage('image/gif'),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(response.status).toBe(415)
  })

  it('rejects a request containing extra fields or mislabeled image bytes', async () => {
    const extraFields = new FormData()
    extraFields.append('image', new File([pngSignature], 'question.png', { type: 'image/png' }))
    extraFields.append('model', 'attacker-controlled-model')
    const extraResponse = await onRequestPost({
      request: new Request('https://qpm.example/api/ocr', {
        method: 'POST',
        headers: { Origin: 'https://qpm.example', 'CF-Connecting-IP': `198.51.100.${++requestSequence}` },
        body: extraFields,
      }),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(extraResponse.status).toBe(400)

    const invalidResponse = await onRequestPost({
      request: requestWithImage('image/png', 'https://qpm.example', undefined, new TextEncoder().encode('not a PNG')),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(invalidResponse.status).toBe(415)
  })

  it('limits each visitor to five extraction requests per minute', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    vi.stubGlobal('fetch', fetchMock)
    const ip = '198.51.100.250'

    for (let index = 0; index < 5; index += 1) {
      const response = await onRequestPost({
        request: requestWithImage('image/png', 'https://qpm.example', ip),
        env: { GEMINI_API_KEY: 'test-key' },
      })
      expect(response.status).toBe(200)
    }

    const limited = await onRequestPost({
      request: requestWithImage('image/png', 'https://qpm.example', ip),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  it('reports Gemini temporary unavailability with a retryable response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })))
    const response = await onRequestPost({
      request: requestWithImage(),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toEqual({
      error: 'Gemini is temporarily unavailable. Please try again later.',
    })
  })

  it('explains the inactive service-account key error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: {
        message: 'The bound service account is deleted or disabled. The service account bound to the API key must be active.',
      },
    }), { status: 401 })))
    const response = await onRequestPost({
      request: requestWithImage(),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toEqual({
      error: 'Google reports that this Gemini API key is bound to a deleted or disabled service account. Create a new key in an active Google AI Studio project, update the Cloudflare Pages GEMINI_API_KEY secret, and redeploy.',
    })
  })

  it('reports a Gemini timeout explicitly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError')))
    const response = await onRequestPost({
      request: requestWithImage(),
      env: { GEMINI_API_KEY: 'test-key' },
    })
    expect(response.status).toBe(504)
    await expect(response.json()).resolves.toEqual({
      error: 'Gemini took too long to respond. Please try again.',
    })
  })
})
