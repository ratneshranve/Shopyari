import ChatInbox from '@hotelapp/shared/components/ChatInbox.jsx'

export default function Messages() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="app-heading mb-4">Messages</h1>
      <ChatInbox base="/hotel" pathBase="/hotel-partner/messages" emptyText="Messages from guests about your villas will appear here." />
    </div>
  )
}
