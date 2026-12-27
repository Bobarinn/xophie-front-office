// The four states of a call. A visitor can start one, end it at any moment,
// and start again. Each call has its own signal, which is aborted when the call
// ends, so hanging up silences everything that had not happened yet.
export const phases = ['idle', 'ringing', 'live', 'ended'] as const;
export type Phase = (typeof phases)[number];
export type Change = { phase: Phase; before: Phase; byVisitor: boolean };

const active = (phase: Phase) => phase === 'ringing' || phase === 'live';

export function callFlow(changed: (change: Change) => void) {
  let phase: Phase = 'idle';
  let line = new AbortController();
  function turn(next: Phase, byVisitor: boolean) {
    if (!phases.includes(next)) throw RangeError('Unknown phase: ' + next);
    if (next === phase) return;
    const before = phase;
    phase = next;
    if (active(next) && !active(before)) line = new AbortController();
    if (!active(next)) line.abort();
    changed({ phase: next, before, byVisitor });
  }
  const flow = {
    get phase() {
      return phase;
    },
    get busy() {
      return active(phase);
    },
    get signal() {
      return line.signal;
    },
    setPhase: (next: Phase) => turn(next, false),
    // True when this activation began a call. Extra presses change nothing.
    ring() {
      if (flow.busy) return false;
      turn('ringing', true);
      return true;
    },
    hangUp() {
      if (flow.busy) turn('ended', true);
    },
  };
  return flow;
}
export type Call = ReturnType<typeof callFlow>;

// Run something later in a call, or never if the call ends first.
export function later(signal: AbortSignal, milliseconds: number, action: () => void) {
  if (signal.aborted) return;
  const forget = () => clearTimeout(id);
  const id = setTimeout(() => {
    signal.removeEventListener('abort', forget);
    action();
  }, milliseconds);
  signal.addEventListener('abort', forget, { once: true });
}
