import { describe, expect, it } from 'vitest'
import { parseOcrExtraction } from './ocrTypes'

describe('parseOcrExtraction', () => {
  it('preserves Bangla text and validates extracted table cells', () => {
    expect(parseOcrExtraction({
      instruction: 'নিচের প্রশ্নগুলোর উত্তর দাও',
      body: '১। বাংলাদেশের রাজধানীর নাম কী?',
      marks: '৫',
      wordBankText: '',
      matchingTable: {
        headers: ['Column A', 'Column B'],
        rows: [['ঢাকা', 'রাজধানী']],
      },
      mcqOptions: [
        { label: 'ক', text: 'ঢাকা' },
        { label: 'খ', text: 'চট্টগ্রাম' },
      ],
      mcqStructure: {
        layout: 'single',
        sharedInstruction: '',
        items: [{
          number: '',
          label: '',
          body: '১। বাংলাদেশের রাজধানীর নাম কী?',
          marks: '',
          options: [
            { label: 'ক', text: 'ঢাকা' },
            { label: 'খ', text: 'চট্টগ্রাম' },
          ],
        }],
      },
      uncertainText: ['অস্পষ্ট শব্দ: [unclear]'],
    })).toEqual({
      instruction: 'নিচের প্রশ্নগুলোর উত্তর দাও',
      body: '১। বাংলাদেশের রাজধানীর নাম কী?',
      marks: '৫',
      wordBankText: '',
      matchingTable: {
        headers: ['Column A', 'Column B'],
        rows: [['ঢাকা', 'রাজধানী']],
      },
      mcqOptions: [
        { label: 'ক', text: 'ঢাকা' },
        { label: 'খ', text: 'চট্টগ্রাম' },
      ],
      mcqStructure: {
        layout: 'single',
        sharedInstruction: '',
        items: [{
          number: '',
          label: '',
          body: '১। বাংলাদেশের রাজধানীর নাম কী?',
          marks: '',
          options: [
            { label: 'ক', text: 'ঢাকা' },
            { label: 'খ', text: 'চট্টগ্রাম' },
          ],
        }],
      },
      uncertainText: ['অস্পষ্ট শব্দ: [unclear]'],
    })
  })

  it('rejects malformed or unsupported table shapes', () => {
    expect(() => parseOcrExtraction({
      instruction: '',
      body: 'Text',
      marks: '',
      wordBankText: '',
      mcqOptions: [],
      matchingTable: { headers: ['Only one'], rows: [] },
      uncertainText: [],
    })).toThrow('unsupported number of columns')

    expect(() => parseOcrExtraction({
      instruction: '',
      body: 'Text',
      marks: '',
      wordBankText: '',
      mcqOptions: [],
      matchingTable: { headers: ['A', 'B'], rows: [['one']] },
      uncertainText: [],
    })).toThrow('invalid table cells')
  })

  it('accepts an ordinary question with no multiple-choice options', () => {
    expect(parseOcrExtraction({
      instruction: '',
      body: 'Question text',
      marks: '',
      wordBankText: '',
      matchingTable: null,
      mcqOptions: [],
      uncertainText: [],
    }).mcqOptions).toEqual([])
  })

  it('parses multiple independent and shared-instruction MCQs in printed order', () => {
    const shared = {
      instruction: 'নিচের প্রশ্নগুলোর উত্তর দাও',
      body: '',
      marks: '৪',
      wordBankText: '',
      mcqOptions: [],
      matchingTable: null,
      uncertainText: [],
    }
    const optionSet = [
      { label: 'ক', text: 'এক' },
      { label: 'খ', text: 'দুই' },
    ]

    expect(parseOcrExtraction({
      ...shared,
      mcqStructure: {
        layout: 'independent',
        sharedInstruction: 'Choose the correct answer.',
        items: [
          { number: '১', label: '', body: 'First stem', marks: '২', options: optionSet },
          { number: '২', label: '', body: 'Second stem', marks: '২', options: optionSet },
        ],
      },
    }).mcqStructure.items.map(item => item.number)).toEqual(['১', '২'])

    expect(parseOcrExtraction({
      ...shared,
      mcqStructure: {
        layout: 'grouped',
        sharedInstruction: 'নিচের নির্দেশনা অনুযায়ী উত্তর দাও',
        items: [
          { number: '', label: 'ক', body: 'First subquestion', marks: '', options: optionSet },
          { number: '', label: 'খ', body: 'Second subquestion', marks: '', options: optionSet },
        ],
      },
    }).mcqStructure.items.map(item => item.label)).toEqual(['ক', 'খ'])
  })

  it('rejects a response that claims there are no MCQs but returns MCQ options', () => {
    expect(() => parseOcrExtraction({
      instruction: '',
      body: 'Question',
      marks: '',
      wordBankText: '',
      matchingTable: null,
      uncertainText: [],
      mcqOptions: [
        { label: 'A', text: 'One' },
        { label: 'B', text: 'Two' },
      ],
      mcqStructure: { layout: 'none', sharedInstruction: '', items: [] },
    })).toThrow('inconsistent multiple-choice structure')
  })

  it('rejects malformed and incomplete multiple-choice options', () => {
    const base = {
      instruction: '',
      body: 'Question',
      marks: '',
      wordBankText: '',
      matchingTable: null,
      uncertainText: [],
    }

    expect(() => parseOcrExtraction({ ...base, mcqOptions: [{ label: 'A', text: 'One' }] }))
      .toThrow('invalid number of multiple-choice options')
    expect(() => parseOcrExtraction({
      ...base,
      mcqOptions: [{ label: 'A', text: 'One' }, { label: 'B', text: '' }],
    })).toThrow('invalid multiple-choice option')
  })
})
