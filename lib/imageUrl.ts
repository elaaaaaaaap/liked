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
    return src;
  } catch {
    return src;
  }
}
