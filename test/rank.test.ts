import { test } from "node:test";
import assert from "node:assert/strict";
import { positionBetween, rankedIn, scoreAt, type Like } from "../lib/types";

test("scores run from 10 down to 5", () => {
  assert.equal(scoreAt(0, 1), 10);
  assert.equal(scoreAt(0, 5), 10);
  assert.equal(scoreAt(4, 5), 5);
  assert.equal(scoreAt(2, 5), 7.5);
});

test("binary insertion keeps the order the answers say", () => {
  // Rank 1..40 by repeatedly inserting with a perfect judge; true quality = number.
  const order = [17, 3, 40, 22, 9, 31, 1, 28, 12, 35, 6, 19, 25, 38, 2, 14, 33, 8, 27, 20, 11, 36, 4, 30, 16, 24, 39, 7, 13, 34, 21, 5, 26, 10, 37, 15, 29, 18, 32, 23];
  let likes: Like[] = [];
  let maxQuestions = 0;
  for (const q of order) {
    const ranked = rankedIn(likes, "Books");
    let lo = 0, hi = ranked.length, asked = 0;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      asked++;
      if (q > Number(ranked[mid].title)) hi = mid; else lo = mid + 1;
    }
    maxQuestions = Math.max(maxQuestions, asked);
    const pos = positionBetween(ranked[lo - 1]?.rankPos ?? null, ranked[lo]?.rankPos ?? null);
    likes = [...likes, { id: String(q), title: String(q), category: "Books", rankPos: pos } as Like];
  }
  assert.deepEqual(rankedIn(likes, "Books").map((l) => Number(l.title)), [...order].sort((a, b) => b - a));
  assert.ok(maxQuestions <= 6);
});
