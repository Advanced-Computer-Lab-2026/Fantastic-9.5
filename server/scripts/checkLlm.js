// Checks every LLM provider configured in server/.env for Schedule Copilot and prints OK or the reason it failed.
//   cd server && npm run check:llm
// Run it before a demo: at least one provider must print OK. Prints no keys and no prompt text.
import 'dotenv/config';
import { completeJsonWith, configuredProviders } from '../src/services/llm.service.js';

const providers = configuredProviders();
if (!providers.length) {
  console.log('No LLM provider is configured. Add GROQ_API_KEY, GEMINI_API_KEY or OPENROUTER_API_KEY to server/.env.');
  process.exit(1);
}

let working = 0;
for (const provider of providers) {
  try {
    const result = await completeJsonWith(provider.name, {
      system: 'Reply with JSON only.',
      user: 'Return exactly {"ok":true}.',
    });
    const ok = result.data?.ok === true;
    if (ok) working += 1;
    console.log(`${provider.name}: ${ok ? 'OK' : 'UNEXPECTED REPLY'} (${result.model}, ${result.latencyMs} ms)`);
  } catch {
    console.log(`${provider.name}: FAILED (${provider.model}). Check the key and that this model still exists.`);
  }
}
process.exit(working ? 0 : 1);
