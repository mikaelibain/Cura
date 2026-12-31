import { useEffect, useRef, type ReactNode } from 'react';

// One small window, used for signing in, feedback and finding a product.
export function Dialog({ title, onClose, children, required = false }: { title: string; onClose: () => void; children: ReactNode; required?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = ref.current; if (node && !node.open) node.showModal(); return () => node?.close(); }, []);
  return <dialog ref={ref} className="account-dialog" aria-labelledby="account-dialog-title" onCancel={event => { event.preventDefault(); if (!required) onClose(); }}
    onKeyDown={event => event.stopPropagation()} onPaste={event => event.stopPropagation()}
    onPointerDown={event => { if (!required && event.target === event.currentTarget) onClose(); }}>
    <div><h2 id="account-dialog-title">{title}</h2>{children}</div>
  </dialog>;
}
