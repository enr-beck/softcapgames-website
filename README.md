# softcapgames.com

Website of Soft Cap Games: an overview of the games in German and English, with imprint and privacy notice.

- `npm run build` fetches the pages of the games and writes the static website to `dist/`, `npm test` checks texts, links and images. There are no dependencies. With `CADDY=<path to caddy>`, the tests also check the server configuration.
- **Texts:** `src/lang/`, one file per language with the same keys.
- **Games:** `src/games.json`. When a game moves to its subdomain, only its `url` changes. A game with `selfHosted` leads to its project instead of a playable page. Games with `featured` get a large band at the top of the home page, in the order of the file, and come first there. Two or three are enough. All games are below as tiles in alphabetical order, `players` (`alone`, `together` or both) is for the filter. A tile shows the main picture of the game, or the part of another one that `tile` names, with the part itself under `.crop` in `src/style.css`. Games with `prototype` are marked as such and come last.
- **Pages of the games:** A game with `page` in `src/games.json` has a page of its own, see [below](#pages-of-the-games).
- **Cap and fixed bar:** `src/site.js` makes them one controller for all games in `src/games.json`. A new game needs no change there. The mascot moves as in the intro of the games, the movements are in `src/style.css`.
- **Large pictures:** On the page of a game, `src/viewer.js` shows the pictures on top of the page. Without scripts, a click opens the picture itself.
- **The code:** a well-known sequence of buttons, on the cap or the keyboard, loads `src/secret.js`. Its drawing of Kevin comes from [not-next-to-kevin](https://github.com/enr-beck/not-next-to-kevin), its font is Pixelify Sans (SIL Open Font License).
- **Operator details:** not in the repository. The server serves them as `/imprint.json`: `{ "name": "…", "address": ["…"], "email": "…" }`.
- **Logo and colours** come from [soft-cap-brand](https://github.com/enr-beck/soft-cap-brand), fonts are Fredoka and Nunito (SIL Open Font License).

## Pages of the games

What the website says about a game with `page` comes from the game, on its page as well as on the home page. Its tile shows the first of the `facts`, which should be the genre. That way it changes together with the game. Only the name stays in `src/lang/`.

The game publishes `website/page.json` and its pictures (WebP) next to itself. Forge Table runs nowhere in public, so its `page` is the address of the folder in its repository instead of `true`. `npm run fetch` gets them into `content/`, `checkPage` in `fetch.mjs` describes what has to be in there. CI does so on every change and every night. If something is missing or wrong, the run fails, nothing is published and the website stays as it is.

| In `page.json` | Content |
|---|---|
| `format` | `1` |
| `updated` | time of the newest version, in UTC |
| `languages` | codes of the languages of the game |
| `de`, `en` | `text`, `facts`, `features`, `picture`, `screens`, `gallery` and `highlights`, in the language |

`highlights` are the newest big additions, not every change. [not-next-to-kevin](https://github.com/enr-beck/not-next-to-kevin) is the example for other games, with `scripts/website.ts` and `scripts/website-texts.ts`.

To try changes to a game, serve its build and name the address: `node fetch.mjs not-next-to-kevin=http://localhost:4175/ && node build.mjs`.

## Publishing

The website runs behind the Caddy of [quadrant-reign](https://github.com/enr-beck/quadrant-reign) on the same server. [planning/server.md](planning/server.md) describes how the basics of the server could move into this repository. `www.softcapgames.com` is the main address, `softcapgames.com`, `softcapgames.de` and `www.softcapgames.de` redirect there. Caddy gets the certificates from Let's Encrypt and renews them.

Every change on `main` is published once the tests pass (`.github/workflows/ci.yml`), and every night the website is built again. GitHub turns the nightly run off after 60 days without a change in this repository. Then enable it again under Actions → CI. Until the following steps are done, publishing is skipped.

1. **DNS:** `softcapgames.com` and `softcapgames.de` get an A record with the address of the server, `www` follows them. Remove AAAA records that point elsewhere, otherwise the certificates can fail.
2. **Server:** once, from a copy of this repository. The key belongs only to GitHub Actions and may only publish this website.

   ```sh
   ssh-keygen -t ed25519 -N "" -C softcapgames-website-deploy -f deploy_key
   ssh root@<server> mkdir -p /root/website-setup
   scp deploy/setup.sh deploy_key.pub root@<server>:/root/website-setup/
   ssh root@<server> bash /root/website-setup/setup.sh /root/website-setup/deploy_key.pub
   ```

3. **GitHub**, under Settings → Secrets and variables → Actions:

   | Name | Kind | Content |
   |---|---|---|
   | `WEBSITE_HOST` | variable | address of the server |
   | `WEBSITE_SSH_KEY` | secret | content of `deploy_key`, delete the file afterwards |
   | `WEBSITE_KNOWN_HOSTS` | secret | output of `ssh-keyscan -t ed25519 <server>`; compare the fingerprint with the known one first |

4. **First time:** Actions → CI → Run workflow.

`setup.sh` copies the operator details from Quadrant Reign to `/etc/softcapgames/imprint.json` if they are there. If Caddy does not accept the new site, the script restores the previous configuration.
