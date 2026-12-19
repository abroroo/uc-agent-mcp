export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

/** A clock that starts at `start` and then ticks in real time, so demos behave the same at any hour. */
export function clockStartingAt(start: Date): Clock {
  const bootedAt = Date.now();
  return () => new Date(start.getTime() + (Date.now() - bootedAt));
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Weekday (0 = Sunday) and "HH:MM" wall-clock time of an instant in a time zone. */
export function wallClock(date: Date, timeZone: string): { weekday: number; time: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { weekday: WEEKDAYS.indexOf(get('weekday')), time: `${get('hour')}:${get('minute')}` };
}
