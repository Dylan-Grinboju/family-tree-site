const stage = $('#stage'), sheet = $('#sheet'), headings = $('#headings'), lines = $('#lines'), pop = $('#pop')
const place = $('#place'), stories = $('#stories'), photos = $('#photos')
const mobile = matchMedia('(max-width:720px)')
const minCardWidth = 220
const kinfolk = new Set(IDS.filter(i => route(i).kind !== 'marriage'))
function connectionSet(id) {
  if (id === ME) return new Set(ancestors)
  const {steps, tops} = route(id)
  return new Set([...steps.map(s => s.id), ...tops])
}

// The route climbs to one shared ancestor and then descends. Show both
// lines from the shared generation, keeping co-parents together at the start.
function descent(id) {
  const {steps, tops} = route(id)
  const ids = steps.map(s => s.id), split = ids.indexOf(tops[0])
  return [tops, ids.slice(0, split).reverse(), ids.slice(split + 1)]
}
const sharedTitle = tops => tops.length === 1 ? 'Shared ancestor' : 'Shared ancestors'
const country = i => P[i].birthCountry || P[i].residenceCountry || 'Unknown'
const cards = new Map()
const S = {root:null, dir:'near', sel:null, set:new Set()}
let edges, matches = [], current = null, back

for (const name of [...new Set(IDS.map(country))].sort()) place.add(new Option(name, name))
for (const i of IDS) {
  const p = P[i], card = document.createElement('button')
  card.dataset.id = i
  card.dataset.place = country(i)
  card.className = 'p' + (ancestors.has(i) ? ' anc' : '') + (p.possible ? ' possible' : '')
  const label = (p.residenceCountry ? 'Lived in ' : '') + country(i)
  const date = years(i)
  card.setAttribute('aria-label', [p.name, p.possible && 'Possible', date,
    p.birthCountry ? 'Born in ' + country(i) : p.residenceCountry ? label : 'Place unknown',
    p.text && 'Story', p.photo && 'Photo'].filter(Boolean).join(', '))
  card.title = [p.name, p.text?.[0]].filter(Boolean).join('\n')
  card.innerHTML = (p.photo ? `<img alt="" src="photos/${esc(p.photo.file)}">` : '') +
    `<span class="copy"><span class="name">${esc(p.name)}</span>
     <span class="meta"><i class="${p.residenceCountry ? 'res' : ''}"></i>${esc(label)}${date ? '<small>' + date + '</small>' : ''}</span></span>`
  if (p.text) card.append(stories.querySelector('svg').cloneNode(true))
  cards.set(i, card)
}

const pressed = b => b.getAttribute('aria-pressed') === 'true'
function jumpTo(i) {
  const card = cards.get(i)
  if (!card || !S.set.has(i)) return
  const box = card.getBoundingClientRect(), viewport = stage.getBoundingClientRect()
  const left = box.left - viewport.left + stage.scrollLeft
  const top = box.top - viewport.top + stage.scrollTop
  stage.scrollTo(Math.max(0, left + box.width - stage.clientWidth + 28),
    Math.max(0, top - (stage.clientHeight - box.height) / 2 - 18))
}
function step(delta) {
  cards.get(current)?.classList.remove('current')
  const index = matches.indexOf(current) + delta
  current = matches.length ? matches[(index + matches.length) % matches.length] : null
  cards.get(current)?.classList.add('current')
  $('#count').textContent = current ? `${matches.indexOf(current) + 1} of ${matches.length}` : 'No matches'
  $('#prev').disabled = $('#next').disabled = matches.length < 2
  if (current) jumpTo(current)
}
function filter(move = false) {
  const active = !!place.value || pressed(stories) || pressed(photos)
  $('#results').hidden = !active
  const ids = [...S.set]
  stories.querySelector('span').textContent = ids.filter(i => P[i].text).length
  photos.querySelector('span').textContent = ids.filter(i => P[i].photo).length
  matches = []
  for (const i of ids) {
    const hit = (!place.value || country(i) === place.value) && (!pressed(stories) || P[i].text) && (!pressed(photos) || P[i].photo)
    cards.get(i).classList.toggle('miss', !hit)
    cards.get(i).classList.remove('current')
    if (hit) matches.push(i)
  }
  if (!active) { current = null; return }
  if (move || !matches.includes(current)) current = null
  step(current ? 0 : 1)
}
function clearFilters() {
  place.value = ''
  for (const b of [stories, photos]) b.setAttribute('aria-pressed', false)
  filter()
}
for (const b of [stories, photos]) b.onclick = () => { b.setAttribute('aria-pressed', !pressed(b)); filter(true) }
place.onchange = () => filter(true)
$('#clear').onclick = clearFilters
$('#prev').onclick = () => step(-1)
$('#next').onclick = () => step(1)

const joined = i => !S.sel && !(S.dir === 'near' && ancestors.has(i)) && i !== S.root && !founders.has(i)
  && !P[i].parents.some(x => S.set.has(x)) && P[i].partners.some(q => S.set.has(q)
    && (q === S.root || founders.has(q) || P[q].parents.some(x => S.set.has(x))))
function headName(g) {
  if (g > 0) return g === 1 ? 'Next generation' : g + ' generations later'
  if (!g) return 'Dylan’s generation'
  return ['Parents','Grandparents','Great-grandparents'][-g - 1] || (-g - 2) + '× great'
}
function heading(title, count, x) {
  const h = document.createElement('div')
  h.className = 'hd'
  h.innerHTML = `${title}<small>${count || ''}</small>`
  if (x !== undefined) h.style.left = x + 'px'
  return h
}

// Keep the direct line together at the opening position. Extend each generation
// above and below it in family order, without inserting cousins between parents.
function layout(root, row) {
  if (S.sel && route(S.sel).kind === 'blood') {
    const [tops, mine, theirs] = descent(S.sel)
    const layers = {}, y = {}, start = gen[tops[0]]
    layers[start] = tops
    tops.forEach((i, n) => y[i] = (n - (tops.length - 1) / 2) * row)
    for (const branch of [mine, theirs]) branch.forEach((i, n) => {
      (layers[start + n + 1] ||= []).push(i)
      y[i] = (branch === mine ? -.75 : .75) * row
    })
    return {layers, y, keys:Object.keys(layers).map(Number).sort((a,b) => a-b)}
  }
  if (S.sel || S.root) return settle(S.set, root, row, null, [.22, .9])
  const {y} = settle(ancestors, ME, row, null, [.22, .35])
  const seq = order(S.set, ME), layers = {}, before = new Set(seq.slice(0, seq.indexOf(ME)))
  for (const i of seq) (layers[gen[i]] ||= []).push(i)
  const keys = Object.keys(layers).map(Number).sort((a,b) => a-b)
  for (const g of keys) {
    const direct = layers[g].filter(i => ancestors.has(i))
    const others = layers[g].filter(i => !ancestors.has(i))
    const above = others.filter(i => before.has(i))
    const below = others.slice(above.length)
    const extend = (list, start, sign) => {
      let last = start, v = y[start] ?? y[ME]
      for (const i of list) {
        const close = P[i].partners.includes(last) || P[i].siblings.includes(last)
        v += sign * row * (close ? 1 : 1.22)
        y[i] = v
        last = i
      }
    }
    extend([...above].reverse(), direct[0], -1)
    extend(below, direct.at(-1), 1)
    layers[g] = [...above, ...direct, ...below]
  }
  return {layers,keys,y}
}

// Keep names readable even on the widest branches. The sheet scrolls in both directions.
function columns(root) {
  const row = parseFloat(getComputedStyle(sheet).getPropertyValue('--step'))
  const gap = parseFloat(getComputedStyle(sheet).getPropertyValue('--gap'))
  const {layers, keys, y} = layout(root, row)
  const min = Math.min(...Object.values(y)), height = Math.round(Math.max(...Object.values(y)) - min) + row
  const top = 48 + Math.max(0, (stage.clientHeight - 60 - height) / 2)
  const width = Math.min(260, Math.max(minCardWidth, Math.floor((stage.clientWidth - 48 + gap) / Math.min(keys.length, 5)) - gap))
  const used = keys.length * (width + gap) - gap
  let x = Math.max(24, (stage.clientWidth - used) / 2)
  sheet.style.setProperty('--width', width + 'px')
  sheet.style.width = Math.max(stage.clientWidth, used + 48) + 'px'
  sheet.style.height = height + 60 + 'px'
  const positions = {}
  for (const g of keys) {
    const shared = S.sel && route(S.sel).kind === 'blood' && g === keys[0]
    headings.append(shared ? heading(sharedTitle(layers[g]), null, x)
      : heading(headName(g), layers[g].length, x))
    for (const i of layers[g]) {
      const card = cards.get(i), v = Math.round(top + y[i] - min)
      card.style.transform = `translate(${x}px,${v}px)`
      positions[i] = {x, y:v + (row - 7) / 2}
      sheet.append(card)
    }
    x += width + gap
  }
  function connect(p, c, wedding = false) {
    const a = positions[p], b = positions[c], path = el('path', {}, lines)
    if (ancestors.has(p) && ancestors.has(c)) path.classList.add('direct')
    if (wedding) {
      path.setAttribute('class', 'wedding')
      path.setAttribute('d', `M${a.x} ${a.y}q-32 ${(b.y-a.y)/2} 0 ${b.y-a.y}`)
    } else {
      const x1 = a.x + width, mid = (x1 + b.x) / 2
      if (Math.abs(a.y - b.y) > row * 2 && !path.classList.contains('direct')) {
        path.setAttribute('d', `M${x1} ${a.y}C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`)
      } else {
        const r = Math.sign(b.y - a.y) * Math.min(8, Math.abs(b.y - a.y) / 2)
        path.setAttribute('d', `M${x1} ${a.y}H${mid-8}Q${mid} ${a.y} ${mid} ${a.y+r}V${b.y-r}Q${mid} ${b.y} ${mid+8} ${b.y}H${b.x}`)
      }
    }
    edges.push({p,c,path})
  }
  for (const c of S.set) {
    const parents = P[c].parents.filter(i => S.set.has(i))
    const lead = parents.filter(i => !joined(i))
    for (const p of lead.length ? lead : parents.slice(0,1)) connect(p,c)
  }
  if (S.sel) {
    const steps = route(S.sel).steps
    steps.forEach((s,n) => { if (s.via === 'partner') connect(steps[n-1].id,s.id,true) })
  }
}

// Rotate the two lines into columns when the generations won't fit across.
function stackDescent([tops, mine, theirs]) {
  sheet.removeAttribute('style')
  sheet.append(heading(sharedTitle(tops)))
  for (const i of tops) sheet.append(cards.get(i))
  for (const branch of [mine, theirs]) {
    const column = document.createElement('div')
    column.className = 'descent'
    column.append(heading('To ' + P[branch.at(-1)].name.split(' ')[0]))
    for (const i of branch) column.append(cards.get(i))
    sheet.append(column)
  }
  for (const i of S.set) cards.get(i).style.transform = ''
}

function outline(root) {
  sheet.removeAttribute('style')
  if (S.sel && S.sel !== ME) {
    sheet.append(heading('How they connect'))
    for (const i of S.set) sheet.append(cards.get(i))
  } else {
    const groups = new Map()
    for (const i of order(S.set, root)) {
      if (!groups.has(gen[i])) groups.set(gen[i], [])
      groups.get(gen[i]).push(i)
    }
    for (const g of [...groups.keys()].sort((a,b) => a-b)) {
      const ids = groups.get(g)
      sheet.append(heading(headName(g), ids.length))
      for (const i of ids) sheet.append(cards.get(i))
    }
  }
  for (const i of S.set) cards.get(i).style.transform = ''
}

function trace(id) {
  sheet.querySelectorAll('.lit,.top,.here,.way,.them').forEach(n => n.classList.remove('lit','top','here','way','them'))
  sheet.classList.toggle('dim', !!id)
  if (!id) return
  const r = route(id), lit = connectionSet(id)
  for (const i of S.set) if (lit.has(i)) {
    const card = cards.get(i)
    card.classList.add('lit')
    card.classList.toggle('them', !ancestors.has(i))
    card.classList.toggle('top', r.tops.includes(i))
    card.classList.toggle('here', i === ME)
  }
  for (const {p,c,path} of edges) if (lit.has(p) && lit.has(c)) {
    path.classList.add('lit')
    path.classList.toggle('them', !ancestors.has(c) || !ancestors.has(p))
    if (id !== ME) { path.classList.add('way'); lines.append(path) }
  }
}

function openProfile(id) {
  const d = details(id), p = P[id]
  const button = (dir, label, available) => `<button data-cut="${dir}" ${available ? '' : 'disabled'}>${label}
    <span>${available ? cutSet(id, dir).size + ' people' : 'none recorded'}</span></button>`
  pop.innerHTML = `<button class="shut" aria-label="Close"><svg viewBox="0 0 18 18"><path d="m4 4 10 10M14 4 4 14"/></svg></button>
    <h2>${esc(p.name)}</h2>
    <p class="rel">${[d.kin,years(id)].filter(Boolean).map(esc).join(', ')}<br>${esc(p.countries.join(', ') || 'Country not recorded')}</p>
    <p class="tie">${connection(id)}</p>
    <div class="go">${button('down','Only descendants',p.children.length)}${button('up','Only ancestors',p.parents.length)}</div>
    ${d.facts}${d.links}${d.notes}`
  pop.scrollTop = 0
}
function render(animate = true) {
  const {sel, root, dir} = S
  trace(null)
  S.set = sel ? connectionSet(sel) : dir === 'near' ? new Set(kinfolk) : cutSet(root, dir)
  document.body.className = sel ? 'both' : dir
  $('h1').textContent = sel ? sel === ME ? 'Dylan’s ancestors' : 'Dylan and ' + P[sel].name
    : root ? P[root].name : dir === 'near' ? 'Dylan’s blood relatives' : 'Everyone'
  for (const b of document.querySelectorAll('#dirs button')) {
    const k = b.dataset.dir
    const branch = k === 'up' || k === 'down'
    b.hidden = branch && !root
    b.disabled = branch && root && !P[root][k === 'up' ? 'parents' : 'children'].length
    b.setAttribute('aria-pressed', k === dir && !sel)
  }
  pop.hidden = !sel
  if (sel && animate) openProfile(sel)
  headings.replaceChildren()
  lines.replaceChildren()
  sheet.replaceChildren(headings,lines)
  edges = []
  for (const i of S.set) {
    const card = cards.get(i)
    card.classList.toggle('wed', !!joined(i))
    card.classList.toggle('sel', i === sel)
    card.getAnimations().forEach(a => a.cancel())
  }
  const branches = sel && route(sel).kind === 'blood' && descent(sel)
  const gap = parseFloat(getComputedStyle(sheet).getPropertyValue('--gap'))
  const stacked = branches && (mobile.matches || stage.clientWidth < 48 + minCardWidth +
    Math.max(branches[1].length, branches[2].length) * (minCardWidth + gap))
  sheet.classList.toggle('stacked', !!stacked)
  if (stacked) stackDescent(branches)
  else if (mobile.matches) outline(root || ME)
  else columns(root || ME)
  $('#sub').textContent = `Generations · ${S.set.size} of ${IDS.length} people`
  writeHash(sel || root, sel ? 'near' : dir)
  filter()
  if (sel) trace(sel)
  if (stacked) stage.scrollTo(0, 0)
  else if (sel || !current) jumpTo(sel || root || ME)
  if (!calm && animate) {
    let n = 0
    for (const card of sheet.querySelectorAll('.p')) {
      card.animate([{opacity:.55,translate:'0 5px'}, {translate:'0 0'}],
        {duration:420, delay:Math.min(n++,12)*30, easing:'cubic-bezier(.16,1,.3,1)', fill:'backwards'})
    }
  }
}
function select(id) {
  if (id && !S.sel) back = [stage.scrollLeft, stage.scrollTop, current, document.activeElement]
  S.sel = id
  if (!id && back) current = back[2]
  render()
  if (id) $('.shut').focus({preventScroll:true})
  else if (back) {
    stage.scrollTo(back[0], back[1])
    if (back[3]?.isConnected) back[3].focus({preventScroll:true})
    back = null
  }
}
function cut(root, dir) {
  S.root = dir === 'up' || dir === 'down' ? root : null
  S.dir = dir
  S.sel = back = null
  render()
}
sheet.onclick = e => {
  const b = e.target.closest('.p')
  if (b || S.sel) select(b && b.dataset.id !== S.sel ? b.dataset.id : null)
}
sheet.onpointerover = e => {
  if (!S.sel && e.pointerType === 'mouse') trace(e.target.closest('.p')?.dataset.id)
}
sheet.onpointerleave = () => { if (!S.sel) trace(null) }
pop.onclick = e => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.go) select(b.dataset.go)
  else if (b.dataset.cut) cut(S.sel, b.dataset.cut)
  else select(null)
}
$('#dirs').onclick = e => {
  const b = e.target.closest('button')
  if (b) cut(S.root, b.dataset.dir)
}
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.target.closest('input,select')) return
  if (S.sel) select(null)
  else if (!$('#results').hidden) clearFilters()
  else if (S.root) cut(null,'near')
})
let wait
addEventListener('resize', () => {
  clearTimeout(wait)
  wait = setTimeout(() => render(false), 120)
})
search($('.find'), select)
const h = readHash()
if (h) {
  S.dir = h[1] || 'near'
  if (S.dir === 'up' || S.dir === 'down') S.root = h[0]
  else S.sel = h[0]
}
render()
