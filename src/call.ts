// The four states of a call. A visitor can start one, end it at any moment,
// and start again. Cues belong to the call that queued them, so hanging up
// silences everything that had not happened yet.
export const phases = ['idle', 'ringing', 'live', 'ended'] as const;
export type Phase = (typeof phases)[number];

export function callFlow(changed: (phase: Phase, before: Phase) => void) {
  let phase: Phase = 'idle';
  const cues = new Set<ReturnType<typeof setTimeout>>();
  const quiet = () => {
    for (const cue of cues) clearTimeout(cue);
    cues.clear();
  };
  const flow = {
    get phase() {
      return phase;
    },
    get busy() {
      return phase === 'ringing' || phase === 'live';
    },
    setPhase(next: Phase) {
      if (!phases.includes(next)) throw RangeError('Unknown phase: ' + next);
      if (next === phase) return;
      const before = phase;
      if (next !== 'live') quiet();
      phase = next;
      changed(next, before);
    },
    // True when this activation began a call. Extra presses change nothing.
    ring() {
      if (flow.busy) return false;
      flow.setPhase('ringing');
      return true;
    },
    hangUp() {
      if (flow.busy) flow.setPhase('ended');
    },
    // Run something later in this call, or never if the call ends first.
    cue(milliseconds: number, action: () => void) {
      if (!flow.busy) return;
      const id = setTimeout(() => {
        cues.delete(id);
        action();
      }, milliseconds);
      cues.add(id);
    },
  };
  return flow;
}
export type Call = ReturnType<typeof callFlow>;
