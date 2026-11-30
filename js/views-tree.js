/* Kin — family tree view (focus-centred, immediate or extended) */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;
  const treeState = { extended: true };

  function card(p, relation, size) {
    const b = Kin.nextBirthday(p.birthday);
    const sub = b && b.days === 0 ? 'Birthday today' : relation;
    const gender = p.gender ? Kin.genderLabel(p.gender) : '';
    const blood = p.bloodGroup ? `<span class="chip chip-warm chip-sm">${UI().esc(p.bloodGroup)}</span>` : '';
    const genderChip = gender ? `<span class="chip chip-sm">${UI().esc(gender)}</span>` : '';
    const extras = [genderChip, blood].filter(Boolean).join('');
    return `
      <div class="tree-card" data-focus="${UI().esc(p.id)}" role="button" tabindex="0">
        ${UI().avatar(p, size || 40)}
        <span class="tree-card-text">
          <span class="tree-card-name">${UI().esc(Kin.displayName(p))}</span>
          ${extras ? `<span class="tree-card-sub">${extras} ${UI().esc(sub)}</span>` : `<span class="tree-card-sub">${UI().esc(sub)}</span>`}
        </span>
        <a class="tree-card-open" href="#/person/${encodeURIComponent(p.id)}" aria-label="Open ${UI().esc(Kin.displayName(p))}">${UI().icon('chevron', 16)}</a>
      </div>`;
  }

  function generation(label, people, relation, cls) {
    if (!people.length) return '';
    return `
      <section class="gen ${cls || ''}">
        <div class="gen-label">${UI().esc(label)}</div>
        <div class="gen-row">${people.map((p) => card(p, typeof relation === 'function' ? relation(p) : relation)).join('')}</div>
      </section>`;
  }

  function uniqueById(list) {
    const map = new Map();
    list.forEach((p) => { if (p) map.set(p.id, p); });
    return Array.from(map.values());
  }

  Kin.views.tree = function (root) {
    const s = Kin.state();
    if (!s.contacts.length) {
      Kin.setHeader({ title: 'Family tree', subtitle: 'Nobody yet' });
      root.innerHTML = `<div class="empty">
        ${UI().icon('tree', 38)}
        <h3>Build your family tree</h3>
        <p>Add people first — then link them as parents, partners, siblings, children or friends. The tree builds itself from those links.</p>
        <button class="btn btn-primary" type="button" data-add-first>${UI().icon('plus', 18)} Add a person</button>
      </div>`;
      return;
    }

    let focusId = Kin.treeFocus;
    if (!focusId || !Kin.getContact(focusId)) {
      focusId = (s.settings.meId && Kin.getContact(s.settings.meId)) ? s.settings.meId : s.contacts[0].id;
    }
    const focus = Kin.getContact(focusId);

    Kin.setHeader({
      title: 'Family tree',
      subtitle: treeState.extended ? 'Extended family — tap a card to centre' : 'Immediate family — tap a card to centre',
      actions: [{ icon: 'search', label: 'Find someone', onClick: () => pickFocus() }]
    });

    const parents = Kin.parentsOf(focus.id);
    const siblings = Kin.siblingsOf(focus.id);
    const partners = Kin.partnersOf(focus.id);
    const children = Kin.childrenOf(focus.id);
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

    const linked = new Set([focus.id]);
    s.relationships.forEach((r) => { linked.add(r.a); linked.add(r.b); });
    const unlinked = s.contacts.filter((c) => !linked.has(c.id));

    const hasFamily = parents.length || siblings.length || partners.length || children.length;
    const hasExtended = grandparents.length || grandchildren.length || auntsUncles.length || cousins.length || niecesNephews.length;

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

      <div class="tree">
        ${treeState.extended ? generation('Grandparents', grandparents, 'Grandparent') : ''}
        ${generation('Parents', parents, 'Parent')}
        ${treeState.extended ? generation('Aunts & uncles', auntsUncles, (p) => 'Aunt / uncle') : ''}
        ${generation('Siblings', siblings, 'Sibling')}
        <section class="gen gen-self">
          <div class="gen-label">${partners.length ? 'Partner & self' : 'This person'}</div>
          <div class="gen-row gen-row-self">
            ${card(focus, 'You are here', 52)}
            ${partners.map((p) => card(p, 'Partner')).join('')}
          </div>
        </section>
        ${treeState.extended ? generation('Cousins', cousins, (p) => 'Cousin') : ''}
        ${generation('Children', children, 'Child')}
        ${treeState.extended ? generation('Nieces & nephews', niecesNephews, (p) => 'Niece / nephew') : ''}
        ${treeState.extended ? generation('Grandchildren', grandchildren, 'Grandchild') : ''}
      </div>

      ${friends.length ? `<section class="card">
        <div class="section-head"><h3>Friends</h3><button class="link-btn" type="button" data-add-friend>Add a friend</button></div>
        <div class="chips" style="padding:0 16px 14px">
          ${friends.map((p) => `<a class="chip chip-person chip-friend" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')}
        </div>
      </section>` : ''}

      ${!hasFamily ? `<section class="card card-soft">
        <h3 class="card-title">No family links yet</h3>
        <p class="muted small pad">Add ${UI().esc(focus.first || 'their')}'s parents, partner or children and the tree will grow around this card.</p>
        <div class="btn-row">
          <button class="btn btn-ghost sm" type="button" data-quick="parent">Parent</button>
          <button class="btn btn-ghost sm" type="button" data-quick="partner">Partner</button>
          <button class="btn btn-ghost sm" type="button" data-quick="child">Child</button>
          <button class="btn btn-ghost sm" type="button" data-add-friend>Friend</button>
        </div>
      </section>` : ''}

      ${treeState.extended && !hasExtended ? `<p class="muted small page-note">Link aunts, uncles or cousins to any relative and they will appear here. Switch to Extended as the family grows.</p>` : ''}

      ${unlinked.length ? `<section class="card card-plain">
        <h3 class="card-title">Not linked yet (${unlinked.length})</h3>
        <p class="muted small pad">These people have no family or friend connection to anyone.</p>
        <div class="chips" style="padding:0 16px 14px">
          ${unlinked.slice(0, 24).map((p) => `<a class="chip chip-person" href="#/person/${encodeURIComponent(p.id)}">${UI().avatar(p, 22)}<span>${UI().esc(Kin.displayName(p))}</span></a>`).join('')}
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

    const addFirst = root.querySelector('[data-add-first]');
    if (addFirst) addFirst.addEventListener('click', () => Kin.openContactForm(null));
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
