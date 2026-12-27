export type MatchingTableData = {
  headers: string[]
  rows: string[][]
}

export const MIN_MATCHING_TABLE_COLUMNS = 2
export const MAX_MATCHING_TABLE_COLUMNS = 6

function columnHeading(index: number): string {
  return `Column ${String.fromCharCode(65 + index)}`
}

export function createMatchingTable(columnCount = 3): MatchingTableData {
  const columns = Math.max(MIN_MATCHING_TABLE_COLUMNS, Math.min(MAX_MATCHING_TABLE_COLUMNS, columnCount))
  return {
    headers: Array.from({ length: columns }, (_, index) => columnHeading(index)),
    rows: Array.from({ length: 5 }, () => Array(columns).fill('')),
  }
}

export function resizeMatchingTable(table: MatchingTableData, columnCount: number): MatchingTableData {
  const columns = Math.max(MIN_MATCHING_TABLE_COLUMNS, Math.min(MAX_MATCHING_TABLE_COLUMNS, Math.round(columnCount)))
  return {
    headers: Array.from({ length: columns }, (_, index) => table.headers[index] ?? columnHeading(index)),
    rows: table.rows.map(row => Array.from({ length: columns }, (_, index) => row[index] ?? '')),
  }
}

export function getWordBankItems(text: string): string[] {
  return text.split(/\r?\n/).map(item => item.trim()).filter(Boolean)
}

export function getWordBankColumnCount(itemCount: number): number {
  if (!Number.isInteger(itemCount) || itemCount <= 0) return 0

  const maxColumns = Math.min(5, itemCount)
  let bestColumns = 1
  let bestRows = Infinity
  let bestRaggedness = Infinity

  for (let columns = 1; columns <= maxColumns; columns += 1) {
    const rows = Math.ceil(itemCount / columns)
    const lastRowCount = itemCount % columns || columns
    const raggedness = columns - lastRowCount
    if (rows < bestRows || (rows === bestRows && raggedness < bestRaggedness)) {
      bestColumns = columns
      bestRows = rows
      bestRaggedness = raggedness
    }
  }

  return bestColumns
}
