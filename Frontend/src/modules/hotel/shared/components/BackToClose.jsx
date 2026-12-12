import { useEffect } from 'react'

// Put inside a full screen page, modal or sheet. While it is open the phone's (or browser's) Back button closes it instead of
// leaving the page underneath.
//  - opening adds one history entry that carries a marker (the router's own state is kept, so the router is not confused)
//  - Back removes that entry and calls onClose
//  - closing from the screen's own button removes the entry again with history.back(), so no extra Back press is needed
//  - when the page is left on purpose (navigate with replace) the entry is simply replaced, so nothing is left behind
// The entry is added a moment later, so React's double mounting in development never adds two.
export default function BackToClose({ onClose }) {
  useEffect(() => {
    const marker = `overlay-${Math.random().toString(36).slice(2)}`
    let pushed = false
    let popped = false
    const onPop = () => { popped = true; onClose() }
    const timer = setTimeout(() => {
      window.history.pushState({ ...(window.history.state || {}), overlay: marker }, '')
      pushed = true
      window.addEventListener('popstate', onPop)
    }, 0)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('popstate', onPop)
      if (pushed && !popped && window.history.state?.overlay === marker) window.history.back()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
