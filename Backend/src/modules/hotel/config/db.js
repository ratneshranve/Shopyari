import mongoose from 'mongoose'
import { env } from './env.js'

// The app has one database, MongoDB Atlas, set by MONGO_URI in .env. The link must name the database
// (.../OviStays?...): without a name MongoDB quietly uses one called "test".
export async function connectDB() {
  if (!env.mongoUri) throw new Error('MONGO_URI is not set. Add the MongoDB Atlas link to Backend/.env')
  if (!/^mongodb(\+srv)?:\/\/[^/]+\/[^/?\s]+/.test(env.mongoUri)) {
    throw new Error('MONGO_URI has no database name. Put it before the "?", for example ...mongodb.net/OviStays?retryWrites=true')
  }
  // Opening a connection to Atlas takes a second or more (TCP, TLS and login), and a page load sends many requests at once. With the
  // default empty pool each of them waited for its own new connection, so some answers took 5 to 8 seconds. Keeping a few
  // connections open (minPoolSize) makes those requests answer in about 100 ms. DB_MIN_POOL / DB_MAX_POOL can change this.
  const minPoolSize = Math.max(0, Number(process.env.DB_MIN_POOL ?? 10))
  const maxPoolSize = Math.max(minPoolSize || 1, Number(process.env.DB_MAX_POOL ?? 50))
  await mongoose.connect(env.mongoUri, { minPoolSize, maxPoolSize, maxIdleTimeMS: 10 * 60 * 1000, serverSelectionTimeoutMS: 15000 })
  console.log(`MongoDB connected (database: ${mongoose.connection.name})`)
  await dropLegacyIndexes()
}

// Indexes an older version of the app created that the models no longer declare. Mongoose never removes an index by
// itself, so they stay in the database and keep enforcing old rules.
//  - users.email_1 (unique on email): email is optional, so every guest who signs up without one is saved with an empty
//    email; with this index the second such sign-up failed as a duplicate ("an account with this number already exists").
const LEGACY_INDEXES = [{ collection: 'users', name: 'email_1', isLegacy: (ix) => ix.unique && !ix.partialFilterExpression }]

export async function dropLegacyIndexes() {
  for (const { collection, name, isLegacy } of LEGACY_INDEXES) {
    try {
      const ix = (await mongoose.connection.db.collection(collection).indexes()).find((i) => i.name === name)
      if (!ix || !isLegacy(ix)) continue
      await mongoose.connection.db.collection(collection).dropIndex(name)
      console.log(`Removed old index ${collection}.${name}`)
    } catch (err) {
      if (err?.codeName !== 'NamespaceNotFound' && err?.codeName !== 'IndexNotFound') console.error(`Could not remove old index ${collection}.${name}:`, err.message)
    }
  }
}
