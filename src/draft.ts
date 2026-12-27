import type { Header, PaperImage, Question } from './App'

export type DeletedQuestion = { q: Question; i: number }

export type Draft = {
  header: Header
  qs: Question[]
  parts: string[]
  sel: string
  deleted?: DeletedQuestion
}

const DB_NAME = 'question-paper-maker'
const STORE_NAME = 'drafts'
const DRAFT_KEY = 'current'

function legacyImage(dataUrl: string, id: string, name: string): PaperImage {
  const type = dataUrl.match(/^data:([^;,]+)/)?.[1] ?? 'image/png'
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const base64 = payload.replace(/\s/g, '')
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  const size = dataUrl.includes(';base64,') ? Math.max(0, Math.floor(base64.length * 3 / 4) - padding) : 0
  return { id, name, type, size, dataUrl }
}

export function normalizeDraft(draft: Draft): Draft {
  const storedHeader = draft.header as Omit<Header, 'logo' | 'extraInstruction'> & {
    logo: PaperImage | string | null
    extraInstruction?: string
  }
  const logo = typeof storedHeader.logo === 'string'
    ? storedHeader.logo ? legacyImage(storedHeader.logo, 'legacy-logo', 'Existing logo') : null
    : storedHeader.logo
  const normalizeQuestion = (question: Question): Question => {
    const { image, ...fields } = question
    const images = Array.isArray(question.images)
      ? question.images
      : image ? [legacyImage(image, `legacy-${question.id}`, 'Existing diagram')] : []
    return { ...fields, images }
  }
  const qs = draft.qs.map(normalizeQuestion)
  const deleted = draft.deleted ? { ...draft.deleted, q: normalizeQuestion(draft.deleted.q) } : undefined
  const storedParts = (draft as Omit<Draft, 'parts'> & { parts?: string[] }).parts
  const parts = [...new Set([
    ...(Array.isArray(storedParts) ? storedParts : []),
    ...qs.map(question => question.part),
    deleted?.q.part ?? '',
  ].filter(Boolean))]
  return { ...draft, header: { ...storedHeader, extraInstruction: storedHeader.extraInstruction ?? '', logo }, qs, parts, deleted }
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open draft storage.'))
    request.onblocked = () => reject(new Error('Draft storage is blocked by another open tab.'))
  })
}

export async function loadDraft(): Promise<Draft | undefined> {
  const db = await openDraftDb()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).get(DRAFT_KEY)
    request.onsuccess = () => {
      try {
        resolve(request.result ? normalizeDraft(request.result as Draft) : undefined)
      } catch (error) {
        reject(error)
      }
    }
    request.onerror = () => reject(request.error ?? new Error('Could not load the saved draft.'))
    transaction.oncomplete = () => db.close()
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not load the saved draft.'))
  })
}

export async function saveDraft(draft: Draft): Promise<void> {
  const db = await openDraftDb()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(draft, DRAFT_KEY)
    transaction.oncomplete = () => {
      db.close()
      resolve()
    }
    transaction.onerror = () => {
      db.close()
      reject(transaction.error ?? new Error('Could not save the draft.'))
    }
    transaction.onabort = () => {
      db.close()
      reject(transaction.error ?? new Error('Draft saving was interrupted.'))
    }
  })
}

let generatedId = 0

export function createQuestionId(): string {
  generatedId += 1
  return `q-${Date.now().toString(36)}-${generatedId.toString(36)}-${Math.random().toString(36).slice(2)}`
}
