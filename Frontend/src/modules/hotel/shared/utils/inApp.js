// Android WebView (the Flutter app) says "; wv)" in its user agent; Chrome and other browsers do not.
export const isAndroidWebView = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) => /Android.*; wv\)/.test(ua)

// Some phones report a different user agent, so the Flutter app's own bridge (window.flutter_inappwebview) counts as well
export const isInApp = (win = typeof window === 'undefined' ? undefined : window) =>
  Boolean(win) && (isAndroidWebView(win.navigator?.userAgent || '') || Boolean(win.flutter_inappwebview))

// Marks the page as running inside the app (the bridge can appear a moment after the page starts)
export function markInApp(win = window) {
  const mark = () => { if (isInApp(win)) win.document.documentElement.classList.add('in-app') }
  mark()
  win.addEventListener('flutterInAppWebViewPlatformReady', mark)
  win.addEventListener('load', mark)
}
