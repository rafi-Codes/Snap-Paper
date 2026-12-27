export const MAX_IMAGE_BYTES = 8 * 1024 * 1024

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function bytesMatch(bytes: Uint8Array, offset: number, expected: number[]): boolean {
  return expected.every((byte, index) => bytes[offset + index] === byte)
}

async function hasValidImageStructure(file: Blob, type: string): Promise<boolean> {
  if (type === 'image/jpeg') {
    if (file.size < 5) return false
    const [header, trailer] = await Promise.all([
      file.slice(0, 3).arrayBuffer(),
      file.slice(file.size - 2).arrayBuffer(),
    ])
    return bytesMatch(new Uint8Array(header), 0, [0xff, 0xd8, 0xff]) &&
      bytesMatch(new Uint8Array(trailer), 0, [0xff, 0xd9])
  }

  if (type === 'image/png') {
    if (file.size < 45) return false
    const [header, trailer] = await Promise.all([
      file.slice(0, 29).arrayBuffer(),
      file.slice(file.size - 12).arrayBuffer(),
    ])
    const headerBytes = new Uint8Array(header)
    const trailerBytes = new Uint8Array(trailer)
    const width = new DataView(header).getUint32(16)
    const height = new DataView(header).getUint32(20)
    return bytesMatch(headerBytes, 0, PNG_SIGNATURE) &&
      bytesMatch(headerBytes, 8, [0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]) &&
      width > 0 && height > 0 &&
      bytesMatch(trailerBytes, 0, [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44])
  }

  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const riffLength = header.length >= 8
    ? new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(4, true)
    : 0
  const chunkType = Array.from(header.slice(12, 16), byte => String.fromCharCode(byte)).join('')
  return file.size >= 20 &&
    bytesMatch(header, 0, [0x52, 0x49, 0x46, 0x46]) &&
    riffLength === file.size - 8 &&
    bytesMatch(header, 8, [0x57, 0x45, 0x42, 0x50]) &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(chunkType)
}

export type ImageValidationError = 'unsupported' | 'empty' | 'too-large' | 'invalid-content'

export function imageValidationMessage(error: ImageValidationError): string {
  switch (error) {
    case 'unsupported':
      return 'Use a JPEG, PNG, or WebP image.'
    case 'empty':
      return 'Choose a non-empty image file.'
    case 'too-large':
      return 'Choose an image no larger than 8 MB.'
    case 'invalid-content':
      return 'This file does not contain a valid JPEG, PNG, or WebP image.'
  }
}

export async function validateImageFile(file: Blob): Promise<ImageValidationError | undefined> {
  const type = file.type.toLowerCase()
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) return 'unsupported'
  if (file.size === 0) return 'empty'
  if (file.size > MAX_IMAGE_BYTES) return 'too-large'

  return await hasValidImageStructure(file, type) ? undefined : 'invalid-content'
}
