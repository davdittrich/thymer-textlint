/** Creates one scratch note in the test workspace and trashes it. */
export default async function (session) {
  await session.trash(await session.createNote());
}
