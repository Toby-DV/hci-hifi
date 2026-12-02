import { momentById, moments } from './moments.js'

// Everything the app draws over the camera/video. Used full size on the
// display and scaled down as the live preview on the console.
// `onClear` is called when the Clear button in the top right is pressed.
// `onSave(momentId, kind)` saves the open why/more card to the recap.
// `onToggleCamera` is called when the camera on/off pill is pressed.
export default function Overlay({ state, onClear, onSave, onToggleCamera }) {
  if (!state) return null
  const moment = momentById(state.momentId)
  const { stage, position } = state
  const saved = state.saved ?? []
  const cameraOff = Boolean(state.cameraOff)
  const isSaved = moment && saved.some((c) => c.momentId === moment.id && c.kind === stage)

  return (
    <div className="overlay">
      <div className="status-bar">
        <button
          type="button"
          className={`pill cam-btn ${cameraOff ? 'off' : ''}`}
          aria-pressed={!cameraOff}
          aria-label={cameraOff ? 'Camera off. Turn camera on' : 'Camera on. Turn camera off'}
          onClick={(e) => {
            e.stopPropagation() // on the console preview, don't also move the label
            onToggleCamera?.()
          }}
        >
          <span className="rec-dot" />
          <span className="rec-text">{cameraOff ? 'Camera off' : 'Camera on'}</span>
          <span className="rec-sep" />
          <span className="cam-action">{cameraOff ? 'Turn on' : 'Turn off'}</span>
        </button>
        <span className="status-right">
          {moment && (stage === 'glance' || stage === 'heads-up') && (
            <span className="pill hint">Say “why?”</span>
          )}
          {onClear && stage !== 'idle' && (
            <button
              className="pill clear-btn"
              onClick={(e) => {
                e.stopPropagation() // on the console preview, don't also move the label
                onClear()
              }}
            >
              Clear
            </button>
          )}
        </span>
      </div>

      {moment && stage === 'glance' && (
        <Label position={position} title={moment.label} sub={moment.sub} />
      )}

      {moment && stage === 'heads-up' && (
        // A soft one-off ripple in the middle of the screen to flag that a new
        // kind of card has arrived. Keyed so it replays for each heads-up.
        <div key={`ripple-${moment.id}`} className="heads-up-ripple" aria-hidden="true" />
      )}

      {moment && stage === 'heads-up' && (
        <Label position={position} title={moment.headsUp} sub="Heads-up" variant="heads-up" />
      )}

      {moment && (stage === 'why' || stage === 'more') && (
        <>
          <Label position={position} title={moment.label} variant="small" />
          <div className="card">
            <div className="card-heard">Heard: “{stage === 'why' ? 'why?' : 'more'}”</div>
            <p>{stage === 'why' ? moment.why : moment.more}</p>
            <div className="card-footer">
              {stage === 'why' ? <div className="card-hint">Say “more” or carry on cooking</div> : <span />}
              {onSave && (
                <button
                  className={`card-save ${isSaved ? 'saved' : ''}`}
                  disabled={isSaved}
                  onClick={(e) => {
                    e.stopPropagation() // on the console preview, don't also move the label
                    onSave(moment.id, stage)
                  }}
                >
                  {isSaved ? 'Saved ✓' : 'Save for later'}
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {stage === 'recap' && (
        // stopPropagation: on the console preview, scrolling/clicking here shouldn't move the label
        <div className="recap" onClick={(e) => e.stopPropagation()}>
          <h2>What happened in your pan</h2>
          {state.seen.length === 0 && <p>Nothing yet.</p>}
          <ol>
            {state.seen.map((id) => {
              const m = momentById(id)
              return (
                <li key={id}>
                  <strong>{m.label}</strong>
                  <span>{m.why}</span>
                </li>
              )
            })}
          </ol>
          <div className="recap-count">
            Seen {state.seen.length} of {moments.length}
          </div>
          {saved.length > 0 && (
            <section className="recap-saved">
              <h2>Saved for later</h2>
              <ul>
                {saved.map(({ momentId, kind }) => {
                  const m = momentById(momentId)
                  return (
                    <li key={`${momentId}-${kind}`}>
                      <strong>{m.label}</strong>
                      <span>{kind === 'why' ? m.why : m.more}</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function Label({ position, title, sub, variant = '' }) {
  return (
    <div className={`label ${variant}`} style={{ left: `${position.x}%`, top: `${position.y}%` }}>
      <div className="label-box">
        <div className="label-title">{title}</div>
        {sub && <div className="label-sub">{sub}</div>}
      </div>
      <div className="label-stem" />
      <div className="label-pin" />
    </div>
  )
}
