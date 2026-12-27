import { localMinutes, parseTime, solarDay } from './sun.ts';

// One clock for the light, the clock on the page and the call log. It runs on
// the visitor's local time unless `time` in the parameters stops it.
export function watch(params: URLSearchParams, inReview: boolean) {
  const own = new URLSearchParams(params);
  if (!inReview) own.delete('review');
  const live = new URLSearchParams(own);
  live.delete('review');
  let args = own;
  let fixed = parseTime(own.get('time')) ?? (inReview ? 17 * 60 + 30 : null);
  let since = 0; // when the current call began, for a stopped clock
  return {
    get fixed() {
      return fixed;
    },
    get args() {
      return args;
    },
    review: own,
    // `null` lets the clock run. `today` also leaves the review date behind.
    set(minutes: number | null, today = false) {
      fixed = minutes;
      args = today ? live : own;
    },
    now() {
      const date = new Date();
      const minutes = fixed ?? localMinutes(date);
      return { date, minutes, day: solarDay(args, date, minutes) };
    },
    mark() {
      since = performance.now();
    },
    // Local time to the second, for the log. During a call it always runs.
    stamp() {
      return fixed === null ? localMinutes(new Date()) : fixed + (performance.now() - since) / 60000;
    },
  };
}
export type Watch = ReturnType<typeof watch>;
