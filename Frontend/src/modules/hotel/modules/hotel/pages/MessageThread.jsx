import { useNavigate, useParams } from 'react-router-dom'
import ChatThread from '@hotelapp/shared/components/ChatThread.jsx'

// Fills the whole area under the top bar (the page padding is cancelled), like the guest app's chat
export default function MessageThread() {
  const { id } = useParams()
  const navigate = useNavigate()
  return (
    <div className="-mx-4 -mt-4 -mb-24 lg:-m-8 lg:flex lg:justify-center">
      <ChatThread base="/hotel" side="OWNER" id={id} className="h-[calc(100dvh-7.7rem)] w-full lg:h-dvh lg:max-w-2xl lg:border-x lg:border-slate-200" onBack={() => navigate('/hotel-partner/messages')} />
    </div>
  )
}
