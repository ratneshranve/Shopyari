import { toast } from 'sonner'
import { useLocation, useNavigate } from 'react-router-dom'
import { useSocketEvent } from './useSocketEvent.js'
import { playChime } from '@hotelapp/modules/hotel/components/useOwnerAlerts.js'

// A new chat message or an admin broadcast rings and pops up, unless that chat is the one on screen (it is simply shown there).
export function useChatAlerts(enabled) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useSocketEvent(['chat_message', 'broadcast_message'], (p) => {
    if (!enabled || !p?.link || (p.conversationId && pathname.endsWith(p.conversationId))) return
    playChime()
    navigator.vibrate?.([150, 80, 150])
    toast(p.title || 'New message', { description: p.text, duration: 10000, action: { label: 'Open', onClick: () => navigate(p.link) } })
  })
}
