// Inside the Flutter app (flutter_inappwebview) a login also carries this phone's FCM token, so the server saves the
// device in the same step as the sign-in. In a normal browser this returns nothing. Never throws, never blocks a login for long.
export async function appDeviceForLogin() {
  try {
    const bridge = typeof window !== 'undefined' ? window.flutter_inappwebview : undefined
    if (!bridge?.callHandler) return {}
    const token = await Promise.race([bridge.callHandler('getFcmToken'), new Promise((resolve) => setTimeout(() => resolve(null), 3000))])
    return typeof token === 'string' && token.trim() ? { fcmToken: token.trim(), platform: 'mobile' } : {}
  } catch {
    return {}
  }
}
