/**
 * Shops often give link previews a wide 1200×630 crop of the product photo
 * (Shopify: ?crop=center&height=630&width=1200, or _1200x630_crop_center.jpg).
 * Ask for the whole photo instead, so cards don't zoom in on a detail.
 */
export function uncropped(src: string | null | undefined): string | null {
  if (!src) return null;
  try {
    const u = new URL(src, "https://x.invalid");
    if (u.origin === "https://x.invalid") return src; // our own /api/photo/… addresses
    const shopify = u.hostname === "cdn.shopify.com" || u.pathname.includes("/cdn/shop/");
    if (shopify) {
      for (const k of ["crop", "height", "width"]) u.searchParams.delete(k);
      u.searchParams.set("width", "1200");
      u.pathname = u.pathname.replace(/_(\d+x\d*|\d*x\d+)(_crop_[a-z]+)?(@\dx)?(?=\.[a-z]+$)/i, "");
      return u.href;
    }
    // Spotify codes the size into the address: ask for its 640px picture, not a 64px thumbnail.
    if (/(^|\.)(scdn\.co|spotifycdn\.com)$/.test(u.hostname))
      return src
        .replace(/(ab676563[0-9a-f]{4})(f68d|5f1f)/, "$1ba8a")
        .replace(/(ab67616d[0-9a-f]{4})(4851|1e02)/, "$1b273")
        .replace(/(ab676161[0-9a-f]{4})(f178|5174)/, "$1e5eb");
    // Pinterest's 236/474/564px pictures also come at 736px.
    if (u.hostname === "i.pinimg.com") return src.replace(/\/(236x|474x|564x)\//, "/736x/");
    return src;
  } catch {
    return src;
  }
}
