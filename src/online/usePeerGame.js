import { useCallback, useEffect, useRef, useState } from 'react'
import Peer from 'peerjs'

// Browser-to-browser connection for online play, through PeerJS's free
// public broker (it only introduces the two browsers; game data then goes
// directly between them). The host takes a short room code as its peer id;
// the guest connects to it. One guest per room.

const ID_PREFIX = 'mahichess-room-'
// A connection that has sent nothing for this long counts as gone when
// someone new knocks (e.g. the friend refreshed and the old link hasn't
// reported closing yet). Positions normally arrive 10 times a second.
const STALE_MS = 5000
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

function makeRoomCode() {
  let code = ''
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  return code
}

// Built from the address the site is actually served at (the Render URL
// when deployed), so a link never points at localhost unless you're
// running it locally.
export function joinLinkFor(code) {
  return `${window.location.origin}/?join=${code}`
}

// status: 'idle' | 'starting' | 'waiting' (host, no guest yet) | 'connecting'
//       | 'connected' | 'disconnected' (guest lost the host) | 'error'
export function usePeerGame({ onMessage, onConnected }) {
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [roomCode, setRoomCode] = useState(null)
  const [isHost, setIsHost] = useState(false)
  const peerRef = useRef(null)
  const retryHostRef = useRef(null)
  const connRef = useRef(null)
  const lastSeenRef = useRef(0)
  const handlersRef = useRef({ onMessage, onConnected })
  handlersRef.current = { onMessage, onConnected }

  const teardown = useCallback(() => {
    connRef.current = null
    if (peerRef.current) {
      peerRef.current.destroy()
      peerRef.current = null
    }
  }, [])

  useEffect(() => teardown, [teardown])

  const attach = useCallback((conn, hosting) => {
    connRef.current = conn
    conn.on('open', () => {
      lastSeenRef.current = Date.now()
      setStatus('connected')
      setError(null)
      handlersRef.current.onConnected?.()
    })
    conn.on('data', (data) => {
      if (connRef.current !== conn) return
      lastSeenRef.current = Date.now()
      handlersRef.current.onMessage?.(data)
    })
    const lost = () => {
      if (connRef.current !== conn) return
      connRef.current = null
      // A host keeps the room open for the friend to come back
      setStatus(hosting ? 'waiting' : 'disconnected')
    }
    conn.on('close', lost)
    conn.on('error', lost)
  }, [])

  const host = useCallback(
    (attempt = 0) => {
      teardown()
      setIsHost(true)
      setStatus('starting')
      setError(null)
      const code = makeRoomCode()
      const peer = new Peer(ID_PREFIX + code)
      peerRef.current = peer
      peer.on('open', () => {
        setRoomCode(code)
        setStatus('waiting')
      })
      peer.on('connection', (conn) => {
        const current = connRef.current
        if (current?.open && Date.now() - lastSeenRef.current > STALE_MS) {
          // The old link went quiet: drop it and let the newcomer in
          connRef.current = null
          current.close()
        } else if (current?.open) {
          // Room is full: tell the newcomer, then hang up
          conn.on('open', () => {
            conn.send({ type: 'full' })
            setTimeout(() => conn.close(), 300)
          })
          return
        }
        attach(conn, true)
      })
      peer.on('error', (err) => {
        if (err.type === 'unavailable-id' && attempt < 3) {
          retryHostRef.current?.(attempt + 1)
          return
        }
        setError(err.type === 'network' || err.type === 'server-error' ? 'Could not reach the connection server.' : err.message)
        setStatus('error')
      })
      peer.on('disconnected', () => {
        // Lost the broker only; the direct link to the guest keeps working.
        if (!peer.destroyed) peer.reconnect()
      })
    },
    [attach, teardown],
  )
  useEffect(() => {
    retryHostRef.current = host
  }, [host])

  const join = useCallback(
    (code) => {
      teardown()
      setIsHost(false)
      setRoomCode(code)
      setStatus('connecting')
      setError(null)
      const peer = new Peer()
      peerRef.current = peer
      peer.on('open', () => {
        attach(peer.connect(ID_PREFIX + code, { reliable: true }), false)
      })
      peer.on('error', (err) => {
        setError(err.type === 'peer-unavailable' ? 'Game not found. Ask your friend for a new link.' : err.message)
        setStatus('error')
      })
    },
    [attach, teardown],
  )

  const send = useCallback((msg) => {
    const conn = connRef.current
    if (conn?.open) conn.send(msg)
  }, [])

  const leave = useCallback(() => {
    teardown()
    setStatus('idle')
    setRoomCode(null)
    setError(null)
  }, [teardown])

  return { status, error, roomCode, isHost, host, join, send, leave }
}
