// Relay between the wizard console and the participant display.
// The console sends commands, the server updates one shared state object and
// broadcasts it, so a display that reconnects always shows the right thing.
// Every command is also appended to logs/session-<time>.jsonl for analysis.

import { createServer } from 'node:http'
import { mkdirSync, appendFileSync } from 'node:fs'
import { Server } from 'socket.io'

const PORT = 3001

const initialState = () => ({
  intro: true, // instructions are covering the participant's screen
  stage: 'idle', // idle | glance | why | more | heads-up | recap
  momentId: null, // which moment the label/card is about
  position: { x: 20, y: 55 }, // label anchor, % of the display (starts off to the left)
  seen: [], // moment ids shown this session, for the recap
  saved: [], // cards the participant saved for later: { momentId, kind: 'why' | 'more' }
  cameraOff: false, // the participant turned the live camera off from the status bar
  video: { source: 'camera', clip: 'onions.mp4', playing: false, seekTo: null, nonce: 0 },
})

let state = initialState()

mkdirSync('logs', { recursive: true })
const logFile = `logs/session-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`
const log = (entry) =>
  appendFileSync(logFile, JSON.stringify({ t: new Date().toISOString(), ...entry }) + '\n')

function apply(cmd) {
  switch (cmd.type) {
    case 'stage': {
      const momentId = cmd.momentId ?? state.momentId
      const seen =
        momentId && cmd.stage === 'glance' && !state.seen.includes(momentId)
          ? [...state.seen, momentId]
          : state.seen
      return { ...state, stage: cmd.stage, momentId, seen }
    }
    case 'save': {
      const { momentId, kind } = cmd
      if (!momentId || !['why', 'more'].includes(kind)) return state
      // Saving also dismisses the card.
      const already = state.saved.some((c) => c.momentId === momentId && c.kind === kind)
      return { ...state, stage: 'idle', saved: already ? state.saved : [...state.saved, { momentId, kind }] }
    }
    case 'clear':
      return { ...state, stage: 'idle' }
    case 'camera':
      return { ...state, cameraOff: Boolean(cmd.off) }
    case 'intro':
      return { ...state, intro: Boolean(cmd.show) }
    case 'position':
      return { ...state, position: cmd.position }
    case 'video':
      return {
        ...state,
        video: {
          ...state.video,
          ...(cmd.source !== undefined && { source: cmd.source }), // 'clip' | 'camera'
          ...(cmd.clip !== undefined && { clip: cmd.clip }),
          ...(cmd.playing !== undefined && { playing: cmd.playing }),
          // nonce makes repeated seeks to the same time still register
          seekTo: cmd.seekTo ?? null,
          nonce: state.video.nonce + 1,
        },
      }
    case 'reset': {
      // Keep the camera/clip choice so a reset between participants doesn't change it.
      const fresh = initialState()
      return { ...fresh, video: { ...fresh.video, source: state.video.source } }
    }
    default:
      return state
  }
}

const http = createServer()
const io = new Server(http)

function broadcastClients() {
  const counts = { display: 0, console: 0, displays: [] }
  for (const s of io.sockets.sockets.values()) {
    counts[s.data.role] = (counts[s.data.role] ?? 0) + 1
    if (s.data.role === 'display') counts.displays.push(s.data.status ? { ...s.data.status, id: s.id } : null)
  }
  io.emit('clients', counts)
}

io.on('connection', (socket) => {
  socket.data.role = socket.handshake.query.role ?? 'unknown'
  log({ event: 'connect', role: socket.data.role })
  socket.emit('state', state)
  broadcastClients()

  socket.on('command', (cmd) => {
    state = apply(cmd)
    log({ event: 'command', ...cmd })
    io.emit('state', state)
  })

  // The display reports participant taps etc. here (e.g. "tapped start").
  socket.on('report', (entry) => log({ event: 'report', role: socket.data.role, ...entry }))

  // Display health (camera, screen shape) for the console. Not logged.
  socket.on('status', (status) => {
    socket.data.status = status
    broadcastClients()
  })

  // Set-up messages for the camera feed (src/cameraFeed.js), passed between one
  // console and one display. Not logged.
  socket.on('signal', ({ to, ...msg }) => {
    const target = io.sockets.sockets.get(to)
    if (!target || target.data.role === socket.data.role) return
    target.emit('signal', { ...msg, from: socket.id })
  })

  socket.on('disconnect', () => {
    log({ event: 'disconnect', role: socket.data.role })
    broadcastClients()
  })
})

http.listen(PORT, () => {
  console.log(`Wizard relay on :${PORT}, logging to ${logFile}`)
})
