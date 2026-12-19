import type { Person, SeedData, WorkingHours } from './types.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const seoulOffice: WorkingHours = {
  timeZone: 'Asia/Seoul',
  days: [1, 2, 3, 4, 5],
  start: '09:00',
  end: '18:00',
};

// Fictional people. Numbers are from the 555-01xx range reserved for fiction.
const people: Person[] = [
  ['u_alex', 'Alex Park', 'Sales', '1001', '0101'],
  ['u_kim', 'Kim Minji', 'Support', '1002', '0102'],
  ['u_lee', 'Lee Junho', 'Support', '1003', '0103'],
  ['u_choi', 'Choi Yuna', 'Engineering', '1004', '0104'],
  ['u_jung', 'Jung Haneul', 'Engineering', '1005', '0105'],
  ['u_sara', 'Sara Novak', 'Product', '1006', '0106'],
  ['u_omar', 'Omar Haddad', 'Finance', '1007', '0107'],
  ['u_yoon', 'Yoon Seojin', 'People', '1008', '0108'],
  ['u_diego', 'Diego Ramos', 'Sales', '1009', '0109'],
  ['u_han', 'Han Jiwoo', 'IT', '1010', '0110'],
].map(([id, name, team, extension, line]) => ({
  id: id!,
  name: name!,
  team: team!,
  extension: extension!,
  email: `${name!.toLowerCase().replace(' ', '.')}@example.com`,
  mobile: `+1 202-555-${line!}`,
  workingHours: seoulOffice,
}));

/** Builds fresh data relative to `now`, so do-not-disturb windows are always in the future. */
export function createSeedData(now: Date): SeedData {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  // The first full hour at least 30 minutes away: at 14:10 this is 15:00.
  const dndUntil = new Date(Math.ceil((now.getTime() + HOUR / 2) / HOUR) * HOUR);

  return {
    people,
    presence: {
      u_kim: { status: 'do_not_disturb', until: dndUntil },
      u_lee: { status: 'in_a_call' },
      u_jung: { status: 'busy' },
      u_omar: { status: 'do_not_disturb' },
    },
    threads: [
      {
        id: 't_headsets',
        title: 'Headset rollout',
        memberIds: ['u_alex', 'u_kim', 'u_han'],
        messages: [
          {
            from: 'u_han',
            text: 'The 40 new headsets arrived this morning.',
            sentAt: ago(5 * HOUR),
          },
          {
            from: 'u_kim',
            text: 'Support needs 12. Can we have them by Friday?',
            sentAt: ago(4 * HOUR),
          },
          {
            from: 'u_han',
            text: 'Yes. The courier is on 202-555-0177 or dispatch@courier.example.com if plans change.',
            sentAt: ago(3 * HOUR),
          },
          { from: 'u_alex', text: 'Sales can wait until next week.', sentAt: ago(2 * HOUR) },
        ],
      },
      {
        id: 't_alex_diego',
        title: 'Alex Park, Diego Ramos',
        memberIds: ['u_alex', 'u_diego'],
        messages: [
          {
            from: 'u_diego',
            text: 'Can you take the 16:00 client demo?',
            sentAt: ago(90 * MINUTE),
          },
          { from: 'u_alex', text: 'Sure, send me the notes.', sentAt: ago(80 * MINUTE) },
        ],
      },
      {
        id: 't_payroll',
        title: 'Payroll review',
        memberIds: ['u_omar', 'u_yoon'],
        messages: [
          { from: 'u_omar', text: 'The December payroll draft is ready.', sentAt: ago(6 * HOUR) },
          { from: 'u_yoon', text: 'I will check it today.', sentAt: ago(5 * HOUR) },
        ],
      },
    ],
    calls: [
      ['u_alex', '+12025550142', 26 * HOUR, 312, 'completed'],
      ['u_diego', 'u_alex', 22 * HOUR, 95, 'completed'],
      ['u_choi', 'u_jung', 5 * HOUR, 640, 'completed'],
      ['u_alex', 'u_lee', 3 * HOUR, 0, 'missed'],
      ['+12025550165', 'u_alex', 2 * HOUR, 188, 'completed'],
    ].map(([from, to, age, durationSeconds, status], index) => ({
      id: `call_${index + 1}`,
      from: from as string,
      to: to as string,
      startedAt: ago(age as number),
      durationSeconds: durationSeconds as number,
      status: status as 'completed' | 'missed',
    })),
  };
}
