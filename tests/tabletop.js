// Inspect the normal renderer with private projections produced by the engine.
// Helpers only live in this Playwright session. Use a disposable local server.
import { catalog, start, view, play, active } from '../server/games.js'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/tables'
mkdirSync(dir, { recursive: true })
let seed = 59622
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
// TOUCH=1 SIZES=320x568,375x667,390x844,430x932,844x390 node tests/tabletop.js
const touch = process.env.TOUCH === '1'
const solos = new Set(catalog().filter((g) => g.solo).map((g) => g.id))
const page = await browser.newPage({ reducedMotion: 'reduce', isMobile: touch, hasTouch: touch })
const errors = []
const shots = new Set(process.argv.slice(2))
const jobs = []
function add(s, step, seat = 0, patch = {}) {
  const m = structuredClone({ ...view(s, seat), key: s.id + 'test', ...patch })
  if (touch && m.names.length === 2 && !solos.has(s.id) && !step.startsWith('legacy'))
    m.portraits ??= [0, 2]
  jobs.push({ m, step })
}
for (const { id, solo } of catalog()) {
  const s = start(id, ['Alexandra', 'Montgomery'])
  add(s, 'start')
  if (view(s, 0).memorize) add(s, 'flop')
  if (id==='stock') {
    const last=structuredClone(s)
    while(last.round<9){assert(play(last,0,'0'));assert(play(last,1,'1'))}
    add(last,'closing')
    assert(play(last,0,'0'))
    add(last,'last-seal')
  }
  if (s.turn === -1) {
    assert.ok(play(s, 0, view(s, 0).actions[0].id))
    add(s, 'sealed')
  }
  let moves = 0
  for (; !s.over && moves < (id === 'crown' ? 50 : 9); moves++) {
    let i = active(s, 0) ? 0 : 1
    const acts = view(s, i).actions.filter((a) => !['back', 'reset', 'shuffle', 'undo'].includes(a.id))
    assert.ok(acts.length, id)
    assert.ok(play(s, i, acts[Math.floor(Math.random() * acts.length)].id))
    if (s.over) break
  }
  if (!s.over) add(s, 'mid', active(s, 0) ? 0 : active(s, 1) ? 1 : 0)
  if (s.over || id === 'crown')
    add(s, 'end', 0, solo ? {} : { rematch: { online: true, requested: false, offered: true } })
}
{
  const s = start('crown', [
    'Alexandra',
    'Prometheus the Wise',
    'Cassiopeia',
    'Archibald',
    'Chantal',
    'Marjorie',
    'Andre',
    'Catherine',
  ])
  add(s, 'group', 5)
  add(s, 'guests', 5, { portraits: [1, 1, 3, 0, null, 7, 4, null] })
  for (let i = 0; i < 8; i++) {
    assert.ok(play(s, i, String(1 + (i % 7))))
  }
  add(s, 'group2', 5)
  add(s, 'auto', 5, { auto: true })
  for (let r = 1; r < 7; r++)
    for (let i = 0; i < 8; i++) assert.ok(play(s, i, String(1 + ((i + r) % 7))))
  assert.ok(s.over)
  add(s, 'group-end', 5)
}
{
  const s = start('crown', ['Alexandra', 'Montgomery'])
  for (let i = 1; i <= 7; i++) {
    if (s.pots[i - 1] < 0 && i < 7) add(s, 'embers')
    assert.ok(play(s, 0, String(i)))
    assert.ok(play(s, 1, String(i)))
  }
  assert.equal(s.winner, -1)
  add(s, 'tie')
  add(s, 'timeout', 0, { summary: 'Both turns timed out' })
  add(s, 'offline', 0, { rematch: { online: false, offered: false, requested: false } })
  add(s, 'cancel', 0, { rematch: { online: true, offered: false, requested: true } })
}
{
  const s = start('veil', ['Alexandra', 'Montgomery'])
  s.botSeats = [true, false]
  s.declaration = 2
  add(s, 'declaration', 1)
}
{
  const s = start('five', ['Alexandra', 'Montgomery'])
  for (let i = 0; i < 9; i++) assert.ok(play(s, i % 2, String((i % 2) * 11 + Math.floor(i / 2))))
  assert.equal(s.winner, 0)
  add(s, 'line')
}
{
  const s = start('dice', ['Alexandra', 'Montgomery'])
  s.d[0] = [1, 2, 3, 4]
  add(s, 'pips')
  s.d[0] = [5, 6, 1, 3]
  add(s, 'more-pips')
}
{
  const s = start('doubt', ['Alexandra', 'Montgomery'])
  assert.ok(play(s, 0, '1'))
  add(s, 'raise', 1)
}
{
  const s = start('stack', ['Alexandra', 'Montgomery'])
  for (const k of [0, 0, 1, 1, 0, 2, 1, 24]) assert.ok(play(s, s.turn, String(k)))
  add(s, 'two-anchors')
  assert.ok(play(s, 0, '2'))
  add(s, 'guarded', 1)
  assert.ok(play(s, 1, '3'))
  add(s, 'finish')
}
{
  const s = start('formula', ['Alexandra', 'Montgomery'])
  add(s, 'claim')
  assert.ok(play(s, 0, 'pair' + s.offers[0]))
  add(s, 'sealed-pair')
  assert.ok(play(s, 1, 'pair' + s.offers[1]))
  for (const [key, step] of [
    ['0', 'operator'],
    ['×', 'choice'],
    ['0', 'operator2'],
    ['+', 'choice2'],
    ['0', 'bank'],
  ]) {
    assert.ok(play(s, 0, key))
    add(s, step)
  }
}
{
  const s = start('oracle', ['Alexandra', 'Montgomery'])
  assert.ok(play(s, 0, 'q1'))
  add(s, 'asked')
  assert.ok(play(s, 1, 'q0'))
  add(s, 'narrow')
}
{
  const s = start('claim', ['Alexandra', 'Montgomery'])
  s.h[0] = [1]
  add(s, 'all')
  assert.ok(play(s, 0, '9'))
  add(s, 'challenge', 1)
}
for (const id of ['race', 'risk', 'draw', 'twenty']) {
  const s = start(id, ['Alexandra', 'Montgomery'])
  // Longest likely hand is needed for a narrow phone, even with a test
  // seed that would usually end the turn early. Keep the real renderer.
  s.rolls = Array.from({ length: id === 'risk' ? 7 : id === 'draw' ? 8 : 10 }, (_, k) =>
    id === 'race' ? 2 : id === 'draw' ? k + 1 : 1 + (k % 2),
  )
  s.pot = s.rolls.reduce((a, b) => a + b, 0)
  add(s, 'long')
}
{
  const s = start('stairs', ['Alexandra', 'Montgomery'])
  for (let rank = 1; rank <= 8; rank++) {
    assert.ok(play(s, 0, String(rank)))
    assert.ok(play(s, 1, String((rank % 8) + 1)))
  }
  assert.equal(s.winner, 0)
  add(s, 'first-seat')
  add(s, 'second-seat', 1)
  add(s, 'timeout-seat', 1, { summary: 'Turn timed out' })
}
{
  const s = start('formula', ['Alexandra', 'Montgomery'])
  assert.ok(play(s, 0, 'pair' + s.offers[0]))
  assert.ok(play(s, 1, 'pair' + s.offers[1]))
  s.h[0] = [1, 3, 3, 7, 7]
  add(s, 'duplicates')
}
for (const id of ['oracle', 'relay', 'mill']) {
  const s = start(id, ['Alexandra', 'Montgomery'])
  add(s, 'waiting', 1)
}
{
  const s = start('crown', ['Alexandra', 'Montgomery'])
  s.pots = [3, -4, 5, -2, 2, 1, 4]
  for (let round = 0; round < 4; round++) {
    assert.ok(play(s, 0, String([7, 3, 1, 2][round])))
    assert.ok(play(s, 1, String([5, 3, 6, 7][round])))
  }
  add(s, 'played', 1)
  add(s, 'portraits', 1, { portraits: [0, 2] })
  add(s, 'legacy', 1, { awards: undefined })
}
for (const ties of [true, false]) {
  const s = start('dice', ['The Lord Chancellor', 'Montgomery'])
  for (let i = 0; i < 5; i++) {
    s.d = [[4, 5, 6, 1], ties ? [6, 5, 4, 1] : [6, 5, 5, 1]]
    assert.ok(play(s, 0, '3'))
    if (i === 4 && !ties) add(s, 'legacy-seal', 0, { kept: undefined })
    assert.ok(play(s, 1, '3'))
  }
  assert.ok(s.over)
  add(s, ties ? 'tied' : 'opponent', 1)
  if (!ties) add(s, 'legacy', 1, { key: 'restored-dice', trios: undefined })
}
{
  const saved = seed
  const s = start('crown', ['Iris', 'Juno', 'Mara', 'Edda'])
  seed = saved
  s.pots = [3, -4, 5, -2, 2, 1, 4]
  for (const [i, card] of [3, 6, 2, 6].entries()) assert.ok(play(s, i, String(card)))
  assert.equal(s.reveal.winner, -1)
  assert.ok(play(s, 2, '7'))
  add(s, 'burned', 1)
}
// Exercise a ten on a multi-index traditional face and at every position size.
for (const id of ['river', 'memory']) {
  const s = start(id, ['Alexandra', 'Montgomery'])
  const front = [5, 6, 8, 9, 22, 35, 48, 11, 12]
  s.deck = [...front, ...s.deck.filter((n) => !front.includes(n))]
  add(s, 'ten')
}
{
  const s = start('cube', ['Alexandra', 'Montgomery'])
  s.course = { at: [0, 0], dice: [263, 541], gold: [1, 9] }
  add(s, 'double')
  for (const [a, b] of [[1, 1], [6, 2], [7, 7], [8, 8], [9, 13], [14, 18], [19, 19], [24, 24]]) {
    assert.ok(play(s, 0, String(a)) && play(s, 1, String(b)))
    if (a === 6) add(s, 'separated', 1)
    if (a === 19) add(s, 'reunited', 1)
  }
  add(s, 'final', 1)
  const old = start('cube')
  delete old.course
  Object.assign(old, { pos: 0, turn: 0, faces: [1, 2, 3] })
  add(old, 'legacy')
}
if (process.env.NO_MATERIALS) await page.route('**/materials/**', (r) => r.abort())
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(90000)
await page.route('**/main.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.putTable=({m,step})=>{
    memoryKey=step==='flop'?m.key+m.round:''
    data.match=m
    matchView()
    const clock=modal.querySelector('#timer')
    if(clock&&!m.over)clock.textContent='1∶30'
 }
 let memoryFaces
 window.scanTable=(job)=>{
    window.putTable(job)
    const {m,step}=job
    const issues=[]
    const record=(a,...b)=>issues.push(a+' '+b.join(' '))
    const root=document.querySelector('.tabletop')
    const all=(sel)=>[...root.querySelectorAll(sel)]
    const r=el=>el.getBoundingClientRect()
    if(root.scrollWidth>root.clientWidth+2)record('overflow', root.scrollWidth-root.clientWidth)
    const acts=all('[data-do="act"]')
    if(!m.play && acts.length)record('inactive hand')
    const timer=root.querySelector('#timer')
    if(timer && (!timer.matches('[role=timer][aria-live=off]')||
      timer.closest('[role=status]')?.getAttribute('aria-atomic')!=='false'))record('live timer')
    const note=root.querySelector('.dealer-note')
    if(note && (m.log.length||!m.play||m.over))record('stale dealer note')
    if(step==='start'&&m.id==='lock'&&!note?.textContent.includes('Repeats are allowed'))record('lock guidance')
    if(step==='start'&&m.id==='cipher'&&!note?.textContent.includes('No repeats'))record('cipher guidance')
    if (m.market && m.play) {
      if(m.round===9 && !root.querySelector('.hint')?.textContent.includes('×2'))record('missing final multiplier')
      const prices = all('.market-price')
      if (prices.length!==3 || prices.map(x=>Number(x.textContent)).join()!==m.market.prices.join()) record('missing prices')
      const rows=prices.map(el=>r(el).top)
      if (Math.max(...rows)-Math.min(...rows)>1) record('uneven market row')
      for(const term of all('.market-term')) {
        if(term.scrollWidth>term.clientWidth+1 || term.scrollHeight>term.clientHeight+1)record('clipped term')
      }
      if(note && (note.scrollHeight>note.clientHeight+1 || r(note).bottom>r(note.parentElement).bottom+1)) record('truncated market advice')
    }
    if (m.id === 'crown') {
      const faces = all('.royal-seat').map(seat => {
        const src = seat.querySelector('.seat-mask')?.style.getPropertyValue('--mask')
        return src ? Number(src.match(/guest-([0-7])/)[1]) : null
      })
      const wanted = m.names.map((_,i)=>m.portraits?.[m.names.length>2 ? i : i ? 1-m.seat : m.seat] ?? null)
      if (faces.join() !== wanted.join()) record('seat order',faces,wanted)
      const centre = root.querySelector('.royal-focus .diadem,.royal-focus .brazier')
      if (!centre || r(centre).width<10 || r(centre).height<10) record('missing centrepiece')
      if (!m.over && all('.prize.lit').length!==1) record('wrong lit prize')
      for (const mark of all('.hand .ivory .mark'))
        if (mark.clientWidth && parseFloat(getComputedStyle(mark).fontSize)<11.9) record('small suit')
      const seats = all('.royal-seat .seat-number')
      if (m.names.length>2 && seats.length!==m.names.length) record('seat labels')
      if (m.names.length>2) {
        const below = m.winner===-1 && m.score.some(x=>x>m.score[m.seat])
        if (below && !root.querySelector('.royal-condition')?.textContent.includes('Rivals tied for first'))
          record('draw without placing')
        const shown = all('.royal-seat .last-card')
        if (shown.length!==m.names.length) record('missing reveal')
        for (const [i,node] of shown.entries()) {
          const card=node.textContent
          if (card!==String(m.reveal?.ranks[i] ?? '')) record('wrong last card',i)
          if (card) {
            const a=r(node), b=r(node.nextElementSibling)
            if (!a.width || a.right>b.left || node.scrollWidth>node.clientWidth+1) record('covered last card',i)
          }
        }
      }
      for (const [i, prize] of all('.prize').entries()) {
        const winner = m.awards?.[i+1] ?? (m.reveal?.round === i+1 ? m.reveal.winner : undefined)
        const expected = winner === -1 ? 'burned' : winner === m.seat ? 'own' : winner != null ? 'other' : ''
        if (expected ? !prize.classList.contains(expected) : prize.querySelector('em')) record('prize owner', i+1)
        if (expected==='other' && m.names.length>2) {
          const tag = prize.querySelector('em')
          if (tag?.textContent !== '#'+(winner+1) || tag?.textContent !== seats[winner]?.textContent)
            record('ambiguous prize',i+1)
        }
        if (winner != null && !prize.getAttribute('aria-label')?.includes(winner === -1 ? 'burned' : 'won')) record('prize label', i+1)
      }
      if (step === 'legacy' && all('.prize em').length !== 1) record('legacy prize history')
    }
    if (m.id==='memory' && ['start','ten'].includes(step)) {
      const cards=all('.memorize .card')
      if (cards.length!==6) record('memory count')
      if (step==='start') memoryFaces=cards.map(r)
      for (const [i,card] of cards.entries()) {
        const pos=card.querySelector('small'), rank=card.querySelector('.card-index')
        if (!rank || pos?.textContent!==String(i+1) || !card.getAttribute('aria-label')?.startsWith('Position '+(i+1)+',')) {
          record('missing position',i)
          continue
        }
        if (r(pos).bottom>r(rank).top+1 || r(rank).bottom>r(card).bottom+1) record('position overlap',i)
      }
    }
    if (m.id==='river' && step==='ten') {
      for (const value of all('.hand .rank,.hand .single,.hand .card-index b'))
        if (!value.textContent.startsWith('10')) record('inconsistent ten')
    }
    if (m.id==='weights' && step==='start' && innerWidth<375 && innerHeight>innerWidth) {
      const cards=all('.hand button.indexed')
      if (cards.length!==7 || cards.filter((c)=>Math.abs(r(c).y-r(cards[0]).y)<1).length!==4)
        record('orphaned weight')
    }
    if (m.reserve && ['mill', 'goats'].includes(m.id)) {
      for (const [i, seat] of [m.seat,1-m.seat].entries()) {
        const count = m.id === 'goats' && seat ? m.score[seat] : m.reserve[seat]
        const player = all('.piece-score')[i]
        if (all('.stock-tray')[i]?.querySelectorAll('.stock-well > *').length !== count) record('reserve count',seat)
        if (!player?.classList.contains(seat ? 'ebony' : 'ivory')) record('stone colour',seat)
      }
    }
    if (m.id === 'dice') {
      const pips = all('.throw-dice .diceFace').map(el=>el.childElementCount)
      const expected = m.trios ? [...m.trios[m.seat],...m.trios[1-m.seat]] : m.kept || []
      if (pips.join() !== expected.join()) record('private dice',pips,expected)
      if (step === 'legacy' && root.querySelector('.last-play > div')?.textContent !== m.log[0]) record('legacy throw')
      if (step === 'tied' && (root.querySelector('.throw-earned') || !root.querySelector('.last-play')?.textContent.includes('Tie'))) record('tie')
      if (step === 'opponent' && !all('.last-throw .throw-row')[1]?.querySelector('.throw-earned')) record('final throw winner')
    }
    if(step==='legacy-seal'&&m.id==='dice'&&root.querySelector('.hint')?.textContent!=='Discarded die')record('stale discard')
    if(step==='waiting'&&m.id==='oracle'&&(root.querySelector('.reverse')||root.textContent.includes('Guess or ask')))record('stale guess')
    if(step==='duplicates'&&new Set(acts.map(a=>a.getAttribute('aria-label'))).size!==5)record('ambiguous digits')
    if(m.id==='relay'||m.id==='eclipse') {
      for(const [i,tile] of all('.grid .cell').entries()) {
        const lit=m.cells[i].text==='☀'
        if(tile.getAttribute('aria-pressed')!==String(lit)||!tile.getAttribute('aria-label')?.endsWith(lit?' Lit':' Unlit'))record('light state',i)
      }
    }
    if(m.id==='stairs'&&m.over) {
      const last=root.querySelector('.last-play > div')?.textContent
      const ended=step==='timeout-seat'
      const score=m.seat ? [...m.score].reverse() : m.score
      const expected=ended?m.summary:score.join(' – ')
      if(root.querySelector('.matchTitle [role=status]')?.textContent.trim()!==expected)record('score perspective')
      if(ended ? last : last!==m.log[0])record('last play')
    }
    if(m.sealed != null && !m.over && !root.querySelector('.committed,.sealed-rack,.matchTitle'))record('unmarked seal')
    if(step==='timeout'&&!root.querySelector('.royal-condition').textContent.includes('Both turns timed out'))record('timeout')
    if(step==='line'&&all('.connected').length!==5)record('winning line')
    if(m.id==='dice' && m.play){
      for(const [i,el] of acts.entries()){
        const face='⚀⚁⚂⚃⚄⚅'.indexOf(m.actions[i].label)+1
        if(el.querySelectorAll('.diceFace i').length!==face)record('pips',face)
      }
    }
    if(m.id==='stack' && step==='guarded'){
      const safe=root.querySelector('.cell.guarded')
      if(!safe?.disabled || !safe.getAttribute('aria-label')?.includes('C1 Ivory stack of 2, protected'))record('guard')
      if(all('[data-height="3"]:disabled').length!==2)record('anchors')
    }
    if(m.id==='cube' && m.course){
      const {at,dice,gold}=m.course
      const squares=all('.grid .cell')
      const values=all('.bearings b').map(el=>el.textContent).join('')
      if(!m.over&&values!==dice.join(''))record('bearings',values)
      for(const i of [0,1]){
        const die=squares[at[i]].querySelector(i?'.dark-die':'.light-die')
        if(!die||die.querySelectorAll('.diceFace i').length!==Math.floor(dice[i]/100))record('top face',i)
      }
      if(gold.some(k=>!squares[k].classList.contains('double')))record('gold')
      for(const a of m.actions){
        const k=Number(a.id), cell=squares[k]
        const canMeet=(k===at[1]+1&&at[1]%5<4)||k===at[1]+5
        if(!cell.dataset.direction||!!cell.querySelector('.meeting-dot')!==canMeet)record('approach',k)
        if(!cell.getAttribute('aria-label')?.includes('Roll '))record('roll label',k)
      }
      if(all('.grid [data-direction]').length!==m.actions.length)record('stale arrows')
    }
    if(m.id==='cube' && m.faces && all('.grid .diceFace i').length!==m.faces[0])record('orientation')
    if(m.id==='seven' && !m.over && all('.sum-mark,.diagonal').length!==16)record('totals')
    if(m.id==='cubes' && m.cells.some((c,k)=>all('.quarry')[k]?.childElementCount!==Number(c.text)))record('blocks')
    if(m.id==='small' && !m.over && root.querySelector('.dealer')?.textContent!==String(m.dealer))record('dealer')
    if(m.id==='small' && m.play && all('.wager').length*2!==acts.length)record('wagers')
    if(m.id==='oracle' && m.play && (all('.questions button').length!==4||all('.numbers>*').length!==24))record('oracle')
    if(m.id==='formula' && m.play && all('.digits button, .strip .chip').length!==m.strip.length)record('digits')
    if(m.id==='formula' && m.play && m.turn===-1){
      if(all('.formula-offers button span').length!==4)record('pair tiles')
      if(acts.some(b=>!b.getAttribute('aria-label')?.startsWith('Claim two ')))record('pair labels')
    }
    if(m.rematch){
      const b=root.querySelector('[data-do="rematch"]')
      const text=m.rematch.requested?'Cancel request':!m.rematch.online?'Guest offline':m.rematch.offered?'Accept rematch':'Rematch'
      if(!b||b.textContent!==text||b.disabled!==(text==='Guest offline')||root.querySelector('[data-do="again"]'))record('rematch',text)
    }
    const title=root.querySelector('.matchTitle h2,.royal-caption h2')
    if(title && r(title).top<-.5)record('clipped title',Math.round(r(title).top))
    for(const label of all('.royal-condition,.royal-prompt,.matchTitle>span,.royal-caption,.royal-focus h3')){
      for(const object of all('.royal-path,.hand,.royal-bar .btn,.seatTop .btn')){
        const a=r(label),b=r(object)
        if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+2 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+2)record('overlap',label.className,object.className)
      }
    }
    const slots=all('[data-memory]')
    const choices=acts.map(a=>a.dataset.v)
    if (m.overlapLow && m.play && !root.querySelector('[data-do=hideCards]')) {
      const seal=root.querySelector('.position-seal')
      if(slots.length!==6||!seal?.disabled||acts.length)record('incomplete pair is live')
      else {
        function checkPositions() {
          if(step!=='flop')return
          for(const [i,slot] of slots.entries()) {
            const a=memoryFaces?.[i], b=r(slot)
            if(!a || Math.max(...['left','top','right','bottom'].map(side=>Math.abs(a[side]-b[side])))>2)
              record('position shifted after flip',i+1)
          }
        }
        checkPositions()
        for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
          for(const [a,b] of [[i,j],[j,i]]){
            slots[a].click()
            if(!seal.disabled || seal.dataset.do)record('one card sealed')
            slots[b].click()
            if(a===0 && b===1)checkPositions()
            if(seal.disabled || seal.dataset.do!=='act' || seal.dataset.v!==String(10*i+j))record('wrong seal',i,j)
            if(a===i)choices.push(seal.dataset.v)
            slots[a].click()
            slots[b].click()
          }
        }
        if(!seal.disabled || all('[data-memory][aria-pressed=true]').length)record('cannot clear picks')
      }
    }
    if(m.play && !root.querySelector('[data-do=hideCards]') &&
       choices.sort().join('|')!==m.actions.map(a=>a.id).sort().join('|')) record('incorrect actions')
    const targets=acts.concat(slots,all('.position-seal,.regalia [data-do=autoplay],[data-do=rematch],[data-do=review],[data-do=dismiss],[data-do=again],[data-do=hideCards]'))
    for(const el of targets){
       const rect=r(el)
       if(rect.left<-.5||rect.top<-.5||rect.right>innerWidth+.5||rect.bottom>innerHeight+.5){
         record('edge',el.className,el.dataset.v,Math.floor(rect.top),Math.ceil(rect.bottom))
         break
       }
       if(!el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))){
         record('hit',el.className,el.dataset.v)
         break
       }
    }
    for(const pip of all('.diceFace i'))if(r(pip).width<2||r(pip).height<2){record('blank die');break}
    for(const el of all('.hand,.strip,.cell,.logs,.matchTitle,.move,.card,.royal-prompt,.royal-caption')){
       if(el.clientWidth && el.scrollWidth>el.clientWidth+2){record('text',el.className,el.scrollWidth-el.clientWidth);break}
    }
    if(m.play && root.classList.contains('inlaid')){
      const bottom=root.querySelector('.seatBottom button')
      const limit=Math.min(innerHeight,r(root).bottom)
      if(bottom && r(bottom).bottom>limit+.5)record('scroll to menu',Math.round(r(bottom).bottom-limit))
      if(acts.concat(slots).some(a=>Math.min(r(a).width,r(a).height)<23.9))record('small target')
      if(innerWidth===390&&innerHeight===844&&!['five','blind','seven'].includes(m.id)
        &&acts.concat(slots).some(a=>Math.min(r(a).width,r(a).height)<43.9))record('phone touch target')
      const tools=all('.matchTitle,.seatBottom,.hint,.hand,.grid .axis,.grid .sum-mark,.felt p,.seatTop .row')
      for(const [i,left] of tools.entries()){
        const a=r(left)
        for(const right of tools.slice(i+1)){
           const b=r(right)
           if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+2 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+2){
             record('overlaid control',left.className,right.className)
             break
           }
        }
      }
    }
    for(const left of all('.score>.rival,.royal-seat')){
       const name=left.querySelector(':scope.piece-score > span')
       if(name && r(name).width>r(left).width+1)record('name outside seat')
       for(const right of all('.hint,.instrument,.royal-focus h3,.royal-condition,.hand,.cell:not(.void),.chip,.grid .axis,.grid .sum-mark,.strip .shared-card,.throw-row,.stock-tray')){
         const a=r(left),b=r(right)
         if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1){
           record('overlap score',right.className)
         }
       }
    }
    return issues.length?{name:m.id+'-'+step,issues}:null
 }
 `,
  })
})
try {
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.evaluate(async () => document.fonts.ready)
  const report = {}
  const sizes = process.env.SIZES
    ? process.env.SIZES.split(',').map((s) => s.split('x').map(Number))
    : [
        [1280, 800],
        [390, 844],
        [320, 568],
        [568, 320],
        [520, 460], // A split window between portrait and widescreen controls.
        [390, 360], // Both dealer lines and the full footer stay visible in split view.
        [390, 375], // Keep the footer reachable and the score beside the board.
        [844, 390],
        [768, 1024],
        [1024, 620],
        [390, 640],
        [800, 500],
      ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const list = await page.evaluate((items) => items.map(window.scanTable).filter(Boolean), jobs)
    const label = width + 'x' + height
    report[label] = list
    console.log(label, list.length, list.slice(0, 3))
    if (shots.size) {
      for (const job of jobs) {
        const name = job.m.id + '-' + job.step
        if (
          !shots.has(name) &&
          !(job.step === 'start' && shots.has(job.m.id)) &&
          !(job.step === 'start' && shots.has('all'))
        )
          continue
        await page.evaluate(async (job) => {
          putTable(job)
          await document.fonts.ready
          await Promise.all(
            [...document.querySelectorAll('.tabletop img')].map((el) => el.decode().catch(() => {})),
          )
        }, job)
        await page.waitForTimeout(95)
        await page.screenshot({
          path: dir + '/' + name + '-' + label + '.jpg',
          quality: 94,
          animations: 'disabled',
        })
      }
    }
  }
  writeFileSync(dir + '/report.json', JSON.stringify({ jobs: jobs.length, errors, report }, null, 2))
  console.log(jobs.length + ' states across ' + sizes.length + ' layouts')
  assert.deepEqual(errors, [])
  assert.equal(Object.values(report).flat().length, 0)
} finally {
  await browser.close()
}
