import express from 'express5'
import routes from './routes/index.js'
import shareRoutes from './core/share/share.routes.js'

/**
 * Zomzo Hotel API (ported from OviStays), mounted by Shopyari at /api/v1/hotel before Shopyari's own body parsers.
 * Shopyari already sends the security headers, CORS and compression, and serves /uploads (the same folder as here).
 */
const app = express()

// The payment webhook is signed over the exact bytes received, so those are kept next to the parsed body
app.use(express.json({ limit: '2mb', verify: (req, res, buf) => { if (req.originalUrl.includes('/payments/')) req.rawBody = buf } }))
app.use(express.urlencoded({ extended: true }))

app.use('/share', shareRoutes)
app.use('/', routes)

app.use((req, res) => res.status(404).json({ success: false, message: 'Not found' }))

// Turns thrown errors into JSON: validation -> 400, duplicate key -> 409, HttpError -> its own status
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map((e) => e.message).join(', ')
    return res.status(400).json({ success: false, message })
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid value for ${err.path}` })
  }
  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ success: false, message })
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'value'
    return res.status(409).json({ success: false, message: `${field} already exists` })
  }
  const status = err.status || 500
  if (status >= 500) console.error('[hotel]', err)
  res.status(status).json({ success: false, message: status >= 500 ? 'Server error' : err.message, ...(status < 500 && err.extra ? { data: err.extra } : {}) })
})

export default app
