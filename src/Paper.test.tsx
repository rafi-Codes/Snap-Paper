import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { Header, Question } from './App'
import Paper from './Paper'

it('places diagrams before question instructions and prints MCQ choices in order', () => {
  const header: Header = {
    school: '',
    exam: '',
    cls: '',
    subject: '',
    time: '',
    full: '',
    extraInstruction: '',
    logo: null,
  }
  const question: Question = {
    id: 'q1',
    part: '',
    instruction: 'Choose the correct answer.',
    marks: '',
    body: 'What is 2 + 2?',
    images: [
      {
        id: 'diagram-1',
        name: 'diagram.png',
        type: 'image/png',
        size: 1,
        dataUrl: 'data:image/png;base64,AA==',
        subtitle: 'Figure 1: Diagram',
      },
      {
        id: 'diagram-2',
        name: 'diagram-2.png',
        type: 'image/png',
        size: 1,
        dataUrl: 'data:image/png;base64,AA==',
      },
    ],
    mcqOptions: [
      { label: 'A', text: '3' },
      { label: 'B', text: '4' },
    ],
    mcqSubquestions: [
      {
        label: 'a',
        body: 'Which number comes first?',
        marks: '1',
        options: [
          { label: 'i', text: '1' },
          { label: 'ii', text: '2' },
        ],
      },
    ],
  }

  const markup = renderToStaticMarkup(<Paper header={header} questions={[question]} total="" />)

  expect(markup.indexOf('alt="diagram.png"')).toBeLessThan(markup.indexOf('class="p-instruction"'))
  expect(markup).toContain('Figure 1: Diagram')
  expect(markup).toContain('alt="diagram-2.png"')
  expect(markup.match(/class="p-diagram"/g)).toHaveLength(2)
  expect(markup).toContain('Which number comes first?')
  expect(markup).toContain('class="p-mcq-subquestions"')
  expect(markup).toContain('>i.</b>')
  expect(markup.indexOf('What is 2 + 2?')).toBeLessThan(markup.indexOf('>A.</b>'))
  expect(markup.indexOf('>A.</b>')).toBeLessThan(markup.indexOf('>B.</b>'))
})
