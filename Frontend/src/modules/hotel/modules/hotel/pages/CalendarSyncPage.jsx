import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Clock, Copy, Download, Upload, Link2, Pencil, Plus, Power, RefreshCcw, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { CALENDAR_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { dateOnly, dateTime, formatPaise } from '@hotelapp/shared/utils/booking.js'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, Empty, ErrorBox, Field, Input, Modal, PageTitle, Pill, Select, Spinner, Stat, Tabs, Textarea } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'

export const PLATFORMS = [
  { value: 'airbnb', label: 'Airbnb' },
  { value: 'booking_com', label: 'Booking.com' },
  { value: 'makemytrip', label: 'MakeMyTrip' },
  { value: 'google', label: 'Google Calendar' },
  { value: 'other', label: 'Other (iCal link)' },
]
export const platformName = (v) => PLATFORMS.find((p) => p.value === v)?.label || 'Other'

// What the owner sees for each state of a connected calendar
const HEALTH = {
  healthy: { text: 'Active', tone: 'green' },
  syncing: { text: 'Syncing', tone: 'blue' },
  pending: { text: 'Connecting', tone: 'amber' },
  stale: { text: 'Out of date', tone: 'amber' },
  error: { text: 'Error', tone: 'red' },
  disabled: { text: 'Disabled', tone: 'gray' },
}

export function ago(iso, now = Date.now()) {
  if (!iso) return 'Never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return 'Just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return dateTime(iso)
}
export function inFuture(iso, now = Date.now()) {
  if (!iso) return '—'
  const s = Math.round((new Date(iso).getTime() - now) / 1000)
  if (s <= 30) return 'Any moment'
  if (s < 3600) return `In ${Math.round(s / 60)} min`
  return dateTime(iso)
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const el = Object.assign(document.createElement('textarea'), { value: text })
      document.body.appendChild(el)
      el.select()
      const ok = document.execCommand('copy')
      el.remove()
      return ok
    } catch { return false }
  }
}

// ---- Section 5: sync information -------------------------------------------------------------------------------

export function SyncInfo({ status }) {
  if (!status) return null
  const { feeds, failed, stale } = status
  const healthy = feeds.filter((f) => f.health === 'healthy' || f.health === 'syncing').length
  return (
    <section aria-label="Sync information" className="space-y-3">
      {status.syncEnabled === false && <ErrorBox message="Automatic syncing is switched off on this server. Use Sync now on each calendar." />}
      {failed.map((f) => (
        <div key={f.id} role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>{f.name}</strong> could not be synced {f.failures} times in a row{f.message ? `: ${f.message}` : ''}.</p>
        </div>
      ))}
      {stale.filter((s) => !failed.some((f) => f.id === s.id)).map((s) => (
        <div key={s.id} role="alert" className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <p><strong>{s.name}</strong> is out of date: last synced {ago(s.lastSyncedAt)}.</p>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Last sync" value={ago(status.lastSyncedAt)} sub={status.lastSyncedAt ? dateTime(status.lastSyncedAt) : undefined} />
        <Stat label="Next sync" value={inFuture(status.nextSyncAt)} sub={`Every ${Math.round(status.intervalMs / 60000)}m`} />
        <Stat label="Imported bookings" value={status.importedEvents} />
        <Stat label="Calendars" value={`${healthy}/${feeds.length}`} sub={feeds.length - healthy > 0 ? `${feeds.length - healthy} need attention` : 'All working'} tone={feeds.length - healthy > 0 ? 'warn' : undefined} />
      </div>
    </section>
  )
}

// ---- Section 1: export -------------------------------------------------------------------------------------------

const STEPS = [
  ['Airbnb', 'Open Calendar, then Availability settings, then Connect calendars, then Import calendar. Paste the link, name it "Zomzo Hotel" and save.'],
  ['Booking.com', 'In the Extranet open Rates & Availability, then Calendar sync, then Import calendar. Paste the link and save.'],
  ['Google Calendar', 'On the web open Settings, then Add calendar, then From URL. Paste the link.'],
  ['Other platforms', 'Look for "Import calendar", "Sync calendar" or "iCal" in the calendar settings and paste the link.'],
]

export function ExportCard({ villaId }) {
  const link = useAsync(() => (villaId ? ownerAPI.calendarExport(villaId) : null), [villaId])
  const [confirm, setConfirm] = useState(null) // 'regenerate' | 'revoke'
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const d = link.data

  const copy = async () => {
    if (await copyText(d.url)) { setCopied(true); toast.success('Link copied'); setTimeout(() => setCopied(false), 2000) } else toast.error('Could not copy. Select the link and copy it by hand.')
  }
  const act = async () => {
    setBusy(true)
    try {
      const res = confirm === 'revoke' ? await ownerAPI.revokeCalendarExport(villaId) : await ownerAPI.regenerateCalendarExport(villaId)
      link.setData(res)
      toast.success(confirm === 'revoke' ? 'Link turned off' : 'New link created')
      setConfirm(null)
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <Card title="Export your Zomzo Hotel calendar" action={d?.active ? <Pill tone="green">Link active</Pill> : d ? <Pill tone="gray">Link off</Pill> : null}>
      <p className="mb-3 text-sm text-slate-600">Add this link to Airbnb, Booking.com or any calendar so your Zomzo Hotel bookings and blocked dates are blocked there too. It shows dates only, never guest names or contact details.</p>
      {link.loading && !d && <Spinner />}
      {link.error && <ErrorBox message={link.error} onRetry={link.reload} />}
      {d && (
        <>
          {d.active ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input readOnly value={d.url} aria-label="Calendar export link" onFocus={(e) => e.target.select()} className="min-w-0 flex-1 font-mono text-xs" />
              <div className="flex gap-2">
                <Btn variant="soft" onClick={copy} className="flex-1 sm:flex-none">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy link</Btn>
                <Btn variant="outline" onClick={() => setConfirm('regenerate')} className="flex-1 sm:flex-none"><RefreshCcw className="h-4 w-4" /> Regenerate</Btn>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <span>The link is turned off. Other platforms can no longer read your calendar.</span>
              <Btn onClick={act} loading={busy}>Turn on a new link</Btn>
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{d.lastFetchedAt ? `Last read by another platform ${ago(d.lastFetchedAt)}` : 'Not read by any platform yet'}</span>
            {d.active && <button type="button" onClick={() => setConfirm('revoke')} className="font-semibold text-red-600 hover:underline cursor-pointer">Turn link off</button>}
          </div>
          <details className="mt-4 rounded-lg border border-slate-200 px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold text-slate-800">How to add this link to another platform</summary>
            <ul className="mt-3 space-y-2.5 text-slate-600">
              {STEPS.map(([name, text]) => <li key={name}><strong className="text-slate-800">{name}:</strong> {text}</li>)}
            </ul>
            <p className="mt-3 text-xs text-slate-500">To check what the link contains, add <code className="rounded bg-slate-100 px-1">?view=1</code> at its end and open it in your browser. Opening the plain link downloads a calendar file, which is normal.</p>
            <p className="mt-2 text-xs text-slate-500">Menu names change from time to time. Platforms re-read the link on their own schedule, often every few hours, so a new booking here can take a while to show there.</p>
          </details>
        </>
      )}
      <Modal open={Boolean(confirm)} onClose={() => setConfirm(null)} title={confirm === 'revoke' ? 'Turn the link off?' : 'Create a new link?'}>
        <p className="text-sm text-slate-600">{confirm === 'revoke' ? 'Platforms using it will stop receiving your bookings, so dates booked here could be booked there too.' : 'The current link stops working immediately. You must paste the new one into every platform that uses it.'}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="outline" onClick={() => setConfirm(null)}>Keep it</Btn>
          <Btn variant={confirm === 'revoke' ? 'danger' : 'primary'} onClick={act} loading={busy}>{confirm === 'revoke' ? 'Turn off' : 'Create new link'}</Btn>
        </div>
      </Modal>
    </Card>
  )
}

// ---- Section 2 + 3: import and connected calendars ---------------------------------------------------------------

export function FeedForm({ open, villaId, feed, onClose, onSaved }) {
  const editing = Boolean(feed)
  const [f, setF] = useState({ name: feed?.name || '', platform: feed?.platform || 'airbnb', url: '', exportLinked: Boolean(feed?.exportLinked) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!f.name.trim()) return setError('Give the calendar a name')
    if (!editing && !f.url.trim()) return setError('Paste the calendar link')
    setBusy(true)
    try {
      const body = { name: f.name.trim(), platform: f.platform, exportLinked: f.exportLinked, ...(f.url.trim() ? { url: f.url.trim() } : {}) }
      const saved = editing ? await ownerAPI.saveCalendarFeed(feed.id, body) : await ownerAPI.addCalendarFeed(villaId, body)
      toast.success(editing ? 'Calendar updated' : 'Calendar connected')
      onSaved(saved)
    } catch (err) { setError(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit calendar' : 'Add calendar'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Calendar name"><Input value={f.name} onChange={set('name')} maxLength={80} placeholder="e.g. Airbnb listing" /></Field>
        <Field label="Platform">
          <Select value={f.platform} onChange={set('platform')}>{PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        </Field>
        <p className="-mt-2 text-xs text-slate-500">
          {f.platform === 'google'
            ? 'Events marked Busy in Google block whole days (midnight to midnight); the end date of an all-day event stays open. Events marked Free are ignored.'
            : 'Each booking blocks the stay: from check-in time on the first date to check-out time on the last date.'}
        </p>
        <Field label="iCal URL" hint={editing ? 'Leave empty to keep the current link.' : 'The calendar export link from the other platform (ends in .ics, or starts with webcal://).'}>
          <Input value={f.url} onChange={set('url')} inputMode="url" autoComplete="off" spellCheck={false} placeholder={editing ? 'Current link kept' : 'https://…'} />
        </Field>
        <label className="flex items-start gap-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={f.exportLinked} onChange={set('exportLinked')} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
          <span>I have also added my Zomzo Hotel export link on this platform<span className="block text-xs text-slate-500">Lets us recognise our own bookings coming back, so they are not reported as double bookings.</span></span>
        </label>
        {error && <ErrorBox message={error} />}
        <div className="flex justify-end gap-2">
          <Btn variant="outline" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" loading={busy}>{editing ? 'Save' : 'Save and Connect'}</Btn>
        </div>
      </form>
    </Modal>
  )
}

function FeedRow({ feed, villaName, onChanged, onEdit, onAsk }) {
  const [syncing, setSyncing] = useState(false)
  const h = HEALTH[feed.health] || HEALTH.healthy
  const sync = async () => {
    setSyncing(true)
    try {
      const res = await ownerAPI.syncCalendarFeed(feed.id)
      if (res.result?.status === 'failed') toast.error(res.result.message || 'Sync failed')
      else toast.success('Calendar synced')
      onChanged()
    } catch (err) { toast.error(errorMessage(err)); onChanged() } finally { setSyncing(false) }
  }
  const off = feed.status === 'disabled'
  return (
    <li className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{feed.name}</p>
          <p className="text-xs text-slate-500">{platformName(feed.platform)} · {villaName || 'Villa'}{feed.host ? ` · ${feed.host}` : ''}</p>
        </div>
        <Pill tone={h.tone}>{h.text}</Pill>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Last successful sync</dt><dd className="text-slate-800">{feed.lastSyncedAt ? ago(feed.lastSyncedAt) : 'Not yet'}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Next sync</dt><dd className="text-slate-800">{off ? '—' : inFuture(feed.nextSyncAt)}</dd></div>
        <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Imported bookings</dt><dd className="text-slate-800">{feed.eventCount}</dd></div>
      </dl>
      {feed.health === 'error' && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{feed.lastErrorMessage || 'The last sync failed.'} Imported dates stay blocked until this works again.</p>}
      {feed.health === 'stale' && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">This calendar has not synced for a while. Bookings made there since may not be blocked here yet.</p>}
      {feed.unusualChange && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">This calendar suddenly lost most of its bookings. We are keeping those dates blocked until it is confirmed.</p>}
      {feed.invalidEvents > 0 && <p className="mt-2 text-xs text-slate-500">{feed.invalidEvents} entr{feed.invalidEvents === 1 ? 'y' : 'ies'} in this calendar could not be read and were skipped.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!off && <Btn size="sm" variant="soft" onClick={sync} loading={syncing}><RefreshCcw className="h-3.5 w-3.5" /> Sync now</Btn>}
        <Btn size="sm" variant="outline" onClick={() => onEdit(feed)}><Pencil className="h-3.5 w-3.5" /> Edit</Btn>
        <Btn size="sm" variant="outline" onClick={() => (off ? onAsk({ type: 'enable', feed }) : onAsk({ type: 'disable', feed }))}><Power className="h-3.5 w-3.5" /> {off ? 'Enable' : 'Disable'}</Btn>
        <Btn size="sm" variant="ghost" className="!text-red-600" onClick={() => onAsk({ type: 'remove', feed })}><Trash2 className="h-3.5 w-3.5" /> Remove</Btn>
      </div>
    </li>
  )
}

export function FeedsCard({ villaId, villaName, feeds, onChanged }) {
  const [form, setForm] = useState(null) // null | { feed? }
  const [ask, setAsk] = useState(null)
  const [busy, setBusy] = useState(false)

  const confirm = async () => {
    setBusy(true)
    try {
      if (ask.type === 'remove') await ownerAPI.removeCalendarFeed(ask.feed.id)
      else await ownerAPI.saveCalendarFeed(ask.feed.id, { enabled: ask.type === 'enable' })
      toast.success(ask.type === 'remove' ? 'Calendar removed' : ask.type === 'enable' ? 'Calendar enabled' : 'Calendar disabled')
      setAsk(null)
      onChanged()
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const warn = { remove: 'Remove this calendar?', disable: 'Disable this calendar?', enable: 'Enable this calendar?' }
  const detail = {
    remove: 'Its imported dates become bookable on Zomzo Hotel again. Only do this if those dates are blocked another way, or you risk a double booking.',
    disable: 'Its imported dates become bookable on Zomzo Hotel until you enable it again. Only do this if you are sure they are blocked another way.',
    enable: 'We will read the calendar again and block its dates.',
  }

  return (
    <Card title="Connected calendars" action={<Btn size="sm" onClick={() => setForm({})}><Plus className="h-4 w-4" /> Add calendar</Btn>}>
      {feeds.length === 0 ? (
        <Empty title="No calendars connected" text="Import a calendar from Airbnb, Booking.com or Google so dates booked there are blocked here automatically." action={<Btn onClick={() => setForm({})}><Link2 className="h-4 w-4" /> Add calendar</Btn>} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {feeds.map((f) => <FeedRow key={f.id} feed={f} villaName={villaName} onChanged={onChanged} onEdit={(feed) => setForm({ feed })} onAsk={setAsk} />)}
        </ul>
      )}
      {form && <FeedForm key={form.feed?.id || 'new'} open villaId={villaId} feed={form.feed} onClose={() => setForm(null)} onSaved={() => { setForm(null); onChanged() }} />}
      <Modal open={Boolean(ask)} onClose={() => setAsk(null)} title={ask ? warn[ask.type] : ''}>
        {ask && (
          <>
            <p className="flex items-start gap-2 text-sm text-slate-600"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />{detail[ask.type]}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setAsk(null)}>Cancel</Btn>
              <Btn variant={ask.type === 'enable' ? 'primary' : 'danger'} onClick={confirm} loading={busy}>{ask.type === 'remove' ? 'Remove' : ask.type === 'enable' ? 'Enable' : 'Disable'}</Btn>
            </div>
          </>
        )}
      </Modal>
    </Card>
  )
}

// ---- Section 4: conflicts ------------------------------------------------------------------------------------------

const KIND = { confirmed_booking: 'Double booking', active_hold: 'Hold released' }
const STATUS = { open: ['Needs review', 'red'], acknowledged: ['In review', 'amber'], resolved: ['Resolved', 'green'], auto_resolved: ['Closed automatically', 'gray'], dismissed: ['Not a conflict', 'gray'] }
const ACTION = {
  keep_internal: { label: 'Keep my booking', help: 'The Zomzo Hotel guest keeps the stay. You are responsible for cancelling or moving the booking on the other platform.' },
  cancel_internal: { label: 'Cancel my booking', help: 'The Zomzo Hotel guest is told and refunded in full. The other platform keeps the dates.', danger: true },
  false_positive: { label: 'Not a conflict', help: 'Use this if both are the same guest, or the other platform shows your own booking. We will not raise it again.' },
}
const HISTORY = { detected: 'Found', auto_resolved: 'Closed automatically', keep_internal: 'Kept the Zomzo Hotel booking', cancel_internal: 'Cancelled the Zomzo Hotel booking', false_positive: 'Marked as not a conflict', reopened: 'Reopened' }

function ConflictCard({ c, onResolve }) {
  const [status, tone] = STATUS[c.status] || [c.status, 'gray']
  const open = c.status === 'open' || c.status === 'acknowledged'
  return (
    <li className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{KIND[c.kind] || 'Conflict'} · {c.villa.name}</p>
          <p className="text-sm text-slate-600">Overlapping dates: <strong>{dateOnly(c.overlapStart)} <ArrowRight className="inline h-3 w-3" /> {dateOnly(c.overlapEnd)}</strong></p>
        </div>
        <Pill tone={tone}>{status}</Pill>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-sky-50 p-3 text-sm">
          <p className="text-[11px] uppercase tracking-wide text-sky-700">Zomzo Hotel booking</p>
          {c.booking ? (
            <>
              <p className="font-semibold text-slate-900">{c.booking.guest} · {c.booking.guests} {c.booking.guests === 1 ? 'guest' : 'guests'}</p>
              <p className="text-slate-600">{dateOnly(c.booking.checkIn)} → {dateOnly(c.booking.checkOut)} · {formatPaise(c.booking.totalPaise)}</p>
              <p className="mt-1 flex items-center gap-2"><Pill>{c.booking.status}</Pill><Link to={`/hotel-partner/bookings/${c.booking.id}`} className="font-semibold text-sky-700 hover:underline">{c.booking.code}</Link></p>
            </>
          ) : <p className="text-slate-500">Booking not available</p>}
        </div>
        <div className="rounded-lg bg-purple-50 p-3 text-sm">
          <p className="text-[11px] uppercase tracking-wide text-purple-700">{c.feed ? platformName(c.feed.platform) : 'Other platform'}</p>
          <p className="font-semibold text-slate-900">{c.feed?.name || 'Calendar removed'}</p>
          {c.externalEvent && <p className="text-slate-600">{dateOnly(c.externalEvent.startAt)} → {dateOnly(c.externalEvent.endAt)}</p>}
        </div>
      </div>
      {c.kind === 'active_hold' && <p className="mt-3 text-xs text-slate-500">A guest was holding these dates but had not paid. The hold was released and they were not charged.</p>}
      {open && c.kind === 'confirmed_booking' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.keys(ACTION).map((a) => <Btn key={a} size="sm" variant={ACTION[a].danger ? 'danger' : a === 'keep_internal' ? 'soft' : 'outline'} onClick={() => onResolve(c, a)}>{ACTION[a].label}</Btn>)}
        </div>
      )}
      {c.resolution && <p className="mt-3 text-xs text-slate-500">{HISTORY[c.resolution.action] || c.resolution.action}{c.resolution.note ? `: “${c.resolution.note}”` : ''}</p>}
      <details className="mt-3 text-xs text-slate-500">
        <summary className="cursor-pointer font-semibold">History ({c.history.length})</summary>
        <ul className="mt-2 space-y-1">{c.history.map((h, i) => <li key={i}>{dateTime(h.at)} · {HISTORY[h.action] || h.action} ({h.actorType}){h.note ? ` — ${h.note}` : ''}</li>)}</ul>
      </details>
    </li>
  )
}

export function ConflictsCard({ villaId, refreshKey }) {
  const [tab, setTab] = useState('open')
  const list = useAsync(() => ownerAPI.calendarConflicts({ status: tab, ...(villaId ? { villa: villaId } : {}) }), [tab, villaId, refreshKey])
  const [pending, setPending] = useState(null) // { c, action }
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      await ownerAPI.resolveCalendarConflict(pending.c.id, { action: pending.action, note: note.trim() })
      toast.success('Conflict updated')
      setPending(null)
      setNote('')
      list.reload()
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  const items = list.data || []
  return (
    <Card title="Calendar conflicts">
      <Tabs tabs={[{ key: 'open', label: 'Needs review', badge: tab === 'open' && items.length ? items.length : 0 }, { key: 'resolved', label: 'Resolved' }]} value={tab} onChange={setTab} />
      <div className="mt-4">
        {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
        {list.loading && !list.data && <Spinner />}
        {list.data && items.length === 0 && <Empty title={tab === 'open' ? 'No double bookings' : 'Nothing resolved yet'} text={tab === 'open' ? 'If a booking on another platform overlaps one here, it will appear in this list.' : undefined} />}
        {items.length > 0 && <ul className="space-y-3">{items.map((c) => <ConflictCard key={c.id} c={c} onResolve={(conflict, action) => { setPending({ c: conflict, action }); setNote('') }} />)}</ul>}
      </div>
      <Modal open={Boolean(pending)} onClose={() => setPending(null)} title={pending ? ACTION[pending.action].label : ''}>
        {pending && (
          <>
            <p className="text-sm text-slate-600">{ACTION[pending.action].help}</p>
            <Field label="Note (optional)" className="mt-4"><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="For your records" /></Field>
            <div className="mt-5 flex justify-end gap-2">
              <Btn variant="outline" onClick={() => setPending(null)}>Back</Btn>
              <Btn variant={ACTION[pending.action].danger ? 'danger' : 'primary'} onClick={submit} loading={busy}>Confirm</Btn>
            </div>
          </>
        )}
      </Modal>
    </Card>
  )
}

// ---- the pages ---------------------------------------------------------------------------------------------------------
// Calendar sync is three screens: this hub (status + double bookings), Import and Export. The chosen villa travels in ?villa=

const BASE = '/hotel/calendar-sync'

/** The villas list and the one picked in the address bar (falls back to the first villa). */
export function useSyncVilla() {
  const [params, setParams] = useSearchParams()
  const villas = useAsync(() => ownerAPI.villas(), [])
  const villaId = params.get('villa') || villas.data?.[0]?.id || ''
  const villa = villas.data?.find((v) => v.id === villaId)
  return { villas, villaId, villa, setVilla: (id) => setParams({ villa: id }) }
}

/** Shared frame: title, optional back link, villa picker, and the loading / no-villa states. */
export function SyncShell({ title, subtitle, back, sv, children }) {
  const { villas, villaId, setVilla } = sv
  if (villas.loading && !villas.data) return <Spinner />
  if (villas.error) return <ErrorBox message={villas.error} onRetry={villas.reload} />
  if (villas.data?.length === 0) return <Empty title="Add a villa first" text="Calendar sync is set up for each villa." action={<Link to="/hotel-partner/villas/new" className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white">Add villa</Link>} />
  return (
    <>
      {back && <Link to={`${BASE}?villa=${villaId}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Calendar sync</Link>}
      <PageTitle title={title} subtitle={subtitle}
        actions={<Select value={villaId} onChange={(e) => setVilla(e.target.value)} aria-label="Villa" className="min-w-0 flex-1 sm:min-w-48 sm:flex-none">{(villas.data || []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>} />
      {children}
    </>
  )
}

function ChoiceCard({ to, icon: Icon, title, text, meta, tone }) {
  return (
    <Link to={to} className="group flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/40">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-sm text-slate-500">{text}</span>
        {meta && <span className="mt-2 block text-xs font-semibold text-slate-600">{meta}</span>}
      </span>
      <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-slate-300 transition-colors group-hover:text-sky-600" />
    </Link>
  )
}

// Updates a screen when a sync, conflict or failure happens, and keeps the "next sync" times honest
export function useSyncRefresh(villaId, reload) {
  useSocketEvent(CALENDAR_EVENTS, (p) => { if (!p?.villaId || p.villaId === villaId) reload() })
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') reload() }, 60000)
    return () => clearInterval(t)
  }, [reload])
}

/** /hotel/calendar-sync : how things are, the two actions, and double bookings that need a decision. */
export default function CalendarSyncPage() {
  const sv = useSyncVilla()
  const { villaId } = sv
  const status = useAsync(() => (villaId ? ownerAPI.calendarSyncStatus(villaId) : null), [villaId])
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => { status.reload(); setTick((t) => t + 1) }, [status])
  useSyncRefresh(villaId, reload)

  const feeds = status.data?.feeds || []
  const attention = feeds.filter((f) => ['error', 'stale'].includes(f.health)).length
  const q = `?villa=${villaId}`
  return (
    <SyncShell title="Calendar sync" sv={sv}>
      <div className="space-y-5">
        {status.error && <ErrorBox message={status.error} onRetry={status.reload} />}
        {status.loading && !status.data && <Spinner />}
        <SyncInfo status={status.data} />
        <div className="grid gap-3 md:grid-cols-2">
          <ChoiceCard to={`${BASE}/import${q}`} icon={Download} tone="bg-sky-100 text-sky-700" title="Import calendar"
            meta={status.data ? (feeds.length ? `${feeds.length} connected${attention ? ` · ${attention} need attention` : ''}` : 'No calendars connected yet') : undefined} />
          <ChoiceCard to={`${BASE}/export${q}`} icon={Upload} tone="bg-emerald-100 text-emerald-700" title="Export calendar" />
        </div>
        <ConflictsCard villaId={villaId} refreshKey={tick} />
      </div>
    </SyncShell>
  )
}

/** /hotel/calendar-sync/import : connect, edit, sync and remove other platforms' calendars. */
export function CalendarImportPage() {
  const sv = useSyncVilla()
  const { villaId, villa } = sv
  const status = useAsync(() => (villaId ? ownerAPI.calendarSyncStatus(villaId) : null), [villaId])
  useSyncRefresh(villaId, status.reload)
  return (
    <SyncShell title="Import calendar" back sv={sv}>
      <div className="space-y-5">
        {status.error && <ErrorBox message={status.error} onRetry={status.reload} />}
        {status.loading && !status.data && <Spinner />}
        <SyncInfo status={status.data} />
        {status.data && <FeedsCard villaId={villaId} villaName={villa?.name} feeds={status.data.feeds} onChanged={status.reload} />}
      </div>
    </SyncShell>
  )
}

/** /hotel/calendar-sync/export : the link other platforms use to read the Zomzo Hotel calendar. */
export function CalendarExportPage() {
  const sv = useSyncVilla()
  return (
    <SyncShell title="Export calendar" back sv={sv}>
      <ExportCard key={sv.villaId} villaId={sv.villaId} />
    </SyncShell>
  )
}
