import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useOwnMailbox } from '../hooks/useOwnMailbox.js';
import { MailboxInbox } from '../components/MailboxInbox.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { MailboxLoginPage } from './MailboxLoginPage.jsx';

// Dev mailbox. A signed-in user opening their own address goes straight to the inbox;
// everyone else (e.g. from the reset-password section) answers the security question.
export function MailboxPage({ initialEmail = '' }) {
  const { user } = useAuth();
  const [unlockedEmail, setUnlockedEmail] = useState('');
  const [signedOutEmail, setSignedOutEmail] = useState(initialEmail);
  const backLabel = user ? 'dashboard' : 'sign in';
  const own = Boolean(user) && (!initialEmail || initialEmail === user.email.toLowerCase());
  const ownMailbox = useOwnMailbox(own && !unlockedEmail);

  if (ownMailbox.loading) {
    return (
      <div className="mailbox-login-page"><main className="mailbox-login-main">
        <BackLink label={backLabel} href="#home" />
        <p className="mail-placeholder" role="status">Opening your mailbox…</p>
      </main></div>
    );
  }

  if (ownMailbox.email) {
    return <MailboxInbox key={ownMailbox.version} email={ownMailbox.email} backLabel={backLabel}
      showSignOut={false} onLocked={ownMailbox.retry} />;
  }

  if (!unlockedEmail) {
    return <MailboxLoginPage key={signedOutEmail} initialEmail={signedOutEmail || (user?.email ?? '')}
      notice={ownMailbox.error} backLabel={backLabel} onUnlocked={setUnlockedEmail} />;
  }
  return <MailboxInbox email={unlockedEmail} backLabel={backLabel}
    onLocked={() => { setSignedOutEmail(unlockedEmail); setUnlockedEmail(''); }} />;
}
