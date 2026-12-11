/** Optional local replica set for classroom use without an Atlas account. */
const fs = require('node:fs');
const path = require('node:path');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const dbPath = path.resolve(__dirname, '../.local-db/data');
fs.mkdirSync(dbPath, { recursive: true });
MongoMemoryReplSet.create({
  instanceOpts: [{ port: 27151, dbPath, ip: '127.0.0.1' }],
  replSet: { name: 'lg1', count: 1, storageEngine: 'wiredTiger' }
}).then(db => {
  console.log('Local database ready:', db.getUri('movie_ticket_booking'));
  const close = async () => {
    await db.stop({ doCleanup: false });
    process.exit(0);
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

