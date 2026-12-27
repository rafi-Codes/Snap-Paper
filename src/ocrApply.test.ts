import { describe, expect, it } from 'vitest'
import type { Question } from './App'
import type { OcrExtraction } from './ocrTypes'
import { applyOcrExtractions } from './ocrApply'

const blankQuestion: Question = {
  id: 'target',
  part: '',
  instruction: '',
  marks: '',
  body: '',
  images: [],
}

const options = [
  { label: 'A', text: 'First option' },
  { label: 'B', text: 'Second option' },
]

function extraction(layout: 'single' | 'independent' | 'grouped', items: OcrExtraction['mcqStructure']['items'], sharedInstruction = ''): OcrExtraction {
  return {
    instruction: sharedInstruction,
    body: '',
    marks: '',
    wordBankText: '',
    matchingTable: null,
    mcqOptions: [],
    mcqStructure: { layout, sharedInstruction, items },
    uncertainText: [],
  }
}

describe('applyOcrExtractions', () => {
  it('fills one selected blank question with a single MCQ and appends the next scan after it', () => {
    const first = applyOcrExtractions({
      questions: [blankQuestion],
      targetId: 'target',
      extractions: [extraction('single', [{ number: '', label: '', body: 'First stem', marks: '', options }])],
      appendAfterId: '',
      appendTargetId: '',
      createId: () => 'generated-1',
    })
    expect(first.questions).toHaveLength(1)
    expect(first.questions[0].body).toBe('First stem')

    const second = applyOcrExtractions({
      questions: first.questions,
      targetId: 'target',
      extractions: [extraction('single', [{ number: '', label: '', body: 'Second stem', marks: '', options }])],
      appendAfterId: first.appendAfterId,
      appendTargetId: 'target',
      createId: () => 'generated-2',
    })
    expect(second.questions.map(question => question.body)).toEqual(['First stem', 'Second stem'])
  })

  it('keeps the existing single-MCQ replace workflow for a non-MCQ selected question', () => {
    const existing = { ...blankQuestion, body: 'Old text', instruction: 'Old instruction', marks: '2' }
    const result = applyOcrExtractions({
      questions: [existing],
      targetId: 'target',
      extractions: [extraction('single', [{ number: '', label: '', body: 'New stem', marks: '', options }])],
      appendAfterId: '',
      appendTargetId: '',
      createId: () => 'generated-1',
    })

    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].id).toBe('target')
    expect(result.questions[0].body).toBe('New stem')
  })

  it('turns an independent batch into ordered question cards and appends a later scan after the batch', () => {
    const first = applyOcrExtractions({
      questions: [blankQuestion],
      targetId: 'target',
      extractions: [extraction('independent', [
        { number: '1', label: '', body: 'First', marks: '1', options },
        { number: '2', label: '', body: 'Second', marks: '1', options },
      ], 'Choose one.')],
      appendAfterId: '',
      appendTargetId: '',
      createId: (() => { let id = 0; return () => `generated-${++id}` })(),
    })
    expect(first.questions.map(question => question.body)).toEqual(['First', 'Second'])

    const second = applyOcrExtractions({
      questions: first.questions,
      targetId: 'target',
      extractions: [extraction('single', [{ number: '', label: '', body: 'Third', marks: '', options }])],
      appendAfterId: first.appendAfterId,
      appendTargetId: 'target',
      createId: () => 'generated-3',
    })
    expect(second.questions.map(question => question.body)).toEqual(['First', 'Second', 'Third'])
  })

  it('appends grouped subquestions to the selected shared-instruction question', () => {
    const grouped = extraction('grouped', [
      { number: '', label: 'a', body: 'First subquestion', marks: '1', options },
      { number: '', label: 'b', body: 'Second subquestion', marks: '', options },
    ], 'Choose the correct answers.')
    const result = applyOcrExtractions({
      questions: [blankQuestion],
      targetId: 'target',
      extractions: [grouped, grouped],
      appendAfterId: '',
      appendTargetId: '',
      createId: () => 'unused',
    })
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].instruction).toBe('Choose the correct answers.')
    expect(result.questions[0].mcqSubquestions?.map(item => item.label)).toEqual(['a', 'b', 'a', 'b'])
    expect(result.questions[0].mcqSubquestions?.[0].marks).toBe('1')
  })
})
