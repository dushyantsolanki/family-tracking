import { MongoClient, type Db } from "mongodb";

type GlobalMongo = typeof globalThis & {
  __kinmapMongoClientPromise?: Promise<MongoClient>;
  __kinmapMongoIndexed?: boolean;
};

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not set");
  }
  return uri;
}

function getDbName(): string {
  return process.env.MONGODB_DB_NAME?.trim() || "familytracking";
}

export async function getMongoClient(): Promise<MongoClient> {
  const g = globalThis as GlobalMongo;
  if (!g.__kinmapMongoClientPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    g.__kinmapMongoClientPromise = client.connect().catch((err) => {
      g.__kinmapMongoClientPromise = undefined;
      throw err;
    });
  }
  return g.__kinmapMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  const db = client.db(getDbName());
  const g = globalThis as GlobalMongo;
  if (!g.__kinmapMongoIndexed) {
    g.__kinmapMongoIndexed = true;
    try {
      await Promise.all([
        db.collection("circles").createIndex({ id: 1 }, { unique: true }),
        db.collection("circles").createIndex({ inviteCode: 1 }, { unique: true }),
        db.collection("members").createIndex({ circleId: 1, id: 1 }, { unique: true }),
        db.collection("members").createIndex({ circleId: 1 }),
      ]);
    } catch (err) {
      g.__kinmapMongoIndexed = false;
      console.warn("[MongoDB] Index creation warning:", err);
    }
  }
  return db;
}

export async function pingDatabase(): Promise<{ ok: boolean; dbName: string; latencyMs?: number }> {
  const dbName = getDbName();
  const start = Date.now();
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return { ok: true, dbName, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, dbName };
  }
}
