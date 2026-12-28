import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, storageKey, legacyPublicSnapshot } from './App';
import { ShareView } from './ShareView';
import './styles.css';
import './canvas/editor.css';
import './canvas/share.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element was not found.');
}

async function start(container: HTMLElement) {
  const params=new URLSearchParams(window.location.search);
  const publicId=params.get('share'),legacyId=params.get('collection');
  if(publicId!==null||legacyId!==null){createRoot(container).render(<StrictMode><ShareView id={publicId??''} legacy={publicId===null&&legacyId?legacyPublicSnapshot(legacyId):undefined}/></StrictMode>);return;}
  // Older saved boards can reference an entire template preview as their background.
  const saved = window.localStorage.getItem(storageKey);
  const savedTemplates = saved?.includes('"backgroundImage"') ? (await import('./templates')).starterTemplates : [];
  createRoot(container).render(<StrictMode><App savedTemplates={savedTemplates} /></StrictMode>);
}

void start(root);
