import { useSyncExternalStore } from "react"

// Keep tablet widths in drawer mode so the fixed desktop sidebar does not
// consume a large share of the available content width.
const MOBILE_BREAKPOINT = 1024

export function useIsMobile() {
  const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onChange)
      return () => media.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
