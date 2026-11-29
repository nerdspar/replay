/**
 * Shared domain types.
 *
 * `MetaPreview` / `Meta` are NORMALISED shapes, not any provider's wire format.
 * The frontend must never be able to tell which provider produced a result (§5).
 */

/**
 * Every kind of thing a cartridge can point at, across all providers. The
 * `CardKind` a type belongs to is what routes a scan to a device.
 */
export type VideoContentType = 'movie' | 'series'

export type MusicContentType =
  | 'album'
  | 'playlist'
  | 'artist'
  | 'track'
  | 'radio'
  | 'podcast'
  | 'audiobook'

export type ContentType = VideoContentType | MusicContentType

/**
 * Which app on the TV a video cartridge opens. Both read the same Cinemeta ids,
 * so the choice changes only the link that is fired — never the search, the
 * artwork, or what is stored about the title.
 */
export type VideoApp = 'stremio' | 'nuvio'

/** Which device a cartridge reaches. Never inferred from a provider name (§10.1). */
export type CardKind = 'video' | 'music'

const MUSIC_CONTENT_TYPES = new Set<string>([
  'album',
  'playlist',
  'artist',
  'track',
  'radio',
  'podcast',
  'audiobook',
])

export function kindOfContentType(type: ContentType): CardKind {
  return MUSIC_CONTENT_TYPES.has(type) ? 'music' : 'video'
}

/**
 * How a cover that is not 2:3 is reconciled with the 60x90 sticker. Album art
 * is square; the sticker is not. Purely a print concern.
 */
export type ArtFit = 'crop' | 'blur' | 'color'

export interface MetaPreview {
  /** Provider-scoped external id (IMDb id for Stremio). */
  id: string
  type: ContentType
  title: string
  year?: string
  poster?: string
}

export interface MetaVideo {
  id: string
  season: number
  episode: number
  title: string
  released?: string
  /** Episode still, when the provider has one. */
  thumbnail?: string
}

export interface Meta extends MetaPreview {
  description?: string
  /** Alternate artwork, when the provider has it. Feeds the artwork picker. */
  background?: string
  logo?: string
  /** Populated for series — the source for the episode picker. */
  videos?: MetaVideo[]
}

export type LaunchPayload =
  | { kind: 'uri'; value: string }
  | { kind: 'media_url'; value: string }
  /**
   * A library item to hand to a music system, rather than a link to open. The
   * value is provider-scoped (a Music Assistant URI, or a plain name it will
   * resolve); `mediaType` narrows an ambiguous name to the right kind of thing.
   */
  | {
      kind: 'media_item'
      value: string
      mediaType: string
      shuffle: boolean
      repeat: RepeatMode
      radioMode: boolean
    }

/** Abstract, not a raw keycode. Each target maps it to its own vocabulary (§6). */
export type TargetKey = 'home' | 'select' | 'back'

export type RemovalAction = 'none' | 'pause' | 'back' | 'home' | 'off'

/**
 * What happens when a music cartridge reaches the end. `one` repeats the track
 * it is on, which is what a lullaby cartridge wants; `all` goes round again.
 */
export type RepeatMode = 'off' | 'all' | 'one'

/** A speaker has no Back, Home, or power. Lifting can only ever do these three. */
export type MusicRemovalAction = 'none' | 'pause' | 'stop'

/** The nine things the reader's light can be saying. */
export type LedStateName =
  | 'no_wifi'
  | 'no_ha'
  | 'ready'
  | 'read'
  | 'working'
  | 'no_answer'
  | 'playing'
  | 'new'
  | 'error'
  | 'paused'
  | 'waiting'

export interface LedStateStyle {
  /** `#rrggbb`. A grey is driven through the LED's white die. */
  color: string
  /** 0-100. */
  brightness: number
}

export type LedPalette = Record<LedStateName, LedStateStyle>

/** What the light does while a cartridge sits on the reader playing. */
export type LedPlayingMode = 'hold' | 'confirm' | 'off'

/**
 * What the light is about.
 *
 * `cartridge` — the reader. Lift one off and the light goes idle, whatever the
 * speaker is doing.
 * `playback` — what is playing. Lift a cartridge off with the music set to keep
 * going and the light keeps following it, until it stops.
 */
export type LedScope = 'cartridge' | 'playback'

/**
 * Which episode a series cartridge opens when it is tapped.
 *
 * `list` opens the episode list and lets the viewer choose — the old "whole
 * show". `pinned` always opens one episode. `random` and `next` resolve an
 * episode at tap time, which is what stops a show you are working through, or
 * one you dip into, from opening the same first episode for ever.
 */
export type EpisodeMode = 'list' | 'pinned' | 'random' | 'next'

/** How spine label text sits within the strip. */
export type SpineAlign = 'left' | 'center' | 'right'

/**
 * `unassigned` is a cartridge you still own that currently plays nothing —
 * distinct from deleting it, which is for a cartridge that is lost or broken.
 */
export type CardStatus = 'assigned' | 'unassigned'

export interface Card {
  id: number
  status: CardStatus
  tag_uid: string
  kind: CardKind
  provider: string
  content_type: ContentType
  external_id: string
  title: string
  year: string | null
  poster_url: string | null
  /** Artwork the card was created with. Written once, never updated. */
  original_poster_url: string | null
  season: number | null
  episode: number | null
  label: string | null
  /** Overrides the default speaker for this one cartridge. NULL means default. */
  player_entity: string | null
  art_fit: ArtFit | null
  /** `#rrggbb` sampled from the artwork, or null. Computed by the browser. */
  accent_color: string | null
  /**
   * What the player was showing when this cartridge was lifted off and paused.
   * NULL when there is nothing to carry on from.
   */
  resume_hint: string | null
  /**
   * The label on the cartridge's spine. All three are NULL by default, and NULL
   * means "follow the artwork" rather than "blank" — so replacing a cover
   * updates the spine, while an override survives until it is cleared.
   */
  spine_text: string | null
  spine_color: string | null
  spine_text_color: string | null
  /**
   * Video only. NULL means "whichever app Settings names", which is what lets
   * every cartridge on the default follow a change of app in one place.
   */
  video_app: VideoApp | null
  /** Series only. Movies are always themselves. */
  episode_mode: EpisodeMode
  /**
   * What `random` or `next` played last. Separate from `season`/`episode`,
   * which still mean "pinned to this one" — overloading them would make a
   * random cartridge look pinned to whatever it happened to play.
   */
  cursor_season: number | null
  cursor_episode: number | null
  /** Music only. Shuffles the queue this cartridge builds. */
  shuffle: boolean
  /** Music only. What happens at the end of the selection. */
  repeat: RepeatMode
  /** Music only. Keeps playing similar music once the selection runs out. */
  radio_mode: boolean
  created_at: number
  updated_at: number
}

export type CardInput = Omit<
  Card,
  'id' | 'created_at' | 'updated_at' | 'status' | 'original_poster_url' | 'kind'
>

export interface Settings {
  id: 1
  target_type: string
  /** The app a video cartridge opens unless it names its own. */
  video_app: VideoApp
  remote_entity: string | null
  media_player_entity: string | null
  home_first_enabled: boolean
  home_delay_ms: number
  autoplay_enabled: boolean
  autoplay_delay_ms: number
  removal_action: RemovalAction
  music_player_entity: string | null
  music_removal_action: MusicRemovalAction
  /** What a new music cartridge starts with. Each cartridge can then differ. */
  music_shuffle_default: boolean
  music_repeat_default: RepeatMode
  led_enabled: boolean
  led_playing_mode: LedPlayingMode
  /** Wear the cartridge's own artwork colour while it plays. */
  led_playing_artwork: boolean
  /** Follow the linked player's real state rather than assuming a launch worked. */
  led_follow_player: boolean
  /** Only call it playing when what is playing looks like this cartridge. */
  led_match_cartridge: boolean
  led_scope: LedScope
  led_palette: LedPalette
  /** ESPHome device name. Blank means "whichever reader answers" (§1.2). */
  reader_device: string | null
  /** How spine labels are set. Global: a shelf wants one typeface. */
  spine_font: string
  spine_align: SpineAlign
  pin_hash: string | null
  public_base_url: string | null
  setup_complete: boolean
}

/** How the linked player is behaving, as far as Home Assistant reports it. */
export type PlaybackState = 'playing' | 'paused' | 'idle'

/**
 * The cartridge currently on the reader.
 *
 * Tracked because the app should be able to say which one is in — and because
 * "is a cartridge seated" is what decides whether the player is worth watching.
 */
export interface SeatedCartridge {
  card: Card
  playback: PlaybackState
  since: number
}

export interface ScanEvent {
  id: number
  tag_uid: string
  matched_card_id: number | null
  action_taken: string | null
  error: string | null
  created_at: number
}

export type ArtworkKind = 'poster' | 'background' | 'logo' | 'episode' | 'custom'

export interface ArtworkOption {
  /** Stable within one option list, so the UI can key and compare selections. */
  id: string
  url: string
  kind: ArtworkKind
  label: string
  /** Hint for the picker's tile shape. Not authoritative. */
  aspect: 'portrait' | 'landscape'
}

export interface ArtworkQuery {
  season?: number | null
  episode?: number | null
}

export interface Provider {
  readonly id: string
  search(query: string, type: ContentType): Promise<MetaPreview[]>
  getMeta(type: string, id: string): Promise<Meta>
  /**
   * Every artwork this provider can offer for a title. Normalised like `Meta` —
   * the picker must not know which provider produced the list.
   */
  getArtwork(type: string, id: string, query?: ArtworkQuery): Promise<ArtworkOption[]>
  buildLaunch(card: Card, settings: Settings): LaunchPayload
}

export interface Target {
  readonly id: string
  launch(payload: LaunchPayload): Promise<void>
  sendKey(key: TargetKey): Promise<void>
  stop(): Promise<void>
  pause(): Promise<void>
  /** Carries on from where a pause left off, without rebuilding the queue. */
  resume(): Promise<void>
  turnOff(): Promise<void>
}
