// A classic script keeps the downloadable library functional on file:// too.
// The host supplies a game, never markup. The video is the only playback clock.
;(() => {
  const base = new URL('.', document.currentScript.src)
  const src = (path) => new URL(path, base).href
  const time = (seconds) =>
    Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
  let book
  async function lookup(id) {
    try {
      book ??= fetch(src('chapters.json')).then((response) => response.json())
      return (await book)[id]
    } catch {
      book = null
      return null
    }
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
      const dialog = (this.dialog = document.createElement('dialog'))
      dialog.className = 'film'
      dialog.setAttribute('aria-label', 'How to play')
      document.body.append(dialog)
      dialog.addEventListener('close', () => {
        if (dialog.open) return
        const video = dialog.querySelector('video')
        if (video) {
          video.pause()
          video.removeAttribute('src')
          video.load()
        }
        dialog.replaceChildren()
        dialog.onclick = dialog.oncancel = dialog.onkeydown = null
        this.onclose?.()
        this.onclose = null
      })
    }
    show(game, { muted = false, clock = false, onclose } = {}) {
      const dialog = this.dialog
      if (dialog.open) return
      this.onclose = onclose
      dialog.setAttribute('aria-label', 'How to play ' + game.name)
      dialog.innerHTML = `
        <div class="vp-stage">
          <div class="filmhead">
            <button class="vp-badge vp-glass" aria-expanded="false" aria-controls="vp-chapters"
              title="Chapters, rules and transcript (C)"><span></span>${icon('diamond-fill')}<span></span></button>
            <button class="vp-close vp-glass" data-do="stopFilm" aria-label="Close film" title="Close (Esc)">${icon('x')}</button>
          </div>
          <div class="vp-panel vp-glass">
            <div class="vp-name vp-reflow"></div>
            <div class="vp-visual"><div class="vp-crop"><video playsinline preload="auto"></video></div></div>
            <div class="vp-summary vp-reflow"></div>
            <div class="vp-copy vp-reflow"></div>
          </div>
          <div class="vp-bar vp-glass" role="group" aria-label="Playback controls">
            <button class="vp-play" aria-label="Play">${icon('play-fill')}${icon('pause-fill')}</button>
            <div class="vp-time"><span>0:00</span><span> / –:––</span></div>
            <button class="vp-sound" aria-label="Mute">${icon('speaker-high-fill')}${icon('speaker-slash-fill')}</button>
            <div class="vp-slider">
              <div class="vp-track"><div></div></div>
              <input type="range" min="0" max="1" step="any" value="0" aria-label="Seek" disabled>
            </div>
          </div>
          <div class="chapters vp-glass" id="vp-chapters" hidden>
            <nav aria-label="Video chapters"></nav>
            <details><summary>Transcript</summary></details>
            <details><summary>House rules</summary></details>
          </div>
          <div class="vp-error vp-glass" role="status" hidden>Film unavailable. <button>Retry</button></div>
        </div>`
      const $ = (s) => dialog.querySelector(s)
      const badge = $('.vp-badge'),
        menu = $('.chapters'),
        video = $('video'),
        play = $('.vp-play'),
        sound = $('.vp-sound'),
        range = $('input'),
        error = $('.vp-error'),
        panel = $('.vp-panel')
      const players = game.solo ? '1 player' : game.coop ? '2 players · Co-op' : '2 players'
      badge.firstElementChild.textContent = game.name
      badge.lastElementChild.textContent = players
      badge.setAttribute('aria-label', game.name + ', ' + players + '. Chapters, rules and transcript')
      $('.vp-name').textContent = game.name
      video.setAttribute('aria-label', game.name + ' narrated rules')
      $('.chapters details:last-child').append(element('p', game.rules))
      if (clock) $('.filmhead').append(element('p', 'Turn clock running'))
      let lesson,
        last = -1,
        buttons = [],
        preview = false,
        frameId
      // A blocked deep link poses the dealt setup as its poster. The first
      // deliberate Play should still include the narrator's opening sentence.
      const posterAt = 1.85
      const elapsedTime = () => (preview ? 0 : video.currentTime || 0)
      const seek = (seconds) => {
        preview = false
        video.currentTime = seconds
      }
      const start = () => {
        if (preview) seek(0)
        video.play().catch((reason) => {
          if (reason.name === 'NotAllowedError' && !video.currentTime && video.isConnected) {
            preview = true
            video.currentTime = posterAt
          }
          update()
        })
      }
      const toggle = () => (video.paused ? start() : video.pause())
      const more = (open) => {
        menu.hidden = !open
        badge.setAttribute('aria-expanded', String(open))
        if (open) {
          video.pause()
          ;(buttons[last] || menu.querySelector('summary')).focus()
        } else badge.focus()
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
        if (d) {
          range.disabled = !video.readyState
          range.max = d
          range.value = t
          range.setAttribute('aria-valuetext', time(t) + ' of ' + time(Math.round(d)))
          const elapsed = time(video.ended ? Math.round(d) : t),
            duration = ' / ' + time(Math.round(d))
          if ($('.vp-time span').textContent !== elapsed) $('.vp-time span').textContent = elapsed
          if ($('.vp-time span:last-child').textContent !== duration)
            $('.vp-time span:last-child').textContent = duration
          $('.vp-track div').style.width = Math.min(100, (t / d) * 100) + '%'
        }
        chapter(t)
      }
      // For tightly cropped portrait shots, switch framing with the decoded frame.
      const syncFrame = (_, frame) => {
        if (!video.isConnected || !dialog.open) return
        chapter(frame.mediaTime)
        frameId = video.requestVideoFrameCallback(syncFrame)
      }
      function setup(data) {
        if (!video.isConnected || !dialog.open) return
        if (!data?.summaries) {
          $('details').hidden = true
          return
        }
        lesson = data
        buttons = data.times.map((t, i) => {
          const button = element('button', ['Setup', 'Example', 'Outcome'][i])
          button.prepend(element('span', time(t) + ' '))
          button.onclick = () => {
            more(false)
            seek(t + 0.002)
            start()
            play.focus()
          }
          menu.querySelector('nav').append(button)
          $('details').append(element('p', data.parts[i]))
          return button
        })
        panel.classList.add('vp-ready')
        update()
      }
      function close() {
        if (frameId) video.cancelVideoFrameCallback(frameId)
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
        if (!menu.hidden && !menu.contains(e.target) && !badge.contains(e.target)) more(false)
      }
      dialog.onkeydown = (e) => {
        e.stopPropagation()
        if (e.metaKey || e.ctrlKey || e.altKey) return
        if (e.code === 'KeyC') {
          e.preventDefault()
          more(menu.hidden)
          return
        }
        if (!menu.hidden) return
        if (e.code === 'KeyM') video.muted = !video.muted
        else if (e.code === 'Space' && !e.target.closest('button,summary')) toggle()
        else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight')
          seek(
            Math.max(
              0,
              Math.min(video.duration || 0, elapsedTime() + (e.code === 'ArrowLeft' ? -5 : 5)),
            ),
          )
        else return
        e.preventDefault()
      }
      $('.vp-close').onclick = close
      badge.onclick = () => more(menu.hidden)
      play.onclick = toggle
      panel.onclick = () => {
        if (menu.hidden) toggle()
      }
      sound.onclick = () => {
        video.muted = !video.muted
      }
      range.oninput = () => {
        seek(Number(range.value))
        update()
      }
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
      video.onerror = () => {
        error.hidden = false
      }
      error.querySelector('button').onclick = () => {
        error.hidden = true
        video.load()
        start()
      }
      video.muted = muted
      dialog.showModal()
      dialog.focus({ preventScroll: true })
      if (game.parts) setup(game)
      else lookup(game.id).then(setup)
      video.src = src(encodeURIComponent(game.id) + '.mp4')
      frameId = video.requestVideoFrameCallback?.(syncFrame)
      update()
      start()
    }
  }
  window.VesperFilm = VesperFilm
})()
