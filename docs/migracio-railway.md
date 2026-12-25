# Migráció: Railway + közös Supabase

**Állapot: elkészült, élesben fut (2026-12-25).**

| | |
| --- | --- |
| Repó | `Csezire-Mentorklub/brightday-planner-cc-railway` (privát) |
| Cím | https://brightday-planner-cc-railway-sb.up.railway.app |
| Railway-szolgáltatás | `brightday-planner-cc-railway-sb` (próbaidő) |
| Commitok | `5101a8b` (migráció), `558c22d` (https a Railway proxyja mögött) |
| Adatbázis | a közös `brightday-planner-cc` Supabase-projekt (`ggsibgcxpahrumoaietp`) |

Cél: az alkalmazás a Railway-en fut Bunnal, egy állandóan futó szerverként. Az
adatbázis és a bejelentkezés marad a közös Supabase-projektben
(`brightday-planner-cc`, `ggsibgcxpahrumoaietp`). A Lovable-től semmi nem függ.

Tesztváltozat: `brightday-planner-cc-railway` repó. Kiinduló állapot: a
`brightday-planner-cc` `main` ága (`daaaeb4`), erre jött át a Vercel-változat
két commitja (`727981c`, `170aaea`), és erre épülnek a Railway-módosítások.

Kapcsolódó tervek:
- [Vercel-változat](migracio-vercel.md): az e-mail-küldő cseréje és a Google
  Naptár saját OAuth-ja ugyanúgy megy, ezekre a lépésekre ez a terv visszautal;
- [Railway + saját adatbázis](migracio-railwaydb.md).

## Döntések (2026-12-25)

1. **Ütemezés:** ez a változat egyelőre **nem ütemez**. A napi levelet a
   Vercel-változat `pg_cron`-feladata küldi. A trigger-szkript kész; a Railway
   cron szolgáltatások csak akkor jönnek létre, ha a Vercel feladatai leállnak.
2. **Google Naptár:** megmarad, saját OAuth-klienssel, **sémaváltozással**:
   - a kapcsolat az `app_user_connections` táblában `google_calendar_railway`
     azonosítóval van (a Vercelé `google_calendar`);
   - a push-csatornák az új `google_calendar_channels_by_app` táblában
     vannak, `app = 'railway'` jelöléssel (migráció
     `0013_google_calendar_channels_by_app.sql`, felvive);
   - a régi `google_calendar_channels` táblát és a Vercel-kódot ez nem
     érinti, így a két változat ugyanazzal a Google-fiókkal is összeköthető.
3. **Cím:** a Railway által adott `<szolgáltatás>.up.railway.app`.
4. **E-mail:** Resend, ugyanaz a fiók, de **külön API-kulcs** ehhez a
   változathoz.
5. **Nitro preset:** `node-server` (a Bun futtatja: `bun run start`), nem a
   `bun` preset. Ez a gyakrabban használt, kipróbált út.

## Ami elkészült a kódban

- `vite.config.ts`: a Vercel-változaté, `nitro({ preset: "node-server" })`.
- `package.json`: `start` (`bun .output/server/index.mjs`) és `trigger-job`.
- `src/i18n/index.ts`: a `navigator.language` csak a `browserLanguage()`
  függvényen át olvasódik; hiányzó érték nem töri el a szerveroldali
  előállítást (teszt: `src/test/i18n.test.ts`). A helyi preload-shim nem kell.
- `src/routes/api/public/health.ts`: `GET` → `200 ok`, adat nélkül.
- `scripts/trigger-job.ts`: `POST` a `JOB_URL`-re `Bearer $CRON_SECRET`-tel,
  hibánál nem nullás kilépési kód.
- `src/lib/app-origin.ts`: megbízható cím a `SITE_URL`, az
  `APP_TRUSTED_ORIGINS` és a Railway `RAILWAY_PUBLIC_DOMAIN`-je; localhost
  csak a Railway-en kívül (`RAILWAY_ENVIRONMENT_ID` / `RAILWAY_PROJECT_ID`).
- Google Naptár: lásd a 2. döntést (`google-calendar.server.ts`,
  `account.functions.ts`, `types.ts`).
- Migrációk: a `0012` (Pages) másolata a sorszámok miatt, és az új `0013`.
- Ellenőrizve: 145 teszt zöld (`app-routing.test.tsx` a munka előtt is
  hibás volt), `tsc` hibátlan. A teljes build NTFS-meghajtón lefut, és a
  `bun run start` shim nélkül kiszolgálja az oldalakat; a healthcheck 200, a
  biztonsági fejlécek megvannak. A P: meghajtón (exFAT) a Nitro utolsó
  lépése továbbra is elbukik (`EISDIR`).

## Külső beállítások (elvégezve)

1. **Railway:** New Project → Deploy from GitHub repo; a Railway GitHub-appja
   a `Csezire-Mentorklub` szervezetben csak ehhez a repóhoz kapott
   hozzáférést. A Railpack magától Bunt használt; a start a `bun run start`.
2. **Networking:** Generate Domain (8080-as port), Healthcheck Path:
   `/api/public/health`.
3. **Változók:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `SITE_URL`, `PORT=8080`, `CRON_SECRET`, `UNSUBSCRIBE_SECRET`,
   `APP_USER_CONNECTION_KEY_SECRET` (a három titok új, nem a Vercelé),
   `RESEND_API_KEY` (külön `brightday-railway` kulcs, Sending access),
   `EMAIL_FROM=onboarding@resend.dev`, `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`.
4. **Supabase → URL Configuration → Redirect URLs:**
   `https://brightday-planner-cc-railway-sb.up.railway.app/**`. A Site URL
   nem változott.
5. **Google Cloud:** új Web application kliens (`brightday-railway`), ugyanabban
   a projektben, mint a `brightday-vercel`. JavaScript origin: a Railway-cím;
   redirect URI: `<cím>/api/oauth/google/return` (és a localhost-os). A
   Calendar API, a jogosultság és a tesztfelhasználó már megvolt.

## Élesben kipróbálva

- healthcheck 200; http → https (301); HSTS, CSP, X-Frame-Options megvan;
  `.env`, `.env.local`, `.git/config` 404; a cron-útvonal titok nélkül 401;
- belépés jelszóval és Google-lel, feladat létrehozása és kipipálása;
- Google Naptár összekötése, az események látszanak; az adatbázisban a
  Railway kapcsolata (`google_calendar_railway`) és csatornája (új tábla)
  külön sorban van, a Vercelé érintetlen.
- Napi levél innen nem megy (nincs ütemezve, lásd 1. döntés).

## Menet közben kiderült

- **https a proxy mögött:** a Railway a TLS-t a saját proxyján zárja le, és
  a Node-szerver (srvx) alapból nem bízik az `X-Forwarded-Proto` fejlécben,
  ezért a kérés címe `http://…` lett. Az `app-origin` csak https-címet fogad
  el, így a Google Naptár összekötése „nem sikerült” hibát adott. Javítás
  (`558c22d`): a Railway-en az `X-Forwarded-Proto: https` https-re emeli a
  címet; az eredménynek ezután is a saját címek egyikének kell lennie.
- **Tömörítés:** a Railway nem tömöríti a válaszokat (nincs
  `content-encoding`). Kis forgalomnál nem gond; kell, akkor CDN elé.
- **Migráció sorszáma:** a közös adatbázisban a `0012` már a Pages-változaté
  volt, ezért lett `0013`. Új migráció előtt az alkalmazott migrációk listáját
  kell megnézni, nem csak a saját repót.
- **Helyi build a P: meghajtón:** ugyanaz, mint a Vercelnél (`EISDIR`); NTFS-
  meghajtón lévő másolatban a teljes build és a `bun run start` hibátlan.

## Hátralévő teendők

- Ütemezés: ha ez a változat küldje a napi levelet, előbb a Vercel
  `pg_cron`-feladatait kell leállítani, utána két Railway cron szolgáltatás
  (`bun run trigger-job`, `JOB_URL`, `${{brightday-planner-cc-railway-sb.CRON_SECRET}}`).
  Addig a Railway-kapcsolat push-csatornáját semmi nem újítja meg: 7 nap
  után lejár, és a naptár ütközésjelzése csak az újrakapcsolásig frissül.
- Railway Hobby-csomag a próbaidő lejárta előtt, ha tartósan kell.
- Ugyanazok, mint a Vercelnél: saját domain a Resendben, a Google-app
  ellenőriztetése, jelszószabályok és CAPTCHA, szigorúbb CSP.

A lenti eredeti terv a háttér miatt marad; ahol eltér, a fenti részek
érvényesek.

---

## Támogatja-e a Railway a Bunt?

Igen. A Railway buildelője (Railpack) a `bun.lock` alapján felismeri a Bunt. A
`bun install` és a `bun run build` is Bunnal fut, és a szervert is Bunnal
indítja. A repó gyökerében van a `bun.lock`, más csomagkezelő lockfile-ja
nincs, így a felismerés itt működik. Monorepóknál ismert gond, hogy a
lockfile-t nem találja, de ez a repó nem az.

**Egy kódjavítás kell hozzá:** Bun alatt a szerveroldali `navigator`-nak nincs
`language` tulajdonsága, és ez eltöri a szerveroldali oldal-előállítást az
`src/i18n/index.ts`-ben (26. és 89. sor). Helyben ezt eddig egy, a gitből
kizárt `.claude/bun-preload.ts` foltozta. Élesben a kódban kell kezelni (1.3
pont).

## Miben más, mint a Vercel?

| Rész | Vercel | Railway |
| --- | --- | --- |
| Futtatás | Szerver nélküli függvények | Állandóan futó Bun-szerver (konténer) |
| Nitro preset | `vercel` (automatikus) | `bun` |
| Időkorlát | Hobby: 300 mp kérésenként | Nincs kérésenkénti korlát |
| Ütemezés | `pg_cron` vagy Vercel Schedules | `pg_cron` vagy Railway cron szolgáltatás (legalább 5 percenként, UTC) |
| Ingyenes keret | Hobby, nem kereskedelmi célra | 30 napos próba 5 dollár kredittel, utána Hobby 5 dollár/hó (vagy egy nagyon szűk ingyenes keret) |
| Preview-k | Minden ágra automatikus | PR-környezetek, ha bekapcsolod |

A szerveroldali előállítás, a biztonsági fejlécek (`security-headers.ts`), a
fióktörlés szerverfüggvénye és a napi e-mail útvonala ugyanúgy megmarad, mint
a Vercel-változatban.

---

## 0. Döntések a munka előtt

1. **Railway-csomag:** a próbaidő 30 nap. Ha lejár vagy elfogy a kredit, a
   szolgáltatások leállnak. Tartós teszthez Hobby-csomag kell.
2. **Cím:** `<szolgáltatás>.up.railway.app`, vagy saját domain.
3. **E-mail-szolgáltató:** pl. Resend, saját domainnel (ugyanaz, mint a
   Vercel-tervben).
4. **Ütemező:** Railway cron szolgáltatás (javasolt), vagy `pg_cron` a közös
   Supabase-ben (3. lépés).
5. **Google Naptár:** saját OAuth-tal megtartod, vagy kiveszed.
6. **Közös adatbázis:** a napi e-mail ütemezője a négy változat közül csak
   egyben futhat, különben dupla levelek mennek ki. A Google Naptár táblái
   nem törölhetők.

---

## 1. Build és szerver átállítása Bunra

1. **`vite.config.ts`:** a `@lovable.dev/vite-tanstack-config` helyett saját
   konfiguráció. A pluginek ugyanazok, mint a Vercel-terv 1.1 pontjában, de a
   nitro presetje `bun` legyen: `nitro({ preset: "bun" })`.
   - A `tanstackStart({ server: { entry: "server" } })` marad.
   - Az `entities`-alias is marad.
   - Prerender nem kell.
2. **`package.json`:**
   - új `"start": "bun run .output/server/index.mjs"` script;
   - a `@tanstack/react-start` a `dependencies` között maradjon (most is ott
     van). Ha `devDependencies`-be kerül, a Railway statikus oldalként telepíti.
3. **`src/i18n/index.ts`:** a `navigator.language` olvasása legyen óvatos. Ha
   nincs értéke (Bun-szerver), a nyelv maradjon az alapértelmezett magyar.
   Ehhez kell egy teszt is, hiányzó `navigator.language`-dzsel. Ezután a
   helyi `bun-preload.ts`-foltra sincs szükség.
4. **Állapotellenőrző útvonal:** a Railway healthcheckje csak közvetlen 200-as
   választ fogad el, átirányítást nem. Az `/` és a bejelentkezett oldalak
   átirányíthatnak, ezért kell egy `src/routes/api/public/health.ts`, ami
   `200 OK`-t ad vissza, adat nélkül.
5. **Lovable-részek törlése:** ugyanaz a lista, mint a Vercel-terv 1.3
   pontjában (`lovable-error-reporting.ts`, e-mail-előnézet,
   `previewAuthStorage.ts`, `@lovable.dev/*` csomagok).
6. A `server.ts` tömörítési megjegyzése a Lovable/Cloudflare-hostingra igaz.
   Nem néztem utána, hogy a Railway tömöríti-e a válaszokat. Telepítés után a
   `content-encoding` fejlécből kiderül. Ha nincs tömörítés, az nem hiba, csak
   nagyobbak a válaszok. Szükség esetén a Railway elé tehető egy CDN (pl.
   Cloudflare).

Kész, ha a `bun run build` után a `bun run start` helyben elindítja az
alkalmazást, és az oldalak shim nélkül is betöltenek.

---

## 2. E-mail-küldő cseréje

Ugyanaz, mint a [Vercel-terv 2. lépése](migracio-vercel.md): saját
e-mail-szolgáltató a `send-email.ts`-ben, leiratkozó útvonal, `SITE_URL` a
beégetett `lovable.app`-cím helyett.

---

## 3. Napi e-mail és csatornamegújítás ütemezése

Az útvonalak (`/api/public/jobs/daily-summary` és
`/api/public/jobs/google-calendar-channels`) maradnak. A
`src/integrations/supabase/cron-auth.ts`-ben a `LOVABLE_CRON_SECRET` helyett
`CRON_SECRET` lesz, a logika marad.

**A) Railway cron szolgáltatás (javasolt)**

1. Új szkript, `scripts/trigger-job.ts`: `POST`-ot küld a `JOB_URL`-re
   `Authorization: Bearer $CRON_SECRET` fejléccel, és hibás válasznál nem
   nullás kóddal lép ki. Ebből látszik a Railway futási naplójában, ha egy
   kör nem sikerült.
2. Két új szolgáltatás ugyanabból a repóból, a Railway-projektben:
   - `daily-summary-cron`: ütemezés `0 * * * *` (óránként), indítás
     `bun run scripts/trigger-job.ts`, `JOB_URL=https://<cím>/api/public/jobs/daily-summary`.
   - `calendar-channels-cron`: naponta (pl. `15 3 * * *`), csak ha a Google
     Naptár marad.
3. A Railway az ütemezést UTC-ben értelmezi. Ez nem gond, mert a `summaryDue`
   minden felhasználónál a saját időzónáját nézi.
4. Ha egy futás még tart, amikor jönne a következő, a Railway kihagyja az
   újat. Az óránkénti körnél ez nem okoz gondot.

Előnye a közös adatbázisnál: az ütemező a Railway-projektben van, nem a közös
Supabase-ben. Így változatonként külön be- és kikapcsolható.

**B) `pg_cron` a közös Supabase-ben:** ugyanaz, mint a Vercel-terv 3.A
pontja. Mivel az adatbázis közös, ezt csak egyetlen változat használhatja.

---

## 4. Környezeti változók (Railway → szolgáltatás → Variables)

Ugyanazok, mint a [Vercel-terv 4. lépésében](migracio-vercel.md). Különbségek:

- A `VITE_*` értékek build közben épülnek be. Változtatásuk után újra kell
  buildelni.
- A `PORT`-ot a Railway adja. A Nitro magától olvassa, és minden hálózati
  címen figyel.
- A cron szolgáltatásoknak csak `JOB_URL` és `CRON_SECRET` kell. A Railway
  változóhivatkozásával (`${{app.CRON_SECRET}}`) a titok egy helyen tartható.

---

## 5. Google Naptár (opcionális)

Ugyanaz, mint a [Vercel-terv 5. lépése](migracio-vercel.md): saját Google
OAuth-kliens, a refresh token titkosítva az `app_user_connections` táblában,
közvetlen Google API-hívások. A redirect URI és a push-cím a Railway-cím
lesz.

Ha kimarad: a Google Naptár kódját ki kell venni, de a közös adatbázis miatt a
táblái maradjanak.

---

## 6. Supabase-beállítások (közös projekt)

- **Redirect URLs:** a meglévők mellé `https://<cím>/` és
  `https://<cím>/reset-password`.
- **Site URL:** csak egy lehet. Maradjon annál a változatnál, amelyik a
  hitelesítési levelekben szerepeljen.
- **Google-belépés:** a Google Cloud Console-ban az *Authorized JavaScript
  origins* listájába felvenni a Railway-címet.
- A sémához nem kell nyúlni.

---

## 7. Közzététel

1. Railway → New Project → Deploy from GitHub repo →
   `Csezire-Mentorklub/brightday-planner-cc-railway`. A Railway-alkalmazásnak
   hozzáférést kell adni a privát repóhoz.
2. Build: Railpack (automatikus Bun). Ha mégsem ismeri fel:
   `RAILPACK_PACKAGES=bun@latest`. Start: `bun run start`.
3. Settings → Networking → Generate Domain. Healthcheck path:
   `/api/public/health`.
4. Változók (4. lépés), majd a cron szolgáltatások (3. lépés).
5. Minden push a `main`-re új deployt indít. A tesztek nem futnak
   automatikusan: GitHub Actions-ben vagy a build parancs elején kell őket
   futtatni.

---

## 8. `AGENTS.md` frissítése

- A Lovable-blokk helyett Railway-rész: Bun-szerver (nitro `bun` preset),
  healthcheck-útvonal, cron szolgáltatások, változók.
- A „Running locally” rész: a preload-shim kikerül, mert az i18n javítás után
  nem kell.
- A napi e-mail szabályában az ütemező neve változik. Kerüljön bele, hogy a
  közös adatbázis miatt csak egy változat ütemezhet.

---

## 9. Tesztelés

1. Helyben: `bun run build`, `bun run start`, shim nélkül. Végigpróbálni:
   - regisztráció, belépés jelszóval és Google-lel;
   - jelszócsere;
   - feladatok, ismétlődés, értesítések, tervező;
   - fióktörlés.
2. Railway-en ugyanez, plusz:
   - a healthcheck 200-at ad;
   - a biztonsági fejlécek megvannak;
   - a cron szolgáltatás egy kézi futtatása (Railway → Run now) után megjön a
     napi levél, és a második futás nem küld újra.
3. Ha ez a változat ütemez, a többiben az ütemező legyen kikapcsolva.

---

## Kockázatok

- **Próbaidő:** a lejárta után leáll minden szolgáltatás.
- **Bun-futtatás:** a Nitro `bun` presetje kevésbé elterjedt, mint a
  `node-server`. Ha valami nem működik, a `node-server` preset is futtatható
  `bun run`-nal.
- **Tömörítés:** nem biztos, hogy a Railway tömöríti a válaszokat (lásd
  1.6). Kis forgalomnál ez nem számít.
- **Közös Supabase:** a változatok egymás adatait látják. Egyszerre csak egy
  ütemezhet, és csak egy lehet a Site URL.

## Javasolt sorrend

1. → 2. → 4. → 6. → 7. (Google Naptár nélkül élesben) → 3. → 5. (ha kell) →
8. → 9.

Közvetlenül a `main`-re, kis commitokban, minden commit után zöld tesztekkel.

---

Források (2026-12-25-i állapot):
- [Railway: TanStack Start](https://railway.com/guides/tanstack-start)
- [Railway: cron jobs](https://railway.com/features/cron-jobs)
- [Railway: árak](https://docs.railway.com/pricing/plans)
- [Railway: ingyenes csomag](https://docs.railway.com/pricing/free-plan)
- [Railway Station: Railpack és Bun](https://station.railway.com/questions/railpack-does-not-recognise-bun-db4034b8)
