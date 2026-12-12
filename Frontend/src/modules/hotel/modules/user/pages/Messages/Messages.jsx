import { PageShell } from '../../components/common/PageParts.jsx'
import ChatInbox from '@hotelapp/shared/components/ChatInbox.jsx'

export default function Messages() {
  return (
    <PageShell title="Messages" subtitle="Your chats with villa hosts" narrow>
      <ChatInbox base="/user" pathBase="/hotel/messages" emptyText="No chats yet. Open a villa and tap Chat to ask the host a question." />
    </PageShell>
  )
}
