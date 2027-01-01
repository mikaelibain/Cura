import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { storageKey, legacyPublicSnapshot } from './App';
import { AccountShell } from './account/AccountShell';
import { ShareView } from './ShareView';
import { Recovery } from './Recovery';
import { Feedback } from './Feedback';
import { count, countCrashes, countStoreLinks } from './counts';
import './styles.css';
import './canvas/editor.css';
import './canvas/share.css';
import './canvas/touch.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element was not found.');
}

async function start(container: HTMLElement) {
  countStoreLinks();
  countCrashes();
  if (window.location.pathname === '/admin') { const { Admin } = await import('./account/Admin'); createRoot(container).render(<StrictMode><Admin /></StrictMode>); return; }
  const params=new URLSearchParams(window.location.search);
  const publicId=params.get('share'),legacyId=params.get('collection');
  count('visit',undefined,publicId!==null?'shared':'canvas');
  const show=(screen: ReactNode)=>createRoot(container).render(<StrictMode><Recovery storageKey={storageKey}>{screen}</Recovery></StrictMode>);
  if(publicId!==null||legacyId!==null){show(<ShareView id={publicId??''} legacy={publicId===null&&legacyId?legacyPublicSnapshot(legacyId):undefined}/>);return;}
  // Older saved boards can reference an entire template preview as their background.
  let saved: string | null = null;
  try { saved = window.localStorage.getItem(storageKey); } catch { /* storage is blocked: start empty */ }
  const savedTemplates = saved?.includes('"backgroundImage"') ? (await import('./templates')).starterTemplates : [];
  show(<><AccountShell savedTemplates={savedTemplates} /><Feedback /></>);
}

void start(root);
