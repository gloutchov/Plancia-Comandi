;(() => {
  const repository = 'https://github.com/gloutchov/Plancia-Comandi'
  const archive = `${repository}/releases`
  const endpoint = 'https://api.github.com/repos/gloutchov/Plancia-Comandi/releases'
  const historyLimit = 6
  const timeoutMs = 5000
  const maxBytes = 131072
  const platforms = [
    {
      windowsSetup: version => `PlanciaComandi-win-${version}-x64-setup.exe`,
      windowsPortable: version => `PlanciaComandi-win-${version}-x64-portable.exe`,
      windowsChecksums: () => 'SHA256SUMS-Windows.txt',
    },
    {
      macDmg: version => `PlanciaComandi-mac-${version}-arm64.dmg`,
      macZip: version => `PlanciaComandi-mac-${version}-arm64.zip`,
      macChecksums: () => 'SHA256SUMS-macOS.txt',
    },
  ]
  const fallback = Object.freeze(Object.fromEntries(platforms.flatMap(names => Object.keys(names).map(key => [key, archive]))))
  let state = Object.freeze({ status: 'loading', version: null, downloads: fallback })
  window.planciaSiteRelease = Object.freeze({ getState: () => state })

  function update(next) {
    state = Object.freeze(next)
    window.dispatchEvent(new Event('plancia-site-release'))
  }

  function releaseMetadata(release) {
    const version = /^v((?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5}))$/.exec(release?.tag_name)?.[1]
    const publishedAt = Date.parse(release?.published_at)
    if (!version || release.draft !== false || release.prerelease !== false ||
      release.html_url !== `${repository}/releases/tag/v${version}` ||
      !Number.isFinite(publishedAt) || !Array.isArray(release.assets)) {
      throw new Error('Invalid release metadata')
    }
    return { version, publishedAt, assets: release.assets }
  }

  function platformDownloads(release, names) {
    const { version, assets } = release
    const entries = Object.entries(names).map(([key, filename]) => {
      const name = filename(version)
      return { key, name, matches: assets.filter(asset => asset?.name === name) }
    })
    if (entries.every(entry => entry.matches.length === 0)) return null
    return Object.fromEntries(entries.map(({ key, name, matches }) => {
      const url = `${archive}/download/v${version}/${name}`
      if (matches.length !== 1 || matches[0].state !== 'uploaded' ||
        !Number.isSafeInteger(matches[0].size) || matches[0].size <= 0 ||
        matches[0].browser_download_url !== url) throw new Error('Invalid release asset')
      return [key, url]
    }))
  }

  function previousDownloads(history, names, latestRelease) {
    if (!Array.isArray(history)) throw new Error('Invalid release list')
    let best = null
    for (const entry of history.slice(0, historyLimit)) {
      try {
        const release = releaseMetadata(entry)
        if (release.version === latestRelease.version || release.publishedAt > latestRelease.publishedAt ||
          (best && release.publishedAt <= best.publishedAt)) continue
        const downloads = platformDownloads(release, names)
        if (downloads) best = { publishedAt: release.publishedAt, downloads }
      } catch { /* A draft or incomplete historical release cannot supply downloads. */ }
    }
    return best?.downloads ?? null
  }

  async function readMetadata(response, budget) {
    if (!response.ok || !response.body) throw new Error('Release metadata unavailable')
    const reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8', { fatal: true })
    const chunks = []
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        budget.remaining -= value.byteLength
        if (budget.remaining < 0) throw new Error('Release metadata too large')
        chunks.push(decoder.decode(value, { stream: true }))
      }
      chunks.push(decoder.decode())
      return JSON.parse(chunks.join(''))
    } finally {
      await reader.cancel().catch(() => {})
    }
  }

  async function load() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const budget = { remaining: maxBytes }
    const request = async url => readMetadata(await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-cache',
      headers: { Accept: 'application/vnd.github+json' },
    }), budget)
    try {
      const latestRelease = releaseMetadata(await request(`${endpoint}/latest`))
      const groups = platforms.map(names => platformDownloads(latestRelease, names))
      if (groups.every(group => !group)) throw new Error('No release packages')
      const missing = groups.indexOf(null)
      if (missing !== -1) {
        try {
          const history = await request(`${endpoint}?per_page=${historyLimit}`)
          groups[missing] = previousDownloads(history, platforms[missing], latestRelease)
        } catch { /* Keep the verified latest packages and the archive for the missing platform. */ }
      }
      const downloads = Object.freeze(Object.assign({}, fallback, ...groups))
      update({ status: groups.every(Boolean) ? 'ready' : 'partial', version: latestRelease.version, downloads })
    } catch {
      update({ status: 'fallback', version: null, downloads: fallback })
    } finally {
      clearTimeout(timer)
    }
  }
  void load()
})()
