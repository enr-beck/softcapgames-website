# softcapgames.com

Website of Soft Cap Games: an overview of the games in German and English, with imprint and privacy notice.

- `npm run build` fetches the pages of the games and writes the static website to `dist/`, `npm test` checks texts, links and images. There are no dependencies. With `CADDY=<path to caddy>`, the tests also check the server configuration.
- **Texts:** `src/lang/`, one file per language with the same keys.
- **Games:** `src/games.json`. When a game moves to its subdomain, only its `url` changes. A game with `selfHosted` leads to its project instead of a playable page. Games with `featured` get a large band at the top of the home page, in the order of the file, and come first there. Two or three are enough. With `band`, that band shows a picture of its own from `public/images/`, described under `band` in `src/lang/`. All games are below as tiles in alphabetical order, `players` (`alone`, `together` or both) is for the filter. The list instead of the tiles also shows the text, the other `facts`, the languages and the last update of a game. A tile shows the main picture of the game, or the part of another one that `tile` names (also the `scene` or one of the doors, see below), with the part itself under `.crop` in `src/style.css`. The cap at the top of the home page shows the same picture of the selected game. The tile and the band of Cubicle Survivors are scenes set up in the game, with few characters, because its pictures of a shift are too crowded. Who Took the E? has a picture of its own there, `public/images/who-took-the-e-tile.svg`, and `stolen` names the letter of which only the outline is left in its name. Games with `prototype` are marked as such and come last.
- **Pages of the games:** A game with `page` in `src/games.json` has a page of its own, see [below](#pages-of-the-games).
- **Cap and fixed bar:** `src/site.js` makes them one controller for all games in `src/games.json`. A new game needs no change there. The mascot moves as in the intro of the games, the movements are in `src/style.css`.
- **Picture for shared links:** `public/images/share-de.png` and `share-en.png` are for all pages except those of the games. After a change to the name, the headline or the mascot, draw them again with `CHROMIUM_PATH=<path to Chromium> node share/share.mjs`. The parts of the games in them are next to that script.
- **Contact form:** `src/contact.js` sends it to `contact/contact.mjs`, a small service on the server that passes it on by email. See [below](#contact-form).
- **Large pictures:** On the page of a game, `src/viewer.js` shows the pictures on top of the page. Without scripts, a click opens the picture itself.
- **Effects:** On the page of a game, `src/effects.js` plays a little with the game: ships follow the pointer, a tap plants a flower, sets a stamp or sends the magpie that steals an E. All of it is drawn there, the games need not provide anything. Each effect shows itself once on arrival, comes to rest on its own, stays away from links and is off for people who prefer less motion. A new game needs an entry in `effects`. The words on the stamps of Ministry of Everything are under `stamps` in `src/lang/`.
- **The code:** a well-known sequence of buttons, on the cap or the keyboard, loads `src/secret.js`. Its drawing of Kevin comes from [not-next-to-kevin](https://github.com/enr-beck/not-next-to-kevin), its font is Pixelify Sans (SIL Open Font License).
- **Operator details:** not in the repository. The server serves them as `/imprint.json`: `{ "name": "…", "address": ["…"], "email": "…" }`.
- **Logo and colours** come from [soft-cap-brand](https://github.com/enr-beck/soft-cap-brand), fonts are Fredoka and Nunito (SIL Open Font License). The page and the tile of Ministry of Everything look like the office in the game and also use its fonts Chivo and Courier Prime (same license), under `[data-game="ministry-of-everything"]` in `src/style.css`. The other games have lettering, a ground and bullets of their own there too, with fonts of the same license and `mark-*.svg` and `pattern-*.svg` in `public/images/`. A new game works without them and then has plain ones. The page and the tile of Shadow Side look like the theatre in the game. Its bricks, pavement and audience (`public/images/*-shadow-side.svg`) are copies from `src/art/` in [shadow-side](https://github.com/enr-beck/shadow-side). The page of I Was Here Before Me leads through a door into each look of the game, under `.detail.doors`. Its bricks, colours and the fonts Dela Gothic One, Gabarito and Rubik (same license) come from [echo](https://github.com/enr-beck/echo) (`src/pictures.ts`, `src/style.css` and `src/looks.css`), and its figures in `src/effects.js` change with the look. The page of Who Took the E? is the scene of its crime, under `.detail[data-game="who-took-the-e"]`: footprints in chalk, and what is new as a case file. The magpie in `src/effects.js` and the pictures `*-who-took-the-e.svg` come from the dark scheme of [who-took-the-e](https://github.com/enr-beck/who-took-the-e) (`src/index.html`, `src/art/` and `src/style.css`). The page of Forge Table is its game table, under `.detail[data-game="forge-table"]:has(.table)`, with the features as a hand of cards. Its grounds `volcano-`, `stars-` and `forest-forge-table.webp` come from `apps/web/e2e/website-images.ts` in [forge-table](https://github.com/enr-beck/forge-table), the symbols of the phases from `PhaseIcon.tsx` there. Its tile shows the same table in small (`forge-table-tile.webp`). On the page of Ebb & Toll the tide comes in, under `.detail[data-game="ebb-and-toll"]:has(.turning)`: it starts on the coast at ebb and ends over the drowned city. The jellyfish there comes from `src/` in [ebb-and-toll](https://github.com/enr-beck/ebb-and-toll).

## Pages of the games

What the website says about a game with `page` comes from the game, on its page as well as on the home page. Its tile shows the first of the `facts`, which should be the genre. That way it changes together with the game. Only the name stays in `src/lang/`.

The game publishes `website/page.json` and its pictures (WebP) next to itself. Forge Table runs nowhere in public, so its `page` is the address of the folder in its repository instead of `true`. `npm run fetch` gets them into `content/`, `checkPage` in `fetch.mjs` describes what has to be in there. CI does so on every change, every night and when a game asks for it. If something is missing or wrong, the website keeps what it already shows of this game and updates all others. For that, `page.json` is published next to the pictures, under `images/<game>/`. The job “games” is then red. Only if there is nothing to keep, as for a new game, the run fails and nothing is published. A table on the page of the run shows which game it is and what is wrong. It also links to every game and to its pages on the website, which show the new content once the job “publish” is done.

| In `page.json` | Content |
|---|---|
| `format` | `1` |
| `updated` | time of the newest version, in UTC |
| `languages` | codes of the languages of the game |
| `de`, `en` | `text`, `facts`, `features`, `picture`, `screens`, `events`, `gallery` and `highlights`, in the language. `events` is optional and looks like `gallery`: a title, a text and pictures of what can happen in the game |

A game can also bring more, [blame-the-hedgehog](https://github.com/enr-beck/blame-the-hedgehog) is the example. Only its styles use all of it so far, under `.detail[data-game="blame-the-hedgehog"]` in `src/style.css`:

| In `de`, `en` | Content |
|---|---|
| `scene` | a wide picture at the top of the page, instead of `picture`. The name of the game is on a sign in front of it |
| `titles` | headings, `features` and `screens` |
| `picture` and `colour` in `features` | a small picture, and the name of a colour for the heading |
| `title`, `text` and `tag` in a picture of `gallery` or `looks` | stand below the picture instead of `caption`, which is shown with it in large |
| `emblem`, `facts` and `colour` in a picture of `gallery` | a small picture next to `title`, a short list below `text`, and the name of a colour for the card. [quadrant-reign](https://github.com/enr-beck/quadrant-reign) is the example, its colours are in `src/style.css` |
| `garden` | `title`, `text`, a `picture` and small `pictures` |
| `looks` | like `gallery` |
| `door` in a picture of `looks` | a wide picture of a door with nothing around it. If all three looks have one, the page leads through these doors instead: behind the first one are features and screens, behind the second the gallery, behind the third the third look and what is new. Then `scene`, `titles`, `events` and `garden` are not shown. [echo](https://github.com/enr-beck/echo) is the example |

[forge-table](https://github.com/enr-beck/forge-table) is the example for these:

| In `de`, `en` | Content |
|---|---|
| `table` | `opponent`, `you`, `prompt` and `turn`: the words on a game table, which is at the top of the page instead of `picture` |
| `tag` and `value` in `features` | the kind of a card and what is in its corner |
| `more` in `gallery` | a last place without a picture |
| `news` in `titles` | heading above `highlights` |
| `notice` | legal notice at the end of the page |

[ebb-and-toll](https://github.com/enr-beck/ebb-and-toll) is the example for these:

| In `de`, `en` | Content |
|---|---|
| `subtitle` | the second part of the name, below the title. Only a page with `tide` shows it so far |
| `tide` | `ebb` and `flood`: the words on the signs, `title` and `text`: what the tide changes, `party`: the heroes without a background, who stand in front of `scene`, `picture`: one place, with ebb on its left and flood on its right, and `cards`: pictures of cards. Needs `scene`, which is then at the top instead of `picture`, and again at the end |

**Update right after publishing:** after publishing, a game starts the workflow CI here, so its page is up to date a few minutes later. The run is then called “Update from cubicle-survivors”, for example. For that, its repository needs the secret `WEBSITE_TOKEN`. Without it, the page is updated at night. By hand: Actions → CI → Run workflow.

The token is a [fine-grained one](https://github.com/settings/personal-access-tokens/new?name=softcapgames-website&target_name=enr-beck&expires_in=366&actions=write) that can only access `softcapgames-website`, with the permission Actions: Read and write. It cannot change code. All games use the same one. If it has expired, the job “website” of the games fails and their pages are only updated at night. Then create a new one and replace the secret in every game:

```sh
read -rs TOKEN && for game in cubicle-survivors not-next-to-kevin parzelle-17 quadrant-reign ministry-of-everything forge-table shadow-side i-was-here-before-me who-took-the-e blame-the-hedgehog ebb-and-toll; do printf %s "$TOKEN" | gh secret set WEBSITE_TOKEN --repo "enr-beck/$game"; done; unset TOKEN
```

`highlights` are the newest big additions, not every change. [not-next-to-kevin](https://github.com/enr-beck/not-next-to-kevin) is the example for other games, with `scripts/website.ts` and `scripts/website-texts.ts`.

To try changes to a game, serve its build and name the address: `node fetch.mjs not-next-to-kevin=http://localhost:4175/ && node build.mjs`. If something is wrong with it, this fails.

## Publishing

The website runs behind the Caddy of [quadrant-reign](https://github.com/enr-beck/quadrant-reign) on the same server. [planning/server.md](planning/server.md) describes how the basics of the server could move into this repository. `www.softcapgames.com` is the main address, `softcapgames.com`, `softcapgames.de` and `www.softcapgames.de` redirect there. Caddy gets the certificates from Let's Encrypt and renews them.

Every change on `main` is published once the tests pass (`.github/workflows/ci.yml`), and every night the website is built again. GitHub turns the nightly run off after 60 days without a change in this repository. Then enable it again under Actions → CI. Until the following steps are done, publishing is skipped.

Only files that differ from the last upload are sent, with `rsync`. The summary of the run says how many, how much and how long it took. That last upload stays on the server in `/home/deploy-website/incoming/site`. If the folder is missing, everything is sent once. The server needs `rsync`, `setup.sh` installs it if it is missing.

1. **DNS:** `softcapgames.com` and `softcapgames.de` get an A record with the address of the server, `www` follows them. Remove AAAA records that point elsewhere, otherwise the certificates can fail.
2. **Server:** once, from a copy of this repository. The key belongs only to GitHub Actions and may only publish this website.

   ```sh
   ssh-keygen -t ed25519 -N "" -C softcapgames-website-deploy -f deploy_key
   ssh root@<server> mkdir -p /root/website-setup
   scp deploy/setup.sh contact/contact.mjs deploy_key.pub root@<server>:/root/website-setup/
   ssh -t root@<server> bash /root/website-setup/setup.sh /root/website-setup/deploy_key.pub
   ```

3. **GitHub**, under Settings → Secrets and variables → Actions:

   | Name | Kind | Content |
   |---|---|---|
   | `WEBSITE_HOST` | variable | address of the server |
   | `WEBSITE_SSH_KEY` | secret | content of `deploy_key`, delete the file afterwards |
   | `WEBSITE_KNOWN_HOSTS` | secret | output of `ssh-keyscan -t ed25519 <server>`; compare the fingerprint with the known one first |

4. **First time:** Actions → CI → Run workflow.

`setup.sh` copies the operator details from Quadrant Reign to `/etc/softcapgames/imprint.json` if they are there. If Caddy does not accept the new site, the script restores the previous configuration.

## Contact form

The service only listens on the server itself, Caddy passes `/api/contact` on to it. It stores no messages, accepts five an hour from one sender and 40 in total, and has a hidden field against programs that fill in every form. Without the service, the form says that it did not work and points to the imprint.

`deploy/setup.sh` sets it up and asks for the mail account, which stays in `/etc/softcapgames/contact.json` on the server. With Strato, that is `smtp.strato.de`, port 587 and the full address of the mailbox as user name and sender. Strato recommends port 465 for mail programs, but Hetzner blocks it on cloud servers. If the mailbox moves to another provider, change the privacy notice as well. Publishing does not update the service. After a change to `contact/contact.mjs` or `deploy/setup.sh`, and for the first setup on a server that already has the website:

```sh
scp deploy/setup.sh contact/contact.mjs root@<server>:/root/website-setup/
ssh -t root@<server> bash /root/website-setup/setup.sh
```

- **Another mail account:** delete `/etc/softcapgames/contact.json` and run the script again.
- **Messages do not arrive:** `journalctl -u softcapgames-contact` shows what the mail server says.
