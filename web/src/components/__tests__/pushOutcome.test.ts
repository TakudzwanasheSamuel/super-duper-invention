import { pushOutcome } from '../admin/Panels';

const r = (o: object) => ({ id: 'x', sentAt: 1, devices: 2, delivered: 2, failed: 0, removed: 0, error: null, ...o });

it('reports a clean send', () => {
  expect(pushOutcome(r({}))).toEqual({ kind: 'ok', text: 'Sent to 2 phones.' });
});

it('flags no registered phones', () => {
  expect(pushOutcome(r({ devices: 0, delivered: 0 })).kind).toBe('error');
});

it('shows the reason when nothing arrived', () => {
  expect(pushOutcome(r({ delivered: 0, failed: 2, error: 'messaging/mismatched-credential: wrong project' }))).toEqual({
    kind: 'error',
    text: 'Not delivered to any of 2 phones. messaging/mismatched-credential: wrong project',
  });
});

it('mentions partial failures and removed phones', () => {
  expect(pushOutcome(r({ devices: 4, delivered: 2, failed: 2, removed: 1, error: 'messaging/internal-error: x' })).text).toBe(
    'Sent to 2 phones. 1 failed (messaging/internal-error: x); 1 phone no longer had the app and was removed.',
  );
});
