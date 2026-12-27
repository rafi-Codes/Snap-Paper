import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Download, FileText, Printer } from 'lucide-react'
import { ThemeSwitcher, type ThemeMode } from './components/ui/theme-switcher'
import { TextPopover } from './components/ui/popover'
import Paper from './Paper'
import HowToUse from './HowToUse'
import { marksValue } from './marks'
import { createQuestionId, loadDraft, saveDraft, type DeletedQuestion, type Draft } from './draft'
import { createMatchingTable, type MatchingTableData } from './questionTable'
import { createDefaultMcqOptions, createMcqSubquestion, type McqOption, type McqSubquestion } from './mcq'
import { MatchingTableEditor, McqOptionsEditor, McqSubquestionsEditor, PartSelect } from './components/question-fields'
import { extractQuestionFromImage } from './ocrClient'
import type { OcrExtraction } from './ocrTypes'
import { applyOcrExtractions } from './ocrApply'
import { imageValidationMessage, MAX_IMAGE_BYTES, validateImageFile } from './imageValidation'
import { useRegisterSW } from 'virtual:pwa-register/react'
import InstallPrompt from './InstallPrompt'
import GradientProgress from './GradientProgress'

export type PaperImage = { id: string; name: string; type: string; size: number; dataUrl: string; subtitle?: string }
export type Header = {
  school: string
  exam: string
  cls: string
  subject: string
  time: string
  full: string
  extraInstruction: string
  logo: PaperImage | null
}
export type Question = {
  id: string
  name?: string
  part: string
  instruction: string
  marks: string
  body: string
  images: PaperImage[]
  image?: string
  wordBankText?: string
  matchingTable?: MatchingTableData
  mcqOptions?: McqOption[]
  mcqSubquestions?: McqSubquestion[]
}
const blank = (): Question => ({ id: createQuestionId(), part: '', instruction: '', marks: '', body: '', images: [] })
const uniquePartTitle = (title: string, parts: string[], current = ''): boolean => {
  const normalized = title.trim().toLocaleLowerCase()
  return Boolean(normalized) && !parts.some(part => part !== current && part.toLocaleLowerCase() === normalized)
}
const readImage = (file: File, onProgress: (percent: number) => void, onReader: (reader: FileReader) => void): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  onReader(reader)
  reader.onprogress = event => {
    if (event.lengthComputable) onProgress((event.loaded / event.total) * 100)
  }
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      onProgress(100)
      resolve(reader.result)
    }
    else reject(new Error('The selected image could not be read.'))
  }
  reader.onerror = () => reject(reader.error ?? new Error('The selected image could not be read.'))
  reader.onabort = () => reject(new Error('Image loading was canceled.'))
  reader.readAsDataURL(file)
})

type ImageUpload = {
  id: string
  target: string
  name: string
  type: string
  size: number
  percent: number
  error?: string
}

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function fileIcon(type: string): string {
  if (type.startsWith('image/')) return '▧'
  if (type === 'application/pdf' || type.includes('document') || type.startsWith('text/')) return '▤'
  return '□'
}

function ImageDropzone({ label, images, uploads, multiple, onFiles, onRemoveImage, onCancelUpload, showSubtitles = false, onSubtitleChange, helperText }: {
  label: string
  images: PaperImage[]
  uploads: ImageUpload[]
  multiple: boolean
  onFiles: (files: File[]) => void
  onRemoveImage: (id: string) => void
  onCancelUpload: (id: string) => void
  showSubtitles?: boolean
  onSubtitleChange?: (id: string, subtitle: string) => void
  helperText?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [selectionError, setSelectionError] = useState('')
  const acceptFiles = (files: File[]) => {
    setDragging(false)
    setSelectionError('')
    if (!multiple && files.length > 1) {
      setSelectionError('Choose one logo image at a time.')
      return
    }
    if (files.length) onFiles(files)
  }
  const items: Array<{
    id: string
    name: string
    type: string
    size: number
    dataUrl?: string
    subtitle?: string
    complete: boolean
    percent: number
    error?: string
  }> = [
    ...images.map(image => ({ ...image, complete: true, percent: 100, error: undefined })),
    ...uploads.map(upload => ({ ...upload, complete: false })),
  ]

  return (
    <div className="image-field">
      <span className="field-label">{label}</span>
      <div
        className={`image-dropzone${dragging ? ' is-dragging' : ''}`}
        onDragEnter={event => { event.preventDefault(); setDragging(true) }}
        onDragOver={event => { event.preventDefault(); setDragging(true) }}
        onDragLeave={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={event => {
          event.preventDefault()
          acceptFiles(Array.from(event.dataTransfer.files))
        }}
      >
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={multiple}
          aria-label={`Upload ${label}`}
          onChange={event => {
            acceptFiles(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />
        <button type="button" className="dropzone-trigger ghost" onClick={() => input.current?.click()}>
          <span className="dropzone-icon" aria-hidden="true">＋</span>
          <span><strong>Choose {multiple ? 'images' : 'an image'}</strong><small>or drag and drop {multiple ? 'images' : 'an image'} here</small></span>
        </button>
        {items.length > 0 && <ul className="upload-file-list">
            {items.map(item => {
              const dataUrl = 'dataUrl' in item ? item.dataUrl : undefined
              return (
                <li className="upload-file" key={item.id}>
                  <span className="upload-file-icon" aria-hidden="true">
                    {dataUrl ? <img src={dataUrl} alt="" /> : fileIcon(item.type)}
                  </span>
                  <div className="upload-file-details">
                    <strong title={item.name}>{item.name}</strong>
                    <span>{formatFileSize(item.size)}</span>
                    {!item.complete && !item.error && <GradientProgress label={`Uploading ${item.name}`} value={item.percent} />}
                    {item.error && <span className="image-upload-error" role="alert">{item.error}</span>}
                    {showSubtitles && item.complete && <label className="diagram-subtitle-label">
                      Subtitle (optional)
                      <input
                        type="text"
                        value={item.subtitle ?? ''}
                        aria-label={`Subtitle for ${item.name}`}
                        placeholder="e.g. Figure 1: Plant cell"
                        onChange={event => onSubtitleChange?.(item.id, event.target.value)}
                      />
                    </label>}
                  </div>
                  {item.complete
                    ? <span className="upload-complete" role="img" aria-label="Upload complete">✓</span>
                    : item.error && <span className="upload-progress-status" aria-label="Upload failed">!</span>}
                  <button
                    type="button"
                    className="upload-remove"
                    aria-label={`${item.complete ? 'Remove' : 'Cancel'} ${item.name}`}
                    onClick={() => item.complete ? onRemoveImage(item.id) : onCancelUpload(item.id)}
                  >{item.complete ? 'Remove' : 'Cancel'}</button>
                </li>
              )
            })}
        </ul>}
        {selectionError && <p className="image-upload-error" role="alert">{selectionError}</p>}
      </div>
      {helperText && <p className="image-field-hint">{helperText}</p>}
    </div>
  )
}


const QUESTION_NAME_LIMIT = 80
const GENERATED_TITLE_PREVIEW_LIMIT = 24

function Item({ q, n, active, onPick, onRename, onDelete }: {
  q: Question
  n: number
  active: boolean
  onPick: () => void
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const s = useSortable({
    id: q.id,
    transition: { duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  })
  const [editingName, setEditingName] = useState(false)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const nameButtonRef = useRef<HTMLButtonElement>(null)
  const editingNameRef = useRef(false)
  const customName = q.name?.trim()
  const displayName = customName || q.instruction || q.body || q.mcqSubquestions?.find(item => item.body.trim())?.body || q.mcqOptions?.find(option => option.text.trim())?.text || 'New question'
  const normalizedDisplayName = displayName.replace(/\s+/g, ' ').trim()
  const displayNamePreview = !customName && normalizedDisplayName.length > GENERATED_TITLE_PREVIEW_LIMIT
    ? `${normalizedDisplayName.slice(0, GENERATED_TITLE_PREVIEW_LIMIT).trimEnd()}…`
    : normalizedDisplayName
  useEffect(() => {
    if (!deleteArmed) return
    const timeout = window.setTimeout(() => setDeleteArmed(false), 3500)
    return () => window.clearTimeout(timeout)
  }, [deleteArmed])
  const startEditingName = () => {
    setNameDraft(normalizedDisplayName.slice(0, QUESTION_NAME_LIMIT))
    editingNameRef.current = true
    setEditingName(true)
  }
  const finishEditingName = (save: boolean) => {
    if (!editingNameRef.current) return
    editingNameRef.current = false
    if (save) onRename(nameDraft.trim())
    setEditingName(false)
  }
  const focusNameButton = () => window.requestAnimationFrame(() => nameButtonRef.current?.focus())
  const handleNameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      nameInputRef.current?.blur()
      focusNameButton()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      finishEditingName(false)
      focusNameButton()
    }
  }
  return (
    <li
      ref={s.setNodeRef}
      style={{
        transform: CSS.Transform.toString(s.transform),
        transition: s.transition
          ? `${s.transition}, border-color 120ms ease, box-shadow 120ms ease`
          : 'border-color 120ms ease, box-shadow 120ms ease',
        willChange: s.isSorting ? 'transform' : undefined,
      }}
      className={`card item${active ? ' on' : ''}${s.isOver ? ' drop-over' : ''}${s.isSorting ? ' sorting' : ''}`}
    >
      <button className="handle ghost icon-only" aria-label={`Reorder question ${n}`} title="Drag to reorder this question" {...s.attributes} {...s.listeners}>⠿</button>
      {editingName ? (
        <div className="pick question-pick-editing">
          <span className="question-number">{n}</span>
          <input
            ref={nameInputRef}
            className="question-title-input"
            type="text"
            maxLength={QUESTION_NAME_LIMIT}
            aria-label={`Working name for question ${n}`}
            value={nameDraft}
            onChange={event => setNameDraft(event.target.value)}
            onBlur={() => finishEditingName(true)}
            onKeyDown={handleNameKeyDown}
            onFocus={event => event.currentTarget.select()}
            autoFocus
          />
        </div>
      ) : (
        <button
          ref={nameButtonRef}
          type="button"
          className="pick ghost"
          aria-current={active}
          aria-label={`Question ${n}: ${q.mcqOptions?.length || q.mcqSubquestions?.length ? 'MCQ, ' : ''}${displayName}. Double-click or press F2 to rename.`}
          aria-keyshortcuts="F2"
          title="Double-click or press F2 to rename this question"
          onClick={onPick}
          onDoubleClick={startEditingName}
          onKeyDown={event => {
            if (event.key === 'F2') {
              event.preventDefault()
              startEditingName()
            }
          }}
        >
          <span className="question-number">{n}</span>
          <span className={`question-summary${customName ? ' is-custom' : ''}`}>{q.mcqOptions?.length || q.mcqSubquestions?.length ? 'MCQ · ' : ''}{displayNamePreview}</span>
        </button>
      )}
      {q.marks && <span className="question-marks">{q.marks}</span>}
      <button
        type="button"
        className={`question-delete ghost icon-only${deleteArmed ? ' is-armed' : ''}`}
        aria-label={deleteArmed ? `Delete question ${n}` : `Prepare to delete question ${n}`}
        title={deleteArmed ? 'Click again to delete this question' : 'Click to show delete option'}
        onClick={() => deleteArmed ? onDelete() : setDeleteArmed(true)}
      >
        {deleteArmed ? (
          <svg className="question-delete-icon is-bin" viewBox="0 0 24 24" aria-hidden="true">
            <path className="question-bin-lid" d="M4 7h16M9 7V4h6v3" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
            <path className="question-bin-body" d="m6 7 1 13h10l1-13M10 11v5m4-5v5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
          </svg>
        ) : (
          <svg className="question-delete-icon is-minus" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
          </svg>
        )}
      </button>
    </li>
  )
}

function PartDropGroup({ part, sortableEnabled = true, children }: { part: string; sortableEnabled?: boolean; children: ReactNode }) {
  const sortable = useSortable({
    id: `part:${part}`,
    disabled: !part || !sortableEnabled,
    data: { type: 'part-group', part, sortablePart: Boolean(part) },
  })
  const unassignedDrop = useDroppable({
    id: 'part-group:',
    disabled: Boolean(part),
    data: { type: 'part-group', part },
  })
  const setNodeRef = (node: HTMLLIElement | null) => {
    sortable.setNodeRef(node)
    unassignedDrop.setNodeRef(node)
  }
  const isOver = part ? sortable.isOver : unassignedDrop.isOver
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(sortable.transform),
        transition: sortable.transition
          ? `${sortable.transition}, border-color 120ms ease`
          : 'border-color 120ms ease',
        willChange: sortable.isDragging ? 'transform' : undefined,
      }}
      className={`question-group${isOver ? ' is-drop-target' : ''}${sortable.isDragging ? ' part-sorting' : ''}`}
    >
      {part && sortableEnabled && <button
        type="button"
        className="part-drag-handle ghost icon-only"
        aria-label={`Reorder part ${part}`}
        title={`Drag to reorder ${part}`}
        {...sortable.attributes}
        {...sortable.listeners}
      >⠿</button>}
      {children}
    </li>
  )
}

type ToastKind = 'success' | 'info' | 'error' | 'loading'
type ToastMessage = {
  id: string
  key?: string
  message: string
  kind: ToastKind
  duration: number
  action?: { label: string; onClick: () => void }
  dismissLabel?: string
  onDismiss?: () => void
  progress?: number
}
type ToastOptions = Omit<ToastMessage, 'id' | 'message' | 'kind' | 'duration'> & { duration?: number }

function ToastViewport({ toasts, onDismiss }: {
  toasts: ToastMessage[]
  onDismiss: (id: string) => void
}) {
  return (
    <div className="toast-viewport" aria-label="Notifications" aria-live="polite" aria-relevant="additions text">
      {toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

function ToastItem({ toast, onDismiss }: {
  toast: ToastMessage
  onDismiss: (id: string) => void
}) {
  useEffect(() => {
    if (!toast.duration) return
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration)
    return () => window.clearTimeout(timer)
  }, [toast.duration, toast.id, onDismiss])

  const dismiss = () => onDismiss(toast.id)
  return (
    <div className={`app-toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
      <span className="toast-icon" aria-hidden="true">
        {toast.kind === 'loading'
          ? <span className="toast-spinner" />
          : toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i'}
      </span>
      <div className="toast-content">
        <span className="toast-message">{toast.message}</span>
        {toast.progress !== undefined && <span className="toast-progress" aria-label={`${Math.round(toast.progress)}% complete`}>
          <span style={{ width: `${Math.min(100, Math.max(0, toast.progress))}%` }} />
        </span>}
      </div>
      {toast.action && <button type="button" className="toast-action" onClick={() => {
        toast.action?.onClick()
        dismiss()
      }}>{toast.action.label}</button>}
      <button type="button" className={`toast-dismiss${toast.dismissLabel ? ' has-label' : ''}`} aria-label={toast.dismissLabel ?? 'Dismiss notification'} onClick={dismiss}>
        {toast.dismissLabel ?? '×'}
      </button>
    </div>
  )
}

function initialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('qpm-theme')
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch {
    // The early theme script still applies the browser's preferred mode.
  }
  return 'system'
}

export default function App() {
  const [header, setHeader] = useState<Header>({ school: '', exam: '', cls: '', subject: '', time: '', full: '', extraInstruction: '', logo: null })
  const [qs, setQs] = useState<Question[]>([])
  const [parts, setParts] = useState<string[]>([])
  const [sel, setSel] = useState('')
  const [addingPart, setAddingPart] = useState(false)
  const [partDraft, setPartDraft] = useState('')
  const [partError, setPartError] = useState('')
  const [editingPart, setEditingPart] = useState('')
  const [renamedPart, setRenamedPart] = useState('')
  const [tab, setTab] = useState<'edit' | 'preview' | 'help'>('edit')
  const [theme, setTheme] = useState<ThemeMode>(initialTheme)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [paperHasOversizedBlock, setPaperHasOversizedBlock] = useState(false)
  const [exportStatus, setExportStatus] = useState<'idle' | 'working'>('idle')
  const [imageUploads, setImageUploads] = useState<ImageUpload[]>([])
  const [ocrFile, setOcrFile] = useState<File | null>(null)
  const [ocrFileTargetId, setOcrFileTargetId] = useState('')
  const [ocrReviews, setOcrReviews] = useState<OcrExtraction[]>([])
  const [ocrTargetId, setOcrTargetId] = useState('')
  const [ocrAppendAfterId, setOcrAppendAfterId] = useState('')
  const [ocrAppendTargetId, setOcrAppendTargetId] = useState('')
  const [ocrConsent, setOcrConsent] = useState(false)
  const [ocrLoading, setOcrLoading] = useState(false)
  const [ocrError, setOcrError] = useState('')
  const [ocrErrorTargetId, setOcrErrorTargetId] = useState('')
  const [ocrImagePreview, setOcrImagePreview] = useState('')
  const ocrInputRef = useRef<HTMLInputElement>(null)
  const fileReaders = useRef(new Map<string, FileReader>())
  const activeUploads = useRef(new Set<string>())
  const cancelledUploads = useRef(new Set<string>())
  const [deleted, setDeleted] = useState<DeletedQuestion>()
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastsRef = useRef<ToastMessage[]>([])
  const toastSequence = useRef(0)
  const [storageStatus, setStorageStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const exportTriggerRef = useRef<HTMLButtonElement>(null)
  const pdfExportRef = useRef<HTMLButtonElement>(null)
  const docxExportRef = useRef<HTMLButtonElement>(null)
  const restoreExportFocus = useRef(false)
  const skipInitialDraftSave = useRef(true)
  const draftSavedToastShown = useRef(false)
  const latestDraft = useRef<Draft>({ header, qs, parts, sel, deleted })
  const pendingSave = useRef<Promise<void>>(Promise.resolve())
  const draftSaveRevision = useRef(0)
  const showToast = useCallback((
    message: string,
    kind: ToastKind = 'success',
    options: ToastOptions = {},
  ) => {
    const toast: ToastMessage = {
      id: `toast-${++toastSequence.current}`,
      message,
      kind,
      ...options,
      duration: options.duration ?? 4000,
    }
    const next = options.key
      ? toastsRef.current.filter(existing => existing.key !== options.key)
      : toastsRef.current
    toastsRef.current = [...next, toast]
    setToasts(toastsRef.current)
    return toast.id
  }, [])
  const notifyInstall = useCallback((message: string) => {
    showToast(message)
  }, [showToast])
  const dismissToast = useCallback((id: string) => {
    const toast = toastsRef.current.find(current => current.id === id)
    if (!toast) return
    toastsRef.current = toastsRef.current.filter(current => current.id !== id)
    setToasts(toastsRef.current)
    toast.onDismiss?.()
  }, [])
  const dismissToastKey = useCallback((key: string) => {
    toastsRef.current.filter(toast => toast.key === key).forEach(toast => dismissToast(toast.id))
  }, [dismissToast])
  const updateToastProgress = useCallback((id: string, progress: number) => {
    toastsRef.current = toastsRef.current.map(toast => toast.id === id ? { ...toast, progress } : toast)
    setToasts(toastsRef.current)
  }, [])
  const restoreDeleted = useCallback((entry: DeletedQuestion) => {
    setQs(current => current.toSpliced(Math.min(entry.i, current.length), 0, entry.q))
    setSel(entry.q.id)
    setDeleted(undefined)
  }, [])
  const notifyDeleted = useCallback((entry: DeletedQuestion) => showToast('Question deleted.', 'info', {
    key: 'delete',
    duration: 4000,
    dismissLabel: 'Dismiss',
    action: { label: 'Undo', onClick: () => restoreDeleted(entry) },
    onDismiss: () => setDeleted(undefined),
  }), [restoreDeleted, showToast])
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true, onRegisterError: error => showToast(`PWA update failed: ${String(error)}`, 'error', { duration: 0 }) })
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const q = qs.find(x => x.id === sel)
  const sum = qs.reduce((a, x) => a + marksValue(x.marks), 0)
  const total = header.full || (sum ? String(sum) : '')
  const orderedQuestions = [
    ...parts.flatMap(part => qs.filter(question => question.part === part)),
    ...qs.filter(question => !parts.includes(question.part)),
  ]
  const ungroupedQuestions = orderedQuestions.filter(question => !parts.includes(question.part))
  const questionNumbers = new Map(orderedQuestions.map((question, index) => [question.id, index + 1]))
  latestDraft.current = { header, qs, parts, sel, deleted }

  useEffect(() => {
    let active = true
    loadDraft().then(draft => {
      if (!active) return
      if (draft) {
        setHeader(draft.header)
        setQs(draft.qs)
        setParts(draft.parts)
        setSel(draft.sel)
        setDeleted(draft.deleted)
        if (draft.deleted) notifyDeleted(draft.deleted)
      }
      setStorageStatus('ready')
    }).catch(error => {
      if (!active) return
      setStorageStatus('error')
      showToast(`Draft autosave is unavailable: ${error instanceof Error ? error.message : String(error)}`, 'error', { duration: 0 })
    })
    return () => { active = false }
  }, [notifyDeleted, showToast])

  useEffect(() => {
    if (storageStatus === 'error') {
      setHasUnsavedChanges(true)
      return
    }
    if (storageStatus !== 'ready') return
    if (skipInitialDraftSave.current) {
      skipInitialDraftSave.current = false
      return
    }
    const revision = ++draftSaveRevision.current
    setHasUnsavedChanges(true)
    const timer = window.setTimeout(() => {
      pendingSave.current = pendingSave.current.then(
        () => saveDraft(latestDraft.current),
        () => saveDraft(latestDraft.current),
      )
      pendingSave.current.then(
        () => {
          if (draftSaveRevision.current === revision) setHasUnsavedChanges(false)
          dismissToastKey('draft-save-error')
          if (!draftSavedToastShown.current) {
            draftSavedToastShown.current = true
            showToast('Draft saved.', 'success', { key: 'draft-save' })
          }
        },
        error => {
          dismissToastKey('draft-save')
          showToast(`Draft autosave failed: ${error instanceof Error ? error.message : String(error)}`, 'error', { key: 'draft-save-error', duration: 0 })
        },
      )
    }, 350)
    return () => window.clearTimeout(timer)
  }, [header, qs, parts, sel, deleted, storageStatus, dismissToastKey, showToast])

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [hasUnsavedChanges])

  useEffect(() => {
    if (!needRefresh) return
    showToast('A new version is ready. Update now?', 'info', {
      key: 'update-ready',
      duration: 0,
      dismissLabel: 'Later',
      action: { label: 'Update', onClick: () => void applyUpdate() },
      onDismiss: () => setNeedRefresh(false),
    })
  }, [needRefresh, showToast, setNeedRefresh])

  useEffect(() => {
    if (!offlineReady) return
    showToast('Ready to use offline.', 'success', {
      key: 'offline-ready',
      onDismiss: () => setOfflineReady(false),
    })
  }, [offlineReady, setOfflineReady, showToast])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('qpm-theme', theme)
      dismissToastKey('theme-storage-error')
    } catch (error) {
      showToast(`Could not remember the theme preference: ${error instanceof Error ? error.message : String(error)}`, 'error', { key: 'theme-storage-error', duration: 0 })
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const updateColor = () => {
      if (meta) meta.content = theme === 'system' ? (media.matches ? '#101d16' : '#e8edf2') : theme === 'dark' ? '#101d16' : '#e8edf2'
    }
    updateColor()
    media.addEventListener('change', updateColor)
    return () => media.removeEventListener('change', updateColor)
  }, [dismissToastKey, showToast, theme])

  useEffect(() => {
    if (!exportMenuOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !exportMenuRef.current?.contains(event.target)) {
        if (document.activeElement instanceof HTMLElement && exportMenuRef.current?.contains(document.activeElement)) {
          document.activeElement.blur()
        }
        setExportMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.activeElement instanceof HTMLElement && exportMenuRef.current?.contains(document.activeElement)) {
          document.activeElement.blur()
        }
        restoreExportFocus.current = true
        setExportMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [exportMenuOpen])

  useEffect(() => {
    if (exportMenuOpen || !restoreExportFocus.current) return
    restoreExportFocus.current = false
    exportTriggerRef.current?.focus()
  }, [exportMenuOpen])

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const updateKeyboardState = () => setKeyboardOpen(window.innerHeight - viewport.height > 140)
    updateKeyboardState()
    viewport.addEventListener('resize', updateKeyboardState)
    return () => viewport.removeEventListener('resize', updateKeyboardState)
  }, [])

  useEffect(() => {
    if (!ocrFile) {
      setOcrImagePreview('')
      return
    }
    const imageUrl = URL.createObjectURL(ocrFile)
    setOcrImagePreview(imageUrl)
    return () => URL.revokeObjectURL(imageUrl)
  }, [ocrFile])

  const edit = (patch: Partial<Question>) => setQs(l => l.map(x => x.id === sel ? { ...x, ...patch } : x))
  const selectOcrImage = (file: File | undefined, targetId: string) => {
    setOcrError('')
    setOcrErrorTargetId('')
    const activeTarget = ocrTargetId || ocrAppendTargetId
    if (activeTarget && activeTarget !== targetId) {
      setOcrReviews([])
      setOcrTargetId('')
      setOcrAppendAfterId('')
      setOcrAppendTargetId('')
    }
    setOcrConsent(false)
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setOcrFile(null)
      setOcrFileTargetId('')
      setOcrError('Choose a JPEG, PNG, or WebP image.')
      setOcrErrorTargetId(targetId)
      return
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      setOcrFile(null)
      setOcrFileTargetId('')
      setOcrError(file.size === 0 ? 'Choose a non-empty image file.' : 'Choose an image no larger than 8 MB.')
      setOcrErrorTargetId(targetId)
      return
    }
    setOcrFile(file)
    setOcrFileTargetId(targetId)
  }
  const extractOcr = async (targetId: string) => {
    if (!ocrFile) return
    setOcrLoading(true)
    setOcrError('')
    setOcrErrorTargetId('')
    try {
      const extraction = await extractQuestionFromImage(ocrFile)
      setOcrReviews(current => [...current, extraction])
      setOcrTargetId(targetId)
      setOcrConsent(false)
      setOcrFile(null)
      setOcrFileTargetId('')
      if (ocrInputRef.current) ocrInputRef.current.value = ''
    } catch (error) {
      setOcrError(error instanceof Error ? error.message : 'Could not extract text from this image.')
      setOcrErrorTargetId(targetId)
    } finally {
      setOcrLoading(false)
    }
  }
  const updateOcrReview = (reviewIndex: number, update: (review: OcrExtraction) => OcrExtraction) => {
    setOcrReviews(current => current.map((review, index) => index === reviewIndex ? update(review) : review))
  }
  const updateOcrReviewItem = (reviewIndex: number, itemIndex: number, patch: Partial<OcrExtraction['mcqStructure']['items'][number]>) => {
    updateOcrReview(reviewIndex, review => ({
      ...review,
      mcqStructure: {
        ...review.mcqStructure,
        items: review.mcqStructure.items.map((item, index) => index === itemIndex ? { ...item, ...patch } : item),
      },
    }))
  }
  const applyOcrReview = () => {
    if (!ocrReviews.length || !ocrTargetId) return
    const result = applyOcrExtractions({
      questions: qs,
      targetId: ocrTargetId,
      extractions: ocrReviews,
      appendAfterId: ocrAppendAfterId,
      appendTargetId: ocrAppendTargetId,
    })
    setQs(result.questions)
    setOcrAppendAfterId(result.appendAfterId)
    setOcrAppendTargetId(ocrTargetId)
    setOcrReviews([])
    setOcrFile(null)
    setOcrFileTargetId('')
    setOcrTargetId('')
    setOcrError('')
    setOcrErrorTargetId('')
    setOcrConsent(false)
    if (ocrInputRef.current) ocrInputRef.current.value = ''
    showToast('Reviewed question content added.')
  }
  const renameQuestion = (id: string, name: string) => setQs(current => current.map(question =>
    question.id === id ? { ...question, name: name || undefined } : question,
  ))
  const insert = (item: Question, at = qs.length) => { setQs(l => l.toSpliced(at, 0, item)); setSel(item.id); setTab('edit') }
  const removeQuestion = (id: string) => {
    const i = qs.findIndex(x => x.id === id)
    if (i < 0) return
    cancelTargetUploads(id)
    const entry = { q: qs[i], i }
    setDeleted(entry)
    setQs(qs.filter(x => x.id !== id))
    if (sel === id) setSel(qs[i + 1]?.id ?? qs[i - 1]?.id ?? '')
    notifyDeleted(entry)
  }
  const remove = () => removeQuestion(sel)
  const createPart = () => {
    const title = partDraft.trim()
    if (!uniquePartTitle(title, parts)) {
      setPartError(title ? 'A part with that title already exists.' : 'Enter a part title.')
      return
    }
    setParts(current => [...current, title])
    setPartDraft('')
    setPartError('')
    setAddingPart(false)
  }
  const openPartForm = () => {
    setTab('edit')
    if (!addingPart) {
      setPartDraft('')
      setPartError('')
    }
    setAddingPart(true)
  }
  const renamePart = (currentTitle: string) => {
    const title = renamedPart.trim()
    if (!uniquePartTitle(title, parts, currentTitle)) {
      setPartError(title ? 'A part with that title already exists.' : 'Enter a part title.')
      return
    }
    setParts(current => current.map(part => part === currentTitle ? title : part))
    setQs(current => current.map(question => question.part === currentTitle ? { ...question, part: title } : question))
    setDeleted(current => current?.q.part === currentTitle
      ? { ...current, q: { ...current.q, part: title } }
      : current)
    setEditingPart('')
    setRenamedPart('')
    setPartError('')
  }
  const removePart = (title: string) => {
    setParts(current => current.filter(part => part !== title))
    setQs(current => current.map(question => question.part === title ? { ...question, part: '' } : question))
    setDeleted(current => current?.q.part === title
      ? { ...current, q: { ...current.q, part: '' } }
      : current)
  }
  const addQuestionToPart = (part: string) => insert({ ...blank(), part })
  const field = (label: string, value: string, set: (v: string) => void, rows = 0) => (
    <label>{label}{rows
      ? <textarea rows={rows} value={value} onChange={event => set(event.target.value)} />
      : <input value={value} onChange={event => set(event.target.value)} />}</label>
  )
  const head = (key: Exclude<keyof Header, 'logo'>, label: string) => field(label, header[key], v => setHeader(h => ({ ...h, [key]: v })))
  const uploadImages = (files: File[], target: string) => {
    if (target === 'logo') imageUploads.filter(upload => upload.target === target).forEach(upload => cancelUpload(upload.id))
    files.forEach(file => {
      const id = `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
      activeUploads.current.add(id)
      const upload: ImageUpload = {
        id,
        target,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        percent: 0,
      }
      setImageUploads(current => [...current, upload])
      const showUploadError = (error: unknown) => {
        fileReaders.current.delete(id)
        activeUploads.current.delete(id)
        if (cancelledUploads.current.delete(id)) return
        setImageUploads(current => current.map(item => item.id === id
          ? { ...item, error: error instanceof Error ? error.message : String(error) }
          : item))
      }

      void validateImageFile(file).then(validationError => {
        if (cancelledUploads.current.has(id)) {
          activeUploads.current.delete(id)
          cancelledUploads.current.delete(id)
          return
        }
        if (validationError) {
          activeUploads.current.delete(id)
          setImageUploads(current => current.map(item => item.id === id
            ? { ...item, error: imageValidationMessage(validationError) }
            : item))
          return
        }

        return readImage(file, percent => {
          if (cancelledUploads.current.has(id)) return
          setImageUploads(current => current.map(item => item.id === id ? { ...item, percent } : item))
        }, reader => fileReaders.current.set(id, reader)).then(async dataUrl => {
          await new Promise(resolve => window.setTimeout(resolve, 180))
          fileReaders.current.delete(id)
          activeUploads.current.delete(id)
          if (cancelledUploads.current.delete(id)) return
          const image: PaperImage = { id, name: file.name, type: file.type, size: file.size, dataUrl }
          if (target === 'logo') setHeader(current => ({ ...current, logo: image }))
          else setQs(current => current.map(question => question.id === target ? { ...question, images: [...question.images, image] } : question))
          setImageUploads(current => current.filter(item => item.id !== id))
        }).catch(showUploadError)
      }).catch(showUploadError)
    })
  }
  const cancelUpload = (id: string) => {
    if (activeUploads.current.has(id)) cancelledUploads.current.add(id)
    const reader = fileReaders.current.get(id)
    if (reader) reader.abort()
    fileReaders.current.delete(id)
    setImageUploads(current => current.filter(item => item.id !== id))
  }
  const removeImage = (target: string, id: string) => {
    if (target === 'logo') {
      if (header.logo?.id !== id) return
      setHeader(current => current.logo?.id === id ? { ...current, logo: null } : current)
      showToast('Logo removed.')
      return
    }
    const question = qs.find(item => item.id === target)
    if (!question?.images.some(image => image.id === id)) return
    setQs(current => current.map(item => item.id === target
      ? { ...item, images: item.images.filter(image => image.id !== id) }
      : item))
    showToast('Diagram removed.')
  }
  const cancelTargetUploads = (target: string) => {
    imageUploads.filter(upload => upload.target === target).forEach(upload => cancelUpload(upload.id))
  }
  const applyUpdate = async () => {
    try {
      await pendingSave.current
      await saveDraft(latestDraft.current)
    } catch (error) {
      showToast(`Update postponed because the draft could not be saved: ${error instanceof Error ? error.message : String(error)}`, 'error', { duration: 0 })
      return
    }
    try {
      await updateServiceWorker(true)
    } catch (error) {
      showToast(`Could not apply the update: ${error instanceof Error ? error.message : String(error)}`, 'error', { duration: 0 })
    }
  }
  const downloadDocx = async () => {
    if (exportStatus === 'working') return
    setExportStatus('working')
    const toastId = showToast('Creating DOCX…', 'loading', { key: 'docx-export', duration: 0, progress: 0 })
    try {
      const { exportQuestionPaper } = await import('./exportDocx')
      await exportQuestionPaper({
        header,
        questions: orderedQuestions,
        total,
        onProgress: progress => updateToastProgress(toastId, progress),
      })
      dismissToast(toastId)
      showToast('DOCX export downloaded.')
      window.setTimeout(() => setExportStatus('idle'), 400)
    } catch (error) {
      dismissToast(toastId)
      showToast(`Could not export DOCX: ${error instanceof Error ? error.message : String(error)}`, 'error', { duration: 0 })
      setExportStatus('idle')
    }
  }
  const chooseExport = (format: 'pdf' | 'docx') => {
    if (document.activeElement instanceof HTMLElement && exportMenuRef.current?.contains(document.activeElement)) {
      document.activeElement.blur()
    }
    restoreExportFocus.current = true
    setExportMenuOpen(false)
    if (format === 'pdf') {
      showToast('Print dialog opened.')
      print()
    }
    else void downloadDocx()
  }
  const toggleExportMenu = () => {
    const opening = !exportMenuOpen
    if (opening) exportTriggerRef.current?.blur()
    setExportMenuOpen(opening)
    if (opening) {
      window.requestAnimationFrame(() => {
        const firstAvailableOption = qs.length ? pdfExportRef.current : docxExportRef.current
        firstAvailableOption?.focus()
      })
    }
  }
  const startEditingFromGuide = () => {
    if (qs.length) {
      setTab('edit')
      return
    }
    insert(blank())
  }

  return (
    <div className={`app show-${tab}${keyboardOpen ? ' keyboard-open' : ''}`}>
      <nav className={`topbar no-print${exportMenuOpen ? ' export-open' : ''}`}>
        <div className="brand">
          <img className="brand-logo brand-logo-light" src="/snappaper-wordmark.png" alt="SnapPaper" />
          <img className="brand-logo brand-logo-dark" src="/snappaper-wordmark-dark.png" alt="" aria-hidden="true" />
          <img className="brand-icon" src="/icons/icon-192.png" alt="SnapPaper" />
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="howto-trigger"
            aria-pressed={tab === 'help'}
            aria-label={tab === 'help' ? 'Back to editor' : 'How to use'}
            title={tab === 'help' ? 'Return to the editor' : 'Learn how to create a paper'}
            onClick={() => setTab(current => current === 'help' ? 'edit' : 'help')}
          >
            <span className="howto-trigger-mark" aria-hidden="true">?</span>
            <span className="howto-trigger-label">{tab === 'help' ? 'Back to editor' : 'How to use'}</span>
          </button>
          <ThemeSwitcher theme={theme} onThemeChange={setTheme} />
          <div className={`export-menu${exportMenuOpen ? ' is-open' : ''}`} ref={exportMenuRef}>
            <button
              ref={exportTriggerRef}
              type="button"
              className="filled export-button"
              aria-hidden={exportMenuOpen}
              tabIndex={exportMenuOpen ? -1 : 0}
              aria-expanded={exportMenuOpen}
              aria-controls="export-options"
              aria-label="Export"
              title="Choose PDF or Word export"
              onClick={toggleExportMenu}
            >
              <span className="export-button-label">Export</span>
              <Download className="export-button-icon" aria-hidden="true" />
            </button>
            <div className="export-options" id="export-options" role="group" aria-label="Export formats" aria-hidden={!exportMenuOpen}>
              <button
                ref={pdfExportRef}
                type="button"
                className="export-option primary"
                aria-label="Save as PDF"
                disabled={!qs.length || paperHasOversizedBlock}
                title={paperHasOversizedBlock ? 'Split oversized content before saving as PDF' : 'Print or save your paper as a PDF'}
                tabIndex={exportMenuOpen && qs.length ? 0 : -1}
                onClick={() => chooseExport('pdf')}
              >
                <span className="export-option-label">PDF</span>
                <span className="export-mobile-icon" aria-hidden="true"><Printer /></span>
              </button>
              <button
                ref={docxExportRef}
                type="button"
                className={`export-option filled${exportStatus === 'working' ? ' is-working' : ''}`}
                aria-label="Export DOCX"
                aria-busy={exportStatus === 'working'}
                disabled={exportStatus === 'working'}
                title={exportStatus === 'working' ? 'Preparing your Word document' : 'Download an editable Word document'}
                tabIndex={exportMenuOpen ? 0 : -1}
                onClick={() => chooseExport('docx')}
              >
                <span className="export-option-label">{exportStatus === 'working' ? 'Working...' : 'DOCX'}</span>
                <span className="export-mobile-icon export-word-icon" aria-hidden="true">
                  <FileText />
                  <span>W</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </nav>
      <aside className="question-list no-print">
        <div className="section-heading"><div><h2>Questions <span className="count">{qs.length}</span></h2></div></div>
        <div className="part-manager">
          {addingPart && (
            <form className="part-form" onSubmit={event => { event.preventDefault(); createPart() }}>
              <label>Part title
                <input autoFocus maxLength={80} placeholder="e.g. Part A - Grammar" value={partDraft} onChange={event => setPartDraft(event.target.value)} />
              </label>
              {partError && <p className="part-error" role="alert">{partError}</p>}
              <div className="part-form-actions">
                <button className="primary" type="submit">Create part</button>
                <button type="button" onClick={() => { setAddingPart(false); setPartError('') }}>Cancel</button>
              </div>
            </form>
          )}
          {parts.length > 0 && <p className="part-manager-hint">Drag questions into parts, or use the part handles to reorder parts.</p>}
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
          if (!over) return
          const activeData = active.data.current
          const targetData = over.data.current
          if (activeData?.sortablePart === true) {
            const from = parts.indexOf(String(activeData.part))
            if (from < 0) return
            let targetPart = targetData?.type === 'part-group' && typeof targetData.part === 'string'
              ? targetData.part
              : orderedQuestions.find(question => question.id === over.id)?.part
            if (targetPart === undefined) return
            const to = parts.indexOf(targetPart)
            if (to >= 0) setParts(arrayMove(parts, from, to))
            else if (!targetPart) setParts(arrayMove(parts, from, parts.length - 1))
            return
          }
          const from = orderedQuestions.findIndex(question => question.id === active.id)
          if (from < 0) return
          if (targetData?.type === 'part-group') {
            const targetPart = typeof targetData.part === 'string' ? targetData.part : ''
            setQs(arrayMove(orderedQuestions, from, orderedQuestions.length - 1).map(question =>
              question.id === active.id ? { ...question, part: targetPart } : question,
            ))
            return
          }
          const to = orderedQuestions.findIndex(question => question.id === over.id)
          if (to < 0) return
          const targetPart = orderedQuestions[to].part
          setQs(arrayMove(orderedQuestions, from, to).map(question =>
            question.id === active.id ? { ...question, part: targetPart } : question,
          ))
        }}>
          <SortableContext items={parts.map(part => `part:${part}`)} strategy={verticalListSortingStrategy}>
            <ul className="question-groups">
              {parts.map(part => {
                const questions = orderedQuestions.filter(question => question.part === part)
                return (
                  <PartDropGroup part={part} sortableEnabled={editingPart !== part} key={part}>
                    {editingPart === part ? (
                      <form className="part-rename-form" onSubmit={event => { event.preventDefault(); renamePart(part) }}>
                        <label>Part title
                          <input autoFocus maxLength={80} aria-label={`Rename ${part}`} value={renamedPart} onChange={event => setRenamedPart(event.target.value)} />
                        </label>
                        {partError && <p className="part-error" role="alert">{partError}</p>}
                        <div className="part-form-actions">
                          <button className="primary" type="submit">Save title</button>
                          <button type="button" onClick={() => { setEditingPart(''); setPartError('') }}>Cancel</button>
                        </div>
                      </form>
                    ) : (
                      <div className="part-group-heading">
                        <div className="part-group-title"><strong title={part}>{part}</strong><span>{questions.length}</span></div>
                        <div className="part-group-actions">
                          <button aria-label={`Add question to ${part}`} title={`Add question to ${part}`} onClick={() => addQuestionToPart(part)}>+ Add</button>
                          <button aria-label={`Rename part ${part}`} title={`Rename ${part}`} onClick={() => { setEditingPart(part); setRenamedPart(part); setPartError('') }}>Rename</button>
                          <button className="danger" aria-label={`Remove part ${part}`} title="Remove this part and move its questions to unassigned" onClick={() => removePart(part)}>Ungroup</button>
                        </div>
                      </div>
                    )}
                    <SortableContext items={questions.map(question => question.id)} strategy={verticalListSortingStrategy}>
                      <ul className="part-questions">
                        {questions.map(question => <Item
                          key={question.id}
                          q={question}
                          n={questionNumbers.get(question.id) ?? 0}
                          active={question.id === sel}
                          onPick={() => setSel(question.id)}
                          onRename={name => renameQuestion(question.id, name)}
                          onDelete={() => removeQuestion(question.id)}
                        />)}
                      </ul>
                    </SortableContext>
                  </PartDropGroup>
                )
              })}
              {ungroupedQuestions.length > 0 && <PartDropGroup part="">
                <div className="part-group-heading unassigned-heading"><strong>Unassigned</strong><span>{ungroupedQuestions.length}</span></div>
                <SortableContext items={ungroupedQuestions.map(question => question.id)} strategy={verticalListSortingStrategy}>
                  <ul className="part-questions">
                    {ungroupedQuestions.map(question => <Item
                      key={question.id}
                      q={question}
                      n={questionNumbers.get(question.id) ?? 0}
                      active={question.id === sel}
                      onPick={() => setSel(question.id)}
                      onRename={name => renameQuestion(question.id, name)}
                      onDelete={() => removeQuestion(question.id)}
                    />)}
                  </ul>
                </SortableContext>
              </PartDropGroup>}
            </ul>
          </SortableContext>
        </DndContext>
      </aside>
      <main className="editor no-print">
        <details className="card header-card" open={!qs.length}>
          <summary><span>Paper header</span><span className="summary-hint">School, exam, and logo</span></summary>
          <div className="grid">{head('school', 'School name')}{head('exam', 'Exam name')}{head('cls', 'Class')}{head('subject', 'Subject')}{head('time', 'Time')}{head('full', `Full marks (auto: ${sum})`)}
            <label className="wide">Extra instruction (optional)
              <textarea rows={2} value={header.extraInstruction} onChange={event => setHeader(current => ({ ...current, extraInstruction: event.target.value }))} />
            </label>
            <ImageDropzone
              label="Logo (optional)"
              images={header.logo ? [header.logo] : []}
              uploads={imageUploads.filter(upload => upload.target === 'logo')}
              multiple={false}
              onFiles={files => uploadImages(files, 'logo')}
              onRemoveImage={id => removeImage('logo', id)}
              onCancelUpload={cancelUpload}
            />
          </div>
        </details>
        {q ? (
          <div className="card question-editor">
            <div className="editor-heading"><div><span className="eyebrow">QUESTION {qs.indexOf(q) + 1}</span><h2>Edit question</h2></div>
              <div className="question-actions"><button onClick={() => insert({ ...q, id: createQuestionId() }, qs.indexOf(q) + 1)}>Duplicate</button><button className="danger" onClick={remove}>Delete</button></div>
            </div>
            <div className="grid">
              <div className="part-field">
                <span className="field-label">Part group</span>
                <PartSelect value={q.part} options={['', ...parts]} onChange={part => edit({ part })} />
              </div>
              {field('Marks (e.g. ২ × ৫ = ১০)', q.marks, v => edit({ marks: v }))}
              <div className="wide">
                <TextPopover label="Instruction" value={q.instruction} onChange={value => edit({ instruction: value })} rows={2} />
                <TextPopover label="Question text" value={q.body} onChange={value => edit({ body: value })} rows={8} />
              </div>
              {(q.mcqOptions === undefined || q.mcqSubquestions === undefined || q.wordBankText === undefined || !q.matchingTable) && (
                <div className="wide question-feature-adds">
                  {q.mcqOptions === undefined && <button type="button" className="word-bank-add" onClick={() => edit({ mcqOptions: createDefaultMcqOptions() })}>+ MCQ options</button>}
                  {q.mcqSubquestions === undefined && <button type="button" className="word-bank-add" onClick={() => edit({ mcqSubquestions: [createMcqSubquestion(0)] })}>+ Grouped MCQs</button>}
                  {q.wordBankText === undefined && <button type="button" className="word-bank-add" onClick={() => edit({ wordBankText: '' })}>+ Word/phrase table</button>}
                  {!q.matchingTable && <button type="button" className="word-bank-add" onClick={() => edit({ matchingTable: createMatchingTable() })}>+ Matching table</button>}
                </div>
              )}
              {q.mcqOptions !== undefined && (
                <McqOptionsEditor
                  options={q.mcqOptions}
                  onChange={mcqOptions => edit({ mcqOptions })}
                  onRemove={() => edit({ mcqOptions: undefined })}
                />
              )}
              {q.mcqSubquestions !== undefined && (
                <McqSubquestionsEditor
                  items={q.mcqSubquestions}
                  onChange={mcqSubquestions => edit({ mcqSubquestions })}
                  onRemove={() => edit({ mcqSubquestions: undefined })}
                />
              )}
              {q.wordBankText !== undefined && (
                <div className="wide word-bank-editor">
                  <label>Table entries
                    <textarea rows={5} value={q.wordBankText} onChange={event => edit({ wordBankText: event.target.value })} />
                  </label>
                  <div className="word-bank-footer">
                    <small>Each line becomes a cell; the layout adjusts automatically.</small>
                    <button type="button" className="danger word-bank-remove" onClick={() => edit({ wordBankText: undefined })}>Remove table</button>
                  </div>
                </div>
              )}
              {q.matchingTable && (
                <MatchingTableEditor
                  table={q.matchingTable}
                  onChange={matchingTable => edit({ matchingTable })}
                  onRemove={() => edit({ matchingTable: undefined })}
                />
              )}
              <section className="wide ocr-panel" aria-label="Extract question text from an image">
                <div className="ocr-heading">
                  <div>
                    <span className="field-label">Image to question</span>
                    <p>Transcribe a question image into editable fields. Review the result before adding it.</p>
                  </div>
                  <input
                    ref={ocrInputRef}
                    className="visually-hidden"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="Choose a question image"
                    onChange={event => {
                      selectOcrImage(event.currentTarget.files?.[0], q.id)
                      event.currentTarget.value = ''
                    }}
                  />
                  <button type="button" className="word-bank-add" disabled={ocrLoading} onClick={() => ocrInputRef.current?.click()}>
                    {ocrFileTargetId === q.id || ocrReviews.length > 0 ? 'Choose another image' : 'Choose image'}
                  </button>
                </div>
                {ocrFileTargetId === q.id && ocrFile && (
                  <>
                    <div className="ocr-selected-image">
                      {ocrImagePreview && <img src={ocrImagePreview} alt="Selected question image preview" />}
                      <span>{ocrFile.name} · {formatFileSize(ocrFile.size)}</span>
                      <button
                        type="button"
                        className="danger"
                        disabled={ocrLoading}
                        onClick={() => {
                          setOcrFile(null)
                          setOcrFileTargetId('')
                          setOcrError('')
                          setOcrErrorTargetId('')
                          setOcrConsent(false)
                          if (ocrInputRef.current) ocrInputRef.current.value = ''
                        }}
                      >Remove</button>
                    </div>
                    <label className="ocr-consent">
                      <input type="checkbox" checked={ocrConsent} onChange={event => setOcrConsent(event.target.checked)} />
                      <span>This image will be sent to Google Gemini for transcription. Google's free-tier terms may allow submitted prompts and responses to be used to improve its products. Avoid images containing student personal or sensitive information. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Review Google's terms</a>.</span>
                    </label>
                    <button type="button" className="filled" disabled={!ocrConsent || ocrLoading} onClick={() => void extractOcr(q.id)}>
                      {ocrLoading ? 'Reading image…' : 'Transcribe this image'}
                    </button>
                  </>
                )}
                {ocrError && ocrErrorTargetId === q.id && <p className="ocr-error" role="alert">{ocrError}</p>}
                {ocrReviews.length > 0 && ocrTargetId === q.id && (
                  <div className="ocr-review">
                    <div className="ocr-review-heading"><div><strong>Review extracted content ({ocrReviews.length} image{ocrReviews.length === 1 ? '' : 's'})</strong><p>Results are staged together. You can choose another image; applying adds MCQs without replacing existing ones.</p></div></div>
                    {ocrReviews.map((review, reviewIndex) => {
                      const structure = review.mcqStructure
                      const layoutName = structure.layout === 'grouped'
                        ? 'Grouped lettered MCQs'
                        : structure.layout === 'independent'
                          ? 'Independent numbered MCQs'
                          : structure.layout === 'single' ? 'Single MCQ' : 'Question text'
                      const setReview = (patch: Partial<OcrExtraction>) => updateOcrReview(reviewIndex, current => ({ ...current, ...patch }))
                      const setInstruction = (value: string) => setReview({
                        instruction: value,
                        mcqStructure: { ...structure, sharedInstruction: value },
                      })
                      return <article className="ocr-extraction-review" key={reviewIndex}>
                        <div className="ocr-extraction-heading">
                          <strong>{layoutName}</strong>
                          <button type="button" className="danger word-bank-remove" aria-label={`Remove extraction ${reviewIndex + 1}`} onClick={() => setOcrReviews(current => current.filter((_, index) => index !== reviewIndex))}>Remove</button>
                        </div>
                        {review.uncertainText.length > 0 && <div className="ocr-uncertain" role="status">
                          <strong>Check unclear text</strong>
                          <ul>{review.uncertainText.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                        </div>}
                        {(structure.layout === 'grouped' || review.instruction || structure.sharedInstruction) && <label>Instruction
                          <textarea rows={2} value={structure.sharedInstruction || review.instruction} onChange={event => setInstruction(event.target.value)} />
                        </label>}
                        {(structure.layout === 'single' || structure.layout === 'none') && <label>Question text
                          <textarea rows={4} value={structure.layout === 'single' ? structure.items[0]?.body ?? review.body : review.body} onChange={event => {
                            const value = event.target.value
                            setReview({ body: value })
                            if (structure.layout === 'single') updateOcrReviewItem(reviewIndex, 0, { body: value })
                          }} />
                        </label>}
                        {(structure.layout === 'single' || structure.layout === 'none' || structure.layout === 'grouped') && <label>Marks
                          <input type="text" value={structure.layout === 'single' ? structure.items[0]?.marks || review.marks : review.marks} onChange={event => {
                            const value = event.target.value
                            setReview({ marks: value })
                            if (structure.layout === 'single') updateOcrReviewItem(reviewIndex, 0, { marks: value })
                          }} />
                        </label>}
                        {(structure.layout === 'independent' || structure.layout === 'grouped') && structure.items.map((item, itemIndex) => (
                          <div className="ocr-mcq-item" key={itemIndex}>
                            <div className="ocr-mcq-item-heading">
                              <strong>{structure.layout === 'grouped' ? `Subquestion ${item.label || itemIndex + 1}` : `MCQ ${item.number || itemIndex + 1}`}</strong>
                              <button type="button" className="danger word-bank-remove" disabled={structure.items.length <= 1} onClick={() => setReview({
                                mcqStructure: { ...structure, items: structure.items.filter((_, index) => index !== itemIndex) },
                              })}>Remove MCQ</button>
                            </div>
                            {structure.layout === 'grouped' ? <label>Subquestion label
                              <input type="text" value={item.label} onChange={event => updateOcrReviewItem(reviewIndex, itemIndex, { label: event.target.value })} />
                            </label> : <span className="ocr-source-number">Printed number: {item.number || itemIndex + 1}</span>}
                            <label>Question text
                              <textarea rows={3} value={item.body} onChange={event => updateOcrReviewItem(reviewIndex, itemIndex, { body: event.target.value })} />
                            </label>
                            <label>{structure.layout === 'grouped' ? 'Subquestion marks (optional)' : 'Marks'}
                              <input type="text" value={item.marks} onChange={event => updateOcrReviewItem(reviewIndex, itemIndex, { marks: event.target.value })} />
                            </label>
                            <McqOptionsEditor options={item.options} onChange={options => updateOcrReviewItem(reviewIndex, itemIndex, { options })} />
                          </div>
                        ))}
                        {structure.layout === 'single' && structure.items[0] && <McqOptionsEditor
                          options={structure.items[0].options}
                          onChange={options => {
                            updateOcrReviewItem(reviewIndex, 0, { options })
                            setReview({ mcqOptions: options })
                          }}
                        />}
                        {structure.layout === 'none' && <label>Word/phrase bank (one entry per line)
                          <textarea rows={3} value={review.wordBankText} onChange={event => setReview({ wordBankText: event.target.value })} />
                        </label>}
                      </article>
                    })}
                    <div className="ocr-review-actions">
                      <button type="button" className="filled" onClick={applyOcrReview}>Add reviewed content</button>
                      <button type="button" onClick={() => { setOcrReviews([]); setOcrAppendAfterId(''); setOcrAppendTargetId('') }}>Discard all results</button>
                    </div>
                  </div>
                )}
              </section>
              <ImageDropzone
                label="Diagrams (optional)"
                images={q.images}
                uploads={imageUploads.filter(upload => upload.target === q.id)}
                multiple
                showSubtitles
                helperText="Diagrams print two per row. Add a subtitle or remove any image below."
                onFiles={files => uploadImages(files, q.id)}
                onRemoveImage={id => removeImage(q.id, id)}
                onCancelUpload={cancelUpload}
                onSubtitleChange={(id, subtitle) => setQs(current => current.map(question => question.id === q.id
                  ? { ...question, images: question.images.map(image => image.id === id ? { ...image, subtitle } : image) }
                  : question))}
              />
            </div>
          </div>
        ) : !qs.length && (
          <div className="card empty-state"><span className="eyebrow">START HERE</span><h2>Make your first paper</h2><p>Add a question, type it, then check and print your paper.</p><button className="primary" onClick={() => insert(blank())}>+ Add your first question</button></div>
        )}
      </main>
      <section className="preview" aria-label="Live paper preview">
        <Paper
          header={header}
          questions={orderedQuestions}
          total={total}
          onPaginationStatus={setPaperHasOversizedBlock}
        />
      </section>
      {tab === 'help' && <HowToUse hasQuestions={qs.length > 0} onStartEditing={startEditingFromGuide} />}
      <footer className="app-footer no-print">
        Made by Rafiul Hasan · BRACU CSE · © 2026 Rafiul Hasan. All rights reserved.
      </footer>
      <div className="bottombar no-print" role="navigation" aria-label="Main actions">
        <button aria-pressed={tab === 'edit'} onClick={() => setTab('edit')}>Edit</button>
        <button aria-pressed={tab === 'preview'} onClick={() => setTab('preview')}>Preview</button>
        <button className="primary bottom-add-question" aria-label="Add question" onClick={() => insert(blank())}>
          <span className="bottom-add-question-full">+ Add question</span>
          <span className="bottom-add-question-short">+ Add</span>
        </button>
        <button className="filled bottom-add-part" aria-label="Add part" onClick={openPartForm}>
          <span className="bottom-add-part-full">+ Add part</span>
          <span className="bottom-add-part-short">+ Part</span>
        </button>
      </div>
      <InstallPrompt onToast={notifyInstall} />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
