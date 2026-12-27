import { expect, it } from 'vitest'
import { paginateBlockHeights } from './pagination'

it('starts a new page before the next block would exceed the printable height', () => {
  expect(paginateBlockHeights([60, 40, 70], 100)).toEqual({
    pages: [[0, 1], [2]],
    hasOversizedBlock: false,
  })
})

it('flags an oversized block instead of treating its clipped page as printable', () => {
  expect(paginateBlockHeights([120, 20], 100)).toEqual({
    pages: [[0], [1]],
    hasOversizedBlock: true,
  })
})
