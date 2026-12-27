import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  TabStopType,
  WidthType,
} from 'docx'
import type { IParagraphOptions } from 'docx'
import type { Header, Question } from './App'
import { getWordBankColumnCount, getWordBankItems, type MatchingTableData } from './questionTable'
import { getMcqOptionLabel, type McqOption } from './mcq'

type ExportOptions = {
  header: Header
  questions: Question[]
  total: string
  onProgress: (percent: number) => void
}

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

async function dataUrlToPng(dataUrl: string): Promise<{ data: Uint8Array; width: number; height: number } | undefined> {
  if (!/^data:image\//i.test(dataUrl)) return undefined

  const image = new Image()
  image.src = dataUrl
  await image.decode()

  const maxWidth = 560
  const scale = Math.min(1, maxWidth / Math.max(image.naturalWidth, image.naturalHeight))
  const width = Math.max(1, Math.round(image.naturalWidth * scale))
  const height = Math.max(1, Math.round(image.naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return undefined
  context.drawImage(image, 0, 0, width, height)

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return undefined
  return { data: new Uint8Array(await blob.arrayBuffer()), width, height }
}

function textParagraph(text: string, options: IParagraphOptions = {}, fontSize = 24): Paragraph {
  return new Paragraph({
    ...options,
    children: text
      ? [new TextRun({ text, font: 'Times New Roman', size: fontSize })]
      : [],
  })
}

function borderedTable(data: string[][], headerRows = 0): Table {
  const columns = data[0]?.length ?? 0
  if (!columns) throw new Error('Cannot export a table without columns.')
  const width = 9746
  const columnWidths = Array.from({ length: columns }, (_, column) =>
    Math.floor(width / columns) + (column < width % columns ? 1 : 0),
  )

  return new Table({
    width: { size: width, type: WidthType.DXA },
    columnWidths,
    layout: TableLayoutType.FIXED,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
    },
    rows: data.map((cells, row) => new TableRow({
      children: Array.from({ length: columns }, (_, column) => {
        const text = cells[column] ?? ''
        return new TableCell({
          width: { size: columnWidths[column], type: WidthType.DXA },
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0, line: 336 },
            children: text ? [new TextRun({ text, bold: row < headerRows, font: 'Times New Roman', size: 24 })] : [],
          })],
        })
      }),
    })),
  })
}

function wordBankTable(items: string[]): Table {
  const columns = getWordBankColumnCount(items.length)
  const rows = Math.ceil(items.length / columns)
  return borderedTable(Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => items[row * columns + column] ?? ''),
  ))
}

function matchingTable(table: MatchingTableData): Table {
  return borderedTable([table.headers, ...table.rows], 1)
}

function mcqOptionsTable(options: McqOption[]): Table {
  const tableWidth = 9106
  const columnWidth = Math.floor(tableWidth / 2)
  const noBorder = { style: BorderStyle.NIL, size: 0, color: 'FFFFFF' }
  const rows = Array.from({ length: Math.ceil(options.length / 2) }, (_, row) => new TableRow({
    children: Array.from({ length: 2 }, (_, column) => {
      const index = row * 2 + column
      const option = options[index]
      return new TableCell({
        width: { size: columnWidth, type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        children: [new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: 640 },
          spacing: { before: 0, after: 40, line: 336 },
          children: option ? [
            new TextRun({
              text: `${getMcqOptionLabel(option, index)}. `,
              bold: true,
              font: 'Times New Roman',
              size: 24,
            }),
            new TextRun({ text: option.text, font: 'Times New Roman', size: 24 }),
          ] : [],
        })],
      })
    }),
  }))

  return new Table({
    width: { size: tableWidth, type: WidthType.DXA },
    columnWidths: [columnWidth, tableWidth - columnWidth],
    indent: { size: 640, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows,
  })
}

function diagramTable(diagrams: Array<{ data: Uint8Array; width: number; height: number; subtitle?: string }>): Table {
  const tableWidth = 9746
  const columnWidth = Math.floor(tableWidth / 2)
  const noBorder = { style: BorderStyle.NIL, size: 0, color: 'FFFFFF' }
  const rows = Array.from({ length: Math.ceil(diagrams.length / 2) }, (_, row) => new TableRow({
    cantSplit: true,
    children: Array.from({ length: 2 }, (_, column) => {
      const diagram = diagrams[row * 2 + column]
      const children: Paragraph[] = []
      if (diagram) {
        const scale = Math.min(1, 240 / diagram.width, 160 / diagram.height)
        children.push(new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 0 },
          children: [new ImageRun({
            type: 'png',
            data: diagram.data,
            transformation: {
              width: Math.max(1, Math.round(diagram.width * scale)),
              height: Math.max(1, Math.round(diagram.height * scale)),
            },
          })],
        }))
        if (diagram.subtitle?.trim()) {
          children.push(textParagraph(diagram.subtitle.trim(), {
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
          }, 20))
        }
      } else {
        children.push(new Paragraph({ children: [] }))
      }
      return new TableCell({
        width: { size: columnWidth, type: WidthType.DXA },
        margins: { top: 40, bottom: 40, left: 80, right: 80 },
        children,
      })
    }),
  }))

  return new Table({
    width: { size: tableWidth, type: WidthType.DXA },
    columnWidths: [columnWidth, tableWidth - columnWidth],
    layout: TableLayoutType.FIXED,
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows,
  })
}

function safeFilename(header: Header): string {
  const name = [header.school, header.exam, header.subject].filter(Boolean).join('-')
  const cleaned = name.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').replace(/\s+/g, ' ').trim()
  return `${cleaned || 'question-paper'}.docx`
}

export async function exportQuestionPaper({ header, questions, total, onProgress }: ExportOptions): Promise<string> {
  const body: (Paragraph | Table)[] = []
  const imageCount = Number(Boolean(header.logo)) + questions.reduce((count, question) => count + question.images.length, 0)
  let imagesProcessed = 0
  onProgress(5)
  await nextFrame()

  const updateImageProgress = async () => {
    imagesProcessed += 1
    onProgress(10 + (imagesProcessed / Math.max(1, imageCount)) * 60)
    await nextFrame()
  }

  if (header.logo) {
    const logo = await dataUrlToPng(header.logo.dataUrl)
    await updateImageProgress()
    if (logo) {
      body.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new ImageRun({
          type: 'png',
          data: logo.data,
          transformation: { width: Math.min(logo.width, 120), height: Math.min(logo.height, 120) },
        })],
      }))
    }
  }

  const schoolTitle = header.school.trim()
  const examTitle = header.exam.trim()
  const mainTitle = schoolTitle || examTitle
  if (mainTitle) body.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 80 },
    children: [new TextRun({ text: mainTitle, bold: true, font: 'Times New Roman', size: 24 })],
  }))
  if (schoolTitle && examTitle) {
    body.push(textParagraph(examTitle, { alignment: AlignmentType.CENTER, spacing: { after: 80 } }, 26))
  }

  const classAndSubject: TextRun[] = []
  if (header.cls) {
    classAndSubject.push(new TextRun({ text: 'Class: ', bold: true, font: 'Times New Roman', size: 26 }))
    classAndSubject.push(new TextRun({ text: header.cls, font: 'Times New Roman', size: 26 }))
  }
  if (header.subject) {
    if (classAndSubject.length) classAndSubject.push(new TextRun({ text: '   ', font: 'Times New Roman', size: 26 }))
    classAndSubject.push(new TextRun({ text: 'Subject: ', bold: true, font: 'Times New Roman', size: 26 }))
    classAndSubject.push(new TextRun({ text: header.subject, font: 'Times New Roman', size: 26 }))
  }
  if (classAndSubject.length) body.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 80 },
    children: classAndSubject,
  }))

  if (header.time || total) {
    body.push(new Paragraph({
      spacing: { after: 80 },
      tabStops: [{ type: TabStopType.RIGHT, position: 9746 }],
      children: [
        new TextRun({ text: header.time ? `Time: ${header.time}` : '', bold: true, font: 'Times New Roman', size: 24 }),
        new TextRun({ text: `\t${total ? `Full Marks: ${total}` : ''}`, bold: true, font: 'Times New Roman', size: 24 }),
      ],
      alignment: AlignmentType.LEFT,
    }))
  }

  body.push(new Paragraph({
    spacing: { before: 0, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, color: '000000', size: 4, space: 1 } },
  }))
  if (header.extraInstruction) {
    body.push(new Paragraph({
      spacing: { after: 120 },
      children: [new TextRun({
        text: header.extraInstruction,
        italics: true,
        font: 'Times New Roman',
        size: 26,
      })],
    }))
  }

  let previousPart = ''
  for (let index = 0; index < questions.length; index += 1) {
    const question = questions[index]
    const startsPart = Boolean(question.part && question.part !== previousPart)
    if (startsPart) {
      body.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 480 },
        children: [new TextRun({ text: question.part, bold: true, font: 'Times New Roman', size: 26 })],
      }))
      previousPart = question.part
    }

    const diagrams: Array<{ data: Uint8Array; width: number; height: number; subtitle?: string }> = []
    for (const image of question.images) {
      const diagram = await dataUrlToPng(image.dataUrl)
      await updateImageProgress()
      if (diagram) {
        diagrams.push({ ...diagram, subtitle: image.subtitle })
      }
    }
    if (diagrams.length) {
      body.push(diagramTable(diagrams))
      body.push(textParagraph('', { spacing: { after: 80 } }, 1))
    }

    const hasInstruction = Boolean(question.instruction.trim())
    const bodyLines = question.body.split(/\r?\n/)
    const firstDirectBodyLine = hasInstruction ? '' : bodyLines.shift() ?? ''
    body.push(new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      indent: { left: 640, hanging: 640 },
      tabStops: [
        { type: TabStopType.LEFT, position: 640 },
        { type: TabStopType.RIGHT, position: 9746 },
      ],
      spacing: { before: startsPart ? 0 : 100, after: 120 },
      children: [
        new TextRun({
          text: `${index + 1}.\t`,
          bold: true,
          font: 'Times New Roman',
          size: 24,
        }),
        new TextRun({
          text: hasInstruction ? question.instruction : firstDirectBodyLine,
          bold: hasInstruction,
          font: 'Times New Roman',
          size: 24,
        }),
        ...(question.marks ? [new TextRun({
          text: `\t${question.marks}`,
          bold: true,
          font: 'Times New Roman',
          size: 24,
        })] : []),
      ],
    }))

    const wordBankItems = getWordBankItems(question.wordBankText ?? '')
    if (hasInstruction && wordBankItems.length) body.push(wordBankTable(wordBankItems))
    if (hasInstruction && question.matchingTable) body.push(matchingTable(question.matchingTable))

    for (const line of bodyLines) {
      body.push(textParagraph(line, {
        spacing: { after: 60 },
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 640 },
      }))
    }

    if (!hasInstruction && wordBankItems.length) body.push(wordBankTable(wordBankItems))
    if (!hasInstruction && question.matchingTable) body.push(matchingTable(question.matchingTable))

    const mcqOptions = question.mcqOptions ?? []
    for (let optionIndex = 0; optionIndex < mcqOptions.length; optionIndex += 1) {
      const option = mcqOptions[optionIndex]
      body.push(new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 640 },
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `${getMcqOptionLabel(option, optionIndex)}. `,
            bold: true,
            font: 'Times New Roman',
            size: 24,
          }),
          new TextRun({ text: option.text, font: 'Times New Roman', size: 24 }),
        ],
      }))
    }
    const subquestions = question.mcqSubquestions ?? []
    for (let subIndex = 0; subIndex < subquestions.length; subIndex += 1) {
      const subquestion = subquestions[subIndex]
      const label = subquestion.label.trim() || String.fromCharCode(97 + (subIndex % 26))
      body.push(new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 640 },
        spacing: { before: 60, after: 40 },
        children: [
          new TextRun({ text: `${label}. `, bold: true, font: 'Times New Roman', size: 24 }),
          new TextRun({ text: subquestion.body, font: 'Times New Roman', size: 24 }),
          ...(subquestion.marks ? [new TextRun({ text: `  ${subquestion.marks}`, bold: true, font: 'Times New Roman', size: 24 })] : []),
        ],
      }))
      if (subquestion.options.length) body.push(mcqOptionsTable(subquestion.options))
    }
    if (index < questions.length - 1) body.push(new Paragraph({ spacing: { after: 120 }, children: [] }))
  }

  onProgress(75)
  await nextFrame()
  const doc = new Document({
    creator: 'SnapPaper',
    title: header.exam || header.subject || 'Question Paper',
    description: 'Exported question paper',
    styles: {
      default: {
        document: {
          run: { font: 'Times New Roman', size: 24 },
          paragraph: { spacing: { line: 336, after: 120 } },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1080, right: 1080, bottom: 1080, left: 1080, header: 300, footer: 300 },
        },
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 24 }),
              new TextRun({ text: ' / ', font: 'Times New Roman', size: 24 }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Times New Roman', size: 24 }),
            ],
          })],
        }),
      },
      children: body,
    }],
  })

  onProgress(85)
  await nextFrame()
  const blob = await Packer.toBlob(doc)
  onProgress(95)
  await nextFrame()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = safeFilename(header)
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  onProgress(100)
  await new Promise(resolve => window.setTimeout(resolve, 150))
  return anchor.download
}
