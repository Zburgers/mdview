/** The app icon, drawn in the page so it stays sharp at every interface size. Source: src-tauri/icons/icon.svg. */
export function AppMark({ large = false }: { large?: boolean }) {
  return (
    <svg aria-hidden="true" className={`app-mark${large ? " is-large" : ""}`} viewBox="0 0 64 64">
      <rect fill="#0e6377" height="64" rx="14" width="64" />
      <path d="M20 11h16.5L48 22.5V50a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3V14a3 3 0 0 1 3-3Z" fill="#f6fbfc" />
      <path d="M36.5 11 48 22.5H39.5a3 3 0 0 1-3-3Z" fill="#8cc7d4" />
      <path d="M28.5 27.5 26 45M38 27.5 35.5 45M23 32.5h18.5M22 40h18.5" fill="none" stroke="#0e6377" strokeLinecap="round" strokeWidth="3.6" />
    </svg>
  );
}
