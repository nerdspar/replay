import { useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import { Poster } from './Poster'
import { Sheet } from './Sheet'
import { VideoAppPicker } from './VideoAppPicker'
import { useDefaultVideoApp } from '../lib/videoApp'
import type {
  Card,
  CardKind,
  ContentType,
  EpisodeMode,
  Meta,
  MetaPreview,
  VideoApp,
} from '../types'

const SEARCH_DEBOUNCE_MS = 300

/** What each result is, for the badge under a music search. */
const MUSIC_TYPE_LABEL: Record<string, string> = {
  album: 'Album',
  artist: 'Artist',
  playlist: 'Playlist',
  track: 'Track',
  radio: 'Radio',
  podcast: 'Podcast',
  audiobook: 'Audiobook',
}

/**
 * The few narrowings worth a button. Everything else — radio, podcasts,
 * audiobooks — is still found under All, labelled as it is now; it is the
 * common kinds that get buried there, because All asks for only a handful of
 * each.
 */
const MUSIC_FILTERS: { type: ContentType | 'music'; label: string }[] = [
  { type: 'music', label: 'All' },
  { type: 'album', label: 'Albums' },
  { type: 'playlist', label: 'Playlists' },
  { type: 'artist', label: 'Artists' },
  { type: 'track', label: 'Tracks' },
]

/** Artists rarely want their catalogue in album order. */
const SHUFFLE_BY_DEFAULT = new Set(['artist'])

interface AssignSheetProps {
  tagUid: string
  /** Which library tab this was opened from. Decides what is searched. */
  kind?: CardKind
  /** Set when re-pointing an existing cartridge rather than assigning a new one. */
  existing?: Card | null
  onClose: () => void
  onSaved: (card: Card) => void
}

type Stage = 'search' | 'choose-scope' | 'pick-episode'

/**
 * §8.5 — the primary interaction, and the one that has to be fast on a phone:
 * type a title, tap a poster, (for series) accept "Whole show", save.
 */
export function AssignSheet({
  tagUid,
  kind = 'video',
  existing,
  onClose,
  onSaved,
}: AssignSheetProps) {
  const music = (existing?.kind ?? kind) === 'music'
  const provider = existing?.provider ?? (music ? 'music_assistant' : 'stremio')

  // Video narrows to movie or series up front. Music searches everything at
  // once and labels what it finds, with a short row of filters for when what
  // you want is a playlist and All only shows a few.
  const [type, setType] = useState<ContentType | 'music'>(
    music ? 'music' : (existing?.content_type ?? 'movie'),
  )
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<MetaPreview[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [selected, setSelected] = useState<MetaPreview | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [metaError, setMetaError] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>('search')

  const [label, setLabel] = useState(existing?.label ?? '')
  const [videoApp, setVideoApp] = useState<VideoApp | null>(existing?.video_app ?? null)
  const defaultVideoApp = useDefaultVideoApp()
  const effectiveVideoApp = videoApp ?? defaultVideoApp
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      setSearching(false)
      return
    }

    setSearching(true)
    let cancelled = false
    const handle = setTimeout(() => {
      api
        .search(trimmed, type, provider)
        .then((r) => {
          if (cancelled) return
          setResults(r)
          setSearchError(null)
        })
        .catch((error: ApiError) => {
          if (cancelled) return
          setResults([])
          // The UI must say metadata is unreachable, not hang (§10).
          setSearchError(
            error.code === 'provider_unavailable'
              ? "Can't reach the metadata service right now. Check the add-on's internet access and try again."
              : error.message,
          )
        })
        .finally(() => {
          if (!cancelled) setSearching(false)
        })
    }, SEARCH_DEBOUNCE_MS)


    // A slow response for an older query must never overwrite a newer one.
    return () => {
      cancelled = true
      clearTimeout(handle)
    }
  }, [query, type])

  const pick = (preview: MetaPreview) => {
    setSelected(preview)
    setMetaError(null)
    // Only a series has anything more to ask about. A movie, and every kind of
    // music, is fully specified by the thing you just tapped.
    if (preview.type !== 'series') {
      void save(preview, null, null)
      return
    }
    // Nuvio can only open the show, so there is nothing to choose between.
    // Offering episodes it would ignore would be a promise the TV breaks.
    if (effectiveVideoApp === 'nuvio') {
      void save(preview, null, null)
      return
    }
    setStage('choose-scope')
  }

  const loadEpisodes = async (preview: MetaPreview) => {
    setStage('pick-episode')
    if (meta?.id === preview.id) return
    try {
      setMeta(await api.meta(existing?.provider ?? 'stremio', 'series', preview.id))
    } catch (error) {
      setMetaError((error as ApiError).message)
    }
  }

  const save = async (
    preview: MetaPreview,
    season: number | null,
    episode: number | null,
    episodeMode: EpisodeMode = season !== null && episode !== null ? 'pinned' : 'list',
  ) => {
    setSaving(true)
    setSaveError(null)
    try {
      const payload = {
        content_type: preview.type,
        external_id: preview.id,
        title: preview.title,
        year: preview.year ?? null,
        poster_url: preview.poster ?? null,
        season,
        episode,
        episode_mode: episodeMode,
        label: label.trim() === '' ? null : label.trim(),
        ...(music ? {} : { video_app: videoApp }),
      }
      const card = existing
        ? await api.updateCard(existing.id, payload)
        : await api.createCard({
            tag_uid: tagUid,
            provider,
            ...payload,
            // Set once at assignment rather than left for the user to find:
            // an artist cartridge that plays alphabetically is just wrong.
            ...(SHUFFLE_BY_DEFAULT.has(preview.type) ? { shuffle: true } : {}),
          })
      onSaved(card)
    } catch (error) {
      setSaveError((error as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  const seasons = useMemo(() => {
    const bySeason = new Map<number, Meta['videos']>()
    for (const video of meta?.videos ?? []) {
      const list = bySeason.get(video.season) ?? []
      list.push(video)
      bySeason.set(video.season, list)
    }
    // Season 0 is specials — last, matching the order the provider returns.
    const rank = (season: number) => (season === 0 ? Infinity : season)
    return [...bySeason.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))
  }, [meta])

  if (stage === 'choose-scope' && selected) {
    return (
      <Sheet title={selected.title} onClose={onClose}>
        <p className="muted" style={{ marginBottom: 16 }}>
          What should this cartridge open?
        </p>
        <div className="stack">
          <button
            className="btn primary block"
            style={{ minHeight: 56 }}
            disabled={saving}
            onClick={() => void save(selected, null, null)}
          >
            Whole show
          </button>
          <p className="hint" style={{ marginTop: -4 }}>
            Opens the episode list on the TV. This is the usual choice — you pick a
            stream by hand anyway, and the card never goes stale.
          </p>
          <button
            className="btn block"
            disabled={saving}
            onClick={() => void save(selected, null, null, 'next')}
          >
            Next episode each time
          </button>
          <p className="hint" style={{ marginTop: -4 }}>
            Works through the show in order and remembers where it got to, so
            tapping it tomorrow carries on rather than starting again. Wraps
            round at the end.
          </p>
          <button
            className="btn block"
            disabled={saving}
            onClick={() => void save(selected, null, null, 'random')}
          >
            A random episode
          </button>
          <p className="hint" style={{ marginTop: -4 }}>
            Any episode, never the same one twice running. Good for a show
            nobody watches in order.
          </p>
          <button className="btn block" onClick={() => void loadEpisodes(selected)}>
            Always the same episode
          </button>
        </div>
        {saveError ? <div className="banner error">{saveError}</div> : null}
      </Sheet>
    )
  }

  if (stage === 'pick-episode' && selected) {
    return (
      <Sheet
        title="Pick an episode"
        onClose={onClose}
        footer={
          <button className="btn block" onClick={() => setStage('choose-scope')}>
            Back
          </button>
        }
      >
        {metaError ? <div className="banner error">{metaError}</div> : null}
        {!meta && !metaError ? (
          <div className="center-empty">
            <div className="spinner" style={{ margin: '0 auto 10px' }} />
            Loading episodes…
          </div>
        ) : null}
        {seasons.map(([season, videos]) => (
          <div key={season} style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>
              {season === 0 ? 'Specials' : `Season ${season}`}
            </h3>
            <div className="list">
              {(videos ?? []).map((video) => (
                <button
                  key={video.id}
                  className="list-row"
                  disabled={saving}
                  onClick={() => void save(selected, video.season, video.episode)}
                >
                  <span className="pill">
                    {`S${String(video.season).padStart(2, '0')}E${String(video.episode).padStart(2, '0')}`}
                  </span>
                  <span className="grow">{video.title}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </Sheet>
    )
  }

  return (
    <Sheet
      title={existing ? `Change “${existing.title}”` : 'New cartridge'}
      onClose={onClose}
      footer={
        <button className="btn block" onClick={onClose}>
          Cancel
        </button>
      }
    >
      <p className="muted mono" style={{ marginBottom: 14 }}>
        {tagUid}
      </p>

      {music ? (
        // One line that scrolls rather than wraps: a second row of filters
        // pushes the search box further from the thumb than the filters save.
        <div className="row" style={{ marginBottom: 12, gap: 6, overflowX: 'auto' }}>
          {MUSIC_FILTERS.map((filter) => (
            <button
              key={filter.type}
              className={`btn small ${type === filter.type ? 'primary' : ''}`}
              style={{ flexShrink: 0 }}
              onClick={() => setType(filter.type)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="row" style={{ marginBottom: 12 }}>
          <button
            className={`btn small ${type === 'movie' ? 'primary' : ''}`}
            onClick={() => setType('movie')}
          >
            Movie
          </button>
          <button
            className={`btn small ${type === 'series' ? 'primary' : ''}`}
            onClick={() => setType('series')}
          >
            Series
          </button>
        </div>
      )}

      <label className="field">
        <span>Title</span>
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={music ? 'Album, artist, playlist, or a Spotify link…' : 'Search…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {music ? null : (
        <VideoAppPicker value={videoApp} defaultApp={defaultVideoApp} onChange={setVideoApp} />
      )}

      <label className="field">
        <span>Label (optional)</span>
        <input
          type="text"
          placeholder="e.g. blue cartridge"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </label>

      {searchError ? <div className="banner error">{searchError}</div> : null}
      {saveError ? <div className="banner error">{saveError}</div> : null}

      {searching ? (
        <div className="row" style={{ marginBottom: 12 }}>
          <div className="spinner" />
          <span className="muted">Searching…</span>
        </div>
      ) : null}

      <div className="grid">
        {results.map((result) => (
          <button
            key={result.id}
            className="tile"
            disabled={saving}
            onClick={() => pick(result)}
          >
            <Poster
              src={result.poster}
              alt={result.title}
              kind={music ? 'music' : 'video'}
            />
            <div className="tile-body">
              <div className="tile-title">{result.title}</div>
              <div className="tile-sub">
                {music ? (
                  <>
                    <span className="pill">{MUSIC_TYPE_LABEL[result.type] ?? result.type}</span>
                    {result.year ? ` ${result.year}` : ''}
                  </>
                ) : (
                  (result.year ?? '')
                )}
              </div>
            </div>
          </button>
        ))}
      </div>

      {!searching && query.trim().length >= 2 && results.length === 0 && !searchError ? (
        <div className="center-empty">Nothing found for “{query.trim()}”.</div>
      ) : null}
    </Sheet>
  )
}
