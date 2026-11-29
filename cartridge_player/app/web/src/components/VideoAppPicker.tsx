import { VIDEO_APPS, videoAppLabel } from '../lib/videoApp'
import type { VideoApp } from '../types'

interface VideoAppPickerProps {
  /** Null means the cartridge follows the household's app. */
  value: VideoApp | null
  defaultApp: VideoApp | null
  onChange: (app: VideoApp | null) => void
}

/** Which app a video cartridge opens on the TV. */
export function VideoAppPicker({ value, defaultApp, onChange }: VideoAppPickerProps) {
  const effective = value ?? defaultApp

  return (
    <label className="field">
      <span>Open in</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : (e.target.value as VideoApp))}
      >
        <option value="">
          {defaultApp ? `Default app (${videoAppLabel(defaultApp)})` : 'Default app'}
        </option>
        {VIDEO_APPS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <p className="hint">
        {value === null
          ? 'Follows the app chosen in Settings, so changing that moves this cartridge too.'
          : 'Always this app, whatever Settings says.'}
        {effective === 'nuvio'
          ? ' Nuvio opens the title’s page — it cannot go straight to an episode.'
          : ''}
      </p>
    </label>
  )
}
