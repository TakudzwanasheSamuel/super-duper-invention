import { DownloadCard } from '@/components/DownloadCard';
import { fetchReleases, latestWithApk } from '@/lib/github';
import { SITE } from '@/lib/site';

export const revalidate = 300;

const FEATURES = [
  { icon: '⚡', title: 'Quick add', text: 'Log a spend in two taps. Type "kombi" and it files itself under Transport.' },
  { icon: '💱', title: 'USD and ZiG', text: 'Both currencies side by side, with today’s rate and live conversion.' },
  { icon: '👛', title: 'Real wallets', text: 'Cash, EcoCash, InnBucks, O’mari and bank, with transfers, fees and IMTT worked out.' },
  { icon: '🤝', title: 'Mukando & IOUs', text: 'Track your rounds and payout day, who owes who, and split a bill with friends.' },
  { icon: '📊', title: 'Insights & Wrapped', text: 'See where the money went, your weekly rhythm, and a monthly story to share.' },
  { icon: '🔒', title: 'Private by design', text: 'Everything lives on your phone. Cloud backup is encrypted with your own passphrase.' },
];

export default async function Home() {
  const latest = latestWithApk(await fetchReleases(SITE.releasesRepo));
  return (
    <>
      <section className="hero">
        <div>
          <span className="pill">For friends & family · Android</span>
          <h1 style={{ marginTop: 18 }}>
            Your money, <span className="grad-text">in USD and ZiG.</span>
          </h1>
          <p className="hero-lead">
            myBudget is a calm, offline-first budget app made for how money moves in Zimbabwe: kombi fares, EcoCash,
            mukando and all.
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#download">
              Get the app
            </a>
            <a className="btn btn-secondary" href="/privacy">
              How your data is handled
            </a>
          </div>
          {latest ? <p className="small faint">Latest: version {latest.version}</p> : null}
        </div>
        <div className="phone" aria-hidden>
          <div className="screen">
            <div className="balance">
              <div className="small muted">Balance</div>
              <div className="big">$412.50</div>
              <div className="small" style={{ color: 'var(--zig)' }}>
                + ZiG 1,340.00
              </div>
            </div>
            <div className="tx">
              <span className="dot" style={{ background: 'rgba(255,107,74,.15)' }}>🚌</span>
              <span style={{ flex: 1 }}>Kombi to town</span>
              <b>$1.50</b>
            </div>
            <div className="tx">
              <span className="dot" style={{ background: 'rgba(91,227,166,.15)' }}>🛒</span>
              <span style={{ flex: 1 }}>OK Mart</span>
              <b>$34.20</b>
            </div>
            <div className="tx">
              <span className="dot" style={{ background: 'rgba(167,139,250,.15)' }}>🤝</span>
              <span style={{ flex: 1 }}>Mukando · round 3</span>
              <b>$50.00</b>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="features">
        <h2 id="features">Everything you need, nothing you don&apos;t</h2>
        <div className="grid" style={{ marginTop: 24 }}>
          {FEATURES.map(f => (
            <div key={f.title} className="card feature">
              <div className="icon" aria-hidden>
                {f.icon}
              </div>
              <h3>{f.title}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {f.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="download" aria-labelledby="download-title">
        <h2 id="download-title">Download</h2>
        <div className="download" style={{ marginTop: 24 }}>
          <DownloadCard release={latest} repo={SITE.releasesRepo} />
          <div className="card">
            <h3>Installing on Android</h3>
            <ol className="steps">
              <li>
                <span>Tap <b>Download APK</b> on your phone.</span>
              </li>
              <li>
                <span>
                  Open the file. If Android asks, allow your browser to <b>install unknown apps</b> (Settings → Apps →
                  your browser).
                </span>
              </li>
              <li>
                <span>Tap <b>Install</b>, then open myBudget and set your PIN.</span>
              </li>
              <li>
                <span>
                  New versions: the app tells you, and you install the new APK over the old one. Your data stays.
                </span>
              </li>
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}
