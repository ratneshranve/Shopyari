import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import ChatThread from '@hotelapp/shared/components/ChatThread.jsx'

// /villas/:id/chat starts (or reopens) the chat about that villa and goes to it
export function StartChat() {
  const { id } = useParams()
  const [target, setTarget] = useState(null)
  const navigate = useNavigate()
  useEffect(() => {
    api.post(`/user/villas/${id}/chat`).then(({ data }) => setTarget(data.data.id))
      .catch((e) => { toast.error(errorMessage(e)); navigate(-1) })
  }, [id, navigate])
  if (target) return <Navigate to={`/hotel/messages/${target}`} replace />
  return <div className="flex h-dvh items-center justify-center text-sm text-slate-500">Opening chat…</div>
}

export default function Chat() {
  const { id } = useParams()
  const navigate = useNavigate()
  return (
    <div className="mx-auto h-dvh max-w-2xl md:border-x md:border-slate-200">
      <ChatThread base="/user" side="USER" id={id} safeAreas className="h-full" onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/hotel/messages'))} />
    </div>
  )
}
