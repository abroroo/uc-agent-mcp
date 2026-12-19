import { describe, expect, it } from 'vitest';
import { maskDeep, maskText } from '../src/policy/mask.js';

describe('maskText', () => {
  it.each([
    ['+1 202-555-0142', '***-0142'],
    ['Call (202) 555-0142 now', 'Call ***-0142 now'],
    ['+12025550142', '***-0142'],
    ['555.0142', '***-0142'],
    ['kim.minji@example.com', 'k***@example.com'],
    ['Mail a@b.example.com or call 202 555 0142.', 'Mail a***@b.example.com or call ***-0142.'],
    ['2025550142@example.com', '2***@example.com'],
    ['2026-12-16 202-555-0142', '2026-12-16 ***-0142'],
  ])('masks %s', (input, expected) => {
    expect(maskText(input)).toBe(expected);
  });

  it.each([
    '1002',
    '2026-12-16T05:10:00.047Z',
    'Meet at 15:00 on 2026-12-16',
    'call_1234',
    '40 units',
  ])('leaves %s alone', (input) => {
    expect(maskText(input)).toBe(input);
  });
});

it('maskDeep masks nested strings, formats dates and keeps other values', () => {
  const at = new Date('2026-12-16T05:10:00Z');
  expect(maskDeep({ list: [{ to: '+12025550142' }], at, n: 12025550142, none: null })).toEqual({
    list: [{ to: '***-0142' }],
    at: '2026-12-16T05:10:00.000Z',
    n: 12025550142,
    none: null,
  });
});
