// When the practice itself is open. Days that are missing are closed all day.
export const week = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Hours = Partial<Record<(typeof week)[number], readonly [open: string, close: string] | null>>;

const nine: readonly [string, string] = ['08:00', '17:00'];
export const officeHours: Hours = { mon: nine, tue: nine, wed: nine, thu: nine, fri: nine };

const minutes = (time: string) => {
  const match = /^([01]?\d|2[0-4]):([0-5]\d)$/.exec(time);
  if (!match) throw RangeError('Use 24-hour HH:MM for office hours, not ' + time);
  return Number(match[1]) * 60 + Number(match[2]);
};

// `date` is the local calendar day as YYYY-MM-DD. A closing time earlier than
// the opening time runs past midnight into the next day.
export function isOpen(hours: Hours, date: string, now: number) {
  const day = new Date(date + 'T12:00:00Z').getUTCDay();
  const today = hours[week[day]],
    yesterday = hours[week[(day + 6) % 7]];
  if (today) {
    const [open, close] = today.map(minutes);
    if (now >= open && (now < close || close <= open)) return true;
  }
  if (yesterday) {
    const [open, close] = yesterday.map(minutes);
    if (close <= open && now < close) return true;
  }
  return false;
}
