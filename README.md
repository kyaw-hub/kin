# Kin — Family Contacts & Moments

A private, installable web app for keeping up with the people who matter:
phone numbers, addresses, birthdays, family links — and the visits, trips and
big days you share with them.

Everything is stored **on the device**. No account, no server, no tracking.

---

## What it does

**Home** — a daily view: who has a birthday coming up, which plans are ahead,
who you haven't seen in a while, and your recent moments. Four quick actions:
person, visit, trip, event.

**People**
- Name, nickname, several phone numbers, email, full address, tags, notes, photo
- Search across names, phones, places, tags and notes
- Quick actions on each person: call, message, log a visit, open in maps, WhatsApp
- “Seen 9 days ago” — derived from visits, trips and events

**Family**
- Link people as parent, partner, sibling or child
- Focus-centred family tree: grandparents → parents → siblings → partner →
  children → grandchildren; tap any card to re-centre
- Siblings inferred from shared parents; loops are blocked

**Dates**
- Birthdays with optional year (age calculated)
- “Coming up” sorted by days until, plus an all-months view
- Export all birthdays as `.ics` so the phone's own calendar reminds you

**Moments**
- Three kinds: **home visits**, **trips**, and **big events**
- Date (and end date for trips), place, notes, and who was there
- Timeline grouped by month, filterable by type
- Each person's page shows the moments they were part of

**Catch up**
- Kin treats any visit, trip or event with someone as “seeing” them
- Anyone past your window (30–180 days) appears on Home and in Catch up
- Newly added people are never nagged about on day one

**Data**
- Automatic saving to IndexedDB (falls back to localStorage)
- JSON backup export / restore (replace or merge, migrates older backups)
- “Explore a sample family” to try it before entering your own data

---

## Run it

Any static web server works — there is no build step.

```sh
cd kin
python3 -m http.server 4173
# open http://localhost:4173
```

Installability and offline caching need `http(s)://`; opening `index.html`
from `file://` mostly works but skips the service worker.

---

## Put it on your phones

**Live:** <https://kyaw-hub.github.io/kin/>

- **Android (Chrome):** open the URL → ⋮ → *Add to Home screen*
- **iPhone (Safari):** Share → *Add to Home Screen* (must be Safari)

Each phone keeps its own copy. To move data, use Settings → Export backup and
import it on the other device.

> iPhone note: Safari can evict a website's storage after long periods without
> opening it. Installing to the home screen and exporting a backup now and then
> keeps you safe.

### Deploy your own copy
Any static host: GitHub Pages, Netlify, Cloudflare Pages, Vercel. Upload the
folder as-is. For GitHub Pages, enable Pages on the `main` branch, root folder.

---

## Files

```
kin/
├── index.html              app shell
├── styles.css              all styling (light + dark, mobile first)
├── manifest.webmanifest    PWA manifest
├── sw.js                   offline cache (bump CACHE on release)
├── js/
│   ├── store.js            state, IndexedDB, relationships, events, birthdays, ICS
│   ├── ui.js               icons, sheets, pickers, toasts, avatars, formatting
│   ├── views-home.js       dashboard + catch-up list
│   ├── views-moments.js    visits / trips / events: list, detail, editor
│   ├── views-people.js     list, person detail, person editor
│   ├── views-tree.js       focus-centred family tree
│   ├── views-dates.js      birthdays and calendar export
│   ├── views-settings.js   settings, backup, install
│   └── app.js              router, header, tab bar, theme
├── icons/                  generated PNG + SVG app icons
└── tools/make-icons.mjs    regenerates the icons (no dependencies)
```

### Data model (`Kin.state()`)

```js
{
  schema: 2,
  contacts: [{
    id, first, last, nickname,
    phones: [{ label, number }], emails: [],
    address: { street, city, region, postal, country },
    birthday: { y, m, d } | null,
    notes, photo, tags: [], lastContacted: 'YYYY-MM-DD' | ''
  }],
  relationships: [{ id, type: 'parent' | 'partner' | 'sibling', a, b }],
  events: [{
    id, type: 'visit' | 'trip' | 'event',
    title, date: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD' | '',
    place, notes, people: [contactId]
  }],
  settings: { theme, sort, meId, reminderDays, catchUpDays, showCatchUp }
}
```

`type: 'parent'` means **a is the parent of b**. Partners and siblings are
symmetric. Older (schema 1) backups import cleanly — `events` is added empty.

---

## Version history

- **2.0** — Home dashboard, moments (visits / trips / events), person timelines,
  “last seen” and catch-up nudges, WhatsApp / quick actions, new design system,
  5-tab navigation, migrated storage (schema 1 → 2).
- **1.0** — People, family tree, birthdays, calendar export, backup/restore.

## Ideas for later

- Reminders that fire when the app is closed (needs a tiny server + web push)
- Photo albums per person / per moment
- Gifts and “what they like” notes with occasion prompts
- Encrypted sync between your own devices
- Import from the phone's contact list (`.vcf`)
