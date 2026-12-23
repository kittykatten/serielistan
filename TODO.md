# Att göra längre fram

## Nästa version
- Serier i Our stuff på Want: när Our stuff byts till Watching ska avsnitt som redan är markerade på min egen kopia följa med (som "We're already watching this together" gör). Och om jag markerar ett avsnitt på en serie som står på Want i Our stuff: fråga "Watching together or just you?" i stället för att gissa. (Pluribus visades som Just me.)

## GFF-planeraren (släppt i v1.6)
- Programmet hämtas varje timme av en GitHub Action till gff/<år>.json. Nästa år: lägg en rad i gff/festivals.json.
- Återkom till: dagens schema överst på Home under festivalen, för oss båda (tid att gå hemifrån).
- Export till Google Sheets (format inte bestämt).
- Före GFF 2028: kolla att Actionen fortfarande körs (GitHub pausar schemat efter 60 dagar utan commits).
- Kolla när GFF släppt mer: att det syns i appen, att onlinevisningar känns igen och att alla filmer matchats mot TMDB.

## Senare

## Beslut som väntar
- Publikt repo: ta bort e-postadresserna ur firestore.rules (och historiken), eller flytta till Firebase Hosting med privat repo.

## Struket
- Jämförelse av Sett-fliken (580) mot appens sedda filmer (761).
- "Seen it" / Log as seen från sökningen (tillförde inte tillräckligt).
- GFF-läge (tillförde inget utöver datum och "Use GFF…"-knappen som redan finns).

Arbetssätt: nya önskemål samlas här, byggs och testas i /beta/, och släpps sedan som en version.
