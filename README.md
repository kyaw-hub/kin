# Kin — Family Contacts, History & Moments

A private, installable web app for keeping up with the people who matter:
phone numbers, addresses, jobs and school, gender and blood group, hobbies,
extended family, friendships, birthdays, the visits and trips you share — a
history of calls and messages, the regular group activities you organise,
money lent and borrowed, shared expenses on trips and gatherings, and an
Insights tab that makes sense of it all. Call or message people directly in
Viber, Telegram, Messenger, WhatsApp, Signal or Instagram. Share contacts as
vCards or QR codes, export the family chart as an image, PDF or a QR code
others can scan to add the same tree, and move everything to another device
with a single QR code. Dressed in a premium golden theme by default.

Everything is stored **on the device**. No account, no server, no tracking.

---

## What it does

**Home** — a daily view: who has a birthday coming up, which plans are ahead,
who you haven't been in touch with in a while, recent moments, and four quick actions:
person, visit, plan a trip, event. If a trip is coming up, Home shows how many
people you know in that city and links straight to the planner.

**People**
- Name, nickname, several phone numbers, email, full address, tags, notes, photo
- **Gender** (female, male, other, prefer not to say), **blood group** and
  **hobbies**
- **Work history** — previous and current jobs with employer and months
- **School** — school name, class year/grade and section for children
- **Good at** — positive abilities and strengths worth remembering
- **Health** — conditions, allergies and notes, **hidden by default** and only
  on this device
- **How you know them** — family, friend, work, school, neighbour or other, plus
  the workplace and the person you were introduced through (for example a
  colleague from a relative's job)
- **Direct app links** — Viber, Telegram, Messenger, WhatsApp, Signal and
  Instagram, each with Message and Call buttons. Viber opens the keypad with
  the number ready to call; Telegram, Messenger, WhatsApp and Signal open the
  chat, where their call button is one tap away
- Search across names, phones, places, jobs, school, hobbies, blood group,
  handles and workplaces
- People filters: **All**, **Family**, **Work**, **Friends**; the Work view
  groups colleagues by workplace
- Person page split into three tabs: **About**, **Family**, **History**
- Quick actions: Call, Message, Apps, Log a visit, Map
- **Share a contact** — the share button on any person sends a standard
  `.vcf` vCard (name, phones, email, address, birthday, notes) to the
  phone's share sheet, or saves the file. The People list can share
  everyone at once as a single `.vcf`
- **QR code per contact** — the QR button creates a code containing the
  contact. Scanning it opens Kin and offers “Add to my people” in one tap
  (the data rides in the URL fragment, so nothing is uploaded)

**Family tree**
- Link people as parent, partner, sibling, child or **friend**
- A connected **family chart**: partners joined by a line, children dropping
  from their parents — blended families included (multiple partners, children
  linked across two households)
- **Immediate** view: parents, siblings, partner, children
- **Extended** view adds grandparents, aunts & uncles, cousins, nieces &
  nephews and grandchildren — derived automatically from the links
- Siblings inferred from shared parents; loops are blocked
- Friendships are symmetric and shown on the person page and the tree
- **Export the chart as a PNG image or a PDF** (header buttons) — drawn
  on-device in the current theme, ready to share or print
- **QR — add this tree**: one code carries the people and family links;
  the other person scans it and merges the same tree into their own Kin

**Contact history**
- Log calls, messages and social-app catch-ups (WhatsApp, Facebook, Instagram,
  Messenger, Telegram, SMS, phone…)
- Direction (who called / messaged whom), date and notes
- Everything appears in the person's History tab and the Moments timeline

**Dates**
- Birthdays with optional year (age calculated)
- “Coming up” sorted by days until, plus an all-months view
- Export all birthdays as `.ics` so the phone's own calendar reminds you

**Moments**
- Three day-to-day kinds: **home visits**, **trips**, **big events**
- Date (and end date for trips), place, notes, and who was there
- Timeline grouped by month, filterable by type, with contact logs alongside

**Trip planner**
- Enter a city and dates — Kin lists **everyone you know who lives there**
- Add locals or anyone else to the trip
- Auto-plan **everyone together** or **a day each**, or add meetups manually
- Each meetup has a day, people, place and note
- On an existing trip, Kin suggests people who live in that city and adds them
  with one tap (and creates a meetup for them)

**Activities**
- Regular group get-togethers: Saturday football, a monthly hike, occasional golf
- Usual day (or flexible/occasional), usual time and the people who normally join
- **Log a session** with date, place, notes and per-person attendance
  (attending / busy / maybe) — plus one-off extra guests
- Open invitations let anyone see and join a session
- Each session lands in Moments and on the person's History tab

**Money**
- **Lent / borrowed** — on any person's page, record money you lent them or
  borrowed from them, with amount, date, optional due date and note; tap the
  check when it is settled
- **Shared expenses** — on a visit, trip, event or activity session, add
  expenses (who paid, how much) and split them equally between the group;
  Kin shows exactly who gets back what and who owes
- **Balances** — money and expense shares combine into one position per
  person; choose your currency (€, $, £, ₹, MMK, ฿ and more) in Settings

**Insights**
- **Financial status** — total lent out, borrowed and net, plus every person
  with an outstanding balance
- **Social analysis** — people, links, catch-up nudges due, moments this
  month, circle breakdown (family / work / friends), activity attendance
  rate and birthdays in the next 30 days

**Catch up**
- Any visit, trip, event, call, message or social catch-up counts as being in
  touch
- People past your window (30–180 days) appear on Home and in Catch up
- Newly added people are never nagged about on day one

**Data**
- Automatic saving to IndexedDB (falls back to localStorage)
- JSON backup export / restore (replace or merge, migrates older backups)
- **Optional Google Drive backup** — save a copy to your own Drive and restore
  from it later. Uses a free Google OAuth client ID you create once (Settings
  has the steps); Kin only sees the “Kin backups” folder it creates
- Contact sharing as `.vcf` vCards, per-contact QR codes, family chart as PNG / PDF / QR, whole-backup QR quick transfer
- “Explore a sample family” to try everything before entering your own data

**Appearance**
- Four themes: **Gold** (default — premium dark espresso with gold accents),
  Light, Dark and System. Gold keeps body text solid ivory for readability;
  gold is reserved for buttons, active states and headings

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

> Privacy: health notes and contact history are in the backup file too, because
> a backup is meant to be complete. Keep the file somewhere you trust.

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
│   ├── store.js            state, IndexedDB, relationships, events, activities, ICS
│   ├── ui.js               icons, sheets, pickers, toasts, avatars, formatting
│   ├── drive.js            optional Google Drive backup (client-side OAuth)
│   ├── qr.js               dependency-free QR encoder (byte mode, ECC M)
│   ├── share.js            vCard + QR contact sharing, tree PNG / PDF export
│   ├── money.js            lent/borrowed ledger + shared expense sheets
│   ├── views-insights.js   insights tab (money + social analysis)
│   ├── views-home.js       dashboard + catch-up list
│   ├── views-moments.js    visits / trips / events / calls: list, detail, editors
│   ├── views-plan.js       trip planner (city → people → meetups)
│   ├── views-activities.js regular group activities + session attendance
│   ├── views-people.js     list, person detail with tabs, editor, job editor
│   ├── views-tree.js       immediate & extended family tree
│   ├── views-dates.js      birthdays and calendar export
│   ├── views-settings.js   settings, backup, install
│   └── app.js              router, header, tab bar, theme
├── icons/                  generated PNG + SVG app icons
└── tools/make-icons.mjs    regenerates the icons (no dependencies)
```

### Data model (`Kin.state()`)

```js
{
  schema: 7,
  contacts: [{
    id, first, last, nickname,
    phones: [{ label, number }], emails: [],
    address: { street, city, region, postal, country },
    birthday: { y, m, d } | null,
    notes, photo, tags: [],
    gender: 'female' | 'male' | 'other' | 'unspecified' | '',
    bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | '',
    hobbies: [string],
    handles: { viber, telegram, messenger, signal, instagram },
    connection: { kind, place, via: contactId, note },
    career: [{ id, title, employer, from: 'YYYY-MM', to: '', current }],
    school: { name, grade, class, note },
    abilities: [string],
    health: { conditions: [], allergies: [], notes },
    favorite: boolean,
    status: 'alive' | 'deceased' | 'lost',
    statusDate: 'YYYY-MM-DD' | 'YYYY-MM' | 'YYYY' | '',
    statusNote: string,
    lifeEvents: [{
      id, kind: 'marriage' | 'exam' | 'graduation' | 'operation' | 'project'
              | 'award' | 'child' | 'job' | 'move' | 'other',
      title, date: 'YYYY-MM-DD' | 'YYYY-MM' | 'YYYY' | '',
      note, people: [contactId]           // who shared the day
    }],
    lastContacted: 'YYYY-MM-DD' | ''
  }],
  relationships: [{ id, type: 'parent' | 'partner' | 'sibling' | 'friend', a, b }],
  events: [{
    id, type: 'visit' | 'trip' | 'event' | 'call' | 'message' | 'social' | 'activity',
    title, date: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD' | '',
    place, notes, people: [contactId],
    direction: 'in' | 'out' | '',
    via: 'WhatsApp' | 'SMS' | 'Instagram' | ...,
    activityId: activityId | '',            // for type 'activity'
    openInvitation: boolean,                 // anyone can join
    attendance: [{ personId, status: 'attending' | 'busy' | 'maybe', note }],
    meetups: [{ id, date, people: [contactId], place, note }]
  }],
  activities: [{
    id, name, category: 'sport' | 'outdoor' | 'meal' | 'culture' | 'other',
    usualDay: 0-6 | -1 (flexible), usualTime: 'HH:MM',
    usualPeople: [contactId], active: boolean, lastHeld: 'YYYY-MM-DD' | ''
  }],
  debts: [{
    id, personId, amount, direction: 'out' (I lent) | 'in' (I borrowed),
    date: 'YYYY-MM-DD', dueDate: 'YYYY-MM-DD' | '', note,
    settled: boolean, settledAt: 'YYYY-MM-DD' | ''
  }],
  expenses: [{
    id, eventId: momentId | '', title, amount,
    paidBy: contactId, splitAmong: [contactId],
    date: 'YYYY-MM-DD', note, settled: boolean, settledAt
  }],
  settings: { theme, sort, meId, reminderDays, catchUpDays, showCatchUp, driveClientId, currency }
}
```

`type: 'parent'` means **a is the parent of b**. Partner, sibling and friend are
symmetric. Older backups migrate cleanly: schema 1 gains `events`; schema 2 adds
`direction`, `via` and `meetups` plus career, school, abilities and health;
schema 3 adds gender, blood group, hobbies, app handles and connection details;
schema 5 adds activities, session attendance and the Drive client ID;
schema 6 adds debts, shared expenses and the currency setting;
schema 7 adds favourites, status (alive / deceased / lost touch) and life
events.

---

## Version history

- **7.0** — A connected **family chart** (partner lines, parent-child
  connectors, blended families) exportable as image, PDF or a **QR code the
  other person can scan to add the same tree**; **major life events** per
  person (marriage, exams, operations, projects shared with others…);
  **status** — alive, in memory or lost touch; **favourites**, **most met**
  and “seen within 1/3/6/12 months” filters; **quick transfer** — the whole
  backup in a single QR code — schema 7.
- **6.0** — **Money**: lent / borrowed ledger per person, shared expenses on
  moments with equal splitting and who-owes-whom balances, selectable
  currency; new **Insights** tab with financial status and social analysis
  (circles, catch-up, attendance, birthdays) — schema 6.
- **5.2** — Per-contact **QR codes**: scan to open Kin and add the person in
  one tap (local, dependency-free QR encoder; data stays in the URL
  fragment). Explicit **Share diagram** action for the family tree. Fixed
  the bottom-tab indicator so it highlights **Activities** correctly.
- **5.1** — Share contacts as `.vcf` vCards (single or everyone at once);
  export the family tree as a **PNG image or PDF**, drawn on-device in the
  current theme; premium **golden theme** (default) with gold accents that
  keep body text solid and readable; Light / Dark / System still available.
- **5.0** — Regular group **activities** (weekly football, monthly hikes,
  occasional golf) with usual people, session logging and per-person attendance
  (attending / busy / maybe), open invitations, and an Activities tab (schema 5);
  optional **Google Drive backup** — save and restore from your own Drive with a
  free client-side Google OAuth client ID.
- **4.0** — Gender, blood group and hobbies; direct Viber / Telegram /
  Messenger / WhatsApp / Signal / Instagram message and call links; “How you
  know them” with workplace and the person you were introduced through; People
  filters for Family, Work and Friends with colleagues grouped by workplace;
  more sample people, app handles and connection data (schema 4).
- **3.0** — Jobs and work history, school and class/grade, positive abilities,
  private health notes, call/message/social history with direction and app,
  trip planner driven by where contacts live, meetups planned together or on
  separate days, extended family tree (grandparents, aunts/uncles, cousins,
  nieces/nephews, grandchildren), friendship links, person tabs, design pass.
- **2.0** — Home dashboard, moments (visits / trips / events), person timelines,
  “last seen” and catch-up nudges, WhatsApp / quick actions, new design system,
  5-tab navigation, migrated storage (schema 1 → 2).
- **1.0** — People, family tree, birthdays, calendar export, backup/restore.

## Ideas for later

- Reminders that fire when the app is closed (needs a tiny server + web push)
- Photo albums per person / per moment
- Gifts and “what they like” notes with occasion prompts
- Work circles as a dedicated timeline of shared projects
- Encrypted sync between your own devices
- Import from the phone's contact list (`.vcf`)
- A trip journal: attach a photo or a note to each meetup
