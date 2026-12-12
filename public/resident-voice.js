// Everyone can read the text immediately. Only an explicit request loads
// a voice, and a slow request must not speak over the next conversation.
export function residentVoice(level, createAudio = () => new Audio(), speaking) {
  let current
  const stop = () => current?.('Listen again', 'Voice stopped.')
  function attach(npc, panel) {
    stop()
    const button = panel.querySelector('.resident-listen')
    const label = button.querySelector('span')
    const status = button.nextElementSibling
    function show(action, message) {
      label.textContent = action
      status.textContent = message
      button.disabled = !(level() > 0)
      if (button.disabled) label.textContent = 'Sound off'
    }
    show('Listen', '')
    button.onclick = () => {
      if (current) return stop()
      const volume = level()
      if (!(volume > 0)) return show('Listen', 'Game sounds are off.')
      let clip,
        active = false
      // A cancelled or buffering line must never leave the house quiet.
      function focus(on) {
        if (current !== finish || on === active) return
        active = on
        speaking?.(on)
      }
      function finish(action, message) {
        if (current !== finish) return
        focus(false)
        current = null
        if (clip) {
          clip.onplaying = clip.onwaiting = clip.onpause = clip.onerror = clip.onended = null
          clip.pause()
          clip.removeAttribute('src')
          clip.load()
        }
        show(action, message)
      }
      current = finish
      const failed = () => finish('Retry audio', 'Voice unavailable. The full hint is shown above.')
      try {
        clip = createAudio()
        clip.volume = Math.min(1, volume)
        clip.onplaying = () => {
          focus(true)
          if (current === finish) show('Stop', npc.name + ' is speaking.')
        }
        clip.onwaiting = clip.onpause = () => focus(false)
        clip.onended = () => finish('Replay', 'End of hint.')
        clip.onerror = failed
        show('Cancel', 'Loading ' + npc.name + '’s voice.')
        clip.src = '/materials/voices/' + npc.id + '.mp3'
        clip.play()?.catch(failed)
      } catch {
        failed()
      }
    }
  }
  return { attach, stop }
}
