import { test } from "node:test";
import assert from "node:assert/strict";
import { uncropped } from "../lib/imageUrl";

test("Shopify social crops become the whole photo", () => {
  assert.equal(
    uncropped("https://intl.isabelmarant.com/cdn/shop/files/25PBO0188FA-R.jpg?crop=center&height=630&v=1758616449&width=1200"),
    "https://intl.isabelmarant.com/cdn/shop/files/25PBO0188FA-R.jpg?v=1758616449&width=1200",
  );
  assert.equal(uncropped("https://cdn.shopify.com/s/files/1/0/products/boot_1200x630_crop_center.jpg?v=1"), "https://cdn.shopify.com/s/files/1/0/products/boot.jpg?v=1&width=1200");
  assert.equal(uncropped("https://example.com/a.jpg?w=400"), "https://example.com/a.jpg?w=400");
  assert.equal(uncropped("/api/photo/abc"), "/api/photo/abc");
});
