// A classic script keeps the downloadable library functional on file:// too.
// The host supplies a game, never markup. The video is the only playback clock.
;(() => {
  const base = new URL('.', document.currentScript.src)
  const src = (path) => new URL(path, base).href
  const time = (seconds) =>
    Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
  const rates = [0.5, 0.75, 1, 1.25]
  let book
  async function loadBook() {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    try {
      const response = await fetch(src('chapters.json'), { signal: controller.signal })
      if (!response.ok) return null
      return await response.json()
    } finally {
      clearTimeout(timeout)
    }
  }
  async function lookup(id) {
    const pending = (book ??= loadBook())
    const data = (await pending.catch(() => null))?.[id]
    if (
      data &&
      ['parts', 'times', 'summaries', 'framing'].every(
        (key) => Array.isArray(data[key]) && data[key].length === 3,
      ) &&
      data.times.every(Number.isFinite) &&
      data.framing.every((n) => Number.isFinite(n) && n > 0)
    )
      return data
    if (book === pending) book = null
    return null
  }
  function element(tag, text) {
    const el = document.createElement(tag)
    el.textContent = text
    return el
  }
  function icon(name) {
    return '<img alt="" draggable="false" src="' + src('art/' + name + '.svg') + '">'
  }
  class VesperFilm {
    constructor() {
      // Remember only an explicit choice, for the lifetime of this player.
      this.rate = 1
      const dialog = (this.dialog = document.createElement('dialog'))
      dialog.className = 'film'
      dialog.setAttribute('aria-label', 'How to play')
      document.body.append(dialog)
      dialog.addEventListener('close', () => {
        if (dialog.open) return
        this.release?.()
        this.release = null
        dialog.replaceChildren()
        dialog.onclick = dialog.oncancel = dialog.onkeydown = null
        this.onclose?.()
        this.onclose = null
      })
    }
    show(game, { muted = false, clock = false, onclose } = {}) {
      const dialog = this.dialog
      if (dialog.open) return
      this.release?.()
      this.onclose = onclose
      dialog.setAttribute('aria-label', 'How to play ' + game.name)
      dialog.innerHTML = `
        <div class="vp-stage">
          <div class="filmhead">
            <button class="vp-badge vp-glass" aria-expanded="false" aria-controls="vp-chapters"
              aria-keyshortcuts="C" title="Chapters, speed, rules and keyboard shortcuts (C)"><span></span>${icon('diamond-fill')}<span></span></button>
            <button class="vp-close vp-glass" data-do="stopFilm" aria-label="Close film" aria-keyshortcuts="Escape" title="Close (Esc)">${icon('x')}</button>
          </div>
          <div class="vp-panel vp-glass">
            <div class="vp-name vp-reflow"></div>
            <div class="vp-visual"><div class="vp-crop"><video playsinline preload="auto"></video></div></div>
            <div class="vp-summary vp-reflow"></div>
            <div class="vp-copy vp-reflow"></div>
          </div>
          <div class="vp-bar vp-glass" role="group" aria-label="Playback controls">
            <button class="vp-play" aria-keyshortcuts="Space" aria-label="Play">${icon('play-fill')}${icon('pause-fill')}</button>
            <div class="vp-time"><span>0:00</span><span> / –:––</span><div class="vp-current-rate" hidden></div></div>
            <button class="vp-sound" aria-keyshortcuts="M" aria-label="Mute">${icon('speaker-high-fill')}${icon('speaker-slash-fill')}</button>
            <div class="vp-slider">
              <div class="vp-track"><div></div></div>
              <input type="range" min="0" max="1" step="any" value="0" aria-label="Seek" disabled
                title="Seek 5 seconds with ← or →. Hold Shift for 1 second."
                aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home End">
            </div>
          </div>
          <div class="chapters vp-glass" id="vp-chapters" role="region" aria-label="Film guide" hidden>
            <nav aria-label="Video chapters"></nav>
            <div class="vp-guide-error" hidden>
              <span role="status"></span><button hidden>Retry chapters</button>
            </div>
            <div class="vp-rates" role="radiogroup" aria-label="Playback speed">
              <span>Speed</span>
              ${rates
                .map(
                  (rate) => `<label>
                <input type="radio" name="vp-rate" value="${rate}" aria-label="${rate} times speed">
                <span>${rate}×</span>
              </label>`,
                )
                .join('')}
            </div>
            <details class="vp-transcript" hidden><summary>Transcript</summary></details>
            <details class="vp-rules"><summary>House rules</summary></details>
            <details class="vp-keys">
              <summary>Keyboard shortcuts</summary>
              <dl>
                <dt>Play or pause</dt><dd>Space</dd>
                <dt>Mute or unmute</dt><dd>M</dd>
                <dt>Seek 5 seconds</dt><dd>← / →</dd>
                <dt>Seek 1 second</dt><dd>Shift + ← / →</dd>
                <dt>Start or end</dt><dd>Home / End</dd>
                <dt>Chapters and speed</dt><dd>C</dd>
                <dt>Shortcuts</dt><dd>?</dd>
                <dt>Close</dt><dd>Esc</dd>
              </dl>
            </details>
            <button class="vp-return">Back to film</button>
          </div>
          <div class="vp-error vp-glass" hidden>
            <span role="status"></span>
            <button class="vp-retry">Retry film</button>
            <button class="vp-read">Read rules</button>
          </div>
        </div>`
      const $ = (s) => dialog.querySelector(s)
      const badge = $('.vp-badge'),
        menu = $('.chapters'),
        video = $('video'),
        play = $('.vp-play'),
        sound = $('.vp-sound'),
        range = $('.vp-slider input'),
        speed = $('.vp-current-rate'),
        choices = $('.vp-rates'),
        keys = $('.vp-keys'),
        bar = $('.vp-bar'),
        guide = $('.vp-guide-error'),
        error = $('.vp-error'),
        panel = $('.vp-panel')
      const players = game.solo ? '1 player' : game.coop ? '2 players · Co-op' : '2 players'
      if (game.coop) badge.classList.add('vp-coop')
      badge.firstElementChild.textContent = game.name
      badge.lastElementChild.textContent = players
      badge.setAttribute(
        'aria-label',
        game.name + ', ' + players + '. Chapters, speed, rules, transcript and shortcuts',
      )
      $('.vp-name').textContent = game.name
      video.setAttribute('aria-label', game.name + ' narrated rules')
      $('.vp-rules').append(element('p', game.rules))
      if (clock) $('.filmhead').append(element('p', 'Turn clock running'))
      const showRate = () => {
        const rate = video.playbackRate
        speed.hidden = rate === 1
        speed.textContent = rate + '×'
        for (const input of choices.querySelectorAll('input'))
          input.checked = Number(input.value) === rate
      }
      video.addEventListener('ratechange', showRate)
      choices.onchange = (e) => {
        const rate = Number(e.target.value)
        if (!rates.includes(rate)) return
        video.defaultPlaybackRate = video.playbackRate = this.rate = rate
        showRate()
      }
      let lesson,
        origin,
        last = -1,
        buttons = [],
        preview = false,
        problem = '',
        stall,
        scrub,
        pending,
        nextPreview = 0,
        frameId
      this.release = () => {
        clearTimeout(stall)
        clearTimeout(scrub)
        if (frameId != null) video.cancelVideoFrameCallback(frameId)
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
      // A slow stream can still recover. Leave it playing unless the viewer
      // asks to retry. The rules remain available even when both requests fail.
      function report(message = '') {
        clearTimeout(stall)
        stall = null
        problem = message
        error.hidden = !problem || !menu.hidden
        error.querySelector('span').textContent = message
      }
      function watching() {
        if (stall || problem || !video.isConnected || !dialog.open) return
        stall = setTimeout(() => {
          stall = null
          if (video.readyState < 2 || (!video.paused && video.readyState < 3))
            report('Still loading the film…')
        }, 12000)
      }
      // A blocked deep link poses the dealt setup as its poster. The first
      // deliberate Play should still include the narrator's opening sentence.
      const posterAt = 1.85
      const frameTime = () => (preview ? 0 : video.currentTime || 0)
      const elapsedTime = () => pending ?? frameTime()
      const seek = (seconds) => {
        clearTimeout(scrub)
        pending = null
        preview = false
        video.currentTime = seconds
      }
      const finishScrub = () => {
        if (pending != null && dialog.open && video.isConnected && !video.error) {
          seek(pending)
          update()
        }
      }
      const start = (at) => {
        at ??= pending
        if (video.error || problem) {
          at ??= elapsedTime()
          report()
          video.defaultMuted = video.muted
          video.load()
        }
        if (preview || at != null) seek(at || 0)
        watching()
        video.play().catch((reason) => {
          if (reason.name === 'NotAllowedError' && !video.currentTime && video.isConnected) {
            preview = true
            video.currentTime = posterAt
          }
          update()
        })
      }
      const toggle = () => (video.paused ? start() : video.pause())
      const toggleSound = () => {
        video.defaultMuted = video.muted = !video.muted
      }
      // WebKit can drop an explicit mute when the decoder comes online,
      // even with the muted attribute. Never force audio on.
      video.addEventListener('loadedmetadata', () => {
        if (video.defaultMuted && !video.muted) video.muted = true
      })
      for (const section of menu.querySelectorAll('details')) {
        // A summary near the fold can otherwise open all of its text off-screen.
        section.ontoggle = () => {
          if (section.open && !menu.hidden) menu.scrollTop = section.offsetTop - 8
        }
      }
      const more = (open, source = document.activeElement) => {
        if (open) origin = source?.closest('button,input') || play
        menu.hidden = !open
        bar.inert = panel.inert = open
        error.hidden = open || !problem
        badge.setAttribute('aria-expanded', String(open))
        if (open) {
          video.pause()
          finishScrub()
          const current =
            buttons[last] || choices.querySelector('input:checked') || choices.querySelector('input')
          current.focus()
        } else {
          const visible = origin?.isConnected && !origin.disabled && !origin.closest('[hidden],[inert]')
          ;(visible ? origin : play).focus()
        }
      }
      function chapter(at) {
        if (!lesson) return
        const index = Math.max(
          0,
          lesson.times.findLastIndex((t) => t <= at + 0.001),
        )
        if (index === last) return
        last = index
        buttons.forEach((item, i) => item.setAttribute('aria-current', String(index === i)))
        $('.vp-summary').textContent = lesson.summaries[index]
        $('.vp-copy').textContent = lesson.parts[index]
        panel.style.setProperty('--zoom', 1516 / lesson.framing[index])
      }
      function update(event) {
        if (!video.isConnected || !dialog.open) return
        if (
          preview &&
          (!video.paused || (event?.type === 'seeked' && Math.abs(video.currentTime - posterAt) > 0.02))
        )
          preview = false
        const t = elapsedTime(),
          d = Number.isFinite(video.duration) ? video.duration : lesson?.duration || 0
        play.dataset.playing = String(!video.paused)
        play.title = (video.ended ? 'Replay' : video.paused ? 'Play' : 'Pause') + ' (Space)'
        play.setAttribute('aria-label', play.title.split(' ')[0])
        sound.dataset.muted = String(video.muted)
        sound.title = (video.muted ? 'Unmute' : 'Mute') + ' (M)'
        sound.setAttribute('aria-label', video.muted ? 'Unmute' : 'Mute')
        range.disabled = !d || !video.readyState || !!video.error
        if (d) {
          range.max = d
          range.value = t
          const elapsed = time(video.ended && pending == null ? Math.round(d) : t),
            duration = ' / ' + time(Math.round(d))
          range.setAttribute('aria-valuetext', elapsed + ' of ' + time(Math.round(d)))
          if ($('.vp-time span').textContent !== elapsed) $('.vp-time span').textContent = elapsed
          if ($('.vp-time span:last-of-type').textContent !== duration)
            $('.vp-time span:last-of-type').textContent = duration
          $('.vp-track div').style.width = Math.min(100, (t / d) * 100) + '%'
        }
        if (!video.seeking || last < 0) chapter(frameTime())
      }
      // For tightly cropped portrait shots, switch framing with the decoded frame.
      const syncFrame = (_, frame) => {
        if (!video.isConnected || !dialog.open) return
        chapter(frame.mediaTime)
        frameId = video.requestVideoFrameCallback(syncFrame)
      }
      function setup(data) {
        if (!video.isConnected || !dialog.open) return
        guide.hidden = true
        $('.vp-transcript').hidden = false
        lesson = data
        buttons = data.times.map((t, i) => {
          const button = element('button', ['Setup', 'Example', 'Outcome'][i])
          button.prepend(element('span', time(t) + ' '))
          button.onclick = () => {
            more(false)
            start(t + 0.002)
            play.focus()
          }
          menu.querySelector('nav').append(button)
          $('.vp-transcript').append(element('p', data.parts[i]))
          return button
        })
        panel.classList.add('vp-ready')
        update()
      }
      const retryGuide = guide.querySelector('button')
      async function loadGuide() {
        if (retryGuide.getAttribute('aria-disabled') === 'true') return
        const message = guide.querySelector('span')
        guide.hidden = false
        retryGuide.setAttribute('aria-disabled', 'true')
        message.textContent = 'Loading chapters…'
        const data = await lookup(game.id)
        if (!video.isConnected || !dialog.open) return
        retryGuide.removeAttribute('aria-disabled')
        if (data) {
          const focused = document.activeElement === retryGuide
          setup(data)
          if (focused && !menu.hidden) buttons[last]?.focus()
        } else {
          message.textContent = 'Chapters unavailable.'
          retryGuide.hidden = false
        }
      }
      retryGuide.onclick = loadGuide
      function close() {
        video.pause()
        dialog.close()
      }
      dialog.oncancel = (e) => {
        e.preventDefault()
        if (menu.hidden) close()
        else more(false)
      }
      dialog.onclick = (e) => {
        e.stopPropagation()
        if (dialog.open && !menu.hidden && !menu.contains(e.target) && !badge.contains(e.target))
          more(false)
      }
      dialog.onkeydown = (e) => {
        e.stopPropagation()
        if (e.metaKey || e.ctrlKey || e.altKey) return
        if (e.repeat && (e.key === '?' || ['Space', 'Enter', 'KeyC', 'KeyM'].includes(e.code))) {
          e.preventDefault()
          return
        }
        if (e.key === '?') {
          e.preventDefault()
          if (menu.hidden) more(true)
          keys.open = true
          keys.querySelector('summary').focus()
          return
        }
        if (e.code === 'KeyC') {
          e.preventDefault()
          more(menu.hidden)
          return
        }
        if (!menu.hidden) return
        if (e.code === 'KeyM') toggleSound()
        else if (e.code === 'Space' && !e.target.closest('button,summary')) toggle()
        else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)) {
          const end = Number.isFinite(video.duration) ? video.duration : lesson?.duration || 0
          const delta = (e.shiftKey ? 1 : 5) * (e.code === 'ArrowLeft' ? -1 : 1)
          const target = e.code === 'Home' ? 0 : e.code === 'End' ? end : elapsedTime() + delta
          seek(Math.max(0, Math.min(end, target)))
          update()
        } else return
        e.preventDefault()
      }
      $('.vp-close').onclick = close
      badge.onclick = () => more(menu.hidden, badge)
      $('.vp-return').onclick = () => {
        more(false)
        play.focus()
      }
      play.onclick = toggle
      panel.onclick = () => {
        if (menu.hidden) toggle()
      }
      sound.onclick = toggleSound
      // Move the thumb immediately. Decode previews at the films' 12 fps
      // when buffered, avoiding a new range request at every touch sample.
      // Commit exactly on release, keyboard focus change or a short rest.
      range.oninput = () => {
        pending = Number(range.value)
        clearTimeout(scrub)
        const now = performance.now()
        if (!video.seeking && now >= nextPreview) {
          const buffered = video.buffered
          for (let i = 0; i < buffered.length; i++) {
            if (pending >= buffered.start(i) && pending <= buffered.end(i)) {
              nextPreview = now + 1000 / 12
              return finishScrub()
            }
          }
        }
        scrub = setTimeout(finishScrub, 360)
        update()
      }
      range.onchange = range.onblur = finishScrub
      for (const event of [
        'timeupdate',
        'play',
        'playing',
        'pause',
        'durationchange',
        'loadeddata',
        'ended',
        'volumechange',
        'seeked',
      ])
        video.addEventListener(event, update)
      video.onwaiting = video.onstalled = watching
      video.oncanplay = video.onplaying = () => report()
      video.onerror = () => {
        video.pause()
        report('Film unavailable.')
        update()
      }
      $('.vp-retry').onclick = () => {
        start()
        play.focus()
      }
      $('.vp-read').onclick = (e) => {
        e.stopPropagation()
        more(true, play)
        $('.vp-rules').open = true
        $('.vp-rules summary').focus()
      }
      video.defaultMuted = video.muted = muted
      dialog.showModal()
      dialog.focus({ preventScroll: true })
      if (game.parts) setup(game)
      else loadGuide()
      video.src = src(encodeURIComponent(game.id) + '.mp4')
      video.defaultPlaybackRate = video.playbackRate = this.rate
      showRate()
      frameId = video.requestVideoFrameCallback?.(syncFrame)
      update()
      start()
    }
  }
  window.VesperFilm = VesperFilm
})()
