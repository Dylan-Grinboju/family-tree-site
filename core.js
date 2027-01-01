/* Shared by the three views: family data, kinship words, cuts, ordering and pan/zoom. */
const RAW = window.FAMILY
const P = RAW.people, SRC = RAW.sources, ESSAY = RAW.essay, ME = '@I1@', IDS = Object.keys(P)
const $ = s => document.querySelector(s)
const NS = 'http://www.w3.org/2000/svg'
const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); parent && parent.append(n); return n }
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches
/* The slow opening plays once per visit; switching views after that is quick. */
let again = false
try { again = !!sessionStorage.seen; sessionStorage.seen = 1 } catch {}
const still = calm || again

const LINES = [
  ['Grinboju','@I153@'],['Safdie','@I232@'],['Grimberg','@I49@'],['Tolchinsky','@I55@'],
  ['Siniansky','@I58@'],['Kushnir','@I76@'],['Kolton','@I486@'],['Katsevman','@I800@']
].map(([name, founder]) => ({ name, founder }))
const founders = new Map(LINES.map((l, i) => [l.founder, i]))
const lineMemo = {}
function line(id, seen = new Set()) {
  if (id in lineMemo) return lineMemo[id]
  if (founders.has(id)) return lineMemo[id] = founders.get(id)
  if (seen.has(id)) return
  seen.add(id)
  for (const o of [...P[id].parents, ...P[id].partners]) { const l = line(o, seen); if (l !== undefined) return lineMemo[id] = l }
}
const gen = { [ME]: 0 }
for (const q = [ME]; q.length;) {
  const k = q.shift()
  for (const [f, d] of [['parents', -1], ['partners', 0], ['children', 1]])
    for (const o of P[k][f]) if (!(o in gen)) { gen[o] = gen[k] + d; q.push(o) }
}
IDS.forEach(i => line(i))
/* A spouse’s parents may connect to a line only through their children.
   Keep every existing assignment and fill the gaps from the nearest assigned relatives. */
const assigned = IDS.filter(i => i in lineMemo)
for (const i of assigned) {
  for (const o of [...P[i].parents, ...P[i].partners, ...P[i].children]) {
    if (o in lineMemo) continue
    lineMemo[o] = lineMemo[i]
    assigned.push(o)
  }
}
const year = (id, type) => (P[id].events.find(e => e[0] === type)?.[1].match(/\b\d{4}\b/) || [])[0]
function years(id) {
  const b = year(id, 'Born'), d = year(id, 'Died')
  return b && d ? b + '–' + d : b ? 'b. ' + b : d ? 'd. ' + d : ''
}
function upMap(id) {
  const m = new Map([[id, 0]])
  for (const q = [id]; q.length;) { const k = q.shift(); for (const o of P[k].parents) if (!m.has(o)) { m.set(o, m.get(k) + 1); q.push(o) } }
  return m
}
const ancestors = new Set(upMap(ME).keys())

/* Cuts */
function cutSet(id, dir) {
  if (!id || dir === 'all') return new Set(IDS)
  if (dir === 'up') return new Set(upMap(id).keys())
  const s = new Set([id])
  for (const q = [id]; q.length;) for (const c of P[q.shift()].children) if (!s.has(c)) { s.add(c); q.push(c) }
  for (const k of [...s]) P[k].partners.forEach(o => s.add(o))
  return s
}
const bestDir = id => P[id].children.length ? 'down' : 'up'

/* Kinship in words */
const pick = (id, f, m, n) => P[id].sex === 'F' ? f : P[id].sex === 'M' ? m : n
const greats = n => n <= 0 ? '' : n === 1 ? 'great-' : n === 2 ? 'great-great-' : n + '× great-'
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth']
function blood(a, b) {
  const A = upMap(a), B = upMap(b); let best
  for (const [k, u] of A) if (B.has(k)) { const d = B.get(k); if (!best || u + d < best[0] + best[1]) best = [u, d] }
  if (!best) return
  const [u, d] = best
  if (!u && !d) return 'self'
  if (!d) return u === 1 ? pick(b, 'mother', 'father', 'parent') : greats(u - 2) + pick(b, 'grandmother', 'grandfather', 'grandparent')
  if (!u) return d === 1 ? pick(b, 'daughter', 'son', 'child') : greats(d - 2) + pick(b, 'granddaughter', 'grandson', 'grandchild')
  if (d === 1) {
    const near = [...A].filter(([k, n]) => n === u - 1 && k !== b).map(([k]) => k).find(k => P[k].parents.some(x => P[b].parents.includes(x)))
    const half = near && P[near].half.includes(b) ? 'half-' : ''
    return half + (u === 1 ? pick(b, 'sister', 'brother', 'sibling') : greats(u - 2) + pick(b, 'aunt', 'uncle', 'aunt or uncle'))
  }
  if (u === 1) return greats(d - 2) + pick(b, 'niece', 'nephew', 'niece or nephew')
  const deg = Math.min(u, d) - 1, rem = Math.abs(u - d)
  return (ORD[deg] || deg + 'th') + ' cousin' + (rem ? ', ' + (rem === 1 ? 'once' : rem === 2 ? 'twice' : rem + ' times') + ' removed' : '')
}
function kin(a, b) {
  const who = P[a].name.split(' ')[0] + '’s '
  if (a === b) return ''
  const r = blood(a, b)
  if (r) return who + r
  for (const o of P[b].partners) {
    const via = o === a ? 'self' : blood(a, o)
    if (via) return who + (via === 'self' ? 'partner' : 'relative by marriage, partner of ' + P[o].name)
  }
  return 'Related by marriage'
}

/* How anyone connects to Dylan: through the nearest shared ancestors, or else through a marriage. */
const routeMemo = {}
function route(b) {
  if (routeMemo[b]) return routeMemo[b]
  const A = upMap(ME), B = upMap(b); let best, tops = []
  for (const [k, u] of A) if (B.has(k)) { const s = u + B.get(k); if (best === undefined || s < best) { best = s; tops = [k] } else if (s === best) tops.push(k) }
  if (tops.length) {
    const t = tops[0]; tops = tops.filter(x => x === t || P[t].partners.includes(x) || P[x].children.some(c => P[t].children.includes(c)))
    const climb = from => { const out = [from]; let k = from, n = upMap(from).get(t); while (k !== t) { k = P[k].parents.find(p => upMap(p).get(t) === n - 1); n--; out.push(k) } return out }
    const steps = [...climb(ME).map((id, i) => ({ id, via: i ? 'parent' : 'start' })), ...climb(b).reverse().slice(1).map(id => ({ id, via: 'child' }))]
    return routeMemo[b] = { steps, tops, joins: [], kind: b === ME ? 'self' : A.has(b) ? 'ancestor' : B.has(ME) ? 'descendant' : 'blood' }
  }
  const from = { [ME]: null }
  for (const q = [ME]; q.length;) { const k = q.shift(); if (k === b) break; for (const [f, via] of [['parents', 'parent'], ['partners', 'partner'], ['children', 'child']]) for (const o of P[k][f]) if (!(o in from)) { from[o] = { k, via }; q.push(o) } }
  const steps = []; for (let k = b; k; k = from[k]?.k) steps.unshift({ id: k, via: from[k]?.via || 'start' })
  const joins = []
  steps.forEach((s, i) => { if (s.via === 'partner') joins.push([steps[i - 1].id, s.id]); if (s.via === 'parent' && steps[i - 1].via === 'child') joins.push([steps[i - 2].id, s.id]) })
  return routeMemo[b] = { steps, tops: [], joins, kind: 'marriage' }
}
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1)
const elders = n => n === 1 ? 'parents' : greats(n - 2) + 'grandparents'
function connection(b, tag = 'b') {
  const r = route(b), n = i => `<${tag}>${esc(P[i].name)}</${tag}>`, first = esc(P[b].name.split(' ')[0])
  if (r.kind === 'self') return ''
  if (r.kind === 'ancestor') return `Dylan descends directly from ${first}, ${r.steps.length - 1} ${r.steps.length === 2 ? 'generation' : 'generations'} up.`
  if (r.kind === 'descendant') return `${first} descends from Dylan.`
  if (r.kind === 'blood') { const u = upMap(ME).get(r.tops[0]); return `Dylan and ${first} both descend from ${and(r.tops.map(n))}, Dylan’s ${r.tops.length > 1 ? elders(u) : blood(ME, r.tops[0])}.` }
  return `No shared ancestor on record. The families meet where ${and(r.joins.map(([x, y]) => n(x) + ' married ' + n(y)))}.`
}

/* Order people so that branches stay together, then settle each generation. */
function order(set, root) {
  const seq = [], done = new Set()
  const has = i => set.has(i) && !done.has(i)
  const self = p => {
    if (!has(p)) return
    done.add(p); seq.push(p)
    P[p].partners.forEach(o => { if (has(o) && !P[o].parents.some(x => set.has(x))) { done.add(o); seq.push(o) } })
  }
  const down = p => { if (!has(p)) return; self(p); P[p].children.forEach(down); P[p].partners.forEach(o => P[o].children.forEach(down)) }
  const up = p => {
    if (!has(p)) return
    const [f, m] = P[p].parents.filter(x => set.has(x))
    f && up(f)
    P[p].parents.flatMap(x => P[x].children).forEach(s => s !== p && down(s))
    self(p)
    m && up(m)
  }
  up(root); P[root].children.forEach(down); IDS.forEach(i => down(i))
  return seq
}
/* With gaps, unrelated neighbors get a small space and the two parents' sides a large one, in rows. */
function settle(set, root, sep, bounds, gaps) {
  const layers = {}, seq = order(set, root), rank = new Map(seq.map((i, n) => [i, n])), at = {}
  seq.forEach(i => (layers[gen[i]] ||= []).push(i))
  const space = (a, b) => gen[b] < gen[root] && rank.get(a) < rank.get(root) && rank.get(b) > rank.get(root) ? gaps[1] : gaps[0]
  for (const k in layers) {
    let row = 0, head
    at[k] = layers[k].map((i, n) => {
      const wed = n && P[i].partners.includes(head), kin = n && P[i].parents.some(x => P[head].parents.includes(x))
      row += n ? 1 + (gaps && !wed && !kin ? space(head, i) : 0) : 0
      if (!wed) head = i
      return row
    })
  }
  const keys = Object.keys(layers).map(Number).sort((a, b) => a - b), y = {}
  const widest = Math.max(...keys.map(k => at[k].at(-1) + 1))
  for (const k of keys) layers[k].forEach((i, n) => y[i] = (at[k][n] - at[k].at(-1) / 2) * sep)
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length
  const want = i => {
    const v = [], pa = P[i].parents.filter(x => set.has(x)), ch = P[i].children.filter(x => set.has(x)), pr = P[i].partners.filter(x => set.has(x))
    if (pa.length) v.push(mean(pa.map(x => y[x])))
    if (ch.length) v.push(mean(ch.map(x => y[x])), mean(ch.map(x => y[x])))
    if (pr.length) v.push(mean(pr.map(x => y[x])))
    return v.length ? mean(v) : y[i]
  }
  const lo = bounds ? bounds[0] : -Infinity, hi = bounds ? bounds[1] : Infinity
  for (let t = 0; t < 160; t++) for (const k of (t % 2 ? keys : [...keys].reverse())) {
    const L = layers[k], A = at[k], blocks = []
    L.forEach((i, n) => {
      blocks.push({ s: want(i) - A[n] * sep, n: 1 })
      while (blocks.length > 1 && blocks.at(-2).s / blocks.at(-2).n > blocks.at(-1).s / blocks.at(-1).n) { const b = blocks.pop(); blocks.at(-1).s += b.s; blocks.at(-1).n += b.n }
    })
    let n = 0
    for (const b of blocks) for (let j = 0; j < b.n; j++, n++) y[L[n]] = Math.min(Math.max(b.s / b.n, lo), hi - A.at(-1) * sep) + A[n] * sep
  }
  return { y, layers, keys, widest }
}

/* Motion: one interpolator for every layout change */
const ease = t => 1 - Math.pow(1 - t, 4)
let ticket = 0
function tween(ms, step, done) {
  const mine = ++ticket
  if (calm || document.hidden) { step(1); done && done(); return }
  const t0 = performance.now()
  const f = now => { if (mine !== ticket) return; const t = Math.min(1, (now - t0) / ms); step(ease(t)); t < 1 ? requestAnimationFrame(f) : done && done() }
  requestAnimationFrame(f)
}

/* Pan and zoom */
function panzoom(svg, g, { min = .08, max = 3, onchange } = {}) {
  const v = { x: 0, y: 0, k: 1 }, pts = new Map(); let moved = 0, gap = 0, run = 0
  const apply = () => { g.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`); svg.style.setProperty('--k', v.k); onchange && onchange(v) }
  const zoomAt = (f, x, y) => { const k = Math.min(max, Math.max(min, v.k * f)); v.x = x - (x - v.x) * k / v.k; v.y = y - (y - v.y) * k / v.k; v.k = k; apply() }
  const at = e => { const r = svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  svg.addEventListener('wheel', e => { e.preventDefault(); run++; zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...at(e)) }, { passive: false })
  svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, at(e)); moved = 0; gap = 0; run++ })
  addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return
    const p = at(e), o = pts.get(e.pointerId); pts.set(e.pointerId, p)
    if (pts.size === 1) { v.x += p[0] - o[0]; v.y += p[1] - o[1]; moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); apply() }
    else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoomAt(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; moved = 99 }
  })
  const end = e => { pts.delete(e.pointerId); gap = 0 }
  addEventListener('pointerup', end); addEventListener('pointercancel', end)
  function fly(t, ms = 800) {
    const o = { ...v }, id = ++run
    if (calm || !ms || document.hidden) { Object.assign(v, t); apply(); return }
    const t0 = performance.now()
    const f = now => { if (id !== run) return; const q = Math.min(1, (now - t0) / ms), e = ease(q); v.k = o.k * Math.pow(t.k / o.k, e); v.x = o.x + (t.x - o.x) * e; v.y = o.y + (t.y - o.y) * e; apply(); q < 1 && requestAnimationFrame(f) }
    requestAnimationFrame(f)
  }
  return {
    v, fly, dragged: () => moved > 6,
    fit([x0, y0, x1, y1], pad, ms, cap = 1.25, floor = 0) {
      const w = svg.clientWidth - pad[1] - pad[3], h = svg.clientHeight - pad[0] - pad[2]
      const k = Math.max(min, Math.min(cap, w / (x1 - x0), h / (y1 - y0)))
      if (k < floor) return fly({ k: floor, x: pad[3] - (x0 + 120) * floor, y: pad[0] + (h - (y1 - y0) * floor) / 2 - y0 * floor }, ms)
      fly({ k, x: pad[3] + (w - (x1 - x0) * k) / 2 - x0 * k, y: pad[0] + (h - (y1 - y0) * k) / 2 - y0 * k }, ms)
    },
    by(f) { const w = svg.clientWidth / 2, h = svg.clientHeight / 2, k = Math.min(max, Math.max(min, v.k * f)); fly({ k, x: w - (w - v.x) * k / v.k, y: h - (h - v.y) * k / v.k }, 260) }
  }
}

/* Search */
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
function search(box, go) {
  const input = box.querySelector('input'), list = box.querySelector('[role=listbox]'); let at = -1
  const close = () => { list.replaceChildren(); list.hidden = true; input.setAttribute('aria-expanded', 'false'); at = -1 }
  const take = id => { input.value = ''; close(); input.blur(); go(id) }
  input.addEventListener('input', () => {
    const q = plain(input.value.trim()); if (!q) return close()
    const hits = IDS.filter(i => plain([P[i].name, ...P[i].aliases].join(' ')).includes(q)).slice(0, 8); at = -1
    list.innerHTML = hits.map(i => `<div role="option" data-id="${i}">${esc(P[i].name)}<small>${years(i)}</small></div>`).join('') || '<p>No one by that name. Try a surname or nickname.</p>'
    list.hidden = false; input.setAttribute('aria-expanded', 'true')
  })
  input.addEventListener('keydown', e => {
    const o = [...list.querySelectorAll('[role=option]')]
    if (e.key === 'Escape') { input.value = ''; close() }
    if (e.key === 'Enter' && o.length) take(o[Math.max(at, 0)].dataset.id)
    if (/^Arrow(Up|Down)$/.test(e.key) && o.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length; o.forEach((n, i) => n.setAttribute('aria-selected', i === at)) }
  })
  list.addEventListener('pointerdown', e => { const o = e.target.closest('[role=option]'); if (o) { e.preventDefault(); take(o.dataset.id) } })
  input.addEventListener('blur', () => setTimeout(close, 100))
}

const tidy = v => v.replace(/\b([A-Z])([A-Z]{2})\b(?= \d{4})/g, (m, a, b) => a + b.toLowerCase()).replace(/^(ABT|BEF|AFT|EST|CAL) /, (m, a) => ({ ABT: 'about ', BEF: 'before ', AFT: 'after ', EST: 'about ', CAL: 'about ' })[a]).replace(/^BET (.+) AND /, 'between $1 and ').replace(' · ', ', ')
/* Person details, styled by each view */
function details(id, rel = ME) {
  const p = P[id], chips = (label, ids) => ids.length ? `<dt>${label}</dt><dd>${ids.map(i => `<button class="who" data-go="${i}">${esc(P[i].name)}</button>`).join('')}</dd>` : ''
  const link = ([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`
  const face = p.photo ? `<img class="face" src="photos/${esc(p.photo.file)}" alt="${esc(p.name)}" width="96" height="120">` : ''
  const credit = p.photo ? `<p class="credit">Photo: ${p.photo.url ? link([p.photo.credit, p.photo.url]) : esc(p.photo.credit)}</p>` : ''
  const story = p.text ? `<div class="story">${p.text.map(t => `<p>${esc(t)}</p>`).join('')}${credit}</div>` : ''
  const facts = p.events.map(([l, v]) => `<li><b>${esc(l)}</b> ${esc(tidy(v))}</li>`).join('') + (p.aliases.length ? `<li><b>Also known as</b> ${p.aliases.map(esc).join(', ')}</li>` : '')
  const refs = p.refs.map(k => { const [t, u] = SRC[k]; return `<li>${/^https:/.test(u) ? link([t, u]) : esc(t)}</li>` }).join('') + (p.links || []).filter(l => !p.refs.some(k => SRC[k][1] === l[1])).map(l => `<li>${link(l)}</li>`).join('')
  return { kin: kin(rel, id), facts: face + (facts ? `<ul class="facts">${facts}</ul>` : '') + story,
    links: `<dl class="links">${chips('Parents', p.parents)}${chips(p.partners.length > 1 ? 'Partners' : 'Partner', p.partners)}${chips('Children', p.children)}${chips('Siblings', p.siblings)}${chips('Half-siblings', p.half)}</dl>`,
    notes: (refs ? `<details><summary>Records</summary><ul>${refs}</ul></details>` : '') + ([ME, '@I2@', '@I4@', '@I25@'].includes(id) ? `<details lang="es"><summary>La Historia de Mi Apellido</summary>${ESSAY.map(t => `<p>${esc(t)}</p>`).join('')}</details>` : '') }
}
const readHash = () => { const m = location.hash.match(/^#(I\d+)(?:\/(all|near|down|up))?$/); return m && P['@' + m[1] + '@'] ? ['@' + m[1] + '@', m[2]] : null }
/* The address holds the person and cut, so a link or a change of view keeps both.
   Only Lines opens on everyone; the other views show a selected person's connection to Dylan. */
function writeHash(id, dir) {
  const hash = id ? '#' + id.replaceAll('@', '') + (dir ? '/' + dir : '') : ''
  document.querySelectorAll('.views a').forEach(a => { a.href = a.dataset.view + (a.dataset.view === 'lines.html' ? hash.replace('/near', '/all') : hash.replace('/all', '/near')) })
  try { history.replaceState(null, '', location.pathname + location.search + hash) } catch {}
}
addEventListener('hashchange', () => location.reload())
