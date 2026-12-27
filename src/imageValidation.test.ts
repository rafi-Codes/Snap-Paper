import { expect, it } from 'vitest'
import { imageValidationMessage, MAX_IMAGE_BYTES, validateImageFile } from './imageValidation'

function byteBuffer(values: number[], size = values.length): ArrayBuffer {
  const buffer = new ArrayBuffer(size)
  new Uint8Array(buffer).set(values)
  return buffer
}

function validPngBytes(size = 57): ArrayBuffer {
  const bytes = new Uint8Array(new ArrayBuffer(size))
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8)
  bytes[19] = 1
  bytes[23] = 1
  bytes.set([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44], size - 12)
  return bytes.buffer
}

it('validates supported image signatures and rejects mismatched or oversized files', async () => {
  const validImages = [
    new Blob([byteBuffer([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9])], { type: 'image/jpeg' }),
    new Blob([validPngBytes()], { type: 'image/png' }),
    new Blob([byteBuffer([0x52, 0x49, 0x46, 0x46, 12, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 0, 0, 0, 0])], { type: 'image/webp' }),
  ]
  for (const image of validImages) expect(await validateImageFile(image)).toBeUndefined()

  expect(await validateImageFile(new Blob(['not an image'], { type: 'image/png' }))).toBe('invalid-content')
  expect(await validateImageFile(new Blob([byteBuffer([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }))).toBe('invalid-content')
  expect(await validateImageFile(new Blob(['image'], { type: 'image/gif' }))).toBe('unsupported')
  expect(await validateImageFile(new Blob([], { type: 'image/png' }))).toBe('empty')
  expect(await validateImageFile(new Blob([new ArrayBuffer(MAX_IMAGE_BYTES + 1)], { type: 'image/png' }))).toBe('too-large')
  expect(await validateImageFile(new Blob([validPngBytes(MAX_IMAGE_BYTES)], { type: 'image/png' }))).toBeUndefined()
  expect(imageValidationMessage('invalid-content')).toContain('valid JPEG, PNG, or WebP')
})
