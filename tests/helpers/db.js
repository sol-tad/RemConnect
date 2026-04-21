'use strict';
/**
 * Test DB helper — connects to a dedicated local test database.
 *
 * Uses the same MongoDB instance already running for the app, but
 * targets a separate "certification_pipeline_test" database so it
 * never touches production data.
 *
 * No binary downloads. No extra dependencies.
 */
const mongoose = require('mongoose');

const TEST_DB_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://localhost:27017/certification_pipeline_test';

/**
 * Connect to the test database.
 * Call in beforeAll().
 */
async function connectTestDB() {
  await mongoose.connect(TEST_DB_URI);
}

/**
 * Wipe all collections between tests so each test starts with a clean slate.
 * Call in afterEach().
 */
async function clearDB() {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((col) => col.deleteMany({}))
  );
}

/**
 * Drop the entire test database and disconnect.
 * Call in afterAll().
 */
async function disconnectTestDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

module.exports = { connectTestDB, clearDB, disconnectTestDB };

