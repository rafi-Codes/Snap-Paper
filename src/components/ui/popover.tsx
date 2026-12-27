import { MotionConfig, motion } from 'motion/react'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

type TextPopoverProps = {
  label: string
  value: string
  onChange: (value: string) => void
  rows: number
}

const TRANSITION = { type: 'spring' as const, bounce: 0.05, duration: 0.3 }

export function TextPopover({ label, value, onChange, rows }: TextPopoverProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const openEditor = () => {
    setOpen(true)
  }

  const closeEditor = () => setOpen(false)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!rootRef.current?.contains(target)) closeEditor()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeEditor()
        requestAnimationFrame(() => triggerRef.current?.focus())
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <MotionConfig transition={TRANSITION} reducedMotion="user">
      <motion.div className={`text-popover${open ? ' is-open' : ''}`} ref={rootRef} layout>
        {!open && <span className="field-label">{label}</span>}
        {!open && (
          <motion.button
            ref={triggerRef}
            type="button"
            layoutId={`text-popover-${id}`}
            className={`text-popover-trigger${value ? ' has-value' : ''}`}
            aria-label={`${label}: ${value || 'Add text'}`}
            aria-expanded={false}
            aria-controls={id}
            title={value || `Add ${label.toLocaleLowerCase()}`}
            onClick={openEditor}
            whileTap={{ scale: 0.98 }}
          >
            <motion.span layoutId={`text-popover-label-${id}`}>
              {value || `+ Add ${label.toLocaleLowerCase()}`}
            </motion.span>
          </motion.button>
        )}
        {open && (
          <motion.div
            id={id}
            layoutId={`text-popover-${id}`}
            className="text-popover-panel"
            role="dialog"
            aria-label={`Edit ${label}`}
          >
            <motion.span layoutId={`text-popover-label-${id}`} className="text-popover-panel-title">{label}</motion.span>
            <textarea
              autoFocus
              rows={rows}
              aria-label={label}
              placeholder={`Enter ${label.toLocaleLowerCase()}`}
              value={value}
              onChange={event => onChange(event.target.value)}
            />
            <div className="text-popover-footer">
              <button type="button" className="text-popover-back" aria-label="Close editor" onClick={closeEditor}>
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </motion.div>
    </MotionConfig>
  )
}
