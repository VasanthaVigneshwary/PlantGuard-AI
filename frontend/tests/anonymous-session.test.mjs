import test from "node:test";
import assert from "node:assert/strict";
import { ANONYMOUS_USER_STORAGE_KEY, getAnonymousUserId } from "../lib/anonymous-session.mjs";

const validId = "93f2b4dd-1f62-4a9e-85c1-1b92046d4ae2";

function makeStorage(value = null) {
  const values = new Map(value ? [[ANONYMOUS_USER_STORAGE_KEY, value]] : []);
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, next) => values.set(key, next),
  };
}

test("reuses a stored valid anonymous UUID", () => {
  assert.equal(getAnonymousUserId(makeStorage(validId), {}), validId);
});

test("creates and stores a UUID when no session exists", () => {
  const storage = makeStorage();
  const actual = getAnonymousUserId(storage, { randomUUID: () => validId });
  assert.equal(actual, validId);
  assert.equal(storage.getItem(ANONYMOUS_USER_STORAGE_KEY), validId);
});

test("replaces an invalid stored session and gracefully handles unavailable storage", () => {
  const storage = makeStorage("not-an-id");
  assert.equal(getAnonymousUserId(storage, { randomUUID: () => validId }), validId);
  assert.equal(getAnonymousUserId(null, { randomUUID: () => validId }), null);
});

test("does not generate an insecure identifier when crypto is unavailable", () => {
  assert.equal(getAnonymousUserId(makeStorage(), {}), null);
});
