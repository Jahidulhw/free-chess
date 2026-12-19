import { useEffect, useState } from 'react'
import './installTip.css'

const TIP_KEY = 'free-chess:install-tip:v1'

function shouldShowTip() {
  if (navigator.standalone || window.matchMedia('(display-mode: standalone)').matches) return false
  if (!/iPhone.*Version\/\S+ Mobile\/\S+ Safari\//.test(navigator.userAgent)) return false
  try {
    return !localStorage.getItem(TIP_KEY)
  } catch {
    return false
  }
}

export function InstallTip() {
  const [visible, setVisible] = useState(shouldShowTip)
  useEffect(() => {
    if (!visible) return
    try {
      localStorage.setItem(TIP_KEY, '1')
    } catch {
      // Safari may allow reads but block writes.
    }
  }, [visible])

  if (!visible) return null
  return (
    <aside className="install-tip">
      <p>For full screen: Share → Add to Home Screen</p>
      <button type="button" aria-label="Dismiss full screen tip" onClick={() => setVisible(false)}>×</button>
    </aside>
  )
}
