import { useState } from 'react';
import { getMailboxAccessApi, unlockMailboxApi } from '../api/mailboxApi.js';

// Sign-in flow for the dev mailbox: email -> answer the random security question ->
// unlocked. `onUnlocked(email)` runs once the server sets the mailbox cookie.
export function useMailboxAccess(initialEmail, onUnlocked) {
  const [step, setStep] = useState('email'); // 'email' | 'answer'
  const [email, setEmail] = useState(initialEmail);
  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function run(action) {
    setLoading(true);
    setError('');
    try { await action(); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  const checkEmail = (value) => run(async () => {
    const normalized = value.trim().toLowerCase();
    const data = await getMailboxAccessApi(normalized);
    setEmail(normalized);
    setQuestion(data.question);
    setStep('answer');
  });

  const unlock = (answer) => run(async () => {
    const data = await unlockMailboxApi({ email, answer });
    onUnlocked(data.email);
  });

  function changeEmail() {
    setStep('email');
    setQuestion(null);
    setError('');
  }

  return { step, email, question, loading, error, checkEmail, unlock, changeEmail };
}
