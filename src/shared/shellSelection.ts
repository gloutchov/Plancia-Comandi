/** A saved Windows `login` id is the old empty-list fallback, which launched Windows PowerShell. */
export function migrateWindowsShellId(shellId: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32' && shellId === 'login') return 'powershell'
  return shellId
}

/** The dialog preselects a saved id only when that shell is still detected. */
export function preselectedShellId(lastShellId: string, shells: readonly { id: string }[], platform: NodeJS.Platform = process.platform): string {
  const migrated = migrateWindowsShellId(lastShellId, platform)
  if (shells.some(shell => shell.id === migrated)) return migrated
  return shells[0]?.id ?? ''
}
