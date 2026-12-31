// The template gallery is built but hidden. To show it, change '' to 'on', or set VITE_TEMPLATES=on for a test site.
const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
export const TEMPLATES_ON = (env.VITE_TEMPLATES || '') === 'on';
