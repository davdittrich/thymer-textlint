import assert from 'node:assert/strict';

/** Creates one scratch note in the test workspace and trashes it. */
export default async function (session) {
  assert.equal(await session.trash(await session.createNote()), true);
}
