const { MongoClient } = require("mongodb");

function normalizeStore(value, seed) {
  const store = value && typeof value === "object" ? value : {};
  for (const [key, fallback] of Object.entries(seed)) {
    if (!Array.isArray(store[key])) store[key] = structuredClone(fallback);
  }
  return store;
}

async function createMongoStore(seed, uri, databaseName = "relay") {
  if (!uri) throw new Error("MONGODB_URI is required.");
  const client = new MongoClient(uri);
  await client.connect();
  const collection = client.db(databaseName).collection("collections");
  const documents = await collection.find({}).toArray();

  let store;
  if (documents.length === 0) {
    store = structuredClone(seed);
  } else {
    store = {};
    for (const document of documents) {
      store[document.name] = document.value;
    }
    store = normalizeStore(store, seed);
  }

  async function persist(nextStore) {
    const operations = Object.entries(nextStore).map(([name, value]) => ({
      updateOne: {
        filter: { name },
        update: { $set: { name, value } },
        upsert: true,
      },
    }));
    if (operations.length > 0) await collection.bulkWrite(operations);
  }

  await persist(store);
  const database = client.db(databaseName);
  return {
    store,
    persist,
    async close() {
      await client.close();
    },
    async drop() {
      await database.dropDatabase();
      await client.close();
    },
  };
}

module.exports = { createMongoStore };
