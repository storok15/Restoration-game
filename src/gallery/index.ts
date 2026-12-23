import type { Gallery } from './types';

export * from './types';

let made: Promise<Gallery> | null = null;

/** The online gallery when the build has Supabase settings, else a demo kept on this device. */
export function gallery(): Promise<Gallery> {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_KEY;
  made ??= (url && key
    ? import('./online').then((m) => new m.OnlineGallery(url, key))
    : import('./demo').then((m) => new m.DemoGallery()));
  // A failed download can be tried again.
  made.catch(() => { made = null; });
  return made;
}
