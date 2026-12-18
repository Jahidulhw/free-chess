import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getAudioFile, saveAudioFile, deleteAudioFile } from './audioDb'
import { loadMusicState, saveMusicState } from './musicStorage'
import { parseYoutubeUrl, loadYoutubeIframeApi } from './youtube'

const MusicContext = createContext(null)

const YT_STATE_ENDED = 0

function makeId() {
  return `track-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function shuffleArray(arr) {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

async function fetchYoutubeTitle(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
    )
    if (!res.ok) return null
    const data = await res.json()
    return data.title || null
  } catch {
    return null
  }
}

export function MusicProvider({ children }) {
  const initial = useState(loadMusicState)[0]

  const [playlist, setPlaylist] = useState(initial.playlist)
  const [currentTrackId, setCurrentTrackId] = useState(initial.currentTrackId)
  const [isPlaying, setIsPlaying] = useState(false)
  const [musicVolume, setMusicVolume] = useState(initial.musicVolume)
  const [shuffle, setShuffle] = useState(initial.shuffle)
  const [repeat, setRepeat] = useState(initial.repeat)
  const [shuffledIds, setShuffledIds] = useState(() => shuffleArray(initial.playlist.map((t) => t.id)))
  const [playbackError, setPlaybackError] = useState(null)
  // 0..1 multiplier on top of the saved volume (not saved): the realism
  // room's radio lowers it a little as you walk away from the radio.
  const [spatialGain, setSpatialGainState] = useState(1)
  const effectiveVolumeRef = useRef(initial.musicVolume)
  effectiveVolumeRef.current = Math.round(musicVolume * spatialGain)

  const audioRef = useRef(null)
  if (!audioRef.current && typeof Audio !== 'undefined') {
    audioRef.current = new Audio()
  }
  const currentObjectUrlRef = useRef(null)
  const loadedTrackIdRef = useRef(null)
  const ytPlayerRef = useRef(null)
  const ytReadyPromiseRef = useRef(null)
  const stateRef = useRef({})

  const playOrder = useMemo(
    () => (shuffle ? shuffledIds.filter((id) => playlist.some((t) => t.id === id)) : playlist.map((t) => t.id)),
    [shuffle, shuffledIds, playlist],
  )

  const currentTrack = useMemo(
    () => playlist.find((t) => t.id === currentTrackId) || null,
    [playlist, currentTrackId],
  )

  stateRef.current = { playlist, playOrder, currentTrackId, repeat }

  // Persist playlist metadata + settings (not the audio blobs themselves).
  useEffect(() => {
    saveMusicState({ playlist, currentTrackId, musicVolume, shuffle, repeat })
  }, [playlist, currentTrackId, musicVolume, shuffle, repeat])

  // Keep shuffle order reconciled as the playlist changes.
  useEffect(() => {
    setShuffledIds((prev) => {
      const ids = playlist.map((t) => t.id)
      const kept = prev.filter((id) => ids.includes(id))
      const added = ids.filter((id) => !kept.includes(id))
      let result = kept
      for (const id of added) {
        const pos = Math.floor(Math.random() * (result.length + 1))
        result = [...result.slice(0, pos), id, ...result.slice(pos)]
      }
      return result
    })
  }, [playlist])

  // Apply volume changes to whichever backend is active.
  useEffect(() => {
    const vol = effectiveVolumeRef.current
    if (audioRef.current) audioRef.current.volume = vol / 100
    if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === 'function') {
      ytPlayerRef.current.setVolume(vol)
    }
  }, [musicVolume, spatialGain])

  function ensureYoutubePlayer() {
    if (!ytReadyPromiseRef.current) {
      ytReadyPromiseRef.current = loadYoutubeIframeApi().then(
        (YT) =>
          new Promise((resolve) => {
            const player = new YT.Player('music-youtube-player', {
              height: '1',
              width: '1',
              playerVars: { playsinline: 1 },
              events: {
                onReady: () => {
                  ytPlayerRef.current = player
                  player.setVolume(effectiveVolumeRef.current)
                  resolve(player)
                },
                onStateChange: (event) => {
                  if (event.data === YT_STATE_ENDED) handleTrackEnded()
                },
              },
            })
          }),
      )
    }
    return ytReadyPromiseRef.current
  }

  function stopBackend(kind) {
    if (kind === 'file' && audioRef.current) {
      audioRef.current.pause()
    } else if (kind === 'youtube' && ytPlayerRef.current) {
      ytPlayerRef.current.pauseVideo?.()
    }
  }

  async function activateTrack(track, { restart = false, startSeconds = null } = {}) {
    setPlaybackError(null)
    const alreadyLoaded = loadedTrackIdRef.current === track.id && !restart

    if (!alreadyLoaded) {
      stopBackend(track.kind === 'file' ? 'youtube' : 'file')

      if (track.kind === 'file') {
        const blob = await getAudioFile(track.fileId)
        if (!blob) {
          setPlaybackError(`Couldn't find the audio for "${track.name}" — try re-uploading it.`)
          return
        }
        if (currentObjectUrlRef.current) URL.revokeObjectURL(currentObjectUrlRef.current)
        const url = URL.createObjectURL(blob)
        currentObjectUrlRef.current = url
        audioRef.current.src = url
        audioRef.current.volume = effectiveVolumeRef.current / 100
      } else {
        const player = await ensureYoutubePlayer()
        const start = startSeconds ?? 0
        if (track.youtubePlaylistId) {
          player.loadPlaylist({ listType: 'playlist', list: track.youtubePlaylistId, startSeconds: start })
        } else if (track.youtubeId) {
          player.loadVideoById({ videoId: track.youtubeId, startSeconds: start })
        }
        player.setVolume(effectiveVolumeRef.current)
      }
      loadedTrackIdRef.current = track.id
    }

    setCurrentTrackId(track.id)

    if (track.kind === 'file') {
      try {
        if (restart) audioRef.current.currentTime = 0
        await audioRef.current.play()
      } catch {
        setPlaybackError(`Couldn't play "${track.name}".`)
        setIsPlaying(false)
        return
      }
    } else {
      const player = await ensureYoutubePlayer()
      if (restart) player.seekTo(0, true)
      else if (alreadyLoaded && startSeconds != null) player.seekTo(startSeconds, true)
      player.playVideo()
    }
    setIsPlaying(true)
  }

  function play() {
    if (currentTrack) {
      activateTrack(currentTrack)
      return
    }
    const { playlist: list, playOrder: order } = stateRef.current
    const first = list.find((t) => t.id === order[0])
    if (first) activateTrack(first)
  }

  function pause() {
    if (!currentTrack) return
    stopBackend(currentTrack.kind)
    setIsPlaying(false)
  }

  function toggle() {
    if (isPlaying) pause()
    else play()
  }

  function selectTrack(id) {
    const track = playlist.find((t) => t.id === id)
    if (track) activateTrack(track)
  }

  function stepTo(offset) {
    const { playlist: list, playOrder: order, currentTrackId: curId } = stateRef.current
    if (order.length === 0) return
    const idx = order.indexOf(curId)
    const nextIdx = idx === -1 ? 0 : (idx + offset + order.length) % order.length
    const track = list.find((t) => t.id === order[nextIdx])
    if (track) activateTrack(track)
  }

  function next() {
    stepTo(1)
  }

  function prev() {
    stepTo(-1)
  }

  function handleTrackEnded() {
    const { playlist: list, playOrder: order, currentTrackId: curId, repeat: rep } = stateRef.current
    const track = list.find((t) => t.id === curId)
    if (rep === 'one' && track) {
      activateTrack(track, { restart: true })
      return
    }
    const idx = order.indexOf(curId)
    if (idx === -1) return
    if (idx + 1 < order.length) {
      const nextTrack = list.find((t) => t.id === order[idx + 1])
      if (nextTrack) activateTrack(nextTrack)
    } else if (rep === 'all' && order.length > 0) {
      const firstTrack = list.find((t) => t.id === order[0])
      if (firstTrack) activateTrack(firstTrack)
    } else {
      setIsPlaying(false)
    }
  }

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined
    audio.addEventListener('ended', handleTrackEnded)
    return () => audio.removeEventListener('ended', handleTrackEnded)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function addFiles(fileList) {
    const files = Array.from(fileList)
    const newTracks = []
    for (const file of files) {
      const id = makeId()
      await saveAudioFile(id, file)
      newTracks.push({
        id,
        name: file.name.replace(/\.[^.]+$/, ''),
        kind: 'file',
        fileId: id,
      })
    }
    setPlaylist((prev) => [...prev, ...newTracks])
    setCurrentTrackId((prev) => prev ?? newTracks[0]?.id ?? null)
  }

  async function addYoutubeUrl(rawUrl) {
    const parsed = parseYoutubeUrl(rawUrl)
    if (!parsed || (!parsed.videoId && !parsed.playlistId)) {
      throw new Error("That doesn't look like a YouTube link.")
    }
    let name = parsed.playlistId ? 'YouTube playlist' : 'YouTube video'
    if (parsed.videoId && !parsed.playlistId) {
      const title = await fetchYoutubeTitle(parsed.videoId)
      if (title) name = title
    }
    return ensureYoutubeTrack({
      name,
      youtubeId: parsed.playlistId ? null : parsed.videoId,
      youtubePlaylistId: parsed.playlistId || null,
    })
  }

  // Returns the saved track for this video/playlist, adding it to the saved
  // list first if it isn't there yet (the same link is never saved twice).
  function ensureYoutubeTrack({ name, youtubeId, youtubePlaylistId }) {
    const existing = stateRef.current.playlist.find(
      (t) => t.kind === 'youtube' && t.youtubeId === (youtubeId || null) && t.youtubePlaylistId === (youtubePlaylistId || null),
    )
    if (existing) return existing
    const track = {
      id: makeId(),
      name: name || (youtubePlaylistId ? 'YouTube playlist' : 'YouTube video'),
      kind: 'youtube',
      youtubeId: youtubeId || null,
      youtubePlaylistId: youtubePlaylistId || null,
    }
    stateRef.current.playlist = [...stateRef.current.playlist, track]
    setPlaylist((prev) => [...prev, track])
    setCurrentTrackId((prev) => prev ?? track.id)
    return track
  }

  // Saves (if new) and plays a YouTube track from a given second — used by
  // the room radio, including tracks a friend plays in an online game.
  function playYoutube(info, { startSeconds = 0 } = {}) {
    const track = ensureYoutubeTrack(info)
    activateTrack(track, { startSeconds })
    return track
  }

  // Seconds into the current track, for syncing a friend's radio
  function getPlaybackPosition() {
    if (currentTrack?.kind === 'file') return audioRef.current?.currentTime ?? 0
    const t = ytPlayerRef.current?.getCurrentTime?.()
    return Number.isFinite(t) ? t : 0
  }

  // Stable, so effects can depend on it
  const setSpatialGain = useCallback((g) => setSpatialGainState(Math.max(0, Math.min(1, g))), [])

  function removeTrack(id) {
    const track = playlist.find((t) => t.id === id)
    if (track?.kind === 'file') deleteAudioFile(track.fileId)
    if (currentTrackId === id) {
      stopBackend(track?.kind)
      loadedTrackIdRef.current = null
      setIsPlaying(false)
      setCurrentTrackId(null)
    }
    setPlaylist((prev) => prev.filter((t) => t.id !== id))
  }

  function renameTrack(id, name) {
    setPlaylist((prev) => prev.map((t) => (t.id === id ? { ...t, name } : t)))
  }

  function reorderTrack(fromIndex, toIndex) {
    setPlaylist((prev) => {
      const next_ = [...prev]
      const [moved] = next_.splice(fromIndex, 1)
      next_.splice(toIndex, 0, moved)
      return next_
    })
  }

  function setVolume(v) {
    setMusicVolume(Math.max(0, Math.min(100, v)))
  }

  function toggleShuffle() {
    setShuffle((prev) => {
      const next_ = !prev
      if (next_) setShuffledIds(shuffleArray(playlist.map((t) => t.id)))
      return next_
    })
  }

  function cycleRepeat() {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
  }

  const value = {
    playlist,
    currentTrack,
    currentTrackId,
    isPlaying,
    musicVolume,
    shuffle,
    repeat,
    playbackError,
    addFiles,
    addYoutubeUrl,
    playYoutube,
    getPlaybackPosition,
    setSpatialGain,
    removeTrack,
    renameTrack,
    reorderTrack,
    play,
    pause,
    toggle,
    next,
    prev,
    selectTrack,
    setVolume,
    toggleShuffle,
    cycleRepeat,
  }

  return (
    <MusicContext.Provider value={value}>
      {children}
      <div id="music-youtube-player" className="music-youtube-player" aria-hidden="true" />
    </MusicContext.Provider>
  )
}

export function useMusic() {
  const ctx = useContext(MusicContext)
  if (!ctx) throw new Error('useMusic must be used within a MusicProvider')
  return ctx
}
