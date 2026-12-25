import { useState, type CSSProperties } from 'react'
import { Maximize2, RotateCcw } from 'lucide-react'
import type { EditorTheme } from '../config/editorThemes'

export interface RotateDeviceOverlayProps {
  editorTheme: EditorTheme
}

interface LockableScreenOrientation {
  lock?: (orientation: string) => Promise<void> | void
}

async function requestLandscapeFullscreen(): Promise<void> {
  try {
    if (
      typeof document !== 'undefined' &&
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === 'function'
    ) {
      await document.documentElement.requestFullscreen()
    }
  } catch {
    // Ignorar si el navegador no soporta o bloquea pantalla completa
  }

  try {
    const orientation = (
      window.screen as Screen & { orientation?: LockableScreenOrientation }
    )?.orientation
    await orientation?.lock?.('landscape')
  } catch {
    // Ignorar si screen.orientation.lock no está soportado
  }
}

export function RotateDeviceOverlay({ editorTheme }: RotateDeviceOverlayProps) {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) {
    return null
  }

  const themeStyle = editorTheme.cssVars as unknown as CSSProperties

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rotate-device-title"
      aria-describedby="rotate-device-description"
      data-editor-theme={editorTheme.id}
      style={{
        ...themeStyle,
        backgroundColor: 'var(--editor-bg)',
        color: 'var(--editor-text)',
      }}
      className="rotate-device-overlay fixed inset-0 z-[70] flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--editor-tab-accent) 16%, transparent) 0%, transparent 62%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-[20rem] flex-col items-center">
        <div
          className="mono-code mb-7 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium tracking-[-0.01em]"
          style={{
            backgroundColor: 'var(--editor-header-bg)',
            borderColor: 'var(--editor-border)',
            color: 'var(--editor-text-secondary)',
          }}
        >
          <img
            src="/logo-lyricdeck.png"
            alt=""
            className="h-4 w-4 object-contain select-none"
            draggable={false}
          />
          <span>LyricDeck</span>
        </div>

        <div
          aria-hidden="true"
          className="relative mb-6 flex h-24 w-24 items-center justify-center"
        >
          <span
            className="absolute h-[46px] w-[74px] rounded-[11px] border border-dashed"
            style={{
              borderColor:
                'color-mix(in srgb, var(--editor-tab-accent) 44%, transparent)',
              backgroundColor:
                'color-mix(in srgb, var(--editor-tab-accent) 7%, transparent)',
            }}
          />

          <div
            className="rotate-device-phone relative flex h-[74px] w-[46px] flex-col items-center justify-between rounded-[11px] border-2 px-1.5 py-2 shadow-sm"
            style={{
              backgroundColor: 'var(--editor-panel-bg)',
              borderColor: 'var(--editor-tab-accent)',
              boxShadow:
                '0 0 24px -8px color-mix(in srgb, var(--editor-tab-accent) 55%, transparent)',
            }}
          >
            <span
              className="h-0.5 w-3.5 rounded-full"
              style={{ backgroundColor: 'var(--editor-text-muted)' }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full opacity-80"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--editor-tab-accent) 30%, transparent)',
                border: '1px solid var(--editor-tab-accent)',
              }}
            />
            <span
              className="h-0.5 w-5 rounded-full"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--editor-tab-accent) 65%, transparent)',
              }}
            />
          </div>

          <RotateCcw
            className="rotate-device-arrow absolute -top-0.5 -right-0.5 h-4 w-4"
            style={{ color: 'var(--editor-output-prompt)' }}
          />
        </div>

        <h2
          id="rotate-device-title"
          className="text-[21px] leading-tight font-semibold tracking-[-0.02em]"
          style={{ color: 'var(--editor-text)' }}
        >
          Gira tu dispositivo
        </h2>

        <p
          id="rotate-device-description"
          className="mt-2.5 max-w-[18.5rem] text-[13.5px] leading-[1.55]"
          style={{ color: 'var(--editor-text-muted)' }}
        >
          LyricDeck se ve mejor en horizontal para aprovechar el editor y el modo
          grabación.
        </p>

        <button
          type="button"
          onClick={() => {
            void requestLandscapeFullscreen()
          }}
          style={{
            backgroundColor: 'var(--editor-badge-bg)',
            borderColor:
              'color-mix(in srgb, var(--editor-tab-accent) 42%, transparent)',
            color: 'var(--editor-badge-fg)',
          }}
          className="editor-control-focus mt-7 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-[13px] font-medium transition-[opacity,transform,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.97]"
        >
          <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Activar pantalla completa</span>
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          style={{ color: 'var(--editor-text-muted)' }}
          className="editor-control-focus mt-3 inline-flex cursor-pointer items-center justify-center rounded-lg px-3 py-1.5 text-[12px] font-medium underline decoration-current/30 underline-offset-4 transition-[opacity,transform,color] duration-150 ease-[var(--ease-out)] hover:opacity-100 active:scale-[0.97]"
        >
          Continuar en vertical
        </button>
      </div>
    </div>
  )
}

export default RotateDeviceOverlay
