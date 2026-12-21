/** Owns the system's idle sleep blocker for this app. */
export class Caffeine {
  private id: number | null = null
  private disposed = false

  constructor(private readonly blocker: Pick<Electron.PowerSaveBlocker, 'start' | 'stop'>) {}

  update(enabled: boolean, hasRunningSessions: boolean): void {
    if (this.disposed) return
    if (enabled && hasRunningSessions) {
      this.id ??= this.blocker.start('prevent-app-suspension')
    } else if (this.id !== null) {
      this.blocker.stop(this.id)
      this.id = null
    }
  }

  dispose(): void {
    this.update(false, false)
    this.disposed = true
  }
}
