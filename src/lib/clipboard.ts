/**
 * Copy text. navigator.clipboard only exists on https/localhost, so on a
 * phone testing over the LAN (plain http) fall back to execCommand('copy').
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  let done = false
  try {
    done = document.execCommand('copy')
  } catch {
    done = false
  }
  ta.remove()
  return done
}
