# Att göra längre fram

## Nästa version
- Samla ihop bakgrundsuppdateringarna efter start, så att sidan ritas om högst en gång med några sekunders mellanrum i stället för en gång per film eller serie. (v1.2.2 i betan rättar redan klicken; det här minskar onödigt arbete.)

- Serier: läget "We're already watching this together". En av er lägger in en serie direkt i Our stuff som Watching, utan förslag och röstning
  (räknas som två tummar från båda). Avsnittsläget är gemensamt, så den som lägger in anger var ni är och det gäller för båda.
  Valfritt per serie, vanliga förslag finns kvar. Knappen finns på seriesidan (från sökningen och från My stuff).
  Om serien redan ligger i ens egna listor flyttas avsnittsläget med.
  Den andra ser serien märkt NEW under Watching (och på startsidan) tills hen öppnat den eller tittat på ett avsnitt, dock högst 7 dagar.
  Bara för serier, inte filmer.

- Serier, Watching (och Continue watching på startsidan): sortera efter senast sedda avsnitt. Ny tidsstämpel som bara sätts när ett avsnitt
  markeras (av någon av er, för delade serier), inte när man ändrar tummar, stjärnor eller etiketter. Nyinlagda serier hamnar överst tills vidare.

## Senare
- Film: mål för 2027 – ett mängdmål och kvalitativa mål (typer av filmer). Plats finns på startsidan.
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
