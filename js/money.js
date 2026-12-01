/* Kin — money: lent/borrowed ledger, shared expenses, balances */
(function (global) {
  'use strict';

  const UI = () => Kin.UI;

  function nameOf(pid) {
    if (!pid) return '';
    const s = Kin.state();
    if (s.settings.meId === pid) return 'You';
    const c = Kin.getContact(pid);
    return c ? Kin.displayName(c) : '?';
  }

  function currencySymbol() {
    return Kin.money(0).replace(/[\d.,\s]/g, '');
  }

  /* ----------------------------------------------------------- debt sheet */

  function debtSheet(person, direction) {
    return new Promise((resolve) => {
      let settled = false;
      let dir = ['in', 'give'].includes(direction) ? direction : 'out';
      const titleFor = (d) => d === 'give' ? 'Give away / donate' : d === 'in' ? 'Money borrowed' : 'Money lent';

      const body = `
        <form class="form" id="debt-form" autocomplete="off" novalidate>
          <label class="field"><span>Direction</span>
            <div class="seg seg-inline" id="debt-dir">
              <button class="seg-btn ${dir === 'out' ? 'active' : ''}" type="button" data-dir="out">${UI().icon('arrowUpRight', 15)} I lent</button>
              <button class="seg-btn ${dir === 'in' ? 'active' : ''}" type="button" data-dir="in">${UI().icon('arrowDownLeft', 15)} I borrowed</button>
              <button class="seg-btn ${dir === 'give' ? 'active' : ''}" type="button" data-dir="give">${UI().icon('heart', 15)} Give away</button>
            </div>
          </label>
          <label class="field"><span>Amount (${UI().esc(currencySymbol())})</span>
            <input name="amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" required /></label>
          <div class="field-grid">
            <label class="field"><span>Date</span><input name="date" type="date" value="${Kin.todayYMD()}" /></label>
            <label class="field" id="due-field"><span>Due back (optional)</span><input name="due" type="date" /></label>
          </div>
          <label class="field"><span>Note</span><textarea name="note" rows="2" placeholder="What was it for?"></textarea></label>
          <p class="privacy-note" id="give-hint" hidden>${UI().icon('info', 13)} A gift, donation or prize is recorded for the story — it never counts as money owed and is never repaid.</p>
        </form>`;

      UI().sheet({
        title: titleFor(dir),
        subtitle: Kin.displayName(person),
        body,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          const form = el.querySelector('#debt-form');
          const syncDir = () => {
            el.querySelectorAll('#debt-dir [data-dir]').forEach((x) => x.classList.toggle('active', x.getAttribute('data-dir') === dir));
            el.querySelector('#due-field').hidden = dir === 'give';
            el.querySelector('#give-hint').hidden = dir !== 'give';
            const h = el.querySelector('.sheet-titles h2');
            if (h) h.textContent = titleFor(dir);
          };
          el.querySelectorAll('#debt-dir [data-dir]').forEach((b) => b.addEventListener('click', () => {
            dir = b.getAttribute('data-dir');
            syncDir();
          }));
          syncDir();
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const amount = Number(get('amount'));
            if (!(amount > 0)) {
              UI().toast('Enter an amount', { error: true });
              form.querySelector('[name="amount"]').focus();
              return;
            }
            const res = Kin.addDebt({
              personId: person.id, amount, direction: dir,
              date: get('date'), dueDate: dir === 'give' ? '' : get('due'), note: get('note')
            });
            if (res.error) { UI().toast(res.error, { error: true }); return; }
            settled = true;
            close();
            UI().toast(dir === 'give' ? 'Gift recorded — nothing owed' : dir === 'out' ? 'Lent recorded' : 'Borrow recorded');
            resolve(res.debt);
          });
        },
        onClose() { if (!settled) resolve(null); }
      });
    });
  }

  /* ------------------------------------------------------- repayment sheet */

  function repaySheet(debt) {
    return new Promise((resolve) => {
      const left = Kin.debtRemaining(debt);
      let settled = false;
      UI().sheet({
        title: 'Record a repayment',
        subtitle: `${nameOf(debt.personId)} · ${Kin.money(left)} left`,
        body: `
          <form class="form" id="repay-form" autocomplete="off" novalidate>
            <label class="field"><span>Amount repaid (${UI().esc(currencySymbol())})</span>
              <input name="amount" type="number" inputmode="decimal" min="0" step="0.01" value="${left}" required /></label>
            <label class="field"><span>Date</span><input name="date" type="date" value="${Kin.todayYMD()}" /></label>
            <label class="field"><span>Note</span><input name="note" type="text" placeholder="e.g. part payment, cash, bank transfer" /></label>
            <p class="privacy-note">${UI().icon('info', 13)} Pay back as much as you like — the balance goes down until it reaches zero.</p>
          </form>`,
        footer: `
          <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
          <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
        onMount(el, close) {
          el.querySelector('[data-cancel]').addEventListener('click', () => close());
          el.querySelector('[data-save]').addEventListener('click', () => {
            const form = el.querySelector('#repay-form');
            const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
            const res = Kin.repayDebt(debt.id, get('amount'), get('date'), get('note'));
            if (res.error) { UI().toast(res.error, { error: true }); return; }
            settled = true;
            close();
            UI().toast(res.remaining <= 0 ? 'Fully repaid — settled' : `${Kin.money(Number(get('amount')))} repaid · ${Kin.money(res.remaining)} left`);
            resolve(res.debt);
          });
        },
        onClose() { if (!settled) resolve(null); }
      });
    });
  }

  /* --------------------------------------------------- repayment history */

  function debtHistorySheet(debt) {
    UI().sheet({
      title: 'Repayment history',
      subtitle: `${nameOf(debt.personId)} · ${Kin.money(debt.amount)}`,
      body: `
        <div id="repay-history"></div>
        ${debt.direction === 'give' ? '' : `<button class="btn btn-ghost" type="button" data-add-repay>${UI().icon('plus', 16)} Add a repayment</button>`}`,
      onMount(el, close) {
        const draw = () => {
          const d = Kin.getDebt(debt.id);
          if (!d) return;
          const reps = (d.repayments || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
          const left = Kin.debtRemaining(d);
          const paid = Kin.round2(d.amount - left);
          const pct = Math.min(100, Math.round((paid / d.amount) * 100));
          el.querySelector('#repay-history').innerHTML = `
            ${d.direction === 'give' ? `<p class="muted small pad">This was a gift — ${UI().esc(Kin.money(d.amount))}, nothing to pay back.</p>` : `
            <div class="settle-box">
              <div class="kv"><span>Total</span><span>${UI().esc(Kin.money(d.amount))}</span></div>
              <div class="kv"><span>Repaid</span><span>${UI().esc(Kin.money(paid))}</span></div>
              <div class="kv"><span>Left</span><span class="${left > 0 ? 'money-pos' : 'muted'}">${d.settled ? 'Settled' : UI().esc(Kin.money(left))}</span></div>
              <div class="bar"><span style="width:${pct}%"></span></div>
            </div>`}
            ${reps.length ? reps.map((r) => `
              <div class="row">
                <span class="row-icon">${UI().icon('arrowDownLeft', 18)}</span>
                <span class="row-main">
                  <span class="row-title">${UI().esc(Kin.money(r.amount))}</span>
                  <span class="row-sub">${UI().esc(r.date)}${r.note ? ` · ${UI().esc(r.note)}` : ''}</span>
                </span>
                <button class="icon-btn sm" type="button" data-rem-repay="${UI().esc(r.id)}" aria-label="Remove this repayment">${UI().icon('trash', 16)}</button>
              </div>`).join('') : `<p class="muted small pad">${d.direction === 'give' ? '' : 'No repayments yet.'}</p>`}`;
          el.querySelectorAll('[data-rem-repay]').forEach((b) => b.addEventListener('click', () => {
            Kin.removeRepayment(d.id, b.getAttribute('data-rem-repay'));
            UI().toast('Repayment removed');
            draw();
          }));
        };
        draw();
        const add = el.querySelector('[data-add-repay]');
        if (add) add.addEventListener('click', async () => {
          const d = Kin.getDebt(debt.id);
          if (!d) return;
          await repaySheet(d);
          draw();
          close();
        });
      }
    });
  }

  /* -------------------------------------------------------- expense sheet */

  function expenseSheet(event) {
    return new Promise((resolve) => {
    const s = Kin.state();
    const me = s.settings.meId;
    const attendees = (event.people || []).filter((pid) => Kin.getContact(pid));

    const payerPeople = [
      ...(me ? [{ id: me, label: 'You' }] : []),
      ...attendees.map((pid) => ({ id: pid, label: Kin.displayName(Kin.getContact(pid)) }))
    ];
    if (!payerPeople.length) { UI().toast('Add people to this moment first', { error: true }); return; }

    const payerOpts = payerPeople.map((p) => `<option value="${UI().esc(p.id)}">${UI().esc(p.label)}</option>`).join('');
    const chosen = new Set([...attendees, ...(me ? [me] : [])]);

    const body = `
      <form class="form" id="expense-form" autocomplete="off" novalidate>
        <label class="field"><span>What was it?</span>
          <input name="title" type="text" placeholder="e.g. Dinner, fuel, tickets" required /></label>
        <div class="field-grid">
          <label class="field"><span>Amount (${UI().esc(currencySymbol())})</span>
            <input name="amount" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" required /></label>
          <label class="field"><span>Paid by</span><select name="paidBy">${payerOpts}</select></label>
        </div>
        <label class="field"><span>Split between</span>
          <button class="btn btn-ghost sm" type="button" id="pick-split">${UI().icon('users', 16)} Choose people</button>
          <div id="split-chips">${Array.from(chosen).map((pid) => `<span class="chip chip-person chip-sm" data-rem-split="${UI().esc(pid)}">${UI().avatar(Kin.getContact(pid) || { id: pid }, 22)}<span>${UI().esc(nameOf(pid))}</span>${UI().icon('x', 12)}</span>`).join('')}</div>
          <small class="hint">Split equally between everyone selected.</small>
        </label>
        <label class="field"><span>Date</span><input name="date" type="date" value="${UI().esc(event.date || Kin.todayYMD())}" /></label>
        <label class="field"><span>Note</span><textarea name="note" rows="2"></textarea></label>
      </form>`;

    let settled = false;

    UI().sheet({
      title: 'Add expense',
      subtitle: event.title || '',
      body,
      footer: `
        <button class="btn btn-ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn-primary" type="button" data-save>${UI().icon('check', 18)} Save</button>`,
      onMount(el, close) {
        el.querySelector('[data-cancel]').addEventListener('click', () => close());

        const renderChips = () => {
          const wrap = el.querySelector('#split-chips');
          wrap.innerHTML = Array.from(chosen).map((pid) => `
            <span class="chip chip-person chip-sm" data-rem-split="${UI().esc(pid)}">
              ${UI().avatar(Kin.getContact(pid) || { id: pid }, 22)}<span>${UI().esc(nameOf(pid))}</span>${UI().icon('x', 12)}
            </span>`).join('');
        };

        el.querySelector('#pick-split').addEventListener('click', async () => {
          const picked = await UI().multiPicker({
            title: 'Split between',
            subtitle: 'Everyone shares equally',
            selected: Array.from(chosen)
          });
          if (!picked) return;
          chosen.clear();
          picked.forEach((id) => { if (id !== '__new__' && (Kin.getContact(id) || id === me)) chosen.add(id); });
          renderChips();
        });

        el.querySelector('#split-chips').addEventListener('click', (ev) => {
          const rm = ev.target.closest('[data-rem-split]');
          if (rm) { chosen.delete(rm.getAttribute('data-rem-split')); renderChips(); }
        });

        el.querySelector('[data-save]').addEventListener('click', () => {
          const form = el.querySelector('#expense-form');
          const get = (n) => (form.querySelector(`[name="${n}"]`) || {}).value || '';
          const amount = Number(get('amount'));
          const title = get('title').trim();
          if (!title) { UI().toast('Add a name', { error: true }); form.querySelector('[name="title"]').focus(); return; }
          if (!(amount > 0)) { UI().toast('Enter an amount', { error: true }); form.querySelector('[name="amount"]').focus(); return; }
          const res = Kin.addExpense({
            eventId: event.id, title, amount,
            paidBy: get('paidBy'),
            splitAmong: Array.from(chosen),
            date: get('date'), note: get('note')
          });
          if (res.error) { UI().toast(res.error, { error: true }); return; }
          settled = true;
          close();
          UI().toast('Expense added');
          resolve(res.expense);
        });
      },
      onClose() { if (!settled) resolve(null); }
    });
    });
  }

  /* --------------------------------------------------------- event card */

  function expenseRow(x) {
    const n = (x.splitAmong || []).length;
    return `
      <div class="row">
        <span class="row-icon">${UI().icon('receipt', 20)}</span>
        <span class="row-main">
          <span class="row-title">${UI().esc(x.title)} · ${UI().esc(Kin.money(x.amount))}</span>
          <span class="row-sub">Paid by ${UI().esc(nameOf(x.paidBy))} · split ${n} way${n === 1 ? '' : 's'}${x.settled ? ' · settled' : ''}</span>
        </span>
        <button class="icon-btn sm ${x.settled ? '' : 'accent'}" type="button" data-settle-expense="${UI().esc(x.id)}" aria-label="${x.settled ? 'Reopen expense' : 'Settle expense'}">${UI().icon(x.settled ? 'clock' : 'check', 17)}</button>
        <button class="icon-btn sm" type="button" data-del-expense="${UI().esc(x.id)}" aria-label="Delete expense">${UI().icon('trash', 16)}</button>
      </div>`;
  }

  function expensesCard(e) {
    const list = Kin.expenses(e.id);
    const bals = Kin.expenseBalances(e.id).filter((b) => Math.abs(b.net) > 0.005);
    return `
      <section class="card">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('coins', 15)} Expenses</h3>
          <button class="link-btn" type="button" data-add-expense>Add</button>
        </div>
        ${list.length ? `<div class="list">${list.map(expenseRow).join('')}</div>`
          : `<p class="muted small pad">No shared expenses yet. Add who paid, then split it between the group.</p>`}
        ${bals.length ? `<div class="settle-box">
          <h4 class="card-title">Who owes whom</h4>
          ${bals.map((b) => `
            <div class="kv">
              <span>${UI().esc(nameOf(b.personId))}</span>
              <span class="${b.net > 0 ? 'money-pos' : 'money-neg'}">${b.net > 0 ? 'gets back' : 'owes'} ${UI().esc(Kin.money(Math.abs(b.net)))}</span>
            </div>`).join('')}
        </div>` : ''}
      </section>`;
  }

  function bindExpenses(root, e) {
    const add = root.querySelector('[data-add-expense]');
    if (add) add.addEventListener('click', () => expenseSheet(e));
    root.querySelectorAll('[data-settle-expense]').forEach((b) => b.addEventListener('click', () => {
      const x = Kin.getExpense(b.getAttribute('data-settle-expense'));
      if (!x) return;
      const next = !x.settled;
      Kin.settleExpense(x.id, next);
      UI().toast(next ? 'Expense settled' : 'Expense reopened');
    }));
    root.querySelectorAll('[data-del-expense]').forEach((b) => b.addEventListener('click', async () => {
      const x = Kin.getExpense(b.getAttribute('data-del-expense'));
      if (!x) return;
      const ok = await UI().confirm({
        title: 'Delete expense?',
        message: `“${UI().esc(x.title)}” will be removed from this moment.`,
        confirmText: 'Delete',
        danger: true
      });
      if (ok) { Kin.deleteExpense(x.id); UI().toast('Expense deleted'); }
    }));
  }

  /* -------------------------------------------------------- person card */

  function ledgerCard(c) {
    const net = Kin.personMoney(c.id);
    const debts = Kin.debts().filter((d) => d.personId === c.id && !d.settled);
    const shared = Kin.expenses('').filter((x) => !x.settled && (x.paidBy === c.id || (x.splitAmong || []).includes(c.id)));
    const allDebts = Kin.debts().filter((d) => d.personId === c.id);
    const thanks = (Kin.thanks && Kin.thanks(c.id)) || [];

    // Money-only transaction history: thanks live in their own card below.
    const tx = [];
    allDebts.forEach((d) => {
      tx.push({ kind: 'debt', label: d.direction === 'out' ? 'Lent' : d.direction === 'in' ? 'Borrowed' : 'Gift', amount: d.amount, date: d.date, direction: d.direction, settled: d.settled, note: d.note, id: d.id });
      (d.repayments || []).forEach((r) => tx.push({ kind: 'repayment', label: 'Repayment', amount: r.amount, date: r.date, direction: 'in', note: r.note, id: r.id, parent: d.id }));
    });
    shared.forEach((x) => tx.push({ kind: 'expense', label: x.title, amount: x.amount, date: x.date, settled: x.settled, note: x.note, id: x.id }));
    tx.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const recentTx = tx.slice(0, 12);

    const balChip = net > 0
      ? `<span class="chip chip-accent chip-sm">${UI().esc(Kin.displayName(c))} owes you ${UI().esc(Kin.money(net))}</span>`
      : net < 0
        ? `<span class="chip chip-warm chip-sm">You owe ${UI().esc(Kin.money(-net))}</span>`
        : `<span class="chip chip-sm">All settled up</span>`;

    const txRows = recentTx.length ? recentTx.map((t) => {
      let icon = 'coins'; let cls = 'muted'; let dirText = '';
      if (t.kind === 'debt') {
        icon = t.direction === 'out' ? 'arrowUpRight' : t.direction === 'in' ? 'arrowDownLeft' : 'heart';
        cls = t.direction === 'out' ? 'money-pos' : t.direction === 'in' ? 'money-neg' : 'warm';
        dirText = t.settled ? ' settled' : '';
      } else if (t.kind === 'repayment') {
        icon = 'repeat'; cls = 'money-pos'; dirText = ' · repaid';
      } else if (t.kind === 'expense') {
        icon = 'receipt'; cls = 'muted'; dirText = t.settled ? ' settled' : '';
      }
      const amt = t.amount != null ? ` · ${UI().esc(Kin.money(t.amount))}` : '';
      return `
        <div class="row">
          <span class="row-icon small-icon">${UI().icon(icon, 16)}</span>
          <span class="row-main">
            <span class="row-title">${UI().esc(t.label)}${amt}</span>
            <span class="row-sub">${UI().esc(t.date)}${dirText}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
          </span>
        </div>`;
    }).join('') : `<p class="muted small pad">No money transactions with ${UI().esc(c.first || 'them')} yet. Lend, borrow or split an expense to see it here.</p>`;

    const thanksRows = thanks.length ? thanks.map((t) => {
      const k = Kin.THANK_KINDS.find((tk) => tk.value === t.kind) || { label: 'Thanks', icon: 'sparkle' };
      const dir = t.direction === 'from_me' ? 'I gave' : t.direction === 'from_them' ? 'They gave' : '';
      const amt = t.amount ? ` · ${UI().esc(Kin.money(t.amount))}` : '';
      return `
        <div class="row thanks-row">
          <span class="row-icon-wrap thanks-icon">${UI().icon(k.icon, 18)}</span>
          <span class="row-main">
            <span class="row-title">${UI().esc(t.title || k.label)}${amt}</span>
            <span class="row-sub">${UI().esc(t.date)}${dir ? ` · ${dir}` : ''}${t.note ? ` · ${UI().esc(t.note)}` : ''}</span>
          </span>
        </div>`;
    }).join('') : '';

    return `
      <section class="card">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('coins', 15)} Money</h3>
          ${balChip}
        </div>

        ${debts.length ? `<div class="list">${debts.map((d) => `
          <div class="row">
            <span class="row-icon">${UI().icon(d.direction === 'out' ? 'arrowUpRight' : 'arrowDownLeft', 20)}</span>
            <span class="row-main">
              <span class="row-title">${d.direction === 'out' ? 'Lent' : 'Borrowed'} · ${UI().esc(Kin.money(d.amount))}</span>
              <span class="row-sub">${UI().esc(d.date)}${d.dueDate ? ` · due ${UI().esc(d.dueDate)}` : ''}${d.note ? ` · ${UI().esc(d.note)}` : ''}</span>
            </span>
            <button class="icon-btn sm accent" type="button" data-settle-debt="${UI().esc(d.id)}" aria-label="Mark as settled">${UI().icon('check', 17)}</button>
            <button class="icon-btn sm" type="button" data-repay-debt="${UI().esc(d.id)}" aria-label="Repay part of debt">${UI().icon('repeat', 16)} Repay</button>
            <button class="icon-btn sm" type="button" data-del-debt="${UI().esc(d.id)}" aria-label="Delete entry">${UI().icon('trash', 16)}</button>
          </div>`).join('')}</div>`
          : `<p class="muted small pad">No money lent or borrowed with ${UI().esc(c.first || 'them')} yet.</p>`}

        <section class="card" style="margin-top:12px">
          <div class="section-head">
            <h3 class="card-title">${UI().icon('clock', 15)} Transaction history</h3>
            <span class="muted small" style="color:var(--muted)">${recentTx.length} recent</span>
          </div>
          ${txRows}
        </section>

        ${shared.length ? `<div class="chip-line" style="padding:0 16px 8px">
          <span class="chip-label">Shared expenses</span>
          ${shared.slice(0, 4).map((x) => {
            const ev = Kin.getEvent(x.eventId);
            return `<a class="chip chip-sm" href="${ev ? `#/moment/${encodeURIComponent(ev.id)}` : '#/insights'}">${UI().esc(x.title)} · ${UI().esc(Kin.money(x.amount))}</a>`;
          }).join('')}
        </div>` : ''}
        <div class="btn-row">
          <button class="btn btn-ghost sm" type="button" data-lend>${UI().icon('arrowUpRight', 16)} Lent</button>
          <button class="btn btn-ghost sm" type="button" data-borrow>${UI().icon('arrowDownLeft', 16)} Borrowed</button>
        </div>
      </section>

      <section class="card card-thanks">
        <div class="section-head">
          <h3 class="card-title">${UI().icon('heart', 15)} Special thanks</h3>
          <button class="link-btn" type="button" data-add-thanks>${UI().icon('plus', 14)} Record</button>
        </div>
        ${thanks.length ? `<div class="list">${thanksRows}</div>` : `<p class="muted small pad">No special thanks yet. Record gratitude, gifts or care — it never creates a debt.</p>`}
      </section>`;
  }

  function bindLedger(root, c) {
    const lend = root.querySelector('[data-lend]');
    if (lend) lend.addEventListener('click', () => debtSheet(c, 'out'));
    const borrow = root.querySelector('[data-borrow]');
    if (borrow) borrow.addEventListener('click', () => debtSheet(c, 'in'));
    const addThanks = root.querySelector('[data-add-thanks]');
    if (addThanks) addThanks.addEventListener('click', () => {
      if (Kin.openSpecialThanks) Kin.openSpecialThanks(c);
    });
    root.querySelectorAll('[data-settle-debt]').forEach((b) => b.addEventListener('click', () => {
      const d = Kin.getDebt(b.getAttribute('data-settle-debt'));
      if (d) { Kin.settleDebt(d.id, true); UI().toast('Marked as settled'); }
    }));
    root.querySelectorAll('[data-repay-debt]').forEach((b) => b.addEventListener('click', async () => {
      const d = Kin.getDebt(b.getAttribute('data-repay-debt'));
      if (!d) return;
      await repaySheet(d);
    }));
    root.querySelectorAll('[data-del-debt]').forEach((b) => b.addEventListener('click', async () => {
      const d = Kin.getDebt(b.getAttribute('data-del-debt'));
      if (!d) return;
      const ok = await UI().confirm({
        title: 'Delete this entry?',
        message: `${d.direction === 'out' ? 'Lent' : 'Borrowed'} ${UI().esc(Kin.money(d.amount))} on ${UI().esc(d.date)} will be removed.`,
        confirmText: 'Delete',
        danger: true
      });
      if (ok) { Kin.deleteDebt(d.id); UI().toast('Entry deleted'); }
    }));
  }

  Kin.ledger = {
    nameOf,
    debtSheet,
    expenseSheet,
    expensesCard,
    bindExpenses,
    ledgerCard,
    bindLedger
  };
})(window);