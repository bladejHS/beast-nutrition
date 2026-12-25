import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanRosterAnswer, guessMonth, kindOf, rosterDays, splitCodes } from './roster.ts';

// the user's December 2026 roster, the row of BETERINGHE ANDREI as read from the photo
const ROW = 'CM CM CM CM CM CM CM CM 1 8 1 2 L 8 1 2 3 3 L L 2 L 2 3 3 3 L L 3 3 L';

test('the codes become the app shifts', () => {
  assert.equal(kindOf('1'), 'morning'); assert.equal(kindOf('2'), 'afternoon'); assert.equal(kindOf('3'), 'night');
  assert.equal(kindOf('Z'), 'morning'); assert.equal(kindOf('n'), 'night'); assert.equal(kindOf('8'), 'day');
  for (const c of ['L', 'CO', 'COS', 'CM']) assert.equal(kindOf(c), 'off', c);
  assert.equal(kindOf('X'), null);
});

test('a month of codes lands on its dates, with the next month after it', () => {
  const days = rosterDays('2026-12', splitCodes(ROW), splitCodes('L L 2'));
  assert.equal(days.length, 34);
  assert.deepEqual(days[0], { date: '2026-12-01', code: 'CM', kind: 'off' });
  assert.deepEqual(days[9], { date: '2026-12-10', code: '8', kind: 'day' });
  assert.deepEqual(days[16], { date: '2026-12-17', code: '3', kind: 'night' });
  assert.deepEqual(days.at(-1), { date: '2027-01-03', code: '2', kind: 'afternoon' });
});

test('the month comes from the weekday initials', () => {
  // the photo: 1 M, 2 M, 3 J, 4 V, 5 S, 6 D, 7 L, which is December 2026 seen from 28 November
  assert.equal(guessMonth('2026-11-28', ['M', 'M', 'J', 'V', 'S', 'D', 'L']), '2026-12');
  assert.equal(guessMonth('2026-12-15', ['M', 'M', 'J']), '2026-12');
  assert.equal(guessMonth('2026-11-28', ['D', 'D', 'D']), null);
  // nothing read is not a match, and of two months that start alike the chosen one wins
  assert.equal(guessMonth('2026-11-28', ['', '', '']), null);
  assert.equal(guessMonth('2027-02-25', ['L', 'M', 'M', 'J'], '2027-03'), '2027-03');
});

test("Claude's answer is cleaned and a short row refused", () => {
  const ok = cleanRosterAnswer({ found: true, name: 'AG BETERINGHE ANDREI', codes: splitCodes(ROW), after: ['L', 'l', '2'], initials: ['M', 'M', 'J'] })!;
  assert.equal(ok.codes.length, 31); assert.deepEqual(ok.after, ['L', 'L', '2']);
  assert.equal(cleanRosterAnswer({ found: true, codes: ['1', '2'] }), null);
  assert.equal(cleanRosterAnswer({ found: false }), null);
});

test('what the phone reader returns becomes a roster code', async () => {
  const { codeOf } = await import('../screens/rosterocr.ts');
  assert.equal(codeOf('C0'), 'CO'); assert.equal(codeOf('C0S'), 'COS'); assert.equal(codeOf('cm\n'), 'CM');
  assert.equal(codeOf('11'), '1'); assert.equal(codeOf('8'), '8'); assert.equal(codeOf('|L|'), 'L');
  assert.equal(codeOf('XQ'), ''); assert.equal(codeOf(''), '');
});

test('a meal inside the shift is a meal at work (portable meals)', async () => {
  const { atWork } = await import('./shift.ts');
  assert.equal(atWork('09:05', 'morning'), true); assert.equal(atWork('05:30', 'morning'), false); assert.equal(atWork('16:15', 'morning'), false);
  assert.equal(atWork('12:00', 'day'), true); assert.equal(atWork('07:00', 'day'), false);
  assert.equal(atWork('01:30', 'night'), true); assert.equal(atWork('20:00', 'night'), false);
  assert.equal(atWork('12:00', 'off'), false);
});
