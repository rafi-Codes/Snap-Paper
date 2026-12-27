import { expect, test } from 'vitest'
import { normalizeDraft, type Draft } from './draft'
import { createMatchingTable } from './questionTable'

test('migrates legacy logo and question images into file attachments', () => {
  const draft = {
    header: { school: '', exam: '', cls: '', subject: '', time: '', full: '', logo: 'data:image/png;base64,YWJj' },
    qs: [{ id: 'q1', part: 'Part A - Grammar', instruction: '', marks: '', body: '', image: 'data:image/png;base64,YWJj' }],
    deleted: {
      q: { id: 'q2', part: 'Part B - Reading', instruction: '', marks: '', body: '', image: 'data:image/png;base64,YWJj' },
      i: 1,
    },
    sel: 'q1',
  } as unknown as Draft

  const migrated = normalizeDraft(draft)

  expect(migrated.header.logo).toMatchObject({
    name: 'Existing logo',
    type: 'image/png',
    size: 3,
    dataUrl: 'data:image/png;base64,YWJj',
  })
  expect(migrated.header.extraInstruction).toBe('')
  expect(migrated.qs[0].images).toEqual([{
    id: 'legacy-q1',
    name: 'Existing diagram',
    type: 'image/png',
    size: 3,
    dataUrl: 'data:image/png;base64,YWJj',
  }])
  expect(migrated.qs[0]).not.toHaveProperty('image')
  expect(migrated.parts).toEqual(['Part A - Grammar', 'Part B - Reading'])
  expect(migrated.deleted?.q.images[0].name).toBe('Existing diagram')
})

test('preserves attachment metadata from an updated draft', () => {
  const image = { id: 'image-1', name: 'diagram.png', type: 'image/png', size: 12, dataUrl: 'data:image/png;base64,YWJj' }
  const mcqOptions = [
    { label: 'A', text: 'Option one' },
    { label: 'B', text: 'Option two' },
  ]
  const draft: Draft = {
    header: { school: '', exam: '', cls: '', subject: '', time: '', full: '', extraInstruction: 'Answer all questions.', logo: image },
    qs: [{
      id: 'q1',
      name: 'Fractions practice',
      part: '',
      instruction: '',
      marks: '',
      body: '',
      images: [image],
      wordBankText: 'there\nwas born\nlet alone',
      matchingTable: createMatchingTable(3),
      mcqOptions,
      mcqSubquestions: [{
        label: 'ক',
        body: 'প্রশ্ন',
        marks: '১',
        options: mcqOptions,
      }],
    }],
    parts: [],
    sel: 'q1',
  }

  expect(normalizeDraft(draft).qs[0].images).toEqual([image])
  expect(normalizeDraft(draft).qs[0].name).toBe('Fractions practice')
  expect(normalizeDraft(draft).qs[0].wordBankText).toBe('there\nwas born\nlet alone')
  expect(normalizeDraft(draft).qs[0].matchingTable).toEqual(createMatchingTable(3))
  expect(normalizeDraft(draft).qs[0].mcqOptions).toEqual(mcqOptions)
  expect(normalizeDraft(draft).qs[0].mcqSubquestions).toEqual([{
    label: 'ক',
    body: 'প্রশ্ন',
    marks: '১',
    options: mcqOptions,
  }])
  expect(normalizeDraft(draft).header.logo).toEqual(image)
  expect(normalizeDraft(draft).header.extraInstruction).toBe('Answer all questions.')
})
