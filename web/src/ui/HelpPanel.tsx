const CONTROLS = [
  ['Spin the ring', 'Drag empty space, or arrow keys', 'Pinch empty space and move'],
  ['Open a block', 'Double-click', 'Pinch it with both hands, pull apart'],
  ['Move a file', 'Drag it', 'Pinch it and move'],
  ['Zoom', 'Scroll', 'Pinch with both hands, spread or close'],
  ['Go back', 'Escape, or click empty space', 'Pull the open folder apart again'],
] as const

export function HelpPanel({ onClose }: { onClose: () => void }) {
  return (
    <section className="help-panel" id="scene-help" aria-label="Help">
      <div className="help-head">
        <h2>Controls</h2>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">To</th>
            <th scope="col">Mouse and keys</th>
            <th scope="col">Hands</th>
          </tr>
        </thead>
        <tbody>
          {CONTROLS.map(([action, mouse, hands]) => (
            <tr key={action}>
              <th scope="row">{action}</th>
              <td>{mouse}</td>
              <td>{hands}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Webcam frames stay in this browser.</p>

      <h2>Colours</h2>
      <ul className="legend">
        <li className="is-normal">Normal speed for that block</li>
        <li className="is-slow">Slower than its own recent speed</li>
        <li className="is-error">Much slower, or an error</li>
      </ul>
      <p>
        A moving dot is a real request. A function needs 20 samples before it gets a speed
        colour. Pick a block and everything that depends on it lights up, brightest first.
      </p>
      <p>
        The agent applies a fix only after you approve it, and only in a separate worktree.
      </p>
    </section>
  )
}
