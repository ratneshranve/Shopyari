import mongoose from 'mongoose'
import Conversation from '../../models/Conversation.model.js'
import Message from '../../models/Message.model.js'
import Hotel from '../../models/Hotel.model.js'
import Owner from '../hotel/models/Owner.model.js'
import User from '../user/models/User.model.js'
import ChatViolation from '../../models/ChatViolation.model.js'
import { badRequest, notFound, HttpError } from '../../utils/httpError.js'
import { inspectMessage, MAX_STRIKES, MUTE_HOURS } from './chat.guard.js'
import { inActiveState } from '../../utils/activeStates.js'
import { emitToOwner, emitToUser } from '../../core/realtime/emit.js'
import { notifyAdmins, notifyOwner, notifyUser } from '../../core/notifications/notify.service.js'

const STRIKE_MESSAGE = 'Phone numbers, e-mails, links and other contact details cannot be shared in chat. Please keep the conversation on Zomzo Hotel.'

const PREVIEW = 80
const clip = (t) => (t.length > PREVIEW ? `${t.slice(0, PREVIEW)}…` : t)

const asMessage = (m) => ({ id: String(m._id), from: m.from, text: m.text, hidden: !!m.hidden, at: m.createdAt })

const villaCard = (v) => (v ? { id: String(v._id), name: v.name, code: v.refId || '', city: v.city || '', image: v.coverImage || '' } : null)

async function villaCards(ids) {
  const list = await Hotel.find({ _id: { $in: ids } }).select('name refId city coverImage').lean()
  return new Map(list.map((v) => [String(v._id), villaCard(v)]))
}

const toRow = (c, side, villas, people) => {
  const them = side === 'USER' ? people.get(String(c.owner)) : people.get(String(c.user))
  return {
    id: String(c._id),
    villa: villas.get(String(c.villa)) || null,
    with: them || '',
    lastText: c.lastText,
    lastFrom: c.lastFrom,
    lastAt: c.lastAt,
    unread: side === 'USER' ? c.unreadUser : c.unreadOwner,
  }
}

async function peopleMap(side, convos) {
  if (side === 'USER') {
    const owners = await Owner.find({ _id: { $in: convos.map((c) => c.owner) } }).select('name').lean()
    return new Map(owners.map((o) => [String(o._id), 'Host']))
  }
  const users = await User.find({ _id: { $in: convos.map((c) => c.user) } }).select('name').lean()
  return new Map(users.map((u) => [String(u._id), (u.name || 'Guest').split(' ')[0]]))
}

/** The chats of one side, newest first. `filter` = 'unread', `q` searches the villa name / code / guest name. */
export async function listConversations(side, id, { filter, q } = {}) {
  const where = side === 'USER' ? { user: id } : { owner: id }
  if (filter === 'unread') where[side === 'USER' ? 'unreadUser' : 'unreadOwner'] = { $gt: 0 }
  const convos = await Conversation.find(where).sort({ lastAt: -1 }).limit(200).lean()
  const [villas, people] = await Promise.all([villaCards(convos.map((c) => c.villa)), peopleMap(side, convos)])
  let rows = convos.map((c) => toRow(c, side, villas, people))
  const needle = String(q || '').trim().toLowerCase()
  if (needle) rows = rows.filter((r) => `${r.villa?.name} ${r.villa?.code} ${r.with}`.toLowerCase().includes(needle))
  return rows
}

export async function unreadTotal(side, id) {
  const field = side === 'USER' ? '$unreadUser' : '$unreadOwner'
  const [r] = await Conversation.aggregate([{ $match: side === 'USER' ? { user: new mongoose.Types.ObjectId(id) } : { owner: new mongoose.Types.ObjectId(id) } }, { $group: { _id: null, n: { $sum: field } } }])
  return r?.n || 0
}

/** A guest opens (or starts) the chat about a villa. */
export async function openForGuest(userId, villaId) {
  if (!mongoose.isValidObjectId(villaId)) throw notFound('Villa not found')
  const villa = await Hotel.findOne({ _id: villaId, status: 'Active', ...(await inActiveState()) }).select('name ownerId').lean()
  if (!villa) throw notFound('Villa not found')
  if (!villa.ownerId) throw notFound('This villa has no host account linked yet, so chat is not available for it')
  const convo = await Conversation.findOneAndUpdate(
    { user: userId, villa: villa._id },
    { $setOnInsert: { user: userId, villa: villa._id, owner: villa.ownerId, lastAt: new Date() } },
    { upsert: true, returnDocument: 'after' }
  ).lean()
  return convo
}

async function loadFor(side, id, convoId) {
  if (!mongoose.isValidObjectId(convoId)) throw notFound('Chat not found')
  const convo = await Conversation.findOne({ _id: convoId, [side === 'USER' ? 'user' : 'owner']: id }).lean()
  if (!convo) throw notFound('Chat not found')
  return convo
}

/** The messages of a chat (oldest first), with the villa and the other side's name. Opening it marks it as read. */
export async function getConversation(side, id, convoId, { before, limit = 50 } = {}) {
  const convo = await loadFor(side, id, convoId)
  const find = { conversation: convo._id }
  if (before && !Number.isNaN(Date.parse(before))) find.createdAt = { $lt: new Date(before) }
  const take = Math.min(100, Math.max(1, Number(limit) || 50))
  const rows = await Message.find(find).sort({ createdAt: -1 }).limit(take + 1).lean()
  const more = rows.length > take
  const messages = rows.slice(0, take).reverse().map(asMessage)
  const [villas, people] = await Promise.all([villaCards([convo.villa]), peopleMap(side, [convo])])
  if ((side === 'USER' ? convo.unreadUser : convo.unreadOwner) > 0) await markRead(side, id, convo._id)
  return { ...toRow({ ...convo, unreadUser: 0, unreadOwner: 0 }, side, villas, people), messages, more }
}

export async function markRead(side, id, convoId) {
  const convo = await loadFor(side, id, convoId)
  await Conversation.updateOne({ _id: convo._id }, { [side === 'USER' ? 'unreadUser' : 'unreadOwner']: 0 })
  // the other side can show "seen"
  const emit = side === 'USER' ? emitToOwner : emitToUser
  emit(side === 'USER' ? convo.owner : convo.user, 'chat_read', { conversationId: String(convo._id), silent: true })
  return { ok: true }
}

/** A blocked message: it is kept for the admin, counted as a strike, and the third strike mutes the sender for a day. */
async function recordViolation(convo, side, text, rule) {
  const strike = (convo.strikes?.[side] || 0) + 1
  const mute = strike >= MAX_STRIKES
  const set = { flagged: true, [`strikes.${side}`]: mute ? 0 : strike }
  if (mute) set[`mutedUntil.${side}`] = new Date(Date.now() + MUTE_HOURS * 3600000)
  await Conversation.updateOne({ _id: convo._id }, { $set: set })
  await ChatViolation.create({ conversation: convo._id, side, user: convo.user, owner: convo.owner, villa: convo.villa, text: String(text).slice(0, 1000), rule, strike, muted: mute })
  if (mute) {
    const villa = (await Hotel.findById(convo.villa).select('name').lean())?.name || 'a villa'
    notifyAdmins({ title: 'Chat muted for sharing contact details', message: `${side === 'OWNER' ? 'A host' : 'A guest'} was muted for ${MUTE_HOURS} hours in the chat about ${villa}`, link: '/admin/chat-flags', category: 'chat', eventKey: `chatmute:${convo._id}:${side}:${Date.now()}` })
  }
  return mute
}

export async function sendMessage(side, id, convoId, rawText) {
  const convo = await loadFor(side, id, convoId)
  const until = convo.mutedUntil?.[side]
  if (until && new Date(until) > new Date()) throw new HttpError(403, 'You cannot send messages in this chat for now because contact details were shared. Please try again later.')

  const text = String(rawText || '').replace(/\s+/g, ' ').trim()
  if (!text) throw badRequest('Write a message first')
  if (text.length > 1000) throw badRequest('That message is too long (1000 letters at most)')

  const check = inspectMessage(text, convo.trail?.[side] || [])
  if (check.blocked) {
    const muted = await recordViolation(convo, side, text, check.rule)
    throw badRequest(muted ? `${STRIKE_MESSAGE} Chat is paused for ${MUTE_HOURS} hours.` : STRIKE_MESSAGE)
  }
  if (check.pieces) {
    await Conversation.updateOne({ _id: convo._id }, { $push: { [`trail.${side}`]: { $each: [{ at: new Date(), d: check.pieces }], $slice: -6 } } })
  }
  const msg = await Message.create({ conversation: convo._id, from: side, text })
  const toGuest = side === 'OWNER'
  await Conversation.updateOne({ _id: convo._id }, { lastText: clip(text), lastAt: msg.createdAt, lastFrom: side, $inc: { [toGuest ? 'unreadUser' : 'unreadOwner']: 1 } })

  const villa = (await Hotel.findById(convo.villa).select('name').lean())?.name || 'your villa'
  const sender = toGuest ? 'Host' : ((await User.findById(convo.user).select('name').lean())?.name || 'A guest').split(' ')[0]
  const link = toGuest ? `/messages/${convo._id}` : `/hotel/messages/${convo._id}`
  const payload = { conversationId: String(convo._id), message: asMessage(msg), from: side, title: `${sender} · ${villa}`, text: clip(text), link }
  ;(toGuest ? emitToUser : emitToOwner)(toGuest ? convo.user : convo.owner, 'chat_message', payload)
  const note = { title: payload.title, message: payload.text, link, category: 'chat', eventKey: `chat:${convo._id}:${msg._id}` }
  ;(toGuest ? notifyUser : notifyOwner)(toGuest ? convo.user : convo.owner, note)
  return { message: asMessage(msg), notice: '' }
}
