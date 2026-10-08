// Intercepts only the provider URL; local API requests still use the real fetch.
export function emailFixture(t) {
  const previous = { RESEND_API_KEY: process.env.RESEND_API_KEY, EMAIL_FROM: process.env.EMAIL_FROM };
  process.env.RESEND_API_KEY = 'email-test-only-key';
  process.env.EMAIL_FROM = 'GUC Advising <advising@example.com>';
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const state = { emails: [], failure: null, status: 200, response: { id: 'test-message-id' }, invalidJson: false };
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url !== 'https://api.resend.com/emails') return originalFetch(url, options);
    state.emails.push({ url, ...options, body: JSON.parse(options.body) });
    if (state.failure) throw state.failure;
    return { ok: state.status >= 200 && state.status < 300, status: state.status,
      json: async () => {
        if (state.invalidJson) throw new Error('Invalid provider JSON');
        return state.response;
      } };
  });
  return state;
}
