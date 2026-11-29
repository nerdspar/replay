import { describe, expect, it } from 'vitest'
import { HomeAssistantRest } from './rest.js'

/** A fetch that never answers, and gives up only when told to. */
function hangingFetch() {
  const seen: { signal?: AbortSignal | null }[] = []
  const fetch = (_url: string, init: RequestInit = {}) => {
    seen.push({ signal: init.signal ?? null })
    return new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason))
    })
  }
  return { fetch: fetch as unknown as typeof globalThis.fetch, seen }
}

describe('HomeAssistantRest timeouts', () => {
  it('says a slow call may still be running, rather than that it failed', async () => {
    const { fetch } = hangingFetch()
    const ha = new HomeAssistantRest({ baseUrl: 'http://ha', token: 't', fetch, timeoutMs: 20 })

    // Home Assistant carries on with a call we stop waiting for.
    await expect(ha.callService('media_player', 'media_play', {})).rejects.toThrow(
      /had not finished .* may still be working on it/,
    )
  })

  it('lets one call wait longer than the default', async () => {
    const { fetch } = hangingFetch()
    const ha = new HomeAssistantRest({ baseUrl: 'http://ha', token: 't', fetch, timeoutMs: 20 })

    const started = Date.now()
    await expect(
      ha.callService('music_assistant', 'play_media', {}, { timeoutMs: 120 }),
    ).rejects.toThrow(/after 0 seconds|after \d+ seconds/)
    expect(Date.now() - started).toBeGreaterThanOrEqual(100)
  })
})
