import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useChessGame } from '../game/useChessGame'
import { MoveList } from '../components/MoveList'
import { ColorChoice } from '../components/ColorChoice'
import { RealismGameShell } from '../realism/RealismGameShell'
import { useRealism } from '../realism/RealismContext'
import { SceneBoundary } from '../realism/SceneBoundary'
import { TABLE_CENTER_X, TABLE_CENTER_Z } from '../realism/sceneConstants'
import { resolvePosition } from '../realism/collision'
import { CHARACTERS, DEFAULT_CHARACTER_ID, getCharacter } from './characters'
import { usable, useInventory } from './useInventory'
import { usePeerGame, joinLinkFor } from './usePeerGame'
import { useMusic } from '../music/MusicContext'
import './online.css'

const CharacterPreview = lazy(() => import('./CharacterPreview').then((m) => ({ default: m.CharacterPreview })))

const PROFILE_KEY = 'mahi-chess-online-profile'
// Set by vite.config.js at build time
// eslint-disable-next-line no-undef
const BUILD_ID = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev'
// eslint-disable-next-line no-undef
const BUILD_TIME = typeof __APP_BUILD_TIME__ === 'number' ? __APP_BUILD_TIME__ : 0
const POSE_SEND_MS = 100

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY))
    if (saved && typeof saved.name === 'string') {
      return { name: saved.name, characterId: getCharacter(saved.characterId).id }
    }
  } catch {
    // fall through to defaults
  }
  return { name: '', characterId: DEFAULT_CHARACTER_ID }
}

// What the radio is doing, as a short string, to notice local changes
function radioSignature(track, playing) {
  if (!track || track.kind !== 'youtube') return null
  return `${track.youtubeId ?? ''}|${track.youtubePlaylistId ?? ''}|${playing ? 1 : 0}`
}

const YT_ID = /^[\w-]{6,64}$/

function readJoinCode() {
  const code = new URLSearchParams(window.location.search).get('join')
  return code && /^[a-z0-9]{4,12}$/i.test(code) ? code.toLowerCase() : null
}

// The code box takes either a bare game code or a whole join link
function parseJoinInput(text) {
  const raw = text.trim()
  let code = raw
  try {
    const fromLink = new URL(raw).searchParams.get('join')
    if (fromLink) code = fromLink
  } catch {
    // not a link; treat as a code
  }
  code = code.toLowerCase()
  return /^[a-z0-9]{4,12}$/.test(code) ? code : null
}

function clearJoinParam() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('join')) return
  url.searchParams.delete('join')
  window.history.replaceState(null, '', url.toString())
}

// Each player sees themselves on the near side of the table, so the other
// player's pose is turned half way round the table's center. A camera with
// yaw θ looks along -Z rotated by θ; after the half turn that becomes the
// facing of a model built to face +Z, so `facing` is just the sent yaw.
//
// The table isn't in the middle of the room, so a spot near the friend's
// back wall can land past this player's wall after the turn. The result
// is always put back inside the walls and outside the table and chairs,
// whatever an older or broken client sends.
function mirrorPose(p, character) {
  const spot = resolvePosition(2 * TABLE_CENTER_X - p.x, 2 * TABLE_CENTER_Z - p.z)
  const item = character.items?.includes(p.item) ? p.item : null
  return {
    x: spot.x,
    z: spot.z,
    facing: Number.isFinite(p.yaw) ? p.yaw : 0,
    pitch: Number.isFinite(p.pitch) ? p.pitch : 0,
    seated: Boolean(p.seated),
    item,
    using: usable(item) && p.eating === true,
    lean: character.items?.includes('geekbar') && Number.isFinite(p.lean)
      ? Math.max(-Math.PI / 2, Math.min(Math.PI / 2, p.lean)) : 0,
    styled: character.items?.includes('spray') && p.styled === true,
    sneakersOn: character.items?.includes('sneakers') && p.sneakersOn === true,
  }
}

export function OnlineTwoPlayer({ onPlayLocal }) {
  const { mobile } = useRealism()
  const game = useChessGame()
  const { fen, turn, checkedKingSquare, history, isGameOver, result, legalMovesFrom } = game
  const [profile, setProfile] = useState(loadProfile)
  const inventory = useInventory(getCharacter(profile.characterId))
  const [hostColor, setHostColor] = useState('w')
  const [resignedBy, setResignedBy] = useState(null)
  const [opponent, setOpponent] = useState(null)
  const [notice, setNotice] = useState(null)
  const [codeInput, setCodeInput] = useState('')
  const [copied, setCopied] = useState(false)
  // 'friend-old' | 'me-old' | null: the two players run different builds
  const [versionMismatch, setVersionMismatch] = useState(null)
  const [joinCode] = useState(readJoinCode)
  const remotePoseRef = useRef(null)
  const poseOutRef = useRef(null)
  const music = useMusic()
  // Radio sync: last state seen, the state a friend's message is expected to
  // produce (so it isn't echoed back), and a short quiet window after one
  const radioSigRef = useRef(null)
  const radioPrimedRef = useRef(false)
  const radioRemoteSigRef = useRef(null)
  const radioQuietUntilRef = useRef(0)

  // Dev-only handle for checking poses from the browser console
  useEffect(() => {
    if (import.meta.env.DEV) window.__mahiOnline = { remotePoseRef, poseOutRef }
  }, [])

  const net = usePeerGame({ onMessage: handleMessage, onConnected: handleConnected })
  const myColor = net.isHost ? hostColor : hostColor === 'w' ? 'b' : 'w'
  const connected = net.status === 'connected'
  const inRoom = ['waiting', 'connecting', 'connected', 'disconnected'].includes(net.status)

  useEffect(() => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  }, [profile])

  // Forget the friend's avatar whenever the link drops
  useEffect(() => {
    if (!connected) {
      remotePoseRef.current = null
      setOpponent(null)
      setVersionMismatch(null)
    }
  }, [connected])

  // Send this player's position and look direction a few times a second
  useEffect(() => {
    if (!connected) return undefined
    const id = setInterval(() => {
      // A player using the 2D board sits across from a friend using 3D.
      const p = poseOutRef.current ?? { x: 0, z: 1.55, yaw: 0, pitch: 0, seated: true }
      net.send({
        type: 'pose', x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, seated: p.seated,
        ...(p.lean && { lean: p.lean }),
        // Keep the original use flag on the wire for older Rohan clients.
        ...(inventory.items && { item: inventory.item, eating: inventory.using }),
        ...(inventory.styled && { styled: true }),
        ...(inventory.sneakersOn && { sneakersOn: true }),
      })
    }, POSE_SEND_MS)
    return () => clearInterval(id)
  }, [connected, net, inventory.items, inventory.item, inventory.using, inventory.styled, inventory.sneakersOn])

  function radioMessage() {
    const t = music.currentTrack
    return {
      type: 'radio',
      track: { youtubeId: t.youtubeId, youtubePlaylistId: t.youtubePlaylistId, name: t.name },
      playing: music.isPlaying,
      at: music.getPlaybackPosition(),
    }
  }

  // Share radio changes made here (a link played, play/pause, skip). Songs
  // uploaded as files stay on this computer and aren't shared.
  const radioSig = radioSignature(music.currentTrack, music.isPlaying)
  useEffect(() => {
    if (!connected) {
      radioPrimedRef.current = false
      return
    }
    const prev = radioSigRef.current
    radioSigRef.current = radioSig
    if (!radioPrimedRef.current) {
      // Just connected: the host sends its radio in handleConnected
      radioPrimedRef.current = true
      return
    }
    if (radioSig === prev || radioSig === null) return
    if (radioSig === radioRemoteSigRef.current || Date.now() < radioQuietUntilRef.current) return
    net.send(radioMessage())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, radioSig])

  function applyRadio(msg) {
    const tr = msg.track
    if (!tr || !(YT_ID.test(tr.youtubeId ?? '') || YT_ID.test(tr.youtubePlaylistId ?? ''))) return
    const info = {
      youtubeId: YT_ID.test(tr.youtubeId ?? '') ? tr.youtubeId : null,
      youtubePlaylistId: YT_ID.test(tr.youtubePlaylistId ?? '') ? tr.youtubePlaylistId : null,
      name: String(tr.name || '').slice(0, 120),
    }
    const playing = Boolean(msg.playing)
    radioRemoteSigRef.current = radioSignature({ kind: 'youtube', ...info }, playing)
    radioQuietUntilRef.current = Date.now() + 1500
    if (playing) {
      // A little ahead to make up for the time the message took
      const at = Number.isFinite(msg.at) ? Math.max(0, msg.at + 0.3) : 0
      music.playYoutube(info, { startSeconds: at })
    } else {
      music.pause()
    }
  }

  function sendState() {
    net.send({ type: 'state', moves: history.map((m) => m.san), resignedBy })
  }

  function handleConnected() {
    net.send({
      type: 'hello',
      name: profile.name.trim() || 'Friend',
      characterId: profile.characterId,
      hostColor: net.isHost ? hostColor : undefined,
      build: BUILD_ID,
      buildTime: BUILD_TIME,
    })
    if (net.isHost) {
      sendState()
      if (music.currentTrack?.kind === 'youtube' && music.isPlaying) net.send(radioMessage())
    }
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return
    switch (msg.type) {
      case 'hello':
        setOpponent({ name: String(msg.name || 'Friend').slice(0, 24), characterId: getCharacter(msg.characterId).id })
        if (!net.isHost && (msg.hostColor === 'w' || msg.hostColor === 'b')) setHostColor(msg.hostColor)
        // Builds from before the version check send no build id: they're older
        if (msg.build === BUILD_ID) setVersionMismatch(null)
        else setVersionMismatch((Number(msg.buildTime) || 0) < BUILD_TIME ? 'friend-old' : 'me-old')
        break
      case 'state':
        if (net.isHost || !Array.isArray(msg.moves)) break
        game.reset()
        for (const san of msg.moves) if (!game.move(san)) break
        setResignedBy(msg.resignedBy ?? null)
        if (msg.resignedBy) game.resign(msg.resignedBy)
        break
      case 'sync':
        if (net.isHost) sendState()
        break
      case 'move':
        if (msg.ply !== history.length || !game.move({ from: msg.from, to: msg.to, promotion: msg.promotion })) {
          // Out of step: ask the host for the full game
          if (net.isHost) sendState()
          else net.send({ type: 'sync' })
        }
        break
      case 'newgame':
        inventory.dispatch('reset')
        game.reset()
        setResignedBy(null)
        break
      case 'resign':
        if (msg.color === 'w' || msg.color === 'b') {
          setResignedBy(msg.color)
          game.resign(msg.color)
        }
        break
      case 'pose':
        if (Number.isFinite(msg.x) && Number.isFinite(msg.z)) {
          remotePoseRef.current = mirrorPose(msg, getCharacter(opponent?.characterId))
        }
        break
      case 'radio':
        applyRadio(msg)
        break
      case 'full':
        setNotice('That game already has two players.')
        net.leave()
        break
      default:
    }
  }

  function handleMove(m) {
    if (!connected || turn !== myColor || isGameOver) return null
    const ply = history.length
    const r = game.move(m)
    if (r) net.send({ type: 'move', from: r.from, to: r.to, promotion: r.promotion, ply })
    return r
  }

  function handleNewGame() {
    inventory.dispatch('reset')
    game.reset()
    setResignedBy(null)
    net.send({ type: 'newgame' })
  }

  function handleResign() {
    setResignedBy(myColor)
    game.resign(myColor)
    net.send({ type: 'resign', color: myColor })
  }

  function handleLeave() {
    inventory.dispatch('reset')
    net.leave()
    game.reset()
    setResignedBy(null)
    clearJoinParam()
  }

  function handleCreate() {
    setNotice(null)
    game.reset()
    net.host()
  }

  function handleJoin(code) {
    setNotice(null)
    game.reset()
    net.join(code)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(joinLinkFor(net.roomCode))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  const remotePlayer = useMemo(
    () => ({ poseRef: remotePoseRef, characterId: opponent?.characterId, name: opponent?.name }),
    [opponent],
  )

  if (!inRoom) {
    const me = getCharacter(profile.characterId)
    const typedCode = parseJoinInput(codeInput)
    return (
      <div className="online-lobby">
        <div className="online-lobby__main">
          <h2>Online 2-player</h2>
          <p className="online-lobby__sub">
            Pick a character, then create a game and send the link to a friend. You both play in the same room.
          </p>
          <label className="online-field">
            <span>Your name</span>
            <input
              type="text"
              maxLength={24}
              placeholder="Name shown above your head"
              value={profile.name}
              onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
            />
          </label>
          <div className="online-characters">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`online-character${c.id === profile.characterId ? ' active' : ''}`}
                onClick={() => setProfile((p) => ({ ...p, characterId: c.id }))}
              >
                <span className="online-character__swatch">
                  <span style={{ background: c.accent }} />
                  <span style={{ background: c.skin }} />
                  <span style={{ background: c.shirt }} />
                  <span style={{ background: c.pants }} />
                </span>
                <span className="online-character__name">{c.name}</span>
              </button>
            ))}
          </div>

          {joinCode ? (
            <div className="online-actions">
              <p>
                You've been invited to game <code>{joinCode}</code>.
              </p>
              <button type="button" className="online-primary" onClick={() => handleJoin(joinCode)}>
                Join game
              </button>
            </div>
          ) : (
            <div className="online-actions">
              <ColorChoice value={hostColor} onChange={setHostColor} />
              <button type="button" className="online-primary" onClick={handleCreate}>
                Create game
              </button>
              <form
                className="online-join-code"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (typedCode) handleJoin(typedCode)
                }}
              >
                <input
                  type="text"
                  placeholder="Or paste a join link / game code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  onPaste={(e) => {
                    // Pasting a full link joins straight away
                    const code = parseJoinInput(e.clipboardData.getData('text'))
                    if (code && e.clipboardData.getData('text').includes('join=')) {
                      e.preventDefault()
                      setCodeInput(code)
                      handleJoin(code)
                    }
                  }}
                />
                <button type="submit" disabled={!typedCode}>
                  Join
                </button>
              </form>
            </div>
          )}
          {net.status === 'starting' && <p className="online-note">Opening a room…</p>}
          {(net.error || notice) && <p className="online-error">{net.error || notice}</p>}
          <button type="button" className="online-link-btn" onClick={onPlayLocal}>
            Play on one screen instead
          </button>
        </div>
        <div className="online-lobby__preview">
          {!mobile && (
            <SceneBoundary fallback={(retry) => (
              <button type="button" className="online-link-btn" onClick={retry}>3D view stopped — tap to reload 3D</button>
            )}>
              {({ canvasRef }) => (
                <Suspense fallback={<div className="online-preview-loading">Loading…</div>}>
                  <CharacterPreview characterId={profile.characterId} canvasRef={canvasRef} />
                </Suspense>
              )}
            </SceneBoundary>
          )}
          <p className="online-lobby__blurb">
            <strong>{me.name}</strong> — {me.blurb}
          </p>
        </div>
      </div>
    )
  }

  let statusText
  if (result) statusText = result
  else if (net.status === 'waiting') statusText = 'Waiting for your friend to join — you can move pieces once they’re in'
  else if (net.status === 'connecting') statusText = 'Connecting…'
  else if (net.status === 'disconnected') statusText = 'Lost connection to your friend'
  else if (turn === myColor) statusText = 'Your move'
  else statusText = `${opponent?.name ?? 'Your friend'} is thinking…`

  const sidebarContent = (
    <>
      <div className="online-panel">
        {net.isHost && net.status === 'waiting' && (
          <>
            <p className="online-panel__title">Send this link to your friend</p>
            <div className="online-link-row">
              <input type="text" readOnly value={joinLinkFor(net.roomCode)} onFocus={(e) => e.target.select()} />
              <button type="button" onClick={handleCopy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="online-note">
              Game code: <code>{net.roomCode}</code>
            </p>
          </>
        )}
        {connected && versionMismatch && (
          <div className="online-version-warning">
            {versionMismatch === 'friend-old' ? (
              'Your friend needs to refresh — they are on an older version of Mahi Chess.'
            ) : (
              <>
                <span>You need to refresh — your friend is on a newer version of Mahi Chess.</span>
                {/* Reload to get the new version. A guest lands back on the invite (the URL keeps ?join=); a host opens a new room. */}
                <button type="button" onClick={() => window.location.reload()}>
                  Refresh
                </button>
              </>
            )}
          </div>
        )}
        {connected && (
          <p className="online-panel__title">
            Playing {myColor === 'w' ? 'White' : 'Black'} vs {opponent?.name ?? 'Friend'}
            {opponent && <span className="online-note"> ({getCharacter(opponent.characterId).name})</span>}
          </p>
        )}
        {net.status === 'connecting' && <p className="online-panel__title">Connecting to game {net.roomCode}…</p>}
        {net.status === 'disconnected' && (
          <>
            <p className="online-panel__title">Lost connection</p>
            <button type="button" onClick={() => net.join(net.roomCode)}>
              Reconnect
            </button>
          </>
        )}
      </div>
      <div className="game-controls">
        <button type="button" onClick={handleNewGame} disabled={!connected}>
          New game
        </button>
        <button type="button" onClick={handleResign} disabled={!connected || isGameOver}>
          Resign
        </button>
        <button type="button" onClick={handleLeave}>
          Leave
        </button>
      </div>
      <MoveList history={history} />
    </>
  )

  return (
    <div className="game-layout">
      <div className="game-layout__board">
        <RealismGameShell
          showInvite={net.status === 'waiting'}
          fen={fen}
          turn={turn}
          checkedKingSquare={checkedKingSquare}
          canMove={connected && turn === myColor && !isGameOver}
          legalMovesFrom={legalMovesFrom}
          onMove={handleMove}
          boardOrientation={myColor === 'w' ? 'white' : 'black'}
          isGameOver={isGameOver}
          result={statusText}
          onRematch={handleNewGame}
          onBack={handleLeave}
          sidebar={sidebarContent}
          lastMove={history.length ? { from: history.at(-1).from, to: history.at(-1).to } : null}
          remotePlayer={remotePlayer}
          poseOutRef={poseOutRef}
          inventory={inventory.items ? inventory : null}
          radioNote="Links you play are shared with your friend and saved for them too."
        />
        <p className="game-status">{statusText}</p>
      </div>
      <div className="game-layout__sidebar">{sidebarContent}</div>
    </div>
  )
}
