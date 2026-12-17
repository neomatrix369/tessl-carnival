/** The socials bar that neomatrix369.github.io/assets/js/social-bar.js adds. */
const BAR_ID = 'site-social-chrome';

/**
 * Keeps `--social-bar-height` on the page equal to the socials bar's height,
 * so the page's padding and fixed corners stay clear of it as it wraps.
 */
export function followSocialBar(): void {
  const root = document.documentElement;
  const sizes = new ResizeObserver(([entry]) => {
    const height = (entry.target as HTMLElement).offsetHeight;
    root.style.setProperty('--social-bar-height', `${height}px`);
  });
  const watch = () => {
    const bar = document.getElementById(BAR_ID);
    if (!bar) return false;
    sizes.observe(bar);
    return true;
  };
  if (watch()) return;
  const added = new MutationObserver(() => {
    if (watch()) added.disconnect();
  });
  added.observe(document.body, { childList: true });
}
