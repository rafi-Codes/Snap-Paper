import { useEffect, useState } from 'react'

type Device = 'ios' | 'android'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const DISMISSED_KEY = 'qpm-install-prompt-dismissed'

function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || ('standalone' in navigator && navigator.standalone === true)
}

function detectDevice(): Device | undefined {
  const userAgent = navigator.userAgent
  if (/android/i.test(userAgent)) return 'android'
  if (/iPhone|iPad|iPod/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios'
  return undefined
}

function DeviceIcon({ device }: { device: Device }) {
  return device === 'android' ? (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="install-icon">
      <path d="M8 12.5a8 8 0 0 1 16 0v1H8v-1Zm-2 3h20v9a2 2 0 0 1-2 2h-2v3h-3v-3h-6v3h-3v-3H8a2 2 0 0 1-2-2v-9Zm4-9.8 1.5-.9 2 3.2-1.5.9-2-3.2Zm12 0 1.5.9-2 3.2-1.5-.9 2-3.2ZM11.5 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="install-icon">
      <path d="M16 3a1.5 1.5 0 0 1 1.5 1.5v13.4l4.1-4.1a1.5 1.5 0 1 1 2.1 2.1l-6.7 6.7a1.5 1.5 0 0 1-2.1 0l-6.7-6.7a1.5 1.5 0 1 1 2.1-2.1l4.1 4.1V4.5A1.5 1.5 0 0 1 16 3ZM6 21.5A1.5 1.5 0 0 1 7.5 23v3h17v-3a1.5 1.5 0 0 1 3 0v3A3 3 0 0 1 24.5 29h-17a3 3 0 0 1-3-3v-3A1.5 1.5 0 0 1 6 21.5Z" />
    </svg>
  )
}

export default function InstallPrompt({ onToast }: { onToast: (message: string) => void }) {
  const [device, setDevice] = useState<Device>()
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent>()
  const [dismissed, setDismissed] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [storageError, setStorageError] = useState('')
  const [installError, setInstallError] = useState('')

  useEffect(() => {
    setDevice(detectDevice())
    setInstalled(isStandalone())
    try {
      setDismissed(localStorage.getItem(DISMISSED_KEY) === 'true')
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error))
    }

    const standaloneQuery = window.matchMedia('(display-mode: standalone)')
    const checkStandalone = () => setInstalled(isStandalone())
    const beforeInstall = (event: Event) => {
      event.preventDefault()
      setPromptEvent(event as BeforeInstallPromptEvent)
    }
    const appInstalled = () => {
      setInstalled(true)
      setPromptEvent(undefined)
      const error = rememberDismissal()
      onToast(error
        ? `SnapPaper installed, but the dismissal preference could not be saved: ${error}`
        : 'SnapPaper installed successfully.')
    }

    standaloneQuery.addEventListener('change', checkStandalone)
    window.addEventListener('beforeinstallprompt', beforeInstall)
    window.addEventListener('appinstalled', appInstalled)
    return () => {
      standaloneQuery.removeEventListener('change', checkStandalone)
      window.removeEventListener('beforeinstallprompt', beforeInstall)
      window.removeEventListener('appinstalled', appInstalled)
    }
  }, [onToast])

  const dismiss = () => {
    const error = rememberDismissal()
    if (error) onToast(`Dismissed for this session, but the preference could not be saved: ${error}`)
  }

  const rememberDismissal = (): string | undefined => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISSED_KEY, 'true')
      setStorageError('')
      return undefined
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setStorageError(message)
      return message
    }
  }

  const install = async () => {
    if (!promptEvent) return
    try {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      setPromptEvent(undefined)
      if (choice.outcome === 'accepted') {
        setInstalled(true)
        const storageError = rememberDismissal()
        onToast(storageError
          ? `Install accepted. SnapPaper is ready to open from your apps, but the dismissal preference could not be saved: ${storageError}`
          : 'Install accepted. SnapPaper is ready to open from your apps.')
      }
    } catch (error) {
      setInstallError(error instanceof Error ? error.message : String(error))
    }
  }

  if (!device || installed || dismissed) return null

  return (
    <aside className="install-card card" aria-labelledby="install-card-title">
      <div className="install-card-heading">
        <DeviceIcon device={device} />
        <div>
          <span className="eyebrow">{device === 'android' ? 'ANDROID APP' : 'IPHONE & IPAD'}</span>
          <h2 id="install-card-title">{device === 'android' ? 'Install the app' : 'Add to your Home Screen'}</h2>
        </div>
        <button className="install-dismiss" aria-label="Dismiss install suggestion" onClick={dismiss}>×</button>
      </div>
      {device === 'android' ? (
        <>
          <p>Keep your question maker one tap away, even when you are offline.</p>
          <button className="primary install-action" onClick={() => void install()} disabled={!promptEvent}>
            {promptEvent ? 'Install app' : 'Install option not available yet'}
          </button>
        </>
      ) : (
        <>
          <p>Install this app from Safari for quick, offline access.</p>
          <ol className="install-steps">
            <li>Open this page in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> icon <span className="share-glyph" aria-label="Share">↑</span>.</li>
            <li>Tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
          </ol>
        </>
      )}
      {storageError && <p className="install-storage-error" role="alert">Install prompt status could not be saved: {storageError}</p>}
      {installError && <p className="install-storage-error" role="alert">Installation could not start: {installError}</p>}
    </aside>
  )
}
