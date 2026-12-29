# softcapgames.com

Website of Soft Cap Games: an overview of the games in German and English, with imprint and privacy notice. Draft, not published yet.

- `npm run build` writes the static website to `dist/`, `npm test` checks texts, links and images. There are no dependencies.
- **Texts:** `src/lang/`, one file per language with the same keys.
- **Games:** `src/games.json`. When a game moves to its subdomain, only its `url` changes.
- **Operator details:** not in the repository. The server serves them as `/imprint.json`: `{ "name": "…", "address": ["…"], "email": "…" }`.
- **Logo and colours** come from [soft-cap-brand](https://github.com/enr-beck/soft-cap-brand), fonts are Fredoka and Nunito (SIL Open Font License).
