import type { Metadata } from 'next';
import { SITE } from '@/lib/site';

export const metadata: Metadata = { title: 'Privacy policy' };

const UPDATED = '16 December 2026';

export default function Privacy() {
  return (
    <article className="doc">
      <h1>Privacy policy</h1>
      <p className="muted">Last updated {UPDATED}</p>

      <div className="card">
        <b>In short:</b> your budget lives on your phone. If you turn on cloud backup, your data is locked with a
        passphrase only you know before it leaves the phone, so nobody else can read it, including us. We don&apos;t sell
        or share your data, and there are no ads or trackers.
      </div>

      <h2>Who we are</h2>
      <p>
        myBudget is a personal project by Takudzwanashe Samuel Mahachi (Golden Finger Tech), Zimbabwe, shared with
        friends and family. Contact: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>

      <h2>What stays on your phone</h2>
      <p>
        Your transactions, wallets, budgets, goals, IOUs, mukando groups, grocery prices and settings are stored only in
        the app on your device. Your PIN is kept in the phone&apos;s secure storage and is never sent anywhere.
      </p>

      <h2>Cloud backup (optional)</h2>
      <ul>
        <li>
          If you choose cloud backup, you sign in with Google or with an email and password, through Google Firebase.
          Firebase stores your email address, sign-in method and sign-in times.
        </li>
        <li>
          Each backup is compressed and <b>encrypted on your phone</b> (XChaCha20-Poly1305, with a key made from your
          passphrase) before upload. We store the encrypted backup, its date, size and the number of transactions it
          holds. We cannot read its contents.
        </li>
        <li>Backups are stored in Google Cloud Firestore in Johannesburg, South Africa. The newest five are kept.</li>
        <li>If you forget your passphrase, nobody can recover your backups.</li>
      </ul>

      <h2>Notifications</h2>
      <p>
        Reminders (daily check-in, bills, IOUs, mukando) are scheduled on your phone. If you allow notifications, the app
        also registers a push token with Firebase Cloud Messaging so it can receive occasional messages, such as news of
        a new version. The token identifies the app install, not you.
      </p>

      <h2>Update checks</h2>
      <p>
        When it opens, the app asks this website for the latest version number. That request carries no personal data.
        Downloads are served from GitHub.
      </p>

      <h2>Your rights</h2>
      <p>
        Under Zimbabwe&apos;s Cyber and Data Protection Act you can ask what we hold about you, have it corrected or
        deleted, and object to its use. In the app, <b>Me → Cloud backup → Delete my cloud data</b> removes your backups
        and, if you choose, your account. You can also email us and we will act within 30 days.
      </p>

      <h2>Children</h2>
      <p>myBudget is not meant for children under 13, and we don&apos;t knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we&apos;ll update the date above and mention it in the app.</p>
    </article>
  );
}
