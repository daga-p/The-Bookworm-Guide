/// <reference types="vite/client" />
interface ImportMetaEnv { readonly VITE_BUNDLED_COVERS?: string }
/** Present only when the app runs as a Claude artifact */
interface Window { claude?: { use(name: 'downloads'): Promise<{ save(f: { filename: string; data: string }): Promise<unknown> } | null> } }
