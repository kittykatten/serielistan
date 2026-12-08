# Att göra längre fram

## Nästa version
Allt nedan finns i v1.4 beta (v83), väntar på test och släpp:
- Where did you watch it? som rullgardin med New place… (sparas direkt)
- Mål: 50 filmer utan GFF + delmål (1 animerad, 1 dokumentär, 5 ej engelska, 2 på bio, 1 före 1983). Startsidan och Stats. Går att ändra under Stats → Edit goals.
- Stats Per year: filmer och timmar per månad, med och utan GFF. Tabeller i hela timmar, stora rutor i timmar och minuter.
- GFF-sida under Movies (mobil: More → GFF stats), med filmer per dag och In cinemas / At Draken
- Klickbara mål som visar vilka filmer som räknas
- Export under Settings (bredvid Import): till Sett (Note i Kommentar, betyg × 2, kopieras + fil) och till Letterboxd (CSV, recension = Note + Comment). New since datum (delta) eller Everything (full).

- New on your services visas i 7 dagar, försvinner när du öppnar filmen/serien, Dismiss på startsidan.
- Export: varje exporterad visning markeras på filmen, så New aldrig upprepar eller missar något.

- Stats, Where you watch: Cinemas / My streaming / Other (Other, Plex, TV). Nedladdad döpt om till Plex i alla sedda filmer.
- Nya platser Flygfilm och IPTV (under Other). Other-filmer med note Flygfilm/IPTV flyttade dit, plus Better Man, Inside Out 2, Monsters, Inc. och Moana 2 som Flygfilm.
- Stats heter Statistics och har väljaren All / Without GFF / GFF only (GFF-fliken borttagen, GFF-vyn ligger under GFF only). Ingen sökruta på Statistics.
- Rättning av felmatchade filmer: importfil (serielistan-movie-fixes) med lista att bocka ur, byggd från Letterboxds egna TMDB-id. GFF-numret i början av Letterboxd-kommentarer flyttas till Note.
- Kortfilm = under 60 min (som i arket). Shorts-sidan föreslår sådana filmer, med Move all och Keep as movie. Flytten känner igen kortfilmer på originaltitel, så svenska titlar från arket och engelska från Letterboxd blir inte dubbletter. sr (GFF 2024) rättas till Lea Hartlaubs sr.
- Alla sedda filmer under 60 min flyttas en gång automatiskt till Shorts (utom de fyra som behålls som film). Per year och loggen på Shorts går att fälla ihop och ut; ordning Per year, Top lists, Log.
- Faithless (Trolösa) flyttas från filmernas watchlist till Series, utan tummar, med GFF 2025-label. Time to Pause, The Elephant Whisperers, Host och Leva tills jag dör behålls som film.
- Inbyggda rättningar: Earthbound och Night Shift flyttas till kortfilmerna Jordbundna och Nattpass (betyg och kommentar följer med), Dr. Horrible flyttas till Series, GFF-nummer i kommentaren tas bort när Note redan har ett (Note gäller).
- Wrong movie? i filmkortet: klistra in TMDB-länken eller sök på titel, så flyttas datum, betyg, plats, note, kommentar och labels till rätt film och den felaktiga tas bort.
- Shorts (Movies → Shorts): egen logg och statistik för kortfilmer i users/{uid}/shorts, aldrig blandat med långfilmer. Logga med TMDB-sökning eller för hand. Import av fliken Kortfilmer (84 st). Filmer på 40 min eller kortare föreslås flyttas dit. Kräver ny Firestore-regel för shorts.
- Where you watch: "(X of Y have a place)" är klickbar och listar filmerna utan plats.
- Målen gäller 2027 och framåt, bara innevarande år. Under 2026 visas de som förhandsvisning på 2026 (Goals 2027 · preview on 2026). Tidigare år har inga mål.
- Statistics för ett valt år: Per month som staplar jan–dec överst (med snitt), tabellen Per year och rutnätet Month by month visas bara under All years.
- Dismiss på New episodes kommer ihåg avsnittet: det avsnittet visas inte igen; för serier du aktivt tittar på visas nästa avsnitt.
- Startsidan: Continue watching bara serier med avsnitt markerat senaste 7 dagarna. New episodes this week har Dismiss; bortvalda serier visas inte igen om du inte aktivt tittar på dem.

## Senare

## Beslut som väntar
- Publikt repo: ta bort e-postadresserna ur firestore.rules (och historiken), eller flytta till Firebase Hosting med privat repo.

## Struket
- Jämförelse av Sett-fliken (580) mot appens sedda filmer (761).
- "Seen it" / Log as seen från sökningen (tillförde inte tillräckligt).
- GFF-läge (tillförde inget utöver datum och "Use GFF…"-knappen som redan finns).

Arbetssätt: nya önskemål samlas här, byggs och testas i /beta/, och släpps sedan som en version.
