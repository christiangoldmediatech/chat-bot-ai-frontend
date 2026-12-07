import type { Ref } from 'vue'

export const LIVE_REFRESH_INTERVAL_MS = 60_000
export const TENANT_LIVE_REFRESH_INTERVAL_MS = 120_000

export function assignIfChanged<T>(target: Ref<T>, next: T): void {
  if (JSON.stringify(target.value) === JSON.stringify(next)) return
  target.value = next
}

export function useLiveRefresh(
  refresh: () => Promise<boolean>,
  intervalMs: number = LIVE_REFRESH_INTERVAL_MS,
) {
  const lastRefreshedAt = ref<number | null>(null)
  const refreshing = ref(false)
  let timer: ReturnType<typeof setInterval> | null = null

  async function refreshNow(): Promise<void> {
    if (refreshing.value) return
    refreshing.value = true
    try {
      const succeeded = await refresh()
      if (succeeded) lastRefreshedAt.value = Date.now()
    } finally {
      refreshing.value = false
    }
  }

  function stop(): void {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  function start(): void {
    stop()
    timer = setInterval(() => void refreshNow(), intervalMs)
  }

  function isStale(): boolean {
    return lastRefreshedAt.value === null || Date.now() - lastRefreshedAt.value >= intervalMs
  }

  function onVisibilityChange(): void {
    if (document.hidden) {
      stop()
      return
    }
    if (isStale()) void refreshNow()
    start()
  }

  onMounted(() => {
    lastRefreshedAt.value = Date.now()
    document.addEventListener('visibilitychange', onVisibilityChange)
    if (!document.hidden) start()
  })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange)
    stop()
  })

  return { lastRefreshedAt, refreshing, refreshNow }
}
