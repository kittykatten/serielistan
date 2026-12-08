# Att göra längre fram

## Nästa version
- (I v1.3.1 beta, v64) Film, sedd: "Where did you watch it?" blir en riktig rullgardin (som de andra i appen) med dina tidigare platser i bokstavsordning, plus "New place…" sist som öppnar ett textfält. Platserna ändras inte, bara hur man väljer.

- Mål (v1.4), personliga, per år. GFF-visningar (note GFF<år>#…) räknas ALDRIG mot något mål.
  Huvudmål: 50 filmer (GFF är två veckor). Visas "12 of 50 · 2 behind pace" på startsidan och under Stats.
  Delmål: 1 animerad, 1 dokumentär, 5 som inte har engelska som originalspråk, 2 på bio (Where börjar med "Bio"), 1 släppt före 1983.
  Omvisningar räknas.
- Stats, tabellen Per year: tydliga rubriker och snitt per månad för både filmer och timmar, även för Excl. GFF.
- Ny statistiksida för GFF (innehåll enligt förslag, väntar på Kittys svar).

## Senare
- Film: export till Letterboxd så att dagboken där kan hållas uppdaterad.
- Film: testa export i samma format som fliken "Sett" i kalkylarket "Film": Titel, Land, År, Genre (IMDB) ×3, Längd (h:mm),
  Medie (= Where), Sett (t.ex. "28 January 2020"), Betyg (1–10, = stjärnor × 2), Kommentar (= Note). Så att nya visningar kan klistras in i arket.

## Beslut som väntar
- Publikt repo: ta bort e-postadresserna ur firestore.rules (och historiken), eller flytta till Firebase Hosting med privat repo.

## Struket
- Jämförelse av Sett-fliken (580) mot appens sedda filmer (761).
- "Seen it" / Log as seen från sökningen (tillförde inte tillräckligt).
- GFF-läge (tillförde inget utöver datum och "Use GFF…"-knappen som redan finns).

Arbetssätt: nya önskemål samlas här, byggs och testas i /beta/, och släpps sedan som en version.
