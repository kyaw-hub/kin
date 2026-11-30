# Kin — Family Contacts

A private, installable web app for keeping up with the people who matter: phone
numbers, addresses, birthdays, and who is related to whom.

Everything is stored **on the device**. No account, no server, no tracking.

---

## What it does (v1)

**People**
- Name, nickname, multiple phone numbers, email, full address, tags, notes
- Photo (downscaled and stored locally)
- Search across names, phones, places, tags and notes
- Sort by first or last name

**Family**
- Link people as parent, partner, sibling or child
- A focus-centred family tree: grandparents, parents, siblings, partner, children, grandchildren
- Tap any card to re-centre the tree on that person
- Sibling links are also inferred from shared parents
- Cycle protection, so you can't make someone their own ancestor

**Dates**
- Birthdays with optional birth year (age is calculated)
- “Coming up” list sorted by days until, plus an all-months view
- Export all birthdays as a `.ics` calendar file so the phone's own calendar
  rings every year — this is how reminders work while the app is closed
- Birthdays can be `YYYY-MM-DD` or `MM/DD` when the year is unknown

**Data**
- Automatic saving to IndexedDB (falls back to localStorage)
- JSON backup export / restore (replace or merge)
- “Explore a sample family” to try it before entering your own data

---

## Run it

Any static web server works — there is no build step.

```sh
cd kin
python3 -m http.server 4173
# open http://localhost:4173
```

Opening `index.html` directly with `file://` mostly works too, but installability
and the service worker need `http(s)://`.

---

## Put it on your phones

The app has to live at an `https://` address before Android or iPhone will
install it. Pick one:

### Option A — Netlify Drop (easiest, free)
1. Zip the `kin` folder (or just have the folder ready).
2. Go to <https://app.netlify.com/drop>, sign in, drag the folder in.
3. You get a URL like `https://kin-xyz.netlify.app`.
4. Open it on each phone and install (below).

### Option B — GitHub Pages (free, versioned)
```sh
cd kin
git init && git add . && git commit -m "Kin v1"
gh repo create kin --public --source=. --push
gh api -X POST repos/:owner/kin/pages -f 'source[branch]=main' -f 'source[path]=/'
```
Then open `https://<your-user>.github.io/kin/`.

### Option C — Cloudflare Pages / Vercel
Create a project, upload the folder, done. Same result.

### Install on the phone
- **Android (Chrome):** open the URL → ⋮ menu → **Add to Home screen**
  (or use the “Install Kin” button in Settings).
- **iPhone (Safari):** open the URL → Share → **Add to Home Screen**.
  Must be Safari; Chrome on iOS cannot install PWAs.

Each phone keeps its **own** copy of the data. To move a phone or share a
snapshot, use Settings → Export backup, then import on the other device
(merge or replace).

> iPhone note: Safari can evict a website's storage after long periods without
> opening it. Installing to the home screen and exporting a backup now and then
> keeps you safe.

---

## Files

```
kin/
├── index.html              app shell
├── styles.css              all styling (light + dark, mobile first)
├── manifest.webmanifest    PWA manifest
├── sw.js                   offline cache
├── js/
│   ├── store.js            state, IndexedDB, relationships, birthdays, ICS
│   ├── ui.js               icons, sheets, toasts, avatars, formatting
│   ├── views-people.js     list, person detail, person editor
│   ├── views-tree.js       focus-centred family tree
│   ├── views-dates.js      birthdays and calendar export
│   ├── views-settings.js   settings, backup, install
│   └── app.js              router, header, tab bar, theme
├── icons/                  generated PNG + SVG app icons
└── tools/make-icons.mjs    regenerates the icons (no dependencies)
```

Data model (`Kin.state()`):

```js
{
  contacts: [{ id, first, last, nickname, phones: [{label, number}],
               emails: [], address: {street, city, region, postal, country},
               birthday: { y, m, d } | null, notes, photo, tags: [] }],
  relationships: [{ id, type: 'parent' | 'partner' | 'sibling', a, b }],
  settings: { theme, sort, meId, reminderDays }
}
```

`type: 'parent'` means **a is the parent of b**. Partners and siblings are
symmetric.

---

## Roadmap

- **Big events** — weddings, funerals, graduations, with people and gifts
- **Trips** — planned and past, with who came along
- **Home visits** — log who visited, who was visited, when, and notes
- **“Last seen” nudges** — “you haven't seen Rosa in 3 months”
- **Reminders that work when closed** (needs a small server + push subscription)
- **Photo albums per person**
- **Optional encrypted sync** between your own devices

The state schema is versioned (`schema` in the store) so these can be added
without breaking existing data.
