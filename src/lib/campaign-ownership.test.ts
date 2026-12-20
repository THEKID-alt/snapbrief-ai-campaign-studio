import { test } from "node:test";
import assert from "node:assert/strict";
import { isOwnedStoragePath } from "./campaign-ownership";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

test("accepts valid user-scoped upload paths", () => {
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/uploads/photo.png`, OWNER_ID), true);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/photo.jpg`, OWNER_ID), true);
});

test("rejects foreign user prefixes and empty paths", () => {
  assert.equal(isOwnedStoragePath(`${OTHER_ID}/uploads/photo.png`, OWNER_ID), false);
  assert.equal(isOwnedStoragePath("", OWNER_ID), false);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/uploads/photo.png`, ""), false);
  assert.equal(isOwnedStoragePath(OWNER_ID, OWNER_ID), false);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/`, OWNER_ID), false);
});

test("rejects path traversal, backslashes, double slashes, and null bytes", () => {
  assert.equal(
    isOwnedStoragePath(`${OWNER_ID}/../${OTHER_ID}/uploads/photo.png`, OWNER_ID),
    false,
  );
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/./uploads/photo.png`, OWNER_ID), false);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}//uploads/photo.png`, OWNER_ID), false);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}\\uploads\\photo.png`, OWNER_ID), false);
  assert.equal(isOwnedStoragePath(`${OWNER_ID}/uploads/photo.png\0.jpg`, OWNER_ID), false);
});
