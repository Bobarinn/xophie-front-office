const two = (n: number) => String(n).padStart(2, '0');

// 19:42 → 7:42 PM
export function wallClock(minutes: number) {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440,
    h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${two(m % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}
// The same clock with seconds, for the call log.
export function logClock(minutes: number) {
  const s = Math.floor(minutes * 60 + 1e-6) % 86400,
    h = Math.floor(s / 3600);
  return `${((h + 11) % 12) + 1}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
export function duration(milliseconds: number) {
  const s = Math.max(0, Math.floor(milliseconds / 1000));
  return Math.floor(s / 60) + ':' + two(s % 60);
}

// A long answer keeps its last sentences on screen, so the words being spoken
// now are always the ones that show.
export function tail(text: string, limit = 170) {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= limit) return clean;
  // The dot in Dr. Okafor does not end a sentence.
  const sentences = clean.split(/(?<=[.?!])(?<!\b(?:Dr|Mrs?|Ms|St)\.) /);
  let kept = '';
  for (const sentence of sentences.reverse()) {
    if (kept && kept.length + 1 + sentence.length > limit) break;
    kept = kept ? sentence + ' ' + kept : sentence;
    if (kept.length > limit) break;
  }
  if (kept.length <= limit) return kept;
  const cut = kept.slice(-limit);
  return '… ' + cut.slice(cut.indexOf(' ') + 1);
}

// Live transcripts arrive as one utterance that keeps growing. It should be
// rewritten in place, where a new turn should replace the old one.
export function continues(before: string, next: string) {
  const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const a = plain(before),
    b = plain(next);
  return a.length > 0 && b.startsWith(a.slice(0, Math.max(4, Math.floor(a.length * 0.6))));
}
