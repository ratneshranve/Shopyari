import { useEffect, useState } from 'react'
import api from '@hotelapp/services/api/axios.js'

// The links the admin saves in Admin > Pages & Social Media > Social Media. Only filled-in https links are kept, in a
// fixed order. Fetched once per visit and shared by every footer.
const ORDER = ['facebook', 'instagram', 'x', 'youtube', 'linkedin', 'whatsapp', 'telegram']
let cached = null
let pending = null

export const cleanSocialLinks = (page) => {
  const byPlatform = Object.fromEntries((page?.links || []).map((l) => [l.platform, String(l.url || '').trim()]))
  return ORDER.filter((p) => /^https:\/\/\S+$/.test(byPlatform[p] || '')).map((platform) => ({ platform, url: byPlatform[platform] }))
}

const load = () => {
  pending ||= api.get('/pages/social')
    .then((res) => { cached = cleanSocialLinks(res.data.data); return cached })
    .catch(() => [])
    .finally(() => { pending = null })
  return pending
}

export function useSocialLinks() {
  const [links, setLinks] = useState(cached || [])
  useEffect(() => {
    let live = true
    load().then((list) => { if (live) setLinks(list) })
    return () => { live = false }
  }, [])
  return links
}
