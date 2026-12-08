# Att göra längre fram

## Nästa version
- (I v1.3.1 beta, v64) Film, sedd: "Where did you watch it?" blir en riktig rullgardin (som de andra i appen) med dina tidigare platser i bokstavsordning, plus "New place…" sist som öppnar ett textfält. Platserna ändras inte, bara hur man väljer.

- Mål (v1.4): huvudmålet är en film i veckan i snitt (52 per år), utan visningar som har GFF-note för samma år (t.ex. GFF2027#12).
  Omvisningar räknas. Syns på startsidan och under Stats: "12 of 52 · 2 behind pace". Personligt mål, var och en sätter sitt.
  Övriga sortmål: väntar på Kittys val.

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
