import { formatBytes, Release } from '@/lib/github';

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The latest APK, or a friendly note when nothing is published yet. */
export function DownloadCard({ release, repo }: { release: Release | null; repo: string }) {
  if (!release?.apk) {
    return (
      <div className="card" data-testid="no-release">
        <h3>Coming soon</h3>
        <p className="muted">The first version isn&apos;t published yet. Check back shortly.</p>
      </div>
    );
  }
  return (
    <div className="card" data-testid="release">
      <div className="row">
        <h3 style={{ margin: 0 }}>Version {release.version}</h3>
        <span className="pill">Android</span>
      </div>
      <p className="muted small" style={{ marginTop: 6 }}>
        Released {date(release.publishedAt)} · {formatBytes(release.apk.size)}
      </p>
      <a className="btn btn-primary" href={release.apk.url} style={{ width: '100%', margin: '6px 0 16px' }}>
        ⬇ Download APK
      </a>
      {release.notes ? (
        <>
          <p className="small faint" style={{ marginBottom: 6 }}>
            What&apos;s new
          </p>
          <div className="notes">{release.notes}</div>
        </>
      ) : null}
      <p className="small faint" style={{ marginTop: 14, marginBottom: 0 }}>
        Older versions on <a href={`https://github.com/${repo}/releases`}>GitHub</a>.
      </p>
    </div>
  );
}
