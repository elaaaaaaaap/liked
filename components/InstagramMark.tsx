/** A small black marker for likes saved from Instagram, so a post doesn't read as a shop listing. */
export const isInstagram = (url: string) => /^https?:\/\/(www\.)?(instagram\.com|instagr\.am)\//.test(url);

export function InstagramMark() {
  return (
    <span className="ig-mark" title="From Instagram" aria-label="From Instagram">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" />
      </svg>
      Instagram
    </span>
  );
}
