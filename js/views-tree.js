/* Kin — family tree: connected chart (focus-centred, immediate or extended).
   Kin.treeChart() is the one layout used by both the on-screen chart and the
   image / PDF / QR exports, so what you see is what you share. */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const treeState = { extended: true };
  Kin.treeState = treeState;

  const NODE_W = 196;
  const NODE_H = 62;
  const GAP = 14;
  const GEN_GAP = 58;
  const PAD = 10;

  function uniqueById(list) {
    const map = new Map();
    list.forEach((p) => { if (p) map.set(p.id, p); });
    return Array.from(map.values());
  }

  /* One shared derivation used by the view and the exports. */
  function treeModel(focusId, extended) {
    const s = Kin.state();
    const focus = Kin.getContact(focusId);
    if (!focus) return null;

    const parents = Kin.parentsOf(focus.id);
    const siblings = Kin.siblingsOf(focus.id);
    const partners = Kin.partnersOf(focus.id);
    /* children of the focus and of their partners (blended families:
       step-children and the children's other parents are included) */
    const ownChildren = Kin.childrenOf(focus.id);
    const ownChildIds = new Set(ownChildren.map((c) => c.id));
    const children = uniqueById(ownChildren.concat(partners.flatMap((p) => Kin.childrenOf(p.id))));
    const friends = Kin.friendsOf(focus.id);

    const seen = new Set([focus.id, ...parents, ...siblings, ...partners, ...children].map((p) => p.id));
    const fresh = (list) => uniqueById(list).filter((p) => !seen.has(p.id));

    const grandparents = uniqueById(parents.flatMap((p) => Kin.parentsOf(p.id))).filter((p) => p.id !== focus.id);
    grandparents.forEach((p) => seen.add(p.id));
    const grandchildren = uniqueById(children.flatMap((c) => Kin.childrenOf(c.id))).filter((p) => !seen.has(p.id));
    grandchildren.forEach((p) => seen.add(p.id));

    const auntsUncles = fresh(parents.flatMap((p) => Kin.siblingsOf(p.id)));
    const cousins = fresh(auntsUncles.flatMap((p) => Kin.childrenOf(p.id)));
    const niecesNephews = fresh(siblings.flatMap((p) => Kin.childrenOf(p.id)));

    /* the children's other parents — the second household of a blended family */
    const partnerIds = new Set(partners.map((p) => p.id));
    const coParents = uniqueById(children.flatMap((c) => Kin.parentsOf(c.id)))
      .filter((p) => p.id !== focus.id && !partnerIds.has(p.id) && !seen.has(p.id));
    coParents.forEach((p) => seen.add(p.id));

    const linked = new Set([focus.id]);
    s.relationships.forEach((r) => { linked.add(r.a); linked.add(r.b); });
    const unlinked = s.contacts.filter((c) => !linked.has(c.id));

    const hasFamily = !!(parents.length || siblings.length || partners.length || children.length);
    const hasExtended = !!(grandparents.length || grandchildren.length || auntsUncles.length || cousins.length || niecesNephews.length);

    const rows = [];
    if (extended) rows.push({ label: 'Grandparents', gen: -2, people: grandparents.map((p) => ({ p, relation: 'Grandparent' })) });
    rows.push({ label: 'Parents', gen: -1, people: parents.map((p) => ({ p, relation: 'Parent' })) });
    if (extended) rows.push({ label: 'Aunts & uncles', gen: -1, people: auntsUncles.map((p) => ({ p, relation: 'Aunt / uncle' })) });
    rows.push({ label: 'Siblings', gen: 0, people: siblings.map((p) => ({ p, relation: 'Sibling' })) });
    rows.push({
      label: partners.length ? 'Partner & self' : 'This person',
      gen: 0,
      self: true,
      people: [
        { p: focus, relation: 'You are here' },
        ...partners.map((p) => ({ p, relation: 'Partner' })),
        ...coParents.map((p) => ({ p, relation: 'Co-parent' }))
      ]
    });
    if (extended) rows.push({ label: 'Cousins', gen: 0, people: cousins.map((p) => ({ p, relation: 'Cousin' })) });
    rows.push({
      label: children.some((c) => !ownChildIds.has(c.id)) ? 'Children & step-children' : 'Children',
      gen: 1,
      people: children.map((p) => ({ p, relation: ownChildIds.has(p.id) ? 'Child' : 'Step-child' }))
    });
    if (extended) rows.push({ label: 'Nieces & nephews', gen: 1, people: niecesNephews.map((p) => ({ p, relation: 'Niece / nephew' })) });
    if (extended) rows.push({ label: 'Grandchildren', gen: 2, people: grandchildren.map((p) => ({ p, relation: 'Grandchild' })) });

    return { focus, rows, friends, unlinked, hasFamily, hasExtended };
  }
  Kin.treeModel = treeModel;

  /* ------------------------------------------------------------- layout */

  /* Layered chart: one row per generation, cards centred, partners joined
     by a line, children dropping from their parent couple (or parent). */
  function treeChart(focusId, extended) {
    const model = treeModel(focusId, extended);
    if (!model) return null;
    const s = Kin.state();

    /* flatten rows into generations, de-duplicating people */
    const byId = new Map();
    const gens = new Map(); /* gen -> [node] */
    model.rows.forEach((row) => {
      row.people.forEach((it) => {
        if (byId.has(it.p.id)) return;
        const node = {
          p: it.p, relation: it.relation, gen: row.gen,
          self: !!(row.self && it.p.id === model.focus.id),
          x: 0, y: 0, w: NODE_W, h: NODE_H
        };
        byId.set(it.p.id, node);
        if (!gens.has(row.gen)) gens.set(row.gen, []);
        gens.get(row.gen).push(node);
      });
    });

    const genList = Array.from(gens.keys()).sort((a, b) => a - b);
    const rowW = (list) => list.length * NODE_W + (list.length - 1) * GAP;
    const maxW = Math.max(...genList.map((g) => rowW(gens.get(g))), NODE_W);
    genList.forEach((g, i) => {
      const list = gens.get(g);
      const startX = PAD + (maxW - rowW(list)) / 2;
      list.forEach((n, j) => {
        n.x = startX + j * (NODE_W + GAP);
        n.y = PAD + i * (NODE_H + GEN_GAP);
      });
    });

    const cx = (n) => n.x + n.w / 2;

    /* partner couples among visible nodes */
    const rels = s.relationships;
    const couples = [];
    const partnerNodes = (id) => {
      const out = [];
      rels.forEach((r) => {
        if (r.type !== 'partner') return;
        const other = r.a === id ? r.b : r.b === id ? r.a : null;
        if (other && byId.has(other)) out.push(byId.get(other));
      });
      return out;
    };
    rels.forEach((r) => {
      if (r.type !== 'partner') return;
      const a = byId.get(r.a);
      const b = byId.get(r.b);
      if (a && b && a !== b) couples.push({ a, b });
    });

    /* parent -> child links, anchored on the parent's couple when possible */
    const isParent = (pid, cid) => rels.some((r) => r.type === 'parent' && r.a === pid && r.b === cid);
    const groups = new Map(); /* anchor key -> { ax, ay, children: [node] } */
    rels.forEach((r) => {
      if (r.type !== 'parent') return;
      const parent = byId.get(r.a);
      const child = byId.get(r.b);
      if (!parent || !child) return;
      let ax;
      let ay;
      const partners = partnerNodes(parent.p.id);
      let anchor = null;
      for (const pn of partners) { if (isParent(pn.p.id, child.p.id)) { anchor = pn; break; } }
      if (!anchor && partners.length === 1) anchor = partners[0];
      if (anchor) { ax = (cx(parent) + cx(anchor)) / 2; ay = parent.y + parent.h / 2; }
      else { ax = cx(parent); ay = parent.y + parent.h; }
      const key = `${Math.round(ax)}:${Math.round(ay)}`;
      if (!groups.has(key)) groups.set(key, { ax, ay, children: [] });
      const g = groups.get(key);
      if (!g.children.includes(child)) g.children.push(child);
    });
    const links = [];
    groups.forEach((g) => {
      const minY = Math.min(...g.children.map((c) => c.y));
      const midY = g.ay + (minY - g.ay) / 2;
      g.children.forEach((c) => links.push({ ax: g.ax, ay: g.ay, midY, child: c }));
    });

    return {
      focus: model.focus, nodes: Array.from(byId.values()), couples, links,
      friends: model.friends, unlinked: model.unlinked,
      hasFamily: model.hasFamily, hasExtended: model.hasExtended,
      width: maxW + PAD * 2,
      height: PAD * 2 + genList.length * NODE_H + (genList.length - 1) * GEN_GAP
    };
  }
  Kin.treeChart = treeChart;

  /* --------------------------------------------------------------- view */

  function nodeCard(n) {
    const p = n.p;
    const deceased = p.status === 'deceased';
    const lost = p.status === 'lost';
    const sub = [n.relation, deceased ? '† in memory' : '', lost ? 'lost touch' : ''].filter(Boolean).join(' · ');
    const style = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px`;
    return `
      <div class="tree-card tree-node${n.self ? ' self' : ''}${deceased ? ' is-deceased' : ''}" style="${style}" data-focus="${UI().esc(p.id)}" role="button" tabindex="0">
        ${UI().avatar(p, 36)}
        <span class="tree-card-text">
          <span class="tree-card-name">${UI().esc(Kin.displayName(p))}${p.favorite ? ` <span class="node-star">${UI().icon('star', 12)}</span>` : ''}</span>
          <span class="tree-card-sub">${UI().esc(sub)}</span>
        </span>
      </div>`;
  }

  function chartSvg(chart) {
    const coupleLines = chart.couples.map(({ a, b }) => {
      const y = a.y + a.h / 2;
      const x1 = b.x > a.x ? a.x + a.w : a.x;
      const x2 = b.x > a.x ? b.x : b.x + b.w;
      return `<line class="link-couple" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" />`;
    }).join('');
    const childPaths = chart.links.map((l) => {
      const cy = l.child.y;
      const cx = l.child.x + l.child.w / 2;
      const d = Math.abs(l.ax - cx) < 1
        ? `M${l.ax} ${l.ay}V${cy}`
        : `M${l.ax} ${l.ay}V${l.midY}H${cx}V${cy}`;
      return `<path class="link-child" d="${d}" />`;
    }).join('');
    const dots = chart.links
      .filter((l, i, arr) => arr.findIndex((x) => x.ax === l.ax && x.ay === l.ay) === i && chart.couples.some((c) => {
        const y = c.a.y + c.a.h / 2;
        return Math.abs(y - l.ay) < 1;
      }))
      .map((l) => `<circle class="link-dot" cx="${l.ax}" cy="${l.ay}" r="2.6" />`).join('');
    return `<svg class="tree-links" width="${chart.width}" height="${chart.height}" viewBox="0 0 ${chart.width} ${chart.height}" aria-hidden="true">${coupleLines}${childPaths}${dots}</svg>`;
  }

  Kin.views.tree = function (root) {
    const s = Kin.state();
    if (!s.contacts.length) {
      Kin.setHeader({ title: 'Family tree', subtitle: 'Nobody yet' });
      root.innerHTML = `<div class="empty">
        ${UI().icon('tree', 38)}
        <h3>Build your family tree</h3>
        <p>Add people first, then link them as parents, partners, siblings or children. The chart draws itself from those links.</p>
        <button class="btn btn-primary" type="button" data-add-first>${UI().icon('plus', 18)} Add a person</button>
      </div>`;
      const addFirst = root.querySelector('[data-add-first]');
      if (addFirst) addFirst.addEventListener('click', () => Kin.openContactForm(null));
      return;
    }

    let focusId = Kin.treeFocus;
    if (!focusId || !Kin.getContact(focusId)) {
      focusId = (s.settings.meId && Kin.getContact(s.settings.meId)) ? s.settings.meId : s.contacts[0].id;
    }
    const chart = treeChart(focusId, treeState.extended);
    const { focus } = chart;

    Kin.setHeader({
      title: 'Family tree',
      subtitle: treeState.extended ? 'Extended family — tap a card to centre' : 'Immediate family — tap a card to centre',
      actions: [
        { icon: 'search', label: 'Find someone', onClick: () => pickFocus() },
        { icon: 'image', label: 'Export as image', onClick: () => Kin.share.treeImage() },
        { icon: 'file', label: 'Export as PDF', onClick: () => Kin.share.treePDF() },
        { icon: 'qr', label: 'QR — add this tree', onClick: () => Kin.share.treeQR() }
      ]
    });

    root.innerHTML = `
      <div class="tree-focus">
        <div class="tree-focus-head">
          <div class="tree-focus-who">
            ${UI().avatar(focus, 54)}
            <div>
              <h2>${UI().esc(Kin.displayName(focus))}</h2>
              <p class="muted small">${focus.birthday ? UI().esc(UI().birthdayText(focus.birthday)) : 'Centred on this person'}</p>
            </div>
          </div>
          <button class="btn btn-ghost sm" type="button" data-pick-focus>${UI().icon('search', 15)} Change</button>
        </div>
        <div class="seg seg-inline tree-mode">
          <button class="seg-btn ${!treeState.extended ? 'active' : ''}" type="button" data-tree-mode="0">Immediate</button>
          <button class="seg-btn ${treeState.extended ? 'active' : ''}" type="button" data-tree-mode="1">Extended</button>
        </div>
      </div>

      <div class="tree-chart-wrap">
        <div class="tree-chart" style="width:${chart.width}px;height:${chart.height}px">
          ${chartSvg(chart)}
          ${chart.nodes.map(nodeCard).join('')}
        </div>
      </div>
      <p class="muted small page-note">A line joins partners; children drop from their parents. Tap any card to centre the chart there.</p>

      ${chart.friends.length ? `<section class="card">
        <div class="section-head"><h3>Friends</h3><button class="link-btn" type="button" data-add-friend>Add a friend</button></div>
        <div class="chips" style="padding:0 16px 14px">
          ${chart.friends.map((p) => `<a class="chip chip-person chip-friend" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')}
        </div>
      </section>` : ''}

      ${!chart.hasFamily ? `<section class="card card-soft">
        <h3 class="card-title">No family links yet</h3>
        <p class="muted small pad">Add ${UI().esc(focus.first || 'their')}'s parents, partner or children and the chart will grow around this card.</p>
        <div class="btn-row">
          <button class="btn btn-ghost sm" type="button" data-quick="parent">Parent</button>
          <button class="btn btn-ghost sm" type="button" data-quick="partner">Partner</button>
          <button class="btn btn-ghost sm" type="button" data-quick="child">Child</button>
          <button class="btn btn-ghost sm" type="button" data-add-friend>Friend</button>
        </div>
      </section>` : ''}

      ${treeState.extended && !chart.hasExtended ? `<p class="muted small page-note">Link aunts, uncles or cousins to any relative and they will appear here. Switch to Extended as the family grows.</p>` : ''}

      ${chart.unlinked.length ? `<section class="card card-plain">
        <h3 class="card-title">Not linked yet (${chart.unlinked.length})</h3>
        <p class="muted small pad">These people have no family or friend connection to anyone.</p>
        <div class="chips" style="padding:0 16px 14px">
          ${chart.unlinked.slice(0, 24).map((p) => `<a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')}
        </div>
      </section>` : ''}
    `;

    root.querySelectorAll('[data-focus]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        Kin.treeFocus = el.getAttribute('data-focus');
        Kin.rerender();
      });
    });

    const change = root.querySelector('[data-pick-focus]');
    if (change) change.addEventListener('click', () => pickFocus(focus.id));

    root.querySelectorAll('[data-tree-mode]').forEach((b) => b.addEventListener('click', () => {
      treeState.extended = b.getAttribute('data-tree-mode') === '1';
      Kin.rerender();
    }));

    root.querySelectorAll('[data-quick]').forEach((b) => {
      b.addEventListener('click', () => Kin.quickLink(focus.id, b.getAttribute('data-quick')));
    });

    root.querySelectorAll('[data-add-friend]').forEach((b) => b.addEventListener('click', async () => {
      const picked = await UI().personPicker({ title: 'Add a friend', subtitle: `Friendship with ${Kin.displayName(focus)}`, exclude: [focus.id] });
      if (!picked || picked === '__new__') return;
      const res = Kin.addRelationship('friend', focus.id, picked);
      if (res.error) UI().toast(res.error, { error: true });
      else UI().toast('Friendship added');
    }));
  };

  async function pickFocus(currentId) {
    const id = await UI().personPicker({ title: 'Centre the tree on…', subtitle: 'Choose a person', exclude: [] });
    if (!id || id === '__new__') return;
    Kin.treeFocus = id;
    Kin.rerender();
  }

  /* quick link used from tree empty state */
  Kin.quickLink = async function (focusId, kind) {
    const focus = Kin.getContact(focusId);
    if (!focus) return;
    const labels = { parent: 'Who is the parent?', partner: 'Who is the partner?', child: 'Who is the child?', friend: 'Who is a friend?' };
    const id = await UI().personPicker({ title: labels[kind] || 'Choose a person', exclude: [focusId] });
    if (!id) return;
    let personId = id;
    if (id === '__new__') {
      const created = await Kin.openContactForm(null);
      if (!created) return;
      personId = created.id;
    }
    const rel = kind === 'parent' ? Kin.addRelationship('parent', personId, focusId)
      : kind === 'child' ? Kin.addRelationship('parent', focusId, personId)
      : kind === 'friend' ? Kin.addRelationship('friend', focusId, personId)
      : Kin.addRelationship('partner', focusId, personId);
    if (rel.error) UI().toast(rel.error, { error: true });
    else UI().toast(kind === 'friend' ? 'Friendship added' : 'Family link added');
  };
})(window);