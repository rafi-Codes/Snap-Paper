import { expect, test } from 'vitest'
import { marksValue } from './marks'
test('marks, including Bangla digits', () => {
  expect(marksValue('2 × 5 = 10')).toBe(10)
  expect(marksValue('২ × ৫ = ১০')).toBe(10)
  expect(marksValue('৫×২')).toBe(10)
  expect(marksValue('5+5')).toBe(10)
  expect(marksValue('২ × ৩ + ৪')).toBe(10)
  expect(marksValue('2 * 3 + 4')).toBe(10)
  expect(marksValue('abc')).toBe(0)
  expect(marksValue('5 +')).toBe(0)
  expect(marksValue('2 × nope')).toBe(0)
})
