export interface WorkingHours {
  timeZone: string;
  /** Days worked, 0 = Sunday. */
  days: number[];
  /** "HH:MM", inclusive. Must be earlier than `end`; overnight shifts are not modelled. */
  start: string;
  /** "HH:MM", exclusive. */
  end: string;
}

export interface Person {
  id: string;
  name: string;
  team: string;
  extension: string;
  email: string;
  mobile: string;
  workingHours: WorkingHours;
}

export type PresenceStatus = 'available' | 'busy' | 'in_a_call' | 'do_not_disturb';

export interface Presence {
  status: PresenceStatus;
  until?: Date;
}

export interface ChatMessage {
  from: string;
  text: string;
  sentAt: Date;
}

export interface ChatThread {
  id: string;
  title: string;
  memberIds: string[];
  messages: ChatMessage[];
}

export interface CallRecord {
  id: string;
  from: string;
  /** A user id, or a phone number for external calls. */
  to: string;
  startedAt: Date;
  durationSeconds: number;
  status: 'ringing' | 'completed' | 'missed';
}

export type CallTarget =
  { kind: 'internal'; person: Person; presence: Presence } | { kind: 'external'; number: string };

export interface SeedData {
  people: Person[];
  presence: Record<string, Presence>;
  threads: ChatThread[];
  calls: CallRecord[];
}
