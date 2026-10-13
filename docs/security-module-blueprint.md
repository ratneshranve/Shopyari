# QR Security Module — Master Architecture Blueprint

### SMS Pro Ecosystem — Security System (`moduleKey: "security"`)

**Status (13 Oct 2026):** Phases 1–5 implemented. Child location tracking is parked for a team discussion (see "Implementation status" below).

### Implementation status

| Area | State | Where |
|---|---|---|
| Module wiring (key, kill-switch, permissions, routes, admin tab) | Done | `Backend/src/modules/security/`, `Frontend/src/modules/security/` |
| Assets, tags, pause / rotate / archive, printable PDFs (3 layouts) | Done | `services/asset.service.js`, `services/sticker.service.js` |
| Public scan page + alerts with abuse protection | Done | `/s/:code`, `services/public.service.js` |
| Push + inbox + socket alerts | Done | `services/notify.service.js` |
| WhatsApp + SMS | Built, **inactive until provider keys are set** (`SECURITY_SMS_DLT_TEMPLATE_ID`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_SECURITY_ALERT_TEMPLATE`) | same |
| Drivers: owner creates a one-time code (8 chars, 24 h, single use, also as QR) → driver enters it in their own app → consent → rotating pass → duty → live map + trips | Done (code linking replaced the phone-number invite in §6.1 at the product owner's request) | `services/driver.service.js`, `models/securityDriverInvite.model.js`, `/security/driver*` |
| Admin: dashboard, tags, alerts, abuse, reasons, settings | Done | `/admin/security/*` |
| **Child location (DO-1)** | **Parked** — child tags send alerts with time only; no scan location is captured | §0.4 |
| Fan-out queue | In-process (`setImmediate`) instead of BullMQ — works without Redis; move to BullMQ if alert volume grows | `public.service.js` |
| Employee role editor | `security::*` keys exist and gate the API, but the role-creation UI does not list them yet (same gap as Construction) | `Food/utils/permissionGenerator.js` |
| Hindi | Public scan page only; app screens and PDFs are English | — |

Deliberate small deviations from the plan below: drivers are not `SecurityAsset`s (they live only in `SecurityDriverLink`); the driver pass pre-fetches four 30-second codes instead of caching the secret on the phone.

**Source requirement:** Client brief (paraphrased): *"When a user registers he gets a QR code. Then he can add his things / assets — add his car and stick the QR on the car, add his child and get alerted (track him) with a QR, add his driver using this app and put the code on the driver's phone."* Plus follow-up decisions captured in §0.

**Scope of analysis:** `Backend/src` (Node / Express 4 / Mongoose 8) and `Frontend/src` (React 19 / Vite / Tailwind v4).

**Companion documents:** `docs/construction-module-blueprint.md` (structural precedent), `docs/taxi-module-blueprint.md`, `docs/native-phase2/` (relevant to background location, §6.4).

---

## PHASE 0 — What We Are Building, and Decisions Locked In

### 0.1 The product in one paragraph

**QR Security** is a personal "scan-to-reach-the-owner" system. Every user who activates the module gets a personal QR. They then register the people and things they care about — **vehicles, children / family members, their hired driver, and generic items (pet, bag, keys)**. Each one gets its own QR. The user prints the QR at home and sticks or attaches it. When **anyone** (a stranger, no app, no login) scans it with a phone camera, they land on a safe public page and can **send an alert to the owner** ("your car is blocking the gate", "I found this child", "I found this bag"). The owner gets the alert instantly by push, SMS, and WhatsApp. Separately, an owner-hired **driver** joins through the same app, carries a **verified QR on their phone**, and shares their **live location with the owner while on duty**.

### 0.2 What the client is actually asking for (interpretation)

| Client said | What it really means | How we deliver it |
|---|---|---|
| "When a user registers he gets a QR" | A personal identity / contact tag for the owner | A `self` asset + tag created automatically when the user first opens the module (§3.1) |
| "Add his car and staple the QR on car" | Vehicle contact tag — parking, accident, towing, theft | `vehicle` asset, printable weatherproof-size sticker PDF (§5) |
| "Add his child and track him" | Lost-child recovery tag, and parent awareness of where the child was found | `person` asset; owner gets **scan alerts with time + approximate place** (§4.4). *Live GPS is explicitly NOT in v1* — see §10 |
| "Add driver using this app, code on driver's phone" | A hired driver the owner manages; the QR on the driver's phone proves they are authorised | `driver` link + **rotating, screenshot-proof phone QR** (§6.2) + live location on duty (§6.3) |
| "Things or his assets" | Open-ended | `item` asset type with custom label (§3.1) |

### 0.3 Decisions taken with the product owner

| # | Decision | Chosen | Consequence |
|---|---|---|---|
| D1 | Market & alert channels | **India — push + SMS + WhatsApp** | New DLT SMS templates; WhatsApp Business API provider needed (§4.5) |
| D2 | QR delivery | **User downloads a printable PDF and prints at home** | Server-side PDF with `pdfkit` + `qrcode` (both already installed). No logistics in v1 |
| D3 | Driver meaning | **Hired by the owner** | Driver is a normal app user linked to an owner. **Not** a platform delivery `Driver` (§2.3) |
| D4 | Child tracking in v1 | **QR scan alerts only** (where + when scanned) | No GPS hardware. Device tracking is a documented later phase (§10.1) |
| D5 | What a scanner can do | **Send an alert to the owner — nothing else** | No masked calling, no public emergency-info page. Smallest attack surface |
| D6 | Asset types in v1 | **Vehicle, Child / family member, Driver, Generic item** | Plus the automatic `self` tag |
| D7 | Driver live location | **Only while on duty, with recorded driver consent** | Works in the PWA while the app is open; background tracking needs native (§6.4) |
| D8 | Pricing | **Free in v1**, design left open for subscription | Admin-configurable limits from day one (§7) so a paid plan later is config + checkout, not a rewrite |
| D9 | Scope removed | **No cameras, no CCTV, no "guards"** | Remove the `"Guards & cameras"` tagline completely (§8.1) |

### 0.4 Decision still open (blocks Phase 3 only)

**DO-1 — How do we know *where* a child's tag was scanned, given D5 ("alert only, no location sharing")?**

| Option | How | Accuracy | Privacy / UX |
|---|---|---|---|
| A. Coarse IP location (**recommended default**) | Server looks up the scanner's IP (self-hosted GeoLite2 DB, no external call) | City / area level only | No prompt to scanner; nothing precise stored |
| B. Opt-in precise location on `person` tags only | Scan page asks "Share your location to help the family?" | GPS-precise | Adds one consent tap; only on child/family tags |
| C. Time only | No location at all | — | Weakest value for "track my child" |

Recommendation: **A for all tags, plus B for `person` tags only.** This keeps D5 intact for vehicles and items and gives parents useful information when it matters. Needs product-owner sign-off.

---

## PHASE 1 — Reusability Audit

### 1.1 Reusable without changes

| Capability | Location | Used for |
|---|---|---|
| Shared customer identity | `core/users/user.model.js` (`common_users`) | Owner **and** driver are both normal users — one login for the whole super-app |
| OTP issue/verify + SMS India Hub | `core/otp/otp.service.js` | Login; driver invite verification |
| JWT access/refresh | `core/auth/token.util.js` | Auth on all private endpoints and sockets |
| Admin RBAC | `core/auth/auth.middleware.js` → `checkPermission`, `core/constants/permissions.js` | `security::*` admin permissions |
| Module kill-switch | `core/modules/moduleEnabled.service.js` → `assertModuleEnabled()` | Admin can turn the whole module off |
| Rate limiting (Redis-backed) | `middleware/rateLimit.js` (`express-rate-limit` + `rate-limit-redis`) | Public scan endpoints — the most abused surface |
| Idempotency | `core/idempotency/idempotencyKey.model.js` | De-duplicate double-tapped alert submissions |
| Sequence codes | `core/models/counter.model.js` | Human-readable asset numbers (`QRS-000123`) |
| Push notifications + inbox | `core/notifications/firebase.service.js` (`notifyOwnerSafely`), `notification.service.js` (`createInboxNotifications`) | Owner alerts |
| Socket.IO with JWT + `user:<id>` rooms | `config/socket.js` | Real-time alerts to owner; live driver location |
| Background jobs | `queues/` (BullMQ) | SMS/WhatsApp fan-out, PDF generation, retention cleanup |
| Audit trail | `core/audit/audit.service.js` → `recordAudit` | Tag rotation, driver link/revoke, admin actions |
| Uploads (Cloudinary) | `modules/uploads` | Asset photos (vehicle, child, item, driver) |
| QR + PDF libs | `qrcode@1.5`, `pdfkit@0.18`, `sharp` — already in `Backend/package.json` | Sticker sheets, no new dependency |
| Geolocation watch pattern | `Frontend/src/modules/Food/hooks/useLocationSharing.js` | Template for driver duty location streaming |

### 1.2 Reusable with small extensions

| Capability | Extension |
|---|---|
| `moduleKeys.js` | Add `"security"` to `NON_DRIVER_SETTINGS_MODULE_KEYS` (see §2.3 — this matters) |
| `moduleEnabled.service.js` | Add `security: true` to `DEFAULT_MODULES` |
| `config/socket.js` | Add a `secwatch:<linkId>` room family with a server-side authorised `join` (§6.3) |
| `core/constants/permissions.js` | Add `security::view`, `security::manage`, `security::abuse` |
| SMS sender | Generalise from OTP-only to a templated `sendSms(templateKey, vars)` (new DLT templates) |

### 1.3 Net-new

- Public, **unauthenticated** scan page and API. No module has one today. It needs its own hardening (§4.2).
- WhatsApp Business messaging (provider integration).
- Rotating driver pass (TOTP-style signed QR).
- Location breadcrumbs with TTL retention.

---

## PHASE 2 — Architecture

### 2.1 Folder layout (mirrors Construction)

```
Backend/src/modules/security/
  controllers/   owner.controller.js  driver.controller.js  public.controller.js  admin.controller.js
  services/      asset.service.js  tag.service.js  scan.service.js  alert.service.js
                 driverLink.service.js  duty.service.js  location.service.js  sticker.service.js
                 notify.service.js  pass.service.js
  models/        (see §3)
  routes/        security.routes.js          → mounted at /v1/security in routes/index.js
  validators/    zod schemas per endpoint
  middleware/    publicScanGuard.middleware.js  driverLinkGuard.middleware.js
  cron/          retention.cron.js  stalePresence.cron.js
  queues/        alertFanout.processor.js

Frontend/src/modules/security/
  user/     pages: Home, Assets, AssetDetail, AddAsset, Alerts, Drivers, DriverLive, Stickers, Settings
  driver/   pages: MyOwners, Duty, MyPass
  public/   pages: ScanLanding, AlertSent, InactiveTag, VerifyDriver
  admin/    pages: Dashboard, Tags, Alerts, Abuse, Reasons, Settings
  shared/   components + api client
```

### 2.2 Actors

| Actor | Identity | Auth |
|---|---|---|
| **Owner** | `common_users`, role `USER` | JWT |
| **Driver** | Same `common_users` record, role stays `USER`. Their capability comes from an active `SecurityDriverLink` | JWT + `driverLinkGuard` |
| **Scanner** | Anonymous | None. Rate-limited by IP + tag |
| **Admin** | `core/admin` | JWT + `checkPermission('security::…')` |

### 2.3 Why the driver is *not* a new role or a platform `Driver`

- A person can be one family's owner **and** another family's driver. A role field can hold only one value. A **link record** (owner ↔ driver, many-to-many) handles this naturally.
- `core/models/driver.model.js` is the delivery/taxi fleet identity, with dispatch, wallets and onboarding. If "security" appeared in `SETTINGS_TO_DRIVER`, dispatch code could treat a family chauffeur as eligible for food deliveries. Construction hit the same risk and solved it with `NON_DRIVER_SETTINGS_MODULE_KEYS`. **We follow that precedent.**

### 2.4 High-level flow

```
Owner app ──(JWT)──▶ /v1/security/*           ──▶ Mongo (assets, tags, links)
                                                     │
Stranger phone ──▶ https://<domain>/s/<code>  ──▶ /v1/security/public/*  (rate-limited, no auth)
                                                     │  creates ScanEvent + Alert
                                                     ▼
                                       BullMQ alertFanout ──▶ FCM push · SMS · WhatsApp · Socket user:<ownerId>
Driver app ──(socket, on duty)──▶ location ──▶ Redis latest + Mongo breadcrumbs ──▶ secwatch:<linkId> ──▶ Owner map
```

---

## PHASE 3 — Data Model

All collections are prefixed `security_`. All have `createdAt`/`updatedAt`.

### 3.1 `SecurityAsset`

| Field | Type | Notes |
|---|---|---|
| `ownerId` | ObjectId → `common_users` | indexed |
| `type` | enum `self` \| `vehicle` \| `person` \| `driver` \| `item` | |
| `assetNo` | string | `QRS-000123`, from `counter.model` |
| `label` | string ≤ 40 | Owner-chosen public label, e.g. "White Swift", "Aarav", "Bruno 🐶". **Only field shown publicly** (plus type) |
| `photoUrl` | string | Private — owner app only |
| `vehicle` | `{ plateNo, make, model, color, kind: car\|bike\|other }` | `plateNo` normalised upper-case, unique per owner |
| `person` | `{ firstName, relation, dob?, notes? }` | Child data minimised (DPDP, §9.3). No school name, no address |
| `item` | `{ category: pet\|bag\|keys\|other, description }` | |
| `driverLinkId` | ObjectId | for `type: driver` |
| `alertPrefs` | `{ push: bool, sms: bool, whatsapp: bool, notifyOnDutyDriver: bool }` | `notifyOnDutyDriver` = for vehicles, also alert the driver currently on duty with this car |
| `status` | `active` \| `archived` | |

The `self` asset is created idempotently the first time the owner opens the module. This is the "user registers → gets a QR" requirement, without generating QRs for super-app users who never use Security.

### 3.2 `SecurityTag` — the QR itself

| Field | Type | Notes |
|---|---|---|
| `code` | string, **unique** | 12 chars Crockford base32 from `crypto.randomBytes` (~60 bits). Random. **Never encodes any data** |
| `assetId`, `ownerId` | ObjectId | |
| `status` | `active` \| `paused` \| `revoked` | `paused` = temporarily silent; `revoked` = replaced or lost |
| `replacedBy` | ObjectId | set on rotation |
| `printedAt`, `lastScannedAt` | Date | |
| `scanCount` | number | |

An asset has exactly one `active` tag at a time. **Rotation** (lost or stolen sticker, harassment) revokes the old code and issues a new one. The old URL then shows a neutral "This tag is no longer active" page and never reveals who the owner was.

### 3.3 `SecurityScanEvent`

`{ tagId, assetId, ownerId, at, ipHash, uaHash, approxLocation?: { city, region, country }, preciseLocation?: GeoJSON Point (only DO-1 option B, person tags), resultedInAlert: bool }`

IP and user agent are stored **hashed with a rotating salt**. They are enough for abuse detection but cannot be re-identified. TTL index: 180 days (admin-configurable).

### 3.4 `SecurityAlert`

`{ alertNo, scanEventId, assetId, ownerId, reasonKey, note (≤280, XSS-sanitised), status: new|seen|resolved|spam, channels: { push, sms, whatsapp: { status, at, providerId } }, resolvedAt }`

### 3.5 `SecurityAlertReason` (admin-managed)

`{ key, label, assetTypes: [...], severity: low|high|critical, channels: [push|sms|whatsapp], active, order }`

Seed data:

| key | label | applies to | severity |
|---|---|---|---|
| `blocking` | Vehicle is blocking / wrongly parked | vehicle | low |
| `lights_on` | Lights on / window open | vehicle | low |
| `accident` | Vehicle damaged / accident | vehicle | critical |
| `towing` | Being towed | vehicle | high |
| `found_person` | I found this person and they need help | person, self | critical |
| `found_item` | I found this item / pet | item | high |
| `other` | Something else (note required) | all | low |

Severity decides channels: `low` → push only, `high` → push + WhatsApp, `critical` → push + WhatsApp + SMS. This keeps SMS costs down and makes the critical alerts stand out.

### 3.6 `SecurityDriverLink`

| Field | Notes |
|---|---|
| `ownerId`, `driverUserId` | `driverUserId` resolved via `findOrCreateUserByPhone` when the invite is accepted |
| `invitePhone`, `driverName`, `photoUrl` | |
| `vehicleAssetIds[]` | Cars this driver is authorised for |
| `status` | `invited` \| `active` \| `suspended` \| `revoked` |
| `consent` | `{ version, acceptedAt, ipHash }`. Location-sharing consent the driver explicitly accepted |
| `passSecret` | 32-byte secret for the rotating pass (encrypted at rest, §6.2) |

Unique index: `(ownerId, driverUserId)`.

### 3.7 `SecurityDutySession` and `SecurityLocationPoint`

- `DutySession`: `{ linkId, driverUserId, ownerId, vehicleAssetId?, startedAt, endedAt, endReason: manual|stale|revoked, distanceM }`
- `LocationPoint`: `{ sessionId, at, loc: GeoJSON Point, accuracyM, speed? }`. Written at most every **15 s or 50 m**, whichever comes first. **TTL 30 days** (admin-configurable). `2dsphere` index not needed (we only read by session).
- Latest position lives in **Redis**: `sec:loc:<linkId>` with TTL 10 min. Mongo is for trip history only.

### 3.8 `SecuritySettings` (singleton, admin)

`{ limits: { maxAssetsPerUser: 20, maxDriversPerOwner: 5, maxAlertsPerTagPerHour: 6, maxSmsPerOwnerPerDay: 10 }, retention: { scanDays: 180, locationDays: 30 }, publicPage: { brandName, supportText }, features: { whatsapp: true, sms: true, preciseLocationOnPersonTags: <DO-1> } }`

---

## PHASE 4 — QR Scan & Alert System (the core)

### 4.1 Public URL

```
https://<SECURITY_SCAN_BASE_URL>/s/<code>
```

- New env var `SECURITY_SCAN_BASE_URL`. Keep it **short**: a smaller URL makes a less dense QR, which is easier to scan from a dirty car window.
- The frontend route `/s/:code` sits **outside** `ModuleAccessGuard` and outside auth. If the module is disabled, the page still loads and shows a neutral "service unavailable" message. Printed stickers can never 404 into a confusing page.

### 4.2 Hardening the public surface

| Threat | Mitigation |
|---|---|
| Code enumeration / guessing | 60-bit random codes; Redis rate limit on `GET /public/t/:code` per IP (30/min) and on 404s (10/min → temporary block) |
| Alert spam / harassment | Per tag: `maxAlertsPerTagPerHour`. Per IP: 5 alerts/hour. Honeypot field. Same reason + tag within 2 min is de-duplicated. Owner can mark an alert `spam`, which feeds IP-hash reputation |
| Data leak from the scan page | API returns only `{ type, label, reasons[] }`. No owner name, phone, photo, plate, or child details |
| SMS cost attack | `maxSmsPerOwnerPerDay` cap; SMS only for `critical`; WhatsApp preferred over SMS |
| Stolen / copied sticker | Owner rotates the tag; old code goes inert immediately |
| XSS via note | Length cap, server-side sanitise, rendered as text only |
| Replay of double submits | Client-generated idempotency key → `core/idempotency` |
| Bots | Phase 6 option: Cloudflare Turnstile on the alert submit only (not on page view) |

### 4.3 Scan page UX (stranger, no app)

1. **Opens**: brand header, "You scanned **White Swift** (Vehicle)", short trust line ("The owner's number is private. They'll be notified instantly.").
2. **Choose a reason**: big tappable buttons (reasons filtered by asset type, ordered by severity).
3. **Optional note** (280 chars). Required only for `other`.
4. *(person tags only, if DO-1 B)*: "Share your location to help the family find them faster?" with **Share** or **Skip**.
5. **Send**: confirmation screen: "The owner has been notified." For `found_person` it also shows "If the person is in danger, call **112**." *(This is static text, not a data feature, and does not breach D5.)*

Requirements: **< 50 KB JS** for this route (lazy-loaded separately from the super-app bundle), works on 2G/3G, Hindi + English, large tap targets, no login, no cookies beyond functional ones.

### 4.4 What the owner sees

- **Real-time:** socket event `security:alert` to `user:<ownerId>`, an in-app banner, and a sound for `critical`.
- **Alert detail:** asset, reason, note, time, approximate place (DO-1), scan count in the last 24 h.
- **Actions:** Mark seen, Resolve, Mark spam, Pause tag (e.g. "car sold"), Rotate tag.
- **Scan history** per asset. For child tags this is the "where and when was my child found" timeline.

### 4.5 Notification channels

| Channel | Provider | Work needed |
|---|---|---|
| Push + inbox | Existing FCM (`notifyOwnerSafely`, `createInboxNotifications`) | None beyond payload shape |
| SMS | Existing SMS India Hub | Register **new DLT templates** (e.g. "Alert from {#var#}: your {#var#} was scanned — {#var#}. Open app: {#var#}"). DLT text must match exactly (see existing error-006 handling in `otp.service.js`) |
| WhatsApp | **New**: WhatsApp Business Cloud API, or a BSP (Gupshup / Interakt / AiSensy) | Business verification, approved utility templates, webhook for delivery status |

All fan-out runs through a BullMQ `security-alert-fanout` queue with retries. **Push is sent first and synchronously enqueued**, so a slow SMS provider never delays the scanner's confirmation screen.

---

## PHASE 5 — Assets & Printable Stickers

### 5.1 Owner flows

- **Add asset**: pick a type, fill a short form, add an optional photo, set the public label, and a tag is generated instantly.
- **Edit / archive** an asset. Archiving revokes its tag.
- **Manage tag**: Pause or Resume, Rotate, Download sticker.

### 5.2 Sticker PDF (`sticker.service.js`)

- Generated server-side with `qrcode` (error-correction **Q**, so up to 25% of the code can be damaged or dirty and still scan) and `pdfkit`.
- **Layouts**: single large vehicle sticker (≈ 9 × 9 cm), A4 sheet of 12 small tags (bag / keys / pet collar), and a wallet-card size for child ID or the `self` tag.
- Each tag shows the QR, the call to action "**Scan to alert the owner**" (EN + HI), the short code printed in text (`7K2M-9XPA-Q3TD`) so it can be typed manually if the QR is damaged, and the app brand.
- **The printed tag shows no personal data at all**: no name, no phone, no plate.
- Tip shown in the app: print on waterproof sticker paper or laminate; place the vehicle sticker inside the windscreen corner.
- Endpoint streams the PDF; cached in Redis for 10 min keyed by `tagId + layout` to avoid regenerating on repeat taps.

---

## PHASE 6 — Drivers & Live Location

### 6.1 Linking a driver

1. Owner → **Add driver** → name, phone, photo (optional), pick authorised vehicles.
2. The driver receives an SMS / WhatsApp invite link.
3. The driver logs in with OTP using the same super-app login, so no new account type is needed.
4. The driver sees "**Ravi's family has added you as their driver**" and the **consent screen**: what is tracked (location while *on duty only*), who sees it (that owner only), retention (30 days). Then **Accept** or **Decline**.
5. Link becomes `active`. Owner is notified.
6. Either side can end it. The owner **revokes** (an active duty session ends immediately) or the driver **leaves**. Both are audited.

### 6.2 The QR on the driver's phone (rotating pass)

A static QR on a phone can be screenshotted and forwarded. So the driver's pass is a **dynamic, signed QR that changes every 30 seconds**:

- Token = `linkId . timeStep . HMAC-SHA256(passSecret, linkId|timeStep)` (truncated). The URL is `/s/d/<token>`.
- The app renders a new QR every 30 s, with a live animated border and the current time, so a screenshot is visibly stale.
- **Verify page** (anyone scans it: building security, society gate, the owner's family): server accepts the current ±1 time step → shows **✓ Verified driver**, driver first name + photo, "Authorised by: *owner's label*", authorised vehicle labels (not plates), on-duty status. An expired or forged token shows **✗ Not valid — ask the driver to show the live pass**.
- Owner gets an optional "Your driver's pass was verified at {time}" notification.
- Works offline on the driver's phone for display (secret cached securely on the device after login). Verification needs the scanner to be online.

### 6.3 Live location while on duty

**Driver side:**
- A big **Start duty / End duty** toggle. Optionally pick which authorised vehicle.
- On duty: `navigator.geolocation.watchPosition` (high accuracy). Points are throttled client-side (15 s / 50 m) and sent on the authenticated socket as `security:driver-location`. They are buffered offline and flushed as a batch on reconnect (REST fallback `POST /driver/location/batch`).
- A persistent "**Sharing location with Ravi's family**" banner the whole time on duty. This is a transparency requirement.

**Server side:**
- Reject points unless the sender has an **open duty session** on an **active** link.
- Drop junk: accuracy > 100 m, impossible speed jumps (> 200 km/h between points).
- Update Redis latest. Append breadcrumb (throttled). Emit to room `secwatch:<linkId>`.
- `stalePresence.cron` auto-ends sessions with no point for 30 min (`endReason: stale`) and tells the owner "Driver went offline".

**Owner side:**
- **Drivers** list shows on duty / off duty and last seen.
- **Live map** (reusing the map stack already used for order tracking): driver marker, heading, last-updated time, today's trail.
- **Trip history**: list of duty sessions with distance and a replayed route.
- The owner joins `secwatch:<linkId>` through a socket `join` that the **server authorises** (the caller must be that link's owner). Clients can never pick arbitrary rooms.

### 6.4 Honest platform limitation

In a browser / PWA, **location stops when the driver's screen locks or the app is backgrounded** (iOS strictly, Android mostly). v1 accepts this, as D7 intended. Mitigations in v1: keep-awake (Screen Wake Lock API) on the Duty screen, and a "location paused" state shown to the owner instead of a frozen marker. **Reliable background tracking requires the native shell** described in `docs/native-phase2/`. That is listed as a later phase (§10.2).

---

## PHASE 7 — Admin Panel (`/admin/security`)

| Page | Purpose | Permission |
|---|---|---|
| Dashboard | Active users, assets by type, scans/alerts per day, SMS/WhatsApp spend, top abused tags | `security::view` |
| Tags & Assets | Search by code, asset no, owner phone; pause/revoke a tag | `security::manage` |
| Alerts | All alerts, filter by severity / status / channel delivery failures | `security::view` |
| Abuse | Tags with spam marks, IP-hash offenders, block list | `security::abuse` |
| Reasons | CRUD for `SecurityAlertReason` (labels, severity, channels, order) | `security::manage` |
| Settings | Limits, retention, channel toggles, DO-1 flag, public page text | `security::manage` |

Plus: the module on/off switch in the existing global module settings, and every admin write recorded via `recordAudit`.

The limits in `SecuritySettings` are the hook for **future pricing (D8)**: a paid plan later just means per-plan limits plus a Razorpay subscription. Nothing in the data model has to change.

---

## PHASE 8 — Frontend Integration

### 8.1 Changes to existing files

| File | Change |
|---|---|
| `Frontend/src/modules/common/pages/ModuleSelectionScreen.jsx` | Title → **"QR Security"**; **delete the `tagline: "Guards & cameras"` line completely**; remove `comingSoon: true` once Phase 3 ships |
| `Frontend/src/shared/components/AdminModuleSwitcher.jsx` | Remove `comingSoon: true` for `security`; update the comment on line 7 |
| `Frontend/src/app/routes.jsx` | `/security/*` behind `ProtectedRoute` + `ModuleAccessGuard moduleKey="security"`; **public** `/s/:code` and `/s/d/:token` outside both |
| `Frontend/src/modules/common/utils/enabledModules.js` | Recognise `security` |
| `Backend/src/modules/common/utils/moduleKeys.js` | Add `"security"` to `NON_DRIVER_SETTINGS_MODULE_KEYS` |
| `Backend/src/core/modules/moduleEnabled.service.js` | `DEFAULT_MODULES.security = true` |
| `Backend/src/routes/index.js` | `router.use("/v1/security", securityRoutes)` |
| `Backend/src/config/socket.js` | `secwatch` room family + authorised join handler |
| `Backend/src/core/constants/permissions.js` | `security::*` |

### 8.2 Owner app screens

**Home** (my personal QR card + quick add) → **Assets** (tabs: Vehicles · Family · Drivers · Items) → **Asset detail** (tag status, scan timeline, sticker download) → **Alerts** (inbox) → **Drivers** (list, live map, trips) → **Settings** (alert channels, quiet hours for `low` severity).

### 8.3 Driver screens

**My owners** (pending invites + active links) → **Duty** (toggle, banner, map of self) → **My pass** (rotating QR, full-screen, auto-max brightness hint).

---

## PHASE 9 — API Surface

All private routes need JWT and `assertModuleEnabled('security')` on *create* actions only. Following the existing kill-switch contract, open alerts and duty sessions keep working.

**Owner**
```
GET    /v1/security/me                          profile + self tag (creates on first call)
GET    /v1/security/assets                      ?type=
POST   /v1/security/assets
GET    /v1/security/assets/:id
PATCH  /v1/security/assets/:id
DELETE /v1/security/assets/:id                  archive + revoke tag
PATCH  /v1/security/tags/:id                    { status: active|paused }
POST   /v1/security/tags/:id/rotate
GET    /v1/security/tags/:id/sticker.pdf        ?layout=vehicle|sheet|card
GET    /v1/security/alerts                      ?status=
PATCH  /v1/security/alerts/:id                  { status: seen|resolved|spam }
GET    /v1/security/assets/:id/scans
POST   /v1/security/drivers                     invite
GET    /v1/security/drivers
PATCH  /v1/security/drivers/:linkId             vehicles / suspend / revoke
GET    /v1/security/drivers/:linkId/live        latest point (REST fallback to socket)
GET    /v1/security/drivers/:linkId/sessions
GET    /v1/security/sessions/:id/route
```

**Driver**
```
GET    /v1/security/driver/links
POST   /v1/security/driver/links/:id/accept     { consentVersion }
POST   /v1/security/driver/links/:id/leave
POST   /v1/security/driver/duty/start           { linkId, vehicleAssetId? }
POST   /v1/security/driver/duty/stop
POST   /v1/security/driver/location/batch
GET    /v1/security/driver/links/:id/pass-seed  secret for offline pass rendering
```

**Public (no auth, rate-limited)**
```
GET    /v1/security/public/t/:code              → { type, label, reasons[] } | inactive
POST   /v1/security/public/t/:code/alerts       { reasonKey, note?, location?, idemKey, hp }
GET    /v1/security/public/d/:token             driver pass verification
```

**Admin**: `/v1/security/admin/{stats,tags,alerts,abuse,reasons,settings}`

**Socket events**: `security:alert` (→ owner), `security:driver-location` (driver → server), `security:driver-position` and `security:duty-changed` (→ `secwatch:<linkId>`).

---

## PHASE 10 — Security, Privacy & Compliance

### 10.1 Security checklist

- [ ] QR codes are random lookups. **No PII, no signed payloads, no IDs** in the code
- [ ] Public API returns the minimum fields; response shape covered by a test
- [ ] Rate limits on every public endpoint (Redis store, works across instances)
- [ ] Driver pass HMAC compared with `crypto.timingSafeEqual`; `passSecret` encrypted at rest (AES-256-GCM, key from env)
- [ ] Socket `secwatch` join authorised server-side; location writes require an open session on an active link
- [ ] Every owner/driver/admin state change on links and tags goes through `recordAudit`
- [ ] Notes sanitised; all inputs validated with zod
- [ ] Revoked link → immediate session end and socket room eviction

### 10.2 Privacy by design

- The scanner never learns who the owner is. The owner never learns who the scanner is (only hashed IP + approximate area).
- Child data minimised: first name + relation + optional photo (private). Nothing public beyond the owner-chosen label.
- Location retention 30 days, scan retention 180 days (TTL indexes, admin-configurable).
- **Delete my data**: archiving an asset revokes its tag; deleting the account purges assets, tags (inert), scans, sessions, points.

### 10.3 Compliance (India)

- **DPDP Act 2023**: processing a child's data needs **verifiable parental consent**. The parent is the account holder adding the child, so record an explicit consent checkbox + version on `person` assets. Driver location requires the driver's own **free, specific, informed consent** (§6.1 step 4); it must be withdrawable at any time (= Leave / End duty).
- **TRAI DLT**: every SMS template registered before go-live.
- **WhatsApp Business policy**: utility templates only; no marketing on this channel.
- Privacy policy + terms updated with a QR Security section *(client / legal to review)*.

---

## PHASE 11 — Implementation Phases

Sizes are relative (S ≈ a few days, M ≈ 1–2 weeks, L ≈ 2–3 weeks for one full-stack developer).

### Phase 1 — Foundation (S)
Module key, kill-switch default, permissions, routes mount, empty frontend module + guards, remove the tagline, `SecuritySettings` seed.
**Done when:** `/security` opens behind login, `/admin/security` opens for admins, toggling the module off blocks new creates.

### Phase 2 — Assets, tags & stickers (M)
Asset CRUD for all 5 types, tag generation/rotation/pause, photo upload, sticker PDFs (3 layouts), owner Home/Assets/Asset detail screens.
**Done when:** a user can add a car, download a sticker, print it, and phone-camera-scan it to the (stub) public page.

### Phase 3 — Public scan & alerts (L) — *needs DO-1 decided*
Public page + API with full hardening (§4.2), reasons seed, alert creation, push + inbox + socket, BullMQ fan-out, SMS templates, WhatsApp provider, owner Alerts screen, scan timeline.
**Done when:** a stranger scans, sends "blocking", and the owner gets push + in-app within 3 s; a `critical` alert also arrives on WhatsApp and SMS; spam limits demonstrably trip.

### Phase 4 — Drivers, pass & live location (L)
Invite → OTP → consent → link, rotating pass + verify page, duty sessions, location pipeline (socket, Redis, breadcrumbs, stale cron), owner live map + trip history.
**Done when:** the owner sees the driver moving live on the map while on duty; a pass screenshot fails verification after 60 s; revoking a link stops tracking instantly.

### Phase 5 — Admin panel (M)
Dashboard, tags, alerts, abuse, reasons, settings; audit on every write.

### Phase 6 — Hardening & launch (M)
Load test the public endpoint, Turnstile decision, Hindi copy review, privacy policy, DLT/WhatsApp approvals confirmed, monitoring dashboards, go-live runbook (in the style of `construction-go-live-runbook.md`).

**Critical path:** DLT + WhatsApp template approvals take days to weeks outside our control. **Start them in Phase 1**, not Phase 3.

---

## PHASE 12 — Testing Strategy

| Layer | What |
|---|---|
| Service unit tests | Tag code generation (uniqueness, alphabet), rotation semantics, HMAC pass window (±1 step, rejects ±2), rate-limit counters, severity → channel mapping, location junk filters |
| API tests | Public response contains **only** `type,label,reasons`; private endpoints reject other owners' IDs (IDOR); driver can't post location without a session |
| E2E (Playwright, already a devDependency) | Add car → download PDF → open `/s/<code>` → send alert → owner sees it; driver invite → accept → duty → owner map updates |
| Manual device matrix | Scan printed stickers with low-end Android camera apps, iPhone camera, Google Lens; under poor light; from 1 m away |
| Load | 200 scans/s on public GET with rate limiter active; fan-out queue under burst |

---

## PHASE 13 — Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Alert spam / harassment via stickers | Owner churn, SMS cost | §4.2 limits, spam marking, pause/rotate, severity-gated SMS |
| PWA background location stops | "Tracking doesn't work" complaints | Set expectations in the UI, show a "paused" state, native phase |
| Parents expect live child GPS from v1 | Mismatch with D4 | Clear copy: "Get alerted when your child's tag is scanned". GPS device add-on on the roadmap |
| DLT / WhatsApp approvals delayed | Phase 3 slips | Start in Phase 1; push-only fallback is fully functional |
| Driver privacy complaints | Legal / trust | Consent screen, persistent banner, duty-only tracking, 30-day retention, instant leave |
| Home-printed stickers fade / peel | Unscannable tags | Error-correction Q, printed short code fallback, lamination tip; physical kits later |
| Module bundle bloats the public page | Slow scans on 2G | Separate lazy route chunk with a budget (§4.3) |

---

## PHASE 14 — Roadmap After v1 (explicitly out of scope now)

### 14.1 Child GPS tracking with a device
Kids' 4G GPS watches / pocket trackers (built-in SIM, SOS button) report location over GPRS/4G using common tracker protocols (GT06, JT808, etc.).
- **Architecture:** run **Traccar** (open-source tracking server) or use a device vendor's cloud API, then pass device positions into our backend via a webhook / forwarder.
- **Model:** link the device IMEI to the existing `person` asset; reuse the same live map, trail and retention pipeline built for drivers in Phase 4.
- **Features:** live map, **geofences** (home / school, alerts on exit or entry), SOS button → `critical` alert through the same fan-out, low-battery alerts.
- **Business:** device sourcing + SIM data plan; a natural paid add-on (D8).

### 14.2 Native background tracking for drivers
Use the `docs/native-phase2/` shell with a foreground-service location (Android) and significant-change + background modes (iOS).

### 14.3 Other candidates
Masked calling (Exotel / Knowlarity) as an extra scanner action; ordering pre-printed physical sticker kits; subscriptions with plan-based limits; family sharing (two parents on one child); elder-care tags; society / RWA bulk vehicle onboarding.

---

## Appendix A — Glossary

| Term | Meaning |
|---|---|
| Asset | Anything the owner registers: self, vehicle, person, driver, item |
| Tag | The QR code attached to one asset. Can be paused, rotated, revoked |
| Scan event | Someone opened a tag's URL |
| Alert | A scan where the scanner chose a reason and pressed Send |
| Driver link | The owner ↔ driver relationship, with consent |
| Duty session | A period when the driver chose to share location |
| Pass | The rotating QR on the driver's phone |
