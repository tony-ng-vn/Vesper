// Assemble a portable inspection album from browser captures. Keep the
// compressed bytes as captured, including ten full-resolution stills.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { rooms, setting, chapters } from '../public/plan.js'
const base = process.env.SHOTS || 'captures'
const data = (type, file) => 'data:' + type + ';base64,' + readFileSync(file).toString('base64')
const img = (path) => data('image/jpeg', join(base, path + '.jpg'))
const font = (id) => data('font/woff2', 'public/lessons/art/' + id + '.woff2')
const image = (file, alt) => '<img loading="lazy" alt="' + alt + '" src="' + img(file) + '">'
function tile(file, title, subtitle = '', size = '') {
  return (
    '<button class="work ' +
    size +
    '" type="button">' +
    image(file, title) +
    '<strong>' +
    title +
    '</strong><span>' +
    subtitle +
    '</span></button>'
  )
}
const captions = {
  cards: 'Gathered velvet and gilded panelling',
  library: 'Reading lamps, rolling ladders and the mezzanine',
  bids: 'Lockboxes and grilled wickets',
  sky: 'Suspended planets and brass annuli',
  horology: 'Blue steel, escapements and gold',
  garden: 'Green tile and lanterns',
  scribe: 'Scrolls in pitched bays',
  exile: 'The lower stair and concrete ribs',
  mint: 'A warm octagonal court',
  orangery: 'Glass ribs and a pleated canopy',
  promenade: 'The main garden entrance',
  death: 'Cold light through a steel lattice',
  workshop: 'Belts, rivets and drive wheels',
}
function compare(a, b, name, cls = '') {
  return (
    '<figure class="compare ' +
    cls +
    '"><div>' +
    image(a, 'Before') +
    image(b, 'After') +
    '<i></i><input aria-label="' +
    name +
    ' comparison" type="range" min="0" max="100" value="38"></div><figcaption><span>Before</span>' +
    name +
    '<span>After</span></figcaption></figure>'
  )
}
const views = [
  ['finish/house/garden', 'South Gardens', 'First-person arrival'],
  ['finish/house/inside', 'Inside the door', 'After walking under the clock'],
  ['finish/arch/gate', 'The threshold', 'Glass, iron, brick and brass'],
  ['finish/arch/loft', 'Looking up', 'Truss and canopy construction'],
  ['finish/arch/watch', 'Borrowed Time', 'The watch at the table'],
  ['finish/arch/opal', 'Opal Exchange', 'Gemstones in the Mint'],
]
const tables = [
  ['finish/perspective/after', 'At eye level', 'Crown &amp; Ash after the first reveal'],
  ['finish/perspective/restored', 'Recover a hand', 'Back at the same table after a graphics reset'],
  ['finish/wardrobe/room', 'The wardrobe', 'Eight combinations of mask and coat'],
  ['finish/wardrobe/far', 'A portrait in the house', 'Turn, pose and save the current view'],
  ['finish/life/actions', 'House actions', 'Seats, service, gestures and the organ'],
  ['cast/cast-light/01-crown', 'A second guest', 'A connected player at Crown &amp; Ash'],
  ['cast/cast-light/05-toast', 'At the hearth', 'A visitor raises a cup in the Living Quarters'],
  ['cast/cast-light/10-wave', 'The Bedchambers', 'Greeting a visitor from a seat'],

  ['finish/house/seat', 'Take a seat', 'Brass Balance'],
  ['finish/house/film', 'How to play', 'The teaching film inside the game'],
  ['finish/house/balance', 'Three pairs', 'A playable five-round question'],
  ['finish/house/solution', 'Private rehearsal', 'A fresh attempt with the recorded weights'],
  ['finish/review/table', 'Crown &amp; Ash', 'Choosing a rank'],
  ['finish/review/swap', 'What if?', 'Recalculate two rounds without changing the score'],
  ['finish/all-reviews/bells-desk', 'Borrowed Time', 'Silver time bids'],
  ['finish/all-reviews/gems-desk', 'Opal Exchange', 'The current lot and unspent balance'],
  ['finish/all-reviews/river-desk', 'Velvet River', 'Shared cards and the private hand'],
  ['finish/all-reviews/goats-desk', 'Bagh-Chal', 'A connected board'],
  ['finish/invitations/lobby', 'Invite a guest', 'Waiting for a named player'],
  ['finish/house/map', 'The floor plan', 'All twenty-one spaces'],
  ['finish/itinerary/residents', 'Meet the residents', 'Twelve practice partners'],
  ['finish/itinerary/talk0', 'A conversation', 'The resident at their own table'],
  ['finish/folio/journey1366', 'Three evenings', 'Choose a route through each season'],
  ['finish/itinerary/seal-3', 'The third seal', 'A completed nine-game journey'],
  ['finish/itinerary/results', 'Your record', 'Results after the ninth game'],
  ['finish/review/history', 'The archive', 'Personal results after a reload'],
  ['finish/all-reviews/stack-desk', 'High Ground', 'Layering pieces on a shared board'],
  ['finish/all-reviews/claim-desk', 'The Masquerade', 'Weighing an opponent’s public claim'],
]
const phones = [
  ['finish/perspective/chair-320', '320 pixels · one hand'],
  ['finish/life/reserved', 'Another guest has taken the chair'],
  ['finish/life/tea', 'At the counter'],
  ['finish/wardrobe/phone', 'A new coat'],

  ['finish/house:phone/film', 'Film'],
  ['finish/all-reviews/flags-play', 'The Embassy'],
  ['finish/all-reviews/scale-play', 'Brass Balance'],
  ['finish/all-reviews/bells-play', 'Borrowed Time'],
  ['finish/all-reviews/river-play', 'Velvet River'],
  ['finish/invitations/invite', 'Invitation'],
  ['finish/house:phone/retry', 'Try again'],
  ['finish/house:phone/solution', 'Explanation'],
  ['finish/itinerary/results-phone', 'Your record'],
  ['finish/folio/saved390', 'Saved tables'],
  ['finish/all-reviews/gems-play', 'Opal Exchange'],
  ['finish/review/review-phone', 'The timeline'],
]
const home = rooms
  .map((r) => [r, 'finish/sweep/' + r.id])
  .filter(([, path]) => existsSync(join(base, path + '.jpg')))
const output = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vesper · Inside the house</title>
<style>
@font-face{font-family:SerifText;src:url(${font('source-serif-4-latin-600-normal')})}
@font-face{font-family:UI;src:url(${font('inter-latin-400-normal')})}
*{box-sizing:border-box}body{margin:0;background:#110f0c;color:#f8ecd5;font:16px/1.55 UI,system-ui}
main,nav{max-width:1460px;margin:auto;padding-inline:5%}
nav{display:flex;align-items:center;justify-content:space-between;gap:2em;padding-block:22px;flex-wrap:wrap}
nav div{display:flex;gap:1.4em;flex-wrap:wrap}a{font-size:14px;text-decoration:none;color:#e4d9c4}a:hover,a:focus-visible{color:#ffd990}
h1,h2,h3,strong{font:normal clamp(29px,3.6vw,60px)/1.06 SerifText,serif;margin:0;letter-spacing:-.035em}
h1{font-size:clamp(42px,6vw,106px);margin:6px 0 18px}
h3{font-size:28px;letter-spacing:-.02em;margin:32px 0 22px}
p{max-width:700px;color:#c3b9a9;margin:.8em 0 1.7em;text-wrap:pretty}
small,nav b{font:normal 12px UI;letter-spacing:.2em;text-transform:uppercase;color:#e8bf77}
section{padding:clamp(36px,5vw,72px) 0;border-top:1px solid #ead39f2b}
.intro{padding-top:30px}.intro p{margin-bottom:32px}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:34px 24px}
.rooms{grid-template-columns:repeat(3,minmax(0,1fr))}.phone{grid-template-columns:repeat(4,minmax(0,1fr))}
button{cursor:pointer;color:inherit;padding:0;text-align:left;background:none;font:inherit;border:none}
button:focus-visible,input:focus-visible{outline:2px solid #facf87;outline-offset:3px}
img{width:100%;display:block;border-radius:7px}
.work{display:block;width:100%;align-self:start}.work img{transition:filter .24s}.work:hover img{filter:brightness(1.15)}
.work strong{display:block;margin:13px 0 3px;font-size:clamp(19px,2vw,28px);letter-spacing:-.014em}
.work span,figcaption span{font-size:13px;color:#b7ac9b}
.hero{margin-bottom:34px}.hero strong{display:inline-block;margin-right:14px}
.compare{margin:30px 0}.compare div{position:relative;--pos:38%}
.compare img+img{position:absolute;inset:0;clip-path:inset(0 0 0 var(--pos))}
.compare i{position:absolute;top:0;bottom:0;left:var(--pos);border-left:2px solid #fed192}
.compare i:before{position:absolute;content:'‹    ›';white-space:pre;left:0;top:50%;transform:translate(-51%,-50%);background:#23190bee;width:46px;height:46px;line-height:46px;text-align:center;border:1px solid #f0cc8c;border-radius:50%}
.compare input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:.001;cursor:ew-resize;touch-action:pan-y}
.compare div:focus-within{outline:2px solid #d8b479;outline-offset:5px}
figcaption{display:flex;justify-content:space-between;align-items:center;padding:12px 0;font:20px SerifText}
.duo{display:grid;grid-template-columns:2.25fr 1fr;gap:6%;align-items:start}
dialog{background:#090806;color:inherit;border:none;width:100vw;height:100dvh;max-width:none;max-height:none;padding:0}
dialog img{width:100%;height:100%;object-fit:contain;cursor:zoom-in}
dialog.zoom img{height:auto;width:auto;max-width:none;cursor:zoom-out}
dialog button{position:fixed;top:15px;right:19px;background:#17120de6;border:1px solid #dba85e;padding:10px 21px;border-radius:34px}
dialog .step{padding:0;width:44px;height:44px;top:calc(50% - 22px);text-align:center;font:25px SerifText}
dialog .previous{right:auto;left:19px}dialog.zoom .step{display:none}
dialog .caption{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);background:#140e09dc;border-radius:35px;padding:7px 18px;text-align:center;font:15px UI;color:#f0dbba;pointer-events:none;max-width:88%;width:max-content}
dialog.zoom .caption{display:none}
footer{border-top:1px solid #ead39f2b;margin-bottom:3em;font-size:13px;color:#cdbfa9}
details{padding-block:10px}summary{cursor:pointer}pre{white-space:pre-wrap}
@media(max-width:730px){.grid,.duo{grid-template-columns:1fr}.duo{gap:0}.duo .compare:last-child{width:75%;margin:auto}.rooms,.phone{grid-template-columns:1fr 1fr;gap:24px 13px}nav{gap:16px}nav div{gap:1em}.work span{display:block}figcaption{font-size:16px}.work strong{font-size:19px}}
</style>
<nav><b>Vesper ◆ 2.4</b><div><a href="#walk">The walk</a><a href="#compare">Before &amp; after</a><a href="#rooms">Rooms</a><a href="#tables">Tables</a><a href="#phone">Phone</a></div></nav>
<main>
<section class="intro"><h1>Inside the house</h1><p>Three seasons of play under one roof. The ten opening views come from the game at 3840 × 2160. Open a still, then tap to zoom or use the arrow keys to explore.</p>
${tile('finish/four/approach', 'The south approach', '4K · South Gardens', 'hero')}
${tile('finish/four/organ', 'Beneath the nave', '4K · The Orangery · Season 1', 'hero')}
<div class="grid">${tile('finish/four/clock', 'The suspended clock', '4K · Clock Court · Season 2')}
${tile('finish/four/mint', 'The lantern', '4K · The Mint · Season 3')}
${tile('finish/four/arena', 'The monumental clock', '4K · Grand Arena')}
${tile('finish/four/lounge', 'At the hearth', '4K · Living Quarters')}
${tile('finish/four/dorm', 'Bed alcoves', '4K · Bedchambers')}
${tile('finish/four/library', 'The reading room', '4K · The Library')}
${tile('finish/four/kitchen', 'Copper and oak', '4K · The Refectory')}
${tile('finish/four/council', 'Behind the screens', '4K · Private Council')}</div></section>
<section id="walk"><small>01 &nbsp; / &nbsp; Arrival</small><h2>The walk to a table</h2><p>The path crosses the fountain court and continues through the clock arch. The other rooms stay in view through the open doors.</p>
<div class="grid">${views.map((v) => tile(...v)).join('')}</div></section>
<section id="compare"><small>02 &nbsp; / &nbsp; Earlier builds</small><h2>Before &amp; after</h2><p>Drag the gold line or focus it and use the arrow keys. The desktop and phone hands come from live games. The prize order and opponents can vary.</p>
<div class="duo">${[1280, 390].map((w) => compare('original/stability/hand-' + w, 'finish/stability/hand-' + w, w === 1280 ? 'Desktop' : 'Phone')).join('')}</div>
${[
  ['home', 'Living Quarters'],
  ['dorm-bed', 'Bedchambers'],
  ['kitchen', 'The Refectory'],
  ['library-door', 'The Library'],
  ['council-door', 'Private Council'],
]
  .map(([id, label]) => compare('rooms/before/' + id, 'finish/domestic/' + id, label))
  .join('')}</section>
<section id="rooms"><small>03 &nbsp; / &nbsp; House catalogue</small><h2>Twenty-one places</h2>
${chapters
  .map(
    (chapter, k) =>
      '<h3>Season ' +
      (k + 1) +
      ' · ' +
      chapter +
      '</h3><div class="grid rooms">' +
      home
        .filter(([r]) => setting(r.id).season === k + 1)
        .map(([r, file]) => tile(file, r.name, captions[r.id] || r.roman))
        .join('') +
      '</div>',
  )
  .join('')}</section>
<section id="tables"><small>04 &nbsp; / &nbsp; At the table</small><h2>From lessons to decisions</h2><p>Public controls take you through the garden route, five questions and a private retry. The catalogue checks use a test shortcut to reach each seat and play through the normal buttons.</p><div class="grid">${tables.map((v) => tile(...v)).join('')}</div></section>
<section id="phone"><small>05 &nbsp; / &nbsp; Small screens</small><h2>Play in portrait</h2><p>Chromium phone-sized viewports. The initial hands use examples dealt by the server rules. The invitation, film and review come from complete browser sessions.</p><div class="grid phone">${phones.map((v) => tile(...v)).join('')}</div></section>
<footer><p>Vesper 2.4 · Software WebGL in Chromium. The 4K stills show the detail available once the camera stops. Travel uses a smaller render buffer.</p>
<details><summary>Typeface licenses</summary><pre>${['inter', 'source-serif-4'].map((f) => readFileSync('public/lessons/art/' + f + '-LICENSE.txt', 'utf8').replaceAll('<', '&lt;')).join('\n')}</pre></details></footer>
</main>
<dialog aria-label="Full-size capture"><img alt=""><button>Close</button><button class="step previous" aria-label="Previous image">‹</button><button class="step next" aria-label="Next image">›</button><span class="caption" aria-live="polite"></span></dialog>
<script>
const box=document.querySelector('dialog'),photo=box.querySelector('img')
const works=Array.from(document.querySelectorAll('.work'))
let active=0
function show(index){
  active=(index+works.length)%works.length
  const el=works[active]
  photo.src=el.querySelector('img').src
  photo.alt=el.querySelector('strong').textContent
  box.querySelector('.caption').textContent=photo.alt+' · '+(active+1)+' / '+works.length
  box.classList.remove('zoom')
  if(!box.open) box.showModal()
  box.scrollTo(0,0)
}
works.forEach((el,i)=>el.onclick=()=>show(i))
box.querySelector('button').onclick=()=>box.close()
box.querySelector('.previous').onclick=()=>show(active-1)
box.querySelector('.next').onclick=()=>show(active+1)
box.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    show(active+(e.key==='ArrowLeft'?-1:1))
  }
}
photo.onclick=e=>{
  if(box.classList.contains('zoom')){box.classList.remove('zoom');box.scrollTo(0,0);return}
  const w=photo.naturalWidth,h=photo.naturalHeight,s=Math.min(innerWidth/w,innerHeight/h)
  const x=(e.clientX-innerWidth/2)/s+w/2,y=(e.clientY-innerHeight/2)/s+h/2
  if(x<0||y<0||x>w||y>h)return
  box.classList.add('zoom')
  box.scrollTo(x-e.clientX,y-e.clientY)
}
document.querySelectorAll('.compare input').forEach(el=>el.oninput=()=>el.parentElement.style.setProperty('--pos',el.value+'%'))
</script></html>`
writeFileSync(process.argv[2] || 'docs/House.html', output)
