import type { Question } from './App'
import { createQuestionId } from './draft'
import type { OcrExtraction } from './ocrTypes'

export type OcrApplyResult = {
  questions: Question[]
  appendAfterId: string
}

export function applyOcrExtractions({
  questions,
  targetId,
  extractions,
  appendAfterId,
  appendTargetId,
  createId = createQuestionId,
}: {
  questions: Question[]
  targetId: string
  extractions: OcrExtraction[]
  appendAfterId: string
  appendTargetId: string
  createId?: () => string
}): OcrApplyResult {
  const next = [...questions]
  const targetIndex = next.findIndex(question => question.id === targetId)
  if (targetIndex < 0) return { questions, appendAfterId }

  let insertionAfterId = appendTargetId === targetId && next.some(question => question.id === appendAfterId)
    ? appendAfterId
    : targetId
  let isFirstMcq = true

  for (const extraction of extractions) {
    const structure = extraction.mcqStructure
    if (structure.layout === 'grouped') {
      const index = next.findIndex(question => question.id === targetId)
      if (index < 0) continue
      const question = next[index]
      const subquestions = structure.items.map(item => ({
        label: item.label,
        body: item.body,
        marks: item.marks,
        options: item.options,
      }))
      next[index] = {
        ...question,
        instruction: question.instruction || structure.sharedInstruction || extraction.instruction,
        marks: question.marks || extraction.marks,
        mcqSubquestions: [...(question.mcqSubquestions ?? []), ...subquestions],
      }
      insertionAfterId = targetId
      continue
    }

    if (structure.layout === 'independent' || structure.layout === 'single') {
      for (const item of structure.items) {
        const anchorIndex = next.findIndex(question => question.id === insertionAfterId)
        const selectedIndex = next.findIndex(question => question.id === targetId)
        const selected = selectedIndex >= 0 ? next[selectedIndex] : undefined
        const targetIsEmpty = selected && !selected.instruction.trim() && !selected.body.trim() &&
          !selected.marks.trim() && !selected.mcqOptions?.length && !selected.mcqSubquestions?.length
        const selectedHasMcq = Boolean(selected?.mcqOptions?.length || selected?.mcqSubquestions?.length)
        const canFillTarget = isFirstMcq && appendTargetId !== targetId && selected &&
          (structure.layout === 'single' ? !selectedHasMcq : targetIsEmpty)
        const question: Question = {
          id: canFillTarget && selected ? selected.id : createId(),
          part: selected?.part ?? '',
          instruction: structure.sharedInstruction || extraction.instruction,
          marks: item.marks || (structure.layout === 'single' ? extraction.marks : ''),
          body: item.body,
          images: [],
          mcqOptions: item.options,
          wordBankText: canFillTarget && extraction.wordBankText ? extraction.wordBankText : undefined,
          matchingTable: canFillTarget ? extraction.matchingTable ?? undefined : undefined,
        }
        if (canFillTarget && selectedIndex >= 0) {
          next[selectedIndex] = { ...selected, ...question }
          insertionAfterId = question.id
        } else {
          const insertAt = anchorIndex >= 0 ? anchorIndex + 1 : selectedIndex + 1
          next.splice(Math.max(0, insertAt), 0, question)
          insertionAfterId = question.id
        }
        isFirstMcq = false
      }
      continue
    }

    const index = next.findIndex(question => question.id === targetId)
    if (index >= 0) {
      const question = next[index]
      next[index] = {
        ...question,
        instruction: extraction.instruction,
        body: extraction.body,
        marks: extraction.marks,
        wordBankText: extraction.wordBankText || undefined,
        matchingTable: extraction.matchingTable ?? undefined,
      }
    }
  }

  return { questions: next, appendAfterId: insertionAfterId }
}
