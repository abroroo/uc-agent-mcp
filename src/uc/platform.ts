import type { Clock } from '../clock.js';
import type {
  CallRecord,
  CallTarget,
  ChatMessage,
  ChatThread,
  Person,
  Presence,
  SeedData,
} from './types.js';

/** In-memory stand-in for a unified communications API. It does what it is told; rules live in `policy/`. */
export class UcPlatform {
  private readonly people: Map<string, Person>;
  private readonly threads: Map<string, ChatThread>;
  private readonly presence: Record<string, Presence>;
  private readonly calls: CallRecord[];

  constructor(
    seed: SeedData,
    private readonly clock: Clock,
  ) {
    this.people = new Map(seed.people.map((person) => [person.id, person]));
    this.threads = new Map(seed.threads.map((thread) => [thread.id, thread]));
    this.presence = seed.presence;
    this.calls = [...seed.calls];
  }

  findPerson(id: string): Person | undefined {
    return this.people.get(id);
  }

  findThread(id: string): ChatThread | undefined {
    return this.threads.get(id);
  }

  /** Every word of the query must appear in the person's name, team or extension. */
  searchContacts(query: string): Person[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.people.values()].filter((person) => {
      const haystack = `${person.name} ${person.team} ${person.extension}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }

  getPresence(userId: string): Presence {
    const presence = this.presence[userId];
    if (!presence || (presence.until && presence.until <= this.clock())) {
      return { status: 'available' };
    }
    return presence;
  }

  /**
   * Accepts a user id, an extension or a phone number. A colleague's own number resolves to the
   * colleague, so dialling it directly does not sidestep their do-not-disturb.
   */
  resolveCallTarget(to: string): CallTarget | undefined {
    const input = to.trim();
    const people = [...this.people.values()];
    const digits = parsePhoneNumber(input);
    const person =
      people.find(({ id, extension }) => id === input || extension === input) ??
      (digits ? people.find(({ mobile }) => isSameNumber(mobile, digits)) : undefined);

    if (person) return { kind: 'internal', person, presence: this.getPresence(person.id) };
    if (digits) return { kind: 'external', number: input.startsWith('+') ? `+${digits}` : digits };
    return undefined;
  }

  startCall(from: string, target: CallTarget): CallRecord {
    const call: CallRecord = {
      id: `call_${this.calls.length + 1}`,
      from,
      to: target.kind === 'internal' ? target.person.id : target.number,
      startedAt: this.clock(),
      durationSeconds: 0,
      status: 'ringing',
    };
    this.calls.push(call);
    return call;
  }

  getCallHistory(userId: string, limit: number): CallRecord[] {
    return this.calls
      .filter((call) => call.from === userId || call.to === userId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .slice(0, limit);
  }

  findDirectThread(a: string, b: string): ChatThread | undefined {
    return [...this.threads.values()].find(
      ({ memberIds }) => memberIds.length === 2 && memberIds.includes(a) && memberIds.includes(b),
    );
  }

  createDirectThread(a: Person, b: Person): ChatThread {
    const thread: ChatThread = {
      id: `t_${this.threads.size + 1}`,
      title: `${a.name}, ${b.name}`,
      memberIds: [a.id, b.id],
      messages: [],
    };
    this.threads.set(thread.id, thread);
    return thread;
  }

  postMessage(thread: ChatThread, from: string, text: string): ChatMessage {
    const message: ChatMessage = { from, text, sentAt: this.clock() };
    thread.messages.push(message);
    return message;
  }

  /** Send times of a user's messages after `since`, oldest first. */
  messageTimesSince(userId: string, since: Date): Date[] {
    return [...this.threads.values()]
      .flatMap((thread) => thread.messages)
      .filter((message) => message.from === userId && message.sentAt > since)
      .map((message) => message.sentAt)
      .sort((a, b) => a.getTime() - b.getTime());
  }
}

function parsePhoneNumber(input: string): string | undefined {
  if (!/^\+?[\d\s().-]+$/.test(input)) return undefined;
  const digits = input.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : undefined;
}

/** Compares numbers written with or without a country code or trunk prefix. */
function isSameNumber(a: string, b: string): boolean {
  const left = a.replace(/\D/g, '').replace(/^0+/, '');
  const right = b.replace(/\D/g, '').replace(/^0+/, '');
  if (Math.min(left.length, right.length) < 7) return false;
  return left.endsWith(right) || right.endsWith(left);
}
