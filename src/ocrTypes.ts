import type { MatchingTableData } from './questionTable'
import { MAX_MCQ_OPTIONS, MAX_MCQ_SUBQUESTIONS, type McqOption } from './mcq'

export type OcrMcqItem = {
  number: string
  label: string
  body: string
  marks: string
  options: McqOption[]
}

export type OcrMcqStructure = {
  layout: 'none' | 'single' | 'independent' | 'grouped'
  sharedInstruction: string
  items: OcrMcqItem[]
}

export type OcrExtraction = {
  instruction: string
  body: string
  marks: string
  wordBankText: string
  matchingTable: MatchingTableData | null
  mcqOptions: McqOption[]
  mcqStructure: OcrMcqStructure
  uncertainText: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string') throw new Error(`OCR response is missing valid "${key}" text.`)
  return value
}

function parseOptions(value: unknown): McqOption[] {
  if (!Array.isArray(value) ||
    (value.length > 0 && value.length < 2) ||
    value.length > MAX_MCQ_OPTIONS) {
    throw new Error('OCR response contains an invalid number of multiple-choice options.')
  }
  return value.map(option => {
    if (!isRecord(option) || typeof option.label !== 'string' ||
      typeof option.text !== 'string' || !option.text.trim()) {
      throw new Error('OCR response contains an invalid multiple-choice option.')
    }
    return { label: option.label, text: option.text }
  })
}

function parseMcqStructure(value: unknown, legacyOptions: McqOption[], body: string): OcrMcqStructure {
  if (value === undefined) {
    return legacyOptions.length
      ? {
          layout: 'single',
          sharedInstruction: '',
          items: [{ number: '', label: '', body, marks: '', options: legacyOptions }],
        }
      : { layout: 'none', sharedInstruction: '', items: [] }
  }
  if (!isRecord(value) ||
    !['none', 'single', 'independent', 'grouped'].includes(String(value.layout)) ||
    typeof value.sharedInstruction !== 'string' ||
    !Array.isArray(value.items) ||
    value.items.length > MAX_MCQ_SUBQUESTIONS) {
    throw new Error('OCR response contains an invalid multiple-choice structure.')
  }
  const layout = value.layout as OcrMcqStructure['layout']
  const items = value.items.map(item => {
    if (!isRecord(item) ||
      typeof item.number !== 'string' ||
      typeof item.label !== 'string' ||
      typeof item.body !== 'string' ||
      typeof item.marks !== 'string') {
      throw new Error('OCR response contains an invalid multiple-choice question.')
    }
    const options = parseOptions(item.options)
    if (!item.body.trim() || options.length < 2) {
      throw new Error('OCR response contains an incomplete multiple-choice question.')
    }
    return {
      number: item.number,
      label: item.label,
      body: item.body,
      marks: item.marks,
      options,
    }
  })

  if ((layout === 'none' && items.length) ||
    (layout === 'single' && items.length !== 1) ||
    ((layout === 'independent' || layout === 'grouped') && items.length < 1) ||
    (layout === 'grouped' && !value.sharedInstruction.trim()) ||
    (layout !== 'single' && legacyOptions.length > 0)) {
    throw new Error('OCR response contains an inconsistent multiple-choice structure.')
  }
  return { layout, sharedInstruction: value.sharedInstruction, items }
}

export function parseOcrExtraction(value: unknown): OcrExtraction {
  if (!isRecord(value)) throw new Error('OCR response was not a valid question.')

  const rawTable = value.matchingTable
  let matchingTable: MatchingTableData | null = null
  if (rawTable !== null && rawTable !== undefined) {
    if (!isRecord(rawTable) || !Array.isArray(rawTable.headers) || !Array.isArray(rawTable.rows)) {
      throw new Error('OCR response contains an invalid table.')
    }

    if (rawTable.headers.length || rawTable.rows.length) {
      if (rawTable.headers.length < 2 || rawTable.headers.length > 6) {
        throw new Error('OCR returned a table with an unsupported number of columns.')
      }

      const headers = rawTable.headers
      const rows = rawTable.rows
      if (rows.length > 40 || !headers.every((header): header is string => typeof header === 'string')) {
        throw new Error('OCR response contains invalid table cells.')
      }
      if (!rows.every((row): row is string[] => Array.isArray(row) &&
        row.length === headers.length &&
        row.every((cell): cell is string => typeof cell === 'string'))) {
        throw new Error('OCR response contains invalid table cells.')
      }
      matchingTable = { headers, rows }
    }
  }

  const uncertainText = value.uncertainText
  if (!Array.isArray(uncertainText) ||
    !uncertainText.every((item): item is string => typeof item === 'string')) {
    throw new Error('OCR response contains invalid uncertainty notes.')
  }

  const instruction = requiredString(value, 'instruction')
  const body = requiredString(value, 'body')
  const marks = requiredString(value, 'marks')
  const wordBankText = requiredString(value, 'wordBankText')
  const mcqOptions = parseOptions(value.mcqOptions)
  const mcqStructure = parseMcqStructure(value.mcqStructure, mcqOptions, body)
  if (![instruction, body, marks, wordBankText].some(text => text.trim()) &&
    !matchingTable && !mcqOptions.length && !mcqStructure.items.length) {
    throw new Error('No question text could be read from this image.')
  }

  return {
    instruction,
    body,
    marks,
    wordBankText,
    matchingTable,
    mcqOptions,
    mcqStructure,
    uncertainText,
  }
}
