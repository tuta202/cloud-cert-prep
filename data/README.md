# Question banks

Put exam JSON files here, one folder per provider (`aws/`, `gcp/`, `azure/`), e.g. `gcp/pca.json`.
The `*.json` files are git-ignored on purpose: they are not published with the code.

Format and import: see [`docs/data-model.md`](../docs/data-model.md) section 5 and [`docs/operations.md`](../docs/operations.md) section 2 (`npm run import:questions -- data/gcp/pca.json`).

Besides ordinary multiple choice (`options` + letter answers) the importer understands **grouped** questions
(HOTSPOT / DRAG DROP): `options: ["group1:<statement> | Yes, No", ...]` and `correct_answers: ["group1:No", ...]`,
one entry per row. See `src/lib/grouped.ts`.
