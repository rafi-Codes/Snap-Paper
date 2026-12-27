export type McqOption = {
  label: string
  text: string
}

export type McqSubquestion = {
  label: string
  body: string
  marks?: string
  options: McqOption[]
}

export const MAX_MCQ_OPTIONS = 8
export const MAX_MCQ_SUBQUESTIONS = 40

export function createMcqOption(index: number): McqOption {
  return { label: String.fromCharCode(65 + index), text: '' }
}

export function createDefaultMcqOptions(): McqOption[] {
  return Array.from({ length: 4 }, (_, index) => createMcqOption(index))
}

export function createMcqSubquestion(index: number): McqSubquestion {
  return {
    label: String.fromCharCode(97 + (index % 26)),
    body: '',
    marks: '',
    options: createDefaultMcqOptions(),
  }
}

export function getMcqOptionLabel(option: McqOption, index: number): string {
  return option.label.trim() || String.fromCharCode(65 + index)
}
