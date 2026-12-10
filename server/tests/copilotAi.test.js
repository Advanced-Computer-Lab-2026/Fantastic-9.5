// Schedule Copilot AI layer: provider fallback, JSON recovery, rate limits, validation of interpreted
// preferences and of option explanations. fetch is mocked; no network calls are made.
import test from 'node:test';
import assert from 'node:assert/strict';
import { completeJson, configuredProviders, parseJsonReply, rateLimit, resetRateLimits } from '../src/services/llm.service.js';
import {
  checkExplanation, clearInterpretCache, describeConstraint, interpretPreferenceText, mergeDaySplits, redactText,
} from '../src/services/copilotAi.service.js';

const KEYS = ['LLM_PROVIDER_ORDER', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_MODEL'];

function withEnv(t, values) {
  const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
  for (const key of KEYS) delete process.env[key];
  Object.assign(process.env, values);
  t.after(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
}

const reply = (content, status = 200) => ({
  ok: status < 400, status, json: async () => ({ choices: [{ message: { content } }] }),
});

function silenceWarnings(t) {
  t.mock.method(console, 'warn', () => {});
}

test('providers without a key are skipped and the order is respected', (t) => {
  withEnv(t, { LLM_PROVIDER_ORDER: 'openrouter,groq', GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o' });
  assert.deepEqual(configuredProviders().map((provider) => provider.name), ['openrouter', 'groq']);
});

test('a failing provider hands over to the next one', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'm' });
  silenceWarnings(t);
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url);
    return urls.length === 1 ? reply('', 500) : reply('{"ok":true}');
  });
  const result = await completeJson({ system: 's', user: 'u' });
  assert.equal(result.provider, 'gemini');
  assert.deepEqual(result.data, { ok: true });
  assert.match(urls[0], /groq/);
});

test('a timeout or network error also falls through to the next provider', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o' });
  silenceWarnings(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('slow'), { name: 'TimeoutError' });
    return reply('{"ok":true}');
  });
  assert.equal((await completeJson({ system: 's', user: 'u' })).provider, 'openrouter');
});

test('JSON wrapped in prose is recovered; unusable replies are rejected', () => {
  assert.deepEqual(parseJsonReply('Sure! {"a":1} Hope it helps.'), { a: 1 });
  assert.equal(parseJsonReply('no json here'), null);
  assert.equal(parseJsonReply('[1,2]'), null);
});

test('no configured provider gives a 503 the UI can show', async (t) => {
  withEnv(t, {});
  await assert.rejects(completeJson({ system: 's', user: 'u' }), (error) => error.statusCode === 503);
});

test('every provider failing gives a 503', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g' });
  silenceWarnings(t);
  t.mock.method(globalThis, 'fetch', async () => reply('not json'));
  await assert.rejects(completeJson({ system: 's', user: 'u' }), (error) => error.statusCode === 503);
});

test('the hourly rate limit blocks the call after the limit', () => {
  resetRateLimits();
  for (let index = 0; index < 3; index += 1) rateLimit('user-1', 'interpret', 3);
  assert.throws(() => rateLimit('user-1', 'interpret', 3), (error) => error.statusCode === 429);
  assert.doesNotThrow(() => rateLimit('user-2', 'interpret', 3));
  assert.doesNotThrow(() => rateLimit('user-1', 'interpret', 3, Date.now() + 61 * 60 * 1000));
  resetRateLimits();
});

test('personal details are removed before text is sent', () => {
  const text = redactText('Mail me at a.b@student.guc.edu.eg, ID 61-305, phone +20 100 123 4567. Tuesdays off');
  assert.doesNotMatch(text, /@|61-305|4567/);
  assert.match(text, /Tuesdays off/);
});

test('time ranges in a note are kept while student IDs are removed', () => {
  const text = redactText('No classes 3-5 on Sundays, lab 1-2 please, free 10-12 Mondays. ID 49-1234');
  assert.match(text, /3-5 on Sundays/);
  assert.match(text, /lab 1-2 please/);
  assert.match(text, /10-12 Mondays/);
  assert.doesNotMatch(text, /49-1234/);
});

test('interpreted preferences are validated and invalid ones reported', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g' });
  clearInterpretCache();
  const courses = [{ id: 'c1', code: 'CSEN 401', name: 'Lab', groups: [1, 2] }];
  const items = [
    { kind: 'dayOff', day: 'Thursday', quote: 'Thursdays off' },
    { kind: 'avoidedTimeRange', day: 'tuesday', start: '08:00', end: '12:00', quote: 'work on Tuesday mornings' },
    { kind: 'preferredGroup', courseCode: 'csen401', groupNumber: 2, quote: 'invented words' },
    { kind: 'preferredGroup', courseCode: 'MATH 999', groupNumber: 1 },
    { kind: 'dayOff', day: 'friday' },
    { kind: 'avoidedTimeRange', start: '18:00', end: '17:00' },
    { kind: 'dayOff', day: 'thursday' },
    { kind: 'teleport' },
  ];
  t.mock.method(globalThis, 'fetch', async () => reply(JSON.stringify({ items, unmatched: ['a quiet room'] })));
  const result = await interpretPreferenceText({ text: 'I work on Tuesday mornings and want Thursdays off.', courses });
  assert.deepEqual(result.items, [
    { kind: 'dayOff', day: 'thursday', quote: 'Thursdays off' },
    { kind: 'avoidedTimeRange', day: 'tuesday', startMinute: 480, endMinute: 720, quote: 'work on Tuesday mornings' },
    { kind: 'preferredGroup', course: 'c1', courseCode: 'CSEN 401', groupNumber: 2 },
  ]);
  assert.equal(result.unmatched[0], 'a quiet room');
  assert.equal(result.unmatched.length, 5);
  assert.equal(result.provider, 'groq');
});

test('a repeated request is answered from the cache', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g' });
  clearInterpretCache();
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => reply('{"items":[{"kind":"dayOff","day":"monday"}]}'));
  await interpretPreferenceText({ text: 'Mondays off please', courses: [] });
  await interpretPreferenceText({ text: 'Mondays off please', courses: [] });
  assert.equal(fetchMock.mock.callCount(), 1);
});

const options = [
  { optionId: 'A', courses: [{ code: 'CSEN 401' }, { code: 'MATH 401' }] },
  { optionId: 'B', courses: [{ code: 'CSEN 401' }] },
];

test('a valid explanation is cleaned and accepted', () => {
  const result = checkExplanation({
    overview: 'Both keep CSEN 401.',
    options: [
      { optionId: 'A', summary: 'Adds MATH 401.', tradeOffs: ['More hours', 'Longer days', 'Busy Sunday', 'extra'] },
      { optionId: 'B', summary: 'Lighter week.', tradeOffs: [] },
    ],
  }, options);
  assert.equal(result.perOption[0].tradeOffs.length, 3);
  assert.equal(result.overview, 'Both keep CSEN 401.');
});

test('an explanation naming a course outside the options is rejected', () => {
  assert.throws(() => checkExplanation({
    overview: 'Consider CSEN 999 instead.',
    options: [{ optionId: 'A', summary: 'x' }, { optionId: 'B', summary: 'y' }],
  }, options), (error) => error.statusCode === 503);
});

test('an explanation missing or repeating an option is rejected', () => {
  assert.throws(() => checkExplanation({ options: [{ optionId: 'A', summary: 'x' }] }, options));
  assert.throws(() => checkExplanation({
    options: [{ optionId: 'A', summary: 'x' }, { optionId: 'A', summary: 'y' }, { optionId: 'B', summary: 'z' }],
  }, options));
});

test('constraints are described with the same wording as the client', () => {
  assert.equal(describeConstraint({ kind: 'dayOff', day: 'thursday' }), 'Desired day off: Thursday');
  assert.equal(describeConstraint({ kind: 'avoidedTimeRange', startMinute: 960, endMinute: 1260 }), 'Avoided time: Every day 16:00 – 21:00');
  assert.equal(describeConstraint({ kind: 'preferredGroup', courseCode: 'CSEN 401', groupNumber: 2 }), 'Preferred group: CSEN 401, group 2');
});

test('a reply that fails the server checks hands over to the next provider', async (t) => {
  withEnv(t, { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'm' });
  silenceWarnings(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls += 1; return reply(calls === 1 ? '{"bad":true}' : '{"good":true}'); });
  const result = await completeJson({ system: 's', user: 'u', validate: (data) => { if (!data.good) throw new Error('no'); return data; } });
  assert.equal(result.provider, 'gemini');
  assert.equal(calls, 2);
});

test('an explanation that calls a busy day free is rejected', () => {
  const withDays = [{ optionId: 'A', courses: [], summary: { freeDays: ['tuesday'] } }];
  const explain = (summary) => checkExplanation({ overview: '', options: [{ optionId: 'A', summary, tradeOffs: [] }] }, withDays);
  assert.throws(() => explain('It keeps Wednesday as a free day.'));
  assert.throws(() => explain('You are free on Thursday.'));
  assert.equal(explain('Tuesday stays free, but it misses the desired day off on Wednesday.').perOption[0].tradeOffs.length, 0);
});

test('a time wish repeated for most days becomes one every-day item', () => {
  const quote = 'finish by 4pm on most days';
  const split = ['monday', 'sunday', 'saturday'].map((day) => ({ kind: 'avoidedTimeRange', day, startMinute: 960, endMinute: 1260, quote }));
  const tuesday = { kind: 'avoidedTimeRange', day: 'tuesday', startMinute: 480, endMinute: 720, quote: 'Tuesday mornings' };
  assert.deepEqual(mergeDaySplits([tuesday, ...split]), [tuesday, { kind: 'avoidedTimeRange', startMinute: 960, endMinute: 1260, quote }]);
  assert.deepEqual(mergeDaySplits(split.slice(0, 2)), split.slice(0, 2));
});

test('option differences name the groups only that option uses', async () => {
  const { differences } = await import('../src/services/copilotAi.service.js');
  const course = (code, tutorial) => ({ code, groups: [{ type: 'lecture', groupNumber: 1, sessions: [] },
    { type: 'tutorial', groupNumber: tutorial, sessions: [{ day: 'sunday', startMinute: 600 }] }] });
  const options = [
    { optionId: 'A', courses: [course('CSEN 301', 1), course('MATH 501', 1)] },
    { optionId: 'B', courses: [course('CSEN 301', 2)] },
  ];
  assert.deepEqual(differences(options[0], options), ['CSEN 301 tutorial group 1 (Sunday 10:00) instead of group 2', 'Only option with MATH 501']);
});
