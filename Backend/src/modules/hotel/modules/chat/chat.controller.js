import * as chat from './chat.service.js'

// The same handlers serve the guest app (side USER) and the host panel (side OWNER)
export const handlers = (side) => ({
  list: async (req, res) => res.json({ success: true, data: await chat.listConversations(side, req.auth.id, { filter: req.query.filter, q: req.query.q }) }),
  unread: async (req, res) => res.json({ success: true, data: { count: await chat.unreadTotal(side, req.auth.id) } }),
  get: async (req, res) => res.json({ success: true, data: await chat.getConversation(side, req.auth.id, req.params.id, { before: req.query.before, limit: req.query.limit }) }),
  read: async (req, res) => res.json({ success: true, data: await chat.markRead(side, req.auth.id, req.params.id) }),
  send: async (req, res) => res.status(201).json({ success: true, data: await chat.sendMessage(side, req.auth.id, req.params.id, req.body?.text) }),
})

export const startForVilla = async (req, res) => {
  const convo = await chat.openForGuest(req.auth.id, req.params.id)
  res.json({ success: true, data: { id: String(convo._id) } })
}
