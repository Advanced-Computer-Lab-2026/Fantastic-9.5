import { useState } from 'react';
import { MailboxInbox } from '../components/MailboxInbox.jsx';
import { MailboxLoginPage } from './MailboxLoginPage.jsx';

// Public dev mailbox (no app login). Shows the security-question sign-in until an
// address is unlocked, then its inbox.
export function MailboxPage({ initialEmail = '' }) {
  const [unlockedEmail, setUnlockedEmail] = useState('');
  const [signedOutEmail, setSignedOutEmail] = useState(initialEmail);

  if (!unlockedEmail) {
    return <MailboxLoginPage key={signedOutEmail} initialEmail={signedOutEmail} onUnlocked={setUnlockedEmail} />;
  }
  return <MailboxInbox email={unlockedEmail}
    onLocked={() => { setSignedOutEmail(unlockedEmail); setUnlockedEmail(''); }} />;
}
