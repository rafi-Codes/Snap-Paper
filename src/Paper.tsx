import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Header, Question } from './App'
import { getWordBankColumnCount, getWordBankItems, type MatchingTableData } from './questionTable'
import { getMcqOptionLabel } from './mcq'
import { paginateBlockHeights } from './pagination'

const PAGE_W = 794, PAGE_H = (257 * 96) / 25.4

function WordBankTable({ text }: { text: string }) {
  const items = getWordBankItems(text)
  const columns = getWordBankColumnCount(items.length)
  if (!columns) return null

  const rows = Math.ceil(items.length / columns)
  return <table className="p-word-bank" aria-label="Word or phrase table">
    <tbody>
      {Array.from({ length: rows }, (_, row) => <tr key={row}>
        {Array.from({ length: columns }, (_, column) => <td key={column}>{items[row * columns + column] ?? ''}</td>)}
      </tr>)}
    </tbody>
  </table>
}

function MatchingTableView({ table }: { table: MatchingTableData }) {
  return <table className="p-word-bank p-matching-table" aria-label="Matching table">
    <thead><tr>{table.headers.map((header, index) => <th key={index} scope="col">{header}</th>)}</tr></thead>
    <tbody>{table.rows.map((row, rowIndex) => <tr key={rowIndex}>
      {table.headers.map((_, columnIndex) => <td key={columnIndex}>{row[columnIndex] ?? ''}</td>)}
    </tr>)}</tbody>
  </table>
}

export default function Paper({ header: h, questions, total, onPaginationStatus }: {
  header: Header
  questions: Question[]
  total: string
  onPaginationStatus?: (hasOversizedBlock: boolean) => void
}) {
  const schoolTitle = h.school.trim()
  const examTitle = h.exam.trim()
  const blocks: ReactNode[] = [
    <header className="p-head">
      {h.logo && <img src={h.logo.dataUrl} alt={h.logo.name} />}
      {(schoolTitle || examTitle) && <h1>{schoolTitle || examTitle}</h1>}
      {schoolTitle && examTitle && <div className="p-exam">{examTitle}</div>}
      {(h.cls || h.subject) && <div className="p-class-subject">
        {h.cls && <span><b>Class:</b> {h.cls}</span>}
        {h.subject && <span><b>Subject:</b> {h.subject}</span>}
      </div>}
      <div className="p-row p-header-marks">
        <strong>{h.time && `Time: ${h.time}`}</strong>
        <strong>{total && `Full Marks: ${total}`}</strong>
      </div>
      <hr className="p-header-rule" />
      {h.extraInstruction && <div className="p-extra-instruction">{h.extraInstruction}</div>}
    </header>,
    ...questions.map((q, i) => (
      <section className="p-q" key={q.id}>
        {q.part && q.part !== questions[i - 1]?.part && <h2 className="p-part-heading">{q.part}</h2>}
        {q.images.length > 0 && <div className={`p-diagrams${q.images.length === 1 ? ' p-diagrams-single' : ''}`}>
          {q.images.map((image, index) => <figure className="p-diagram" key={image.id}>
            <img src={image.dataUrl} alt={image.name || `Diagram ${index + 1}`} />
            {image.subtitle?.trim() && <figcaption>{image.subtitle}</figcaption>}
          </figure>)}
        </div>}
        <div className="p-question">
          <strong className="p-number">{i + 1}.</strong>
          <div className="p-question-content">
            {q.instruction ? (
              <>
                <div className="p-question-head">
                  <b className="p-instruction">{q.instruction}</b>
                  {q.marks && <b className="p-marks">{q.marks}</b>}
                </div>
                {q.wordBankText !== undefined && <WordBankTable text={q.wordBankText} />}
                {q.matchingTable && <MatchingTableView table={q.matchingTable} />}
                <div className="p-body">{q.body}</div>
              </>
            ) : (
              <>
                <div className="p-question-head p-question-direct">
                  <div className="p-body">{q.body}</div>
                  {q.marks && <b className="p-marks">{q.marks}</b>}
                </div>
                {q.wordBankText !== undefined && <WordBankTable text={q.wordBankText} />}
                {q.matchingTable && <MatchingTableView table={q.matchingTable} />}
              </>
            )}
            {q.mcqOptions && q.mcqOptions.length > 0 && <div className="p-mcq-options" aria-label="Multiple-choice options">
              {q.mcqOptions.map((option, index) => <div className="p-mcq-option" key={index}>
                <b>{getMcqOptionLabel(option, index)}.</b>
                <span>{option.text}</span>
              </div>)}
            </div>}
            {q.mcqSubquestions && q.mcqSubquestions.length > 0 && <div className="p-mcq-subquestions" aria-label="Grouped multiple-choice questions">
              {q.mcqSubquestions.map((subquestion, subIndex) => <div className="p-mcq-subquestion" key={subIndex}>
                <div className="p-mcq-subquestion-stem">
                  <b>{subquestion.label.trim() || String.fromCharCode(97 + (subIndex % 26))}.</b>
                  <span>{subquestion.body}</span>
                  {subquestion.marks && <b className="p-marks">{subquestion.marks}</b>}
                </div>
                <div className="p-mcq-options">
                  {subquestion.options.map((option, optionIndex) => <div className="p-mcq-option" key={optionIndex}>
                    <b>{getMcqOptionLabel(option, optionIndex)}.</b>
                    <span>{option.text}</span>
                  </div>)}
                </div>
              </div>)}
            </div>}
          </div>
        </div>
      </section>
    )),
  ]
  const measure = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState<number[][]>([[0]])
  const [zoom, setZoom] = useState(1)
  const [tooTall, setTooTall] = useState(false)

  const paginate = () => {
    if (!measure.current) return
    const result = paginateBlockHeights(
      Array.from(measure.current.children, element => element.getBoundingClientRect().height),
      PAGE_H,
    )
    setTooTall(result.hasOversizedBlock)
    onPaginationStatus?.(result.hasOversizedBlock)
    setPages(current => JSON.stringify(current) === JSON.stringify(result.pages) ? current : result.pages)
  }
  useLayoutEffect(paginate)
  useLayoutEffect(() => {
    document.fonts.ready.then(paginate)
    document.fonts.addEventListener('loadingdone', paginate)
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === frame.current && entry.contentRect.width) {
          setZoom(Math.min(1, entry.contentRect.width / PAGE_W))
        }
        if (entry.target === measure.current) paginate()
      }
    })
    ro.observe(frame.current!)
    ro.observe(measure.current!)
    return () => { ro.disconnect(); document.fonts.removeEventListener('loadingdone', paginate) }
  }, [onPaginationStatus])

  return (
    <div ref={frame}>
      {tooTall && <p role="alert" className="paper-overflow-warning no-print">A paper section is taller than one A4 page. Split the oversized question or table before printing; PDF export is disabled to prevent missing content.</p>}
      <div ref={measure} className="paper measure" aria-hidden>{blocks.map((b, i) => <div key={i} className="block">{b}</div>)}</div>
      {pages.map((ids, p) => (
        <div key={p} className="paper page" style={{ zoom }}>
          {ids.map(i => <div key={i} className="block">{blocks[i]}</div>)}
          <footer>{p + 1} / {pages.length}</footer>
        </div>
      ))}
    </div>
  )
}
