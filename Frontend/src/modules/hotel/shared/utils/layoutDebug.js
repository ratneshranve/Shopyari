// Open any page with ?layout-debug=1 to get a small box that shows what this phone reports about its screen edges.
// Used to find out why a bottom bar has a big gap on one phone: the app, the phone's safe area, or the Flutter wrapper.
const FLAG = 'layout-debug'

export function startLayoutDebug() {
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.get(FLAG) === '1') sessionStorage.setItem(FLAG, '1')
    if (url.searchParams.get(FLAG) === '0') sessionStorage.removeItem(FLAG)
    if (sessionStorage.getItem(FLAG) !== '1') return
  } catch { return }

  const box = document.createElement('pre')
  box.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;margin:0;padding:6px 8px;font:11px/1.35 monospace;background:rgba(0,0,0,.82);color:#7CFC9A;white-space:pre-wrap;word-break:break-all;pointer-events:none'
  document.body.appendChild(box)

  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px);padding-top:env(safe-area-inset-top,0px)'
  document.body.appendChild(probe)

  const nav = () => document.querySelector('nav[aria-label="Main"], nav.safe-bottom')
  const paint = () => {
    const cs = getComputedStyle(probe)
    const n = nav()
    const r = n?.getBoundingClientRect()
    const vv = window.visualViewport
    box.textContent = [
      `UA: ${navigator.userAgent}`,
      `in-app class: ${document.documentElement.classList.contains('in-app')}`,
      `env inset bottom/top: ${cs.paddingBottom} / ${cs.paddingTop}`,
      `innerHeight: ${window.innerHeight}  visualViewport: ${vv ? Math.round(vv.height) : '-'}  screen.height: ${screen.height}  dpr: ${window.devicePixelRatio}`,
      n ? `nav bottom: ${Math.round(r.bottom)}  gap to viewport bottom: ${Math.round(window.innerHeight - r.bottom)}  nav padding-bottom: ${getComputedStyle(n).paddingBottom}` : 'no bottom nav on this page',
    ].join('\n')
  }
  paint()
  setInterval(paint, 800)
}
