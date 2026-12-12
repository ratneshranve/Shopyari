// Tells the page whether the on-screen keyboard is open, by watching how much of the screen is left.
// The root element gets "kb-js" (we can tell) and "kb-open" (the keyboard is up). A bottom bar marked
// .keyboard-hide is hidden only while kb-open, so it comes back as soon as the keyboard is closed.
export function watchKeyboard() {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  if (!vv) return () => {}
  const root = document.documentElement
  let baseline = vv.height
  const update = () => {
    // a rotation changes the normal height: start counting again
    if (vv.height > baseline) baseline = vv.height
    const open = baseline - vv.height > 120
    root.classList.toggle('kb-open', open)
    // the keyboard was closed with the back button: the field keeps focus, so let go of it too
    if (!open && document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.dataset.keepFocus === undefined && root.dataset.kbWasOpen) {
      document.activeElement.blur()
    }
    if (open) root.dataset.kbWasOpen = '1'
    else delete root.dataset.kbWasOpen
  }
  const reset = () => { baseline = vv.height; update() }
  root.classList.add('kb-js')
  vv.addEventListener('resize', update)
  window.addEventListener('orientationchange', reset)
  return () => {
    vv.removeEventListener('resize', update)
    window.removeEventListener('orientationchange', reset)
    root.classList.remove('kb-js', 'kb-open')
  }
}
