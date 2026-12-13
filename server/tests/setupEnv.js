// Runs before each test file, so config/env.js sees valid values.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-at-least-16-chars';
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://placeholder/overridden-by-tests';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
