import { Component, type ReactNode } from 'react';
import { count } from './counts';

// Saves what this browser holds as a file on the person's own device. Nothing is sent anywhere.
export function downloadBoardsCopy(storageKey: string) {
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(storageKey); } catch { /* nothing to copy */ }
  if (!saved) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([saved], { type: 'application/json' }));
  link.download = 'cura-boards-copy.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// If anything on screen crashes, show a way back instead of a blank page, and let the person keep a copy of their boards.
export class Recovery extends Component<{ storageKey: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { count('crash'); }

  private saveCopy = () => downloadBoardsCopy(this.props.storageKey);

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="shared-intro"><section>
      <span className="share-wordmark">cura.</span>
      <h1>Something went wrong</h1>
      <p>Reload to get back to your boards. You can download a copy of them first.</p>
      <button type="button" className="share-primary" onClick={() => window.location.reload()}>Reload</button>
      <p><button type="button" onClick={this.saveCopy}>Download a copy of my boards</button></p>
    </section></main>;
  }
}
