import test from 'node:test';
import assert from 'node:assert/strict';
import { editCheckIn, applyDayStatus, normalizeChain, getStreak } from '../domain/chains.ts';
import { buildChainRhythm } from '../domain/rhythm.ts';

const today = '2026-09-06', yesterday = '2026-09-05';
const now = new Date(today + 'T19:00:00');
const base = normalizeChain({ id:'1', name:'Read', color:'#996611', createdAt:'2026-08-01',
  completedDates:['2026-09-04'], minimumDates:[], frozenDates:[], restDays:[], cadence:'daily', freezeCredits:2 });
const times = chain => buildChainRhythm(chain, { periodDays:7, referenceDate:today }).checkIns;

test('editing a tick changes Rhythm without changing the saved instant or credit progress', () => {
  const logged = applyDayStatus(base, today, 'done', now.toISOString()).chain;
  const edited = normalizeChain(JSON.parse(JSON.stringify(editCheckIn(logged,today,'done','09:30',now).chain)));
  assert.equal(edited.checkIns[today].recordedAt, now.toISOString());
  assert.equal(edited.freezeRecoveryProgress,logged.freezeRecoveryProgress);
  assert.equal(times(edited).buckets.find(b=>b.key==='morning').count,1);
  assert.equal(times(editCheckIn(edited,today,'done','',now).chain).buckets.find(b=>b.key==='evening').count,1);
});
test('yesterday restores the streak without inventing a time', () => {
  assert.equal(getStreak(base,today),0);
  const c = editCheckIn(base,yesterday,'done','',now).chain;
  assert.equal(getStreak(c,today),2);
  assert.equal(times(c).sampleCount,0);
  assert.equal(times(c).retrospectiveCount,1);
});
test('a timed minimum replaces a freeze and refunds once', () => {
  const frozen = applyDayStatus(base,yesterday,'frozen').chain;
  assert.equal(frozen.freezeCredits,1);
  const c = normalizeChain(editCheckIn(frozen,yesterday,'minimum','11:30',now).chain);
  assert.equal(c.freezeCredits,2);
  assert.equal(times(c).sampleCount,1);
  const updated = editCheckIn(c,yesterday,'minimum','12:00',now).chain;
  assert.equal(times(updated).buckets.find(b=>b.key==='afternoon').count,1);
  assert.equal(updated.freezeCredits,2);
  assert.equal(times(editCheckIn(updated,yesterday,'missed','',now).chain).sampleCount,0);
});
test('reject invalid times, future days and edits outside the calendar window', () => {
  for (const [date,time] of [[today,'19:01'],[today,'25:00'],[today,'12:60'],['2026-09-07',''],['2026-09-02','']])
    assert.equal(editCheckIn(base,date,'done',time,now).accepted,false);
  assert.equal(editCheckIn(base,'2026-09-03','done','00:00',now).accepted,true);
  assert.equal(editCheckIn({...base,createdAt:today},yesterday,'done','',now).accepted,false);
});
