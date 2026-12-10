# Quran content sources and licensing

## Arabic Quran text

- Source edition: Tanzil Quran Text, Uthmani, Hafs narration, Version 1.1.
- Upstream source: https://tanzil.net
- Upstream license: Creative Commons Attribution 3.0 (CC BY 3.0).
- Updates: https://tanzil.net/updates/
- Source dataset snapshot: https://github.com/Abdelrhman1326/Quran-DB
- The source dataset identifies Tanzil as the text source and reports a letter-level cross-check against Quran.com API v4 for all 6,236 ayahs with zero differing consonantal skeletons.
- The source snapshot stores the basmala as Al-Fatiha 1:1 and separates the repeated basmala heading from ayah 1 in surahs 2–8 and 10–114. The reader displays that heading separately; it does not append it to the stored ayah text.
- The upstream builder documents that its independent comparison checks consonantal skeletons, not every diacritic. A publication release must therefore include a direct checksum-pinned Tanzil download and a diacritic-level review against a printed Madinah Mushaf before claiming scholarly-grade verification.

Required Tanzil notice (retain this notice with every redistributed copy of the text):

> Tanzil Quran Text (Uthmani, Version 1.1)
>
> Copyright (C) 2007-2021 Tanzil Project
>
> License: Creative Commons Attribution 3.0
>
> This copy of the Quran text is carefully produced, highly verified and continuously monitored by a group of specialists in Tanzil Project.
>
> TERMS OF USE:
> - Permission is granted to copy and distribute verbatim copies of this text, but CHANGING IT IS NOT ALLOWED.
> - This Quran text can be used in any website or application, provided that its source (Tanzil Project) is clearly indicated, and a link is made to https://tanzil.net to enable users to keep track of changes.
> - This copyright notice shall be included in all verbatim copies of the text, and shall be reproduced appropriately in all files derived from or containing substantial portion of this text.
>
> Please check updates at: https://tanzil.net/updates/

## Surah metadata

- Source: Tanzil Quran metadata, distributed through the Mushaf-Learning/quran-text metadata snapshot.
- Upstream: https://tanzil.net/docs/quran_metadata
- License: Creative Commons Attribution 3.0 (CC BY 3.0).
- Metadata is used for Arabic names, surah number, ayah count, revelation type/order, ruku count, and start positions.

## Madinah Mushaf page metadata

- Source: Tanzil Quran metadata `pages` boundaries, distributed through `Mushaf-Learning/quran-text` as `metadata/pages.json`.
- Upstream: https://tanzil.net/docs/quran_metadata
- License: Creative Commons Attribution 3.0 (CC BY 3.0).
- The imported mapping contains 604 ordered page starts for the Madinah Mushaf. The app derives each page's ending ayah from the next page boundary; it does not infer page numbers from surah starts.

## Integrity checks performed before importing

- 114 surahs.
- 6,236 ayahs.
- Per-surah ayah counts match the metadata for all 114 surahs.
- 6,236 unique verse keys.
- No empty ayah text.
- The upstream Quran-DB cross-check report states: 6,236 ayahs compared; zero differences in consonantal skeleton against Quran.com API v4.

## Display policy

- Quran ayah text is read-only content. Do not normalize, spell-correct, retype, or otherwise mutate it.
- Search normalization, if added later, must be stored separately and must never replace the canonical display text.
- The application must retain visible attribution to Tanzil and a clickable source link.
- No translations, tafsir, recitation audio, or tajweed color annotations are included in this data package.


## Juz boundaries

- Source: Tanzil Quran metadata, Version 1.0, distributed in the `quran-data.xml` file by the Mushaf-Learning/quran-text dataset.
- Upstream: https://tanzil.net/docs/quran_metadata
- License: Creative Commons Attribution 3.0 (CC BY 3.0).
- The app includes the 30 ordered juz start positions (`sura`, `aya`, and `verse_key`) without modifying Quran ayah text.
- Juz navigation resolves each canonical start verse to the containing one of the 604 verified Madinah Mushaf pages. The reader opens that page and keeps the verse boundary as the navigation target.
- The 30 boundaries are validated against the local 6,236-ayah corpus for valid keys, order, and the first and final boundaries.


## Hizb, manzil, and sajda metadata

- Source: Tanzil Quran Metadata v1.0, XML snapshot at `https://tanzil.net/res/text/metadata/quran-data.xml`, mirrored in the upstream `Mushaf-Learning/quran-text` repository.
- License: Creative Commons Attribution 3.0 (CC BY 3.0); retain the Tanzil attribution notice above.
- Hizb index: 60 starts, derived from every fourth entry of the 240 Tanzil hizb-quarter boundaries. The app labels each complete hizb and navigates to its first quarter.
- Hizb-quarter index: all 240 ordered quarter starts are retained in `quran-hizb-quarter.json`; the reader exposes direct navigation to each quarter.
- Manzil index: 7 canonical starts.
- Ruku index: all 556 ordered ruku starts are retained in `quran-ruku.json`; the reader exposes direct navigation to each ruku. These are source-provided boundaries, not inferred from the per-surah ruku counts.
- Sajda index: 15 locations with the source-provided `recommended` / `obligatory` type retained in data. The reader marks these ayahs with a sajda indicator.
- These indexes are separate metadata; they do not alter or normalize Quran ayah text.
