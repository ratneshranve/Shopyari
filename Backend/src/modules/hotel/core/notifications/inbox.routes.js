import { Router } from 'express5'
import mongoose from 'mongoose'
import InboxNotification from '../../models/InboxNotification.model.js'
import { HttpError } from '../../utils/httpError.js'

// The notification inbox of one kind of person (used for admins; guests and hosts have the same routes in their own
// modules). The person always comes from the login token, so nobody can read, change or delete another person's.
const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Notification not found')
  return id
}

export function inboxRouter(ownerType) {
  const router = Router()
  const mine = (req) => ({ ownerType, ownerId: req.auth.id })

  router.get('/', async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50)
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1)
    const owner = mine(req)
    const [items, total, unread] = await Promise.all([
      InboxNotification.find(owner).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      InboxNotification.countDocuments(owner),
      InboxNotification.countDocuments({ ...owner, readAt: null }),
    ])
    res.json({
      success: true,
      data: {
        items: items.map((n) => ({ id: String(n._id), title: n.title, message: n.message, link: n.link || '', category: n.category, read: Boolean(n.readAt), createdAt: n.createdAt })),
        unread,
        page,
        pages: Math.max(Math.ceil(total / limit), 1),
      },
    })
  })

  router.get('/unread-count', async (req, res) => {
    res.json({ success: true, data: { unread: await InboxNotification.countDocuments({ ...mine(req), readAt: null }) } })
  })

  router.post('/read-all', async (req, res) => {
    await InboxNotification.updateMany({ ...mine(req), readAt: null }, { readAt: new Date() })
    res.json({ success: true })
  })

  router.post('/:id/read', async (req, res) => {
    await InboxNotification.updateOne({ _id: validId(req.params.id), ...mine(req), readAt: null }, { readAt: new Date() })
    res.json({ success: true })
  })

  router.delete('/:id', deleteOne(ownerType))
  return router
}

/** DELETE /notifications/:id: removes one message from the signed-in person's own inbox. */
export const deleteOne = (ownerType) => async (req, res) => {
  const removed = await InboxNotification.deleteOne({ _id: validId(req.params.id), ownerType, ownerId: req.auth.id })
  if (!removed.deletedCount) throw new HttpError(404, 'Notification not found')
  res.json({ success: true })
}
