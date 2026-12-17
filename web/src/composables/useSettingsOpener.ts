let openSettings: (() => void) | null = null

/** 由根组件登记真正打开设置页的方法。 */
export function bindOpenSettings(fn: () => void): () => void {
  openSettings = fn
  return () => {
    if (openSettings === fn) openSettings = null
  }
}

export function requestOpenSettings() {
  openSettings?.()
}
