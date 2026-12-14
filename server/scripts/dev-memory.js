// Starts the API with a throwaway in-memory MongoDB, so you can try PulseBoard
// without installing MongoDB or Docker. All data is lost when you stop it.
//   npm run dev:memory
// The first run downloads a MongoDB binary (~600 MB); `npm test` uses the same one.

import { fileURLToPath } from 'node:url';

// Reuse the MongoDB binary the tests already downloaded, wherever this is started from.
// It has to be set before mongodb-memory-server is loaded, hence the dynamic import.
process.env.MONGOMS_DOWNLOAD_DIR ??= fileURLToPath(
  new URL('../node_modules/.cache/mongodb-memory-server', import.meta.url),
);

const { MongoMemoryServer } = await import('mongodb-memory-server');

const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri('pulseboard');
process.env.JWT_SECRET ??= 'dev-only-secret-not-for-production';

console.log(`In-memory MongoDB running at ${process.env.MONGODB_URI} (data is lost on exit)`);

// Set the variables above first: config/env.js reads them when the server is imported.
await import('../src/server.js');
