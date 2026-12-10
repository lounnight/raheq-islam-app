/**
 * Shared native download runner built on expo-file-system DownloadTask.
 *
 * Each transfer is written to a `.part` file and only moved to its final path
 * after the caller has verified it, so interrupted/corrupt downloads can never
 * be mistaken for completed files. Pause/resume uses the native resume data.
 */

import { DownloadTask, File, type DownloadPauseState } from 'expo-file-system'

type Listener = (cancelled: boolean) => void

/** Explicit headers avoid CDN edge rejections caused by native default agents. */
const DOWNLOAD_HEADERS = {
  Accept: '*/*',
  'User-Agent': 'Raheq-Islam-App/1.0',
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Native cancellation is an expected control-flow signal, not a download failure. */
function isCancellationError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const code = (error as { code?: string }).code ?? ''
  return /cancel(l)?ed/i.test(`${code} ${error.message}`)
}

export class DownloadCancelledError extends Error {
  constructor() {
    super('cancelled')
    this.name = 'DownloadCancelledError'
  }
}

class DownloadController {
  private active = new Map<string, DownloadTask>()
  private paused = new Map<string, DownloadPauseState>()
  private waiters = new Map<string, Listener[]>()
  private cancelled = new Set<string>()

  isActive(key: string): boolean {
    return this.active.has(key) || this.paused.has(key)
  }

  async run(
    key: string,
    url: string,
    destination: File,
    onProgress: (bytesWritten: number, totalBytes: number) => void,
    fallbackUrl?: string,
  ): Promise<File> {
    const runOnce = async (attemptUrl: string, attemptKey: string): Promise<File> => {
      let resumed = this.paused.has(attemptKey)
      for (;;) {
        const options = {
          headers: DOWNLOAD_HEADERS,
          onProgress: ({ bytesWritten, totalBytes }: { bytesWritten: number; totalBytes: number }) =>
            onProgress(bytesWritten, totalBytes),
        }
        const saved = resumed ? this.paused.get(attemptKey) : undefined
        const task: DownloadTask = saved
          ? DownloadTask.fromSavable(saved, options)
          : File.createDownloadTask(attemptUrl, destination, options)

        this.active.set(attemptKey, task)
        let file: File | null
        try {
          file = resumed ? await task.resumeAsync() : await task.downloadAsync()
        } catch (error) {
          // Keep a real filesystem/HTTP error intact; only translate native cancel.
          this.paused.delete(attemptKey)
          if (this.cancelled.has(attemptKey) || this.cancelled.has(key) || isCancellationError(error)) {
            this.cancelled.delete(attemptKey)
            throw new DownloadCancelledError()
          }
          throw error
        } finally {
          if (this.active.get(attemptKey) === task) this.active.delete(attemptKey)
        }

        if (file) {
          this.paused.delete(attemptKey)
          return file
        }

        // Paused: keep native resume data until resume/cancel is requested.
        try {
          this.paused.set(attemptKey, task.savable())
        } catch {
          this.paused.delete(attemptKey)
        }
        const cancelled = await new Promise<boolean>((resolve) => {
          const list = this.waiters.get(attemptKey) ?? []
          list.push(resolve)
          this.waiters.set(attemptKey, list)
        })
        if (cancelled || this.cancelled.has(attemptKey) || this.cancelled.has(key)) {
          this.cancelled.delete(attemptKey)
          this.paused.delete(attemptKey)
          throw new Error('cancelled')
        }
        resumed = true
      }
    }

    try {
      return await runOnce(url, key)
    } catch (error) {
      if (error instanceof DownloadCancelledError) throw error
      if (!fallbackUrl || fallbackUrl === url) throw error

      // The primary CDN can return HTTP 403 for large files or at edge nodes.
      // Discard any partial response before retrying the same path on GitHub.
      try {
        if (destination.exists) destination.delete()
      } catch {
        // A failed cleanup must not hide the fallback result.
      }
      try {
        return await runOnce(fallbackUrl, `${key}:fallback`)
      } catch (fallbackError) {
        if (fallbackError instanceof DownloadCancelledError) throw fallbackError
        throw new Error(`${errorMessage(error)}؛ بديل: ${errorMessage(fallbackError)}`)
      }
    }
  }

  /** Keys of transfers that are currently active or paused. */
  keys(): string[] {
    return Array.from(new Set([...this.active.keys(), ...this.paused.keys(), ...this.waiters.keys()]))
  }

  pause(key: string): void {
    const task = this.active.get(key)
    if (task) void task.pauseAsync()
  }

  pausePrefix(prefix: string): void {
    for (const key of this.keys()) if (key.startsWith(prefix)) this.pause(key)
  }

  resume(key: string): void {
    for (const candidate of [key, `${key}:fallback`]) {
      const list = this.waiters.get(candidate)
      if (!list) continue
      this.waiters.delete(candidate)
      list.forEach((resolve) => resolve(false))
    }
  }

  resumePrefix(prefix: string): void {
    for (const key of this.keys()) if (key.startsWith(prefix)) this.resume(key)
  }

  cancel(key: string): void {
    this.cancelled.add(key)
    this.cancelled.add(`${key}:fallback`)
    const task = this.active.get(key) ?? this.active.get(`${key}:fallback`)
    if (task) task.cancel()
    this.resume(key)
    this.paused.delete(key)
    this.paused.delete(`${key}:fallback`)
  }

  cancelPrefix(prefix: string): void {
    for (const key of this.keys()) if (key.startsWith(prefix)) this.cancel(key)
  }
}

export const downloads = new DownloadController()
