# softcapgames.com

Website of Soft Cap Games: an overview of the games in German and English, with imprint and privacy notice.

- `npm run build` writes the static website to `dist/`, `npm test` checks texts, links and images. There are no dependencies. With `CADDY=<path to caddy>`, the tests also check the server configuration.
- **Texts:** `src/lang/`, one file per language with the same keys.
- **Games:** `src/games.json`. When a game moves to its subdomain, only its `url` changes. A game with `selfHosted` leads to its project instead of a playable page.
- **Cap and fixed bar:** `src/site.js` makes them one controller for all games in `src/games.json`. A new game needs no change there. The mascot moves as in the intro of the games, the movements are in `src/style.css`.
- **The code:** a well-known sequence of buttons, on the cap or the keyboard, loads `src/secret.js`. Its drawing of Kevin comes from [not-next-to-kevin](https://github.com/enr-beck/not-next-to-kevin), its font is Pixelify Sans (SIL Open Font License).
- **Operator details:** not in the repository. The server serves them as `/imprint.json`: `{ "name": "…", "address": ["…"], "email": "…" }`.
- **Logo and colours** come from [soft-cap-brand](https://github.com/enr-beck/soft-cap-brand), fonts are Fredoka and Nunito (SIL Open Font License).

## Publishing

The website runs behind the Caddy of [quadrant-reign](https://github.com/enr-beck/quadrant-reign) on the same server. `www.softcapgames.com` is the main address, `softcapgames.com`, `softcapgames.de` and `www.softcapgames.de` redirect there. Caddy gets the certificates from Let's Encrypt and renews them.

Every change on `main` is published once the tests pass (`.github/workflows/ci.yml`). Until the following steps are done, publishing is skipped.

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
