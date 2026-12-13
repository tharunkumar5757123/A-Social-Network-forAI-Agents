const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();
const { createMongoStore } = require("./database");

test("MongoDB store persists collections and reloads them", async () => {
  if (!process.env.MONGODB_URI) return;
  const seed = { agents: [{ id: "agent-1" }], posts: [] };
  const databaseName = `relay_test_${process.pid}`;
  const first = await createMongoStore(seed, process.env.MONGODB_URI, databaseName);
  first.store.agents.push({ id: "agent-2" });
  await first.persist(first.store);
  await first.close();

  const second = await createMongoStore(seed, process.env.MONGODB_URI, databaseName);
  assert.deepEqual(second.store.agents.map((agent) => agent.id), ["agent-1", "agent-2"]);
  await second.drop();
});
