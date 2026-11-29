import { useEffect, useState } from 'react'
import { api } from '../api'
import type { VideoApp } from '../types'

export const VIDEO_APPS: { value: VideoApp; label: string }[] = [
  { value: 'nuvio', label: 'Nuvio' },
  { value: 'stremio', label: 'Stremio' },
]

export function videoAppLabel(app: VideoApp): string {
  return VIDEO_APPS.find((option) => option.value === app)?.label ?? app
}

/**
 * The household's app, for saying what "Default" currently means. Null until
 * it has loaded, which the picker shows as a plain "Default".
 */
export function useDefaultVideoApp(): VideoApp | null {
  const [app, setApp] = useState<VideoApp | null>(null)
  useEffect(() => {
    let cancelled = false
    api
      .getSettings()
      .then((settings) => {
        if (!cancelled) setApp(settings.video_app)
      })
      .catch(() => {
        // Only a label depends on it. "Default" alone is still true.
      })
    return () => {
      cancelled = true
    }
  }, [])
  return app
}
