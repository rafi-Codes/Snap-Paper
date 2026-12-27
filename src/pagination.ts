export type PaginationResult = {
  pages: number[][]
  hasOversizedBlock: boolean
}

export function paginateBlockHeights(heights: number[], pageHeight: number): PaginationResult {
  const pages: number[][] = [[]]
  let usedHeight = 0
  let hasOversizedBlock = false

  heights.forEach((height, index) => {
    if (height > pageHeight) hasOversizedBlock = true
    if (usedHeight + height > pageHeight && usedHeight > 0) {
      pages.push([])
      usedHeight = 0
    }
    pages[pages.length - 1].push(index)
    usedHeight += height
  })

  return { pages, hasOversizedBlock }
}
