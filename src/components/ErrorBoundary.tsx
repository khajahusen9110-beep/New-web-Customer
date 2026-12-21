import { Component, type ErrorInfo, type ReactNode } from 'react';

const RELOAD_KEY = 'sndmart:chunk-reload-at';

/** True when the error is a failed download of a page's code, which happens to an open tab after a new deploy. */
function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk .* failed/i.test(
    msg,
  );
}

/**
 * Reloads the page once to pick up the new deploy. Returns false if it already did so in the last 30 seconds,
 * so a page that is really broken shows the error screen instead of reloading forever.
 */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage blocked: reload anyway, the browser keeps us from looping fast.
  }
  window.location.reload();
  return true;
}

/** Vite fires this when a lazy page's file is gone (old tab after a deploy): reload once to get the new files. */
export function installNewVersionReload() {
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewVersion()) event.preventDefault();
  });
}

type State = { error: unknown };

/**
 * Last line of defence: if any page crashes while rendering, show a friendly screen with a way out
 * instead of a blank white page.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Sndmart page crashed', error, info.componentStack);
    if (isChunkLoadError(error)) reloadForNewVersion();
  }

  render() {
    if (!this.state.error) return this.props.children;
    const updating = isChunkLoadError(this.state.error);
    return (
      <div
        role="alert"
        style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, textAlign: 'center' }}
      >
        <strong style={{ fontSize: 20 }}>{updating ? 'Sndmart was just updated' : 'Something went wrong'}</strong>
        <p className="muted" style={{ maxWidth: 360, margin: 0 }}>
          {updating
            ? 'Please reload the page to get the latest version.'
            : 'This page could not be shown. Please reload, or go back to the home page. Your cart and orders are safe.'}
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button className="btn btn-text" onClick={() => window.location.assign('/')}>
            Go to home
          </button>
        </div>
      </div>
    );
  }
}
