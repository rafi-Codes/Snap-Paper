import { Monitor, MoonStar, Sun, type LucideIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useRef, type KeyboardEvent } from 'react'

export type ThemeMode = 'system' | 'light' | 'dark'

type ThemeSwitcherProps = {
  theme: ThemeMode
  onThemeChange: (theme: ThemeMode) => void
  label?: string
}

const THEME_OPTIONS: { icon: LucideIcon; label: string; value: ThemeMode }[] = [
  { icon: Monitor, label: 'System', value: 'system' },
  { icon: Sun, label: 'Light', value: 'light' },
  { icon: MoonStar, label: 'Dark', value: 'dark' },
]

export function ThemeSwitcher({ theme, onThemeChange, label = 'Color theme' }: ThemeSwitcherProps) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const reduceMotion = useReducedMotion()

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (index + 1) % THEME_OPTIONS.length
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = (index - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = THEME_OPTIONS.length - 1
        break
      default:
        return
    }

    event.preventDefault()
    onThemeChange(THEME_OPTIONS[nextIndex].value)
    optionRefs.current[nextIndex]?.focus()
  }

  return (
    <div className="theme-switcher" role="radiogroup" aria-label={label}>
      {THEME_OPTIONS.map(({ icon: Icon, label: optionLabel, value }, index) => {
        const isActive = theme === value
        return (
          <button
            key={value}
            ref={element => { optionRefs.current[index] = element }}
            type="button"
            className="theme-switcher-option"
            role="radio"
            aria-checked={isActive}
            aria-label={`Switch to ${optionLabel.toLowerCase()} theme`}
            title={`Switch to ${optionLabel.toLowerCase()} theme`}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End"
            tabIndex={isActive ? 0 : -1}
            onClick={() => onThemeChange(value)}
            onKeyDown={event => handleKeyDown(event, index)}
          >
            <Icon aria-hidden="true" />
            {isActive && (
              <motion.span
                layoutId="theme-switcher-active"
                className="theme-switcher-indicator"
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.3, duration: 0.6 }}
                aria-hidden="true"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
