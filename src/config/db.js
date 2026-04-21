'use strict';
const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not defined in environment variables');

  await mongoose.connect(uri);
  console.log(`[DB] Connected to MongoDB: ${mongoose.connection.host}`);

  mongoose.connection.on('error', (err) => {
    console.error('[DB] Connection error:', err.message);
  });
}

module.exports = connectDB;
