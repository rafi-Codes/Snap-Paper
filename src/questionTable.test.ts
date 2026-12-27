import { expect, test } from 'vitest'
import { createMatchingTable, getWordBankColumnCount, getWordBankItems, resizeMatchingTable } from './questionTable'

test('parses non-empty word bank entries one per line', () => {
  expect(getWordBankItems(' there \nwas born\n\nlet alone ')).toEqual(['there', 'was born', 'let alone'])
})

test('chooses balanced word bank columns up to five', () => {
  expect(getWordBankColumnCount(0)).toBe(0)
  expect(getWordBankColumnCount(3)).toBe(3)
  expect(getWordBankColumnCount(6)).toBe(3)
  expect(getWordBankColumnCount(10)).toBe(5)
  expect(getWordBankColumnCount(11)).toBe(4)
})

test('resizes matching tables without losing existing headers or cell values', () => {
  const table = createMatchingTable()
  table.headers[1] = 'Column B'
  table.rows[0][0] = 'Patriotism is a great virtue'
  table.rows[0][1] = 'to be ready to fight against'

  const expanded = resizeMatchingTable(table, 4)
  expect(expanded.headers).toEqual(['Column A', 'Column B', 'Column C', 'Column D'])
  expect(expanded.rows[0]).toEqual(['Patriotism is a great virtue', 'to be ready to fight against', '', ''])

  const narrowed = resizeMatchingTable(expanded, 2)
  expect(narrowed.headers).toHaveLength(2)
  expect(narrowed.rows[0]).toEqual(['Patriotism is a great virtue', 'to be ready to fight against'])
})
