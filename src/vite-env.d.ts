/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project for the player gallery (supabase/README.md); without both, the gallery is a demo. */
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_KEY?: string;
}
