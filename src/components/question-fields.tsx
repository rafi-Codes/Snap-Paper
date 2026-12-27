import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createMcqOption, createMcqSubquestion, getMcqOptionLabel, MAX_MCQ_OPTIONS, MAX_MCQ_SUBQUESTIONS, type McqOption, type McqSubquestion } from '../mcq'
import { MAX_MATCHING_TABLE_COLUMNS, MIN_MATCHING_TABLE_COLUMNS, resizeMatchingTable, type MatchingTableData } from '../questionTable'

export function MatchingTableEditor({ table, onChange, onRemove }: {
  table: MatchingTableData
  onChange: (table: MatchingTableData) => void
  onRemove: () => void
}) {
  const updateHeader = (column: number, value: string) => {
    onChange({ ...table, headers: table.headers.map((header, index) => index === column ? value : header) })
  }
  const updateCell = (row: number, column: number, value: string) => {
    onChange({
      ...table,
      rows: table.rows.map((cells, rowIndex) => rowIndex === row
        ? cells.map((cell, columnIndex) => columnIndex === column ? value : cell)
        : cells),
    })
  }
  const addRow = () => onChange({ ...table, rows: [...table.rows, Array(table.headers.length).fill('')] })
  const removeLastRow = () => onChange({ ...table, rows: table.rows.slice(0, -1) })
  const adjustColumns = (count: number) => onChange(resizeMatchingTable(table, table.headers.length + count))

  return (
    <div className="wide matching-table-editor">
      <div className="matching-table-toolbar">
        <div className="matching-column-count">
          <span className="field-label">Columns</span>
          <div className="matching-table-stepper" aria-label={`${table.headers.length} columns`}>
          <button type="button" aria-label="Remove column" disabled={table.headers.length <= MIN_MATCHING_TABLE_COLUMNS} onClick={() => adjustColumns(-1)}>−</button>
          <strong aria-live="polite">{table.headers.length}</strong>
          <button type="button" aria-label="Add column" disabled={table.headers.length >= MAX_MATCHING_TABLE_COLUMNS} onClick={() => adjustColumns(1)}>+</button>
          </div>
        </div>
        <button type="button" className="danger word-bank-remove" onClick={onRemove}>Remove table</button>
      </div>
      <div className="matching-table-scroll">
        <table className="matching-table-input" style={{ minWidth: `${Math.max(360, table.headers.length * 120)}px` }}>
          <thead>
            <tr>{table.headers.map((header, column) => (
              <th key={column}>
                <input
                  type="text"
                  value={header}
                  aria-label={`${header || `Column ${column + 1}`} heading`}
                  onChange={event => updateHeader(column, event.target.value)}
                />
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {table.rows.map((cells, row) => (
              <tr key={row}>{table.headers.map((header, column) => (
                <td key={column}>
                  <input
                    type="text"
                    value={cells[column] ?? ''}
                    aria-label={`Row ${row + 1}, ${header || `column ${column + 1}`}`}
                    onChange={event => updateCell(row, column, event.target.value)}
                  />
                </td>
              ))}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="matching-table-footer">
        <button type="button" className="word-bank-add" onClick={addRow}>+ Add row</button>
        <button type="button" className="word-bank-remove" onClick={removeLastRow} disabled={!table.rows.length}>Remove last row</button>
      </div>
    </div>
  )
}

export function PartSelect({ value, options, onChange }: {
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = Math.max(options.indexOf(value), 0)
  const selectedLabel = value || 'Unassigned'

  useEffect(() => {
    if (open) {
      const activeOption = optionRefs.current[activeIndex]
      activeOption?.focus()
      activeOption?.scrollIntoView({ block: 'nearest' })
    }
  }, [open, activeIndex])

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [open])

  const showMenu = (index = selectedIndex) => {
    setActiveIndex(index)
    setOpen(true)
  }
  const moveActive = (index: number) => {
    if (options.length) setActiveIndex((index + options.length) % options.length)
  }
  const findMatch = (key: string, from: number) => {
    for (let offset = 1; offset <= options.length; offset += 1) {
      const index = (from + offset) % options.length
      const label = options[index] || 'Unassigned'
      if (label.toLocaleLowerCase().startsWith(key.toLocaleLowerCase())) return index
    }
    return -1
  }
  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const index = event.key === 'Home' ? 0
        : event.key === 'End' ? options.length - 1
        : selectedIndex
      showMenu(index)
      return
    }
    if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const index = findMatch(event.key, selectedIndex)
      if (index >= 0) {
        event.preventDefault()
        setActiveIndex(index)
        setOpen(true)
      }
    }
  }
  const handleOptionKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(index + (event.key === 'ArrowDown' ? 1 : -1))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      moveActive(event.key === 'Home' ? 0 : options.length - 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    } else if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const match = findMatch(event.key, index)
      if (match >= 0) {
        event.preventDefault()
        moveActive(match)
      }
    }
  }
  const choose = (option: string) => {
    onChange(option)
    setOpen(false)
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  return (
    <div
      ref={rootRef}
      className={`part-select${open ? ' is-open' : ''}`}
      onBlur={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="part-select-trigger"
        aria-label={`Part group: ${selectedLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => open ? setOpen(false) : showMenu()}
        onKeyDown={handleTriggerKeyDown}
      >
        <span>{selectedLabel}</span>
        <span className="part-select-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className="part-select-menu" role="listbox" aria-label="Part group">
          {options.map((option, index) => {
            const label = option || 'Unassigned'
            const selected = value === option
            return (
              <button
                key={option}
                ref={element => { optionRefs.current[index] = element }}
                type="button"
                role="option"
                className="part-select-option"
                aria-selected={selected}
                tabIndex={index === activeIndex ? 0 : -1}
                onClick={() => choose(option)}
                onKeyDown={event => handleOptionKeyDown(event, index)}
              >
                <span>{label}</span>
                <span className="part-select-check" aria-hidden="true">{selected ? '✓' : ''}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function McqOptionsEditor({ options, onChange, onRemove }: {
  options: McqOption[]
  onChange: (options: McqOption[]) => void
  onRemove?: () => void
}) {
  const updateOption = (index: number, update: Partial<McqOption>) => onChange(options.map((option, current) =>
    current === index ? { ...option, ...update } : option,
  ))

  return (
    <div className="wide mcq-editor">
      <div className="mcq-editor-heading">
        <span className="field-label">Multiple-choice options</span>
        {onRemove && <button type="button" className="danger word-bank-remove" onClick={onRemove}>Remove MCQ options</button>}
      </div>
      <div className="mcq-option-list">
        {options.map((option, index) => (
          <div className="mcq-option-editor" key={index}>
            <label>Label
              <input
                aria-label={`Option ${index + 1} label`}
                value={option.label}
                placeholder={getMcqOptionLabel(option, index)}
                onChange={event => updateOption(index, { label: event.target.value })}
              />
            </label>
            <label>Option {index + 1}
              <textarea
                aria-label={`Option ${index + 1} text`}
                rows={2}
                value={option.text}
                onChange={event => updateOption(index, { text: event.target.value })}
              />
            </label>
          </div>
        ))}
      </div>
      <div className="mcq-editor-actions">
        {options.length < MAX_MCQ_OPTIONS && (
          <button type="button" className="word-bank-add" onClick={() => onChange([...options, createMcqOption(options.length)])}>+ Add option</button>
        )}
        {options.length > 2 && (
          <button type="button" className="danger word-bank-remove" onClick={() => onChange(options.slice(0, -1))}>Remove last option</button>
        )}
      </div>
    </div>
  )
}

export function McqSubquestionsEditor({ items, onChange, onRemove }: {
  items: McqSubquestion[]
  onChange: (items: McqSubquestion[]) => void
  onRemove: () => void
}) {
  const updateItem = (index: number, patch: Partial<McqSubquestion>) => onChange(items.map((item, current) =>
    current === index ? { ...item, ...patch } : item,
  ))

  return (
    <section className="wide mcq-subquestions-editor">
      <div className="mcq-editor-heading">
        <div><span className="field-label">Grouped multiple-choice questions</span><p>These subquestions share the instruction above.</p></div>
        <button type="button" className="danger word-bank-remove" onClick={onRemove}>Remove group</button>
      </div>
      <div className="mcq-subquestion-list">
        {items.map((item, index) => (
          <article className="mcq-subquestion-editor" key={index}>
            <div className="mcq-subquestion-toolbar">
              <label>Subquestion label
                <input
                  type="text"
                  aria-label={`Subquestion ${index + 1} label`}
                  value={item.label}
                  placeholder={String.fromCharCode(97 + (index % 26))}
                  onChange={event => updateItem(index, { label: event.target.value })}
                />
              </label>
              <button
                type="button"
                className="danger word-bank-remove"
                disabled={items.length <= 1}
                onClick={() => onChange(items.filter((_, current) => current !== index))}
              >Remove subquestion</button>
            </div>
            <label>Subquestion text
              <textarea
                rows={2}
                aria-label={`Subquestion ${index + 1} text`}
                value={item.body}
                onChange={event => updateItem(index, { body: event.target.value })}
              />
            </label>
            <label>Marks (optional)
              <input
                type="text"
                aria-label={`Subquestion ${index + 1} marks`}
                value={item.marks ?? ''}
                onChange={event => updateItem(index, { marks: event.target.value })}
              />
            </label>
            <McqOptionsEditor
              options={item.options}
              onChange={options => updateItem(index, { options })}
            />
          </article>
        ))}
      </div>
      {items.length < MAX_MCQ_SUBQUESTIONS && (
        <button type="button" className="word-bank-add" onClick={() => onChange([...items, createMcqSubquestion(items.length)])}>+ Add subquestion</button>
      )}
    </section>
  )
}

