import app from './app.js'
import { initSocket } from './core/realtime/socket.js'
import { startScheduler } from './core/jobs/scheduler.js'
import PropertyType from './models/PropertyType.model.js'
import GroupType from './models/GroupType.model.js'
import AddOn from './models/AddOn.model.js'

/** The Zomzo Hotel API, mounted by Shopyari at /api/v1/hotel. */
export const hotelApp = app

/** Link-preview pages for shared villa links (WhatsApp and similar), served by Shopyari at /share. */
export { default as hotelShareRoutes } from './core/share/share.routes.js'

/** Called by Shopyari's server.js once MongoDB is connected and the HTTP server exists. */
export async function startHotelModule(httpServer, { jobs = true } = {}) {
  await PropertyType.ensureDefaults()
  await GroupType.ensureDefaults()
  await AddOn.ensureDefaults()
  if (httpServer) initSocket(httpServer)
  if (jobs) startScheduler()
}
