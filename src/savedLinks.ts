// Links to other people's shared boards. Kept on this device, and in the account of someone who is signed in.
export type SavedLink = { id: string; title: string; owner: string; savedAt: string; synced?: boolean };
export const savedLinksKey = 'cura-saved-links-v1';
export const MAX_SAVED_LINKS = 200;

export const loadSavedLinks = (): SavedLink[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(savedLinksKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter((link): link is SavedLink => /^[a-f\d-]{36}$/i.test(link?.id) && typeof link.title === 'string') : [];
  } catch { return []; }
};
export const writeSavedLinks = (links: SavedLink[]) => { try { localStorage.setItem(savedLinksKey, JSON.stringify(links.slice(0, MAX_SAVED_LINKS))); return true; } catch { return false; } };
export const addSavedLink = (link: SavedLink) => writeSavedLinks([link, ...loadSavedLinks().filter(entry => entry.id !== link.id)]);
export const removeSavedLink = (id: string) => writeSavedLinks(loadSavedLinks().filter(entry => entry.id !== id));
// The account's list wins, except for links saved here that it has not received yet.
export const mergeSavedLinks = (here: SavedLink[], account: SavedLink[]) => {
  const known = new Set(account.map(link => link.id));
  return { missing: here.filter(link => !link.synced && !known.has(link.id)), all: account.map(link => ({ ...link, synced: true })) };
};
