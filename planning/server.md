# Plan: the basics of the server move into this repository

> State: proposal, nothing is changed yet. Start after Quadrant Reign has moved and its worlds Vega and Altair have opened (1 January 2027, 18:00 CET).

## Why

All games and this website share one server. Quadrant Reign was the first project on it, so its `deploy/setup-server.sh` sets up the whole computer and writes `/etc/caddy/Caddyfile`, on which every other site depends.

- A mistake in Quadrant Reign can take down the website and all games.
- Running that script again without its fourth argument drops the address `quadrant-reign.softcapgames.com`.
- Five projects have their own copy of nearly the same `setup.sh` and `deploy.sh`. Between this website and Kevin, Ministry and Cubicle, `deploy.sh` differs only in names and in the list of files it expects. A fix has to be made in every copy.

The website is the one project that belongs to all games, so the basics fit here. A repository of its own would be cleaner, but one more to look after. It makes sense once there is a second server.

## What is on the server

| Project | Address | Deploy user | Service, local port |
|---|---|---|---|
| Website | `www.softcapgames.com`, three redirects | `deploy-website` | `softcapgames-contact`, 18450 |
| Not Next to Kevin | `not-next-to-kevin.softcapgames.com` | `deploy-kevin` | – |
| Parzelle 17 | `parzelle-17.softcapgames.com` | `deploy-parzelle` | – |
| Ministry of Everything | `ministry-of-everything.softcapgames.com` | `deploy-ministry` | `ministry-rooms`, 18431 |
| Cubicle Survivors | `cubicle-survivors.softcapgames.com`, former address of the leaderboard on sslip.io | `deploy-cubicle`, another for the leaderboard | leaderboard, 8795 |
| Quadrant Reign | `quadrant-reign.softcapgames.com`, two former addresses on sslip.io | `deploy` | `quadrant-reign` 8787, `@vega` 8790, `@altair` 8791 |

This table comes from the repositories. Step 1 compares it with the server.

## What goes where

| Here, in `server/` | Stays with the game |
|---|---|
| system packages, automatic updates, swap, Node.js | game servers, worlds, databases |
| SSH with keys only, retention of the logs | backups, seasons, admin commands |
| `/etc/caddy/Caddyfile`: only the shared snippets and the import of `/etc/caddy/sites/*.caddy` | its own file in `/etc/caddy/sites/`, with its Content-Security-Policy, routes and former addresses |
| the shared script that sets up a site: user, folders, key, Caddy file with a way back | when it is built, tested and published |
| the shared script that publishes a site | the list of files a build must have |

Never in this public repository: private keys, operator details, contents of `/etc/*/env`.

## Rules for the change

- One site at a time, each step a pull request of its own that can be undone alone.
- The scripts show what they change and ask first. They keep the old files and go back by themselves if Caddy rejects its configuration or a site stops answering. `deploy/change-address.sh` in Quadrant Reign already works like that.
- Before and after each step, the same check runs against all addresses: status, headers, redirects, certificate, WebSocket.
- Addresses, users, ports and data folders keep their names. Players notice nothing, and no secret on GitHub has to be replaced.
- Only the owner runs scripts as root. GitHub Actions keeps its restricted users.

## Steps

### 1. Take stock
- [ ] `server/check.mjs`: checks all addresses from outside and prints a table
- [ ] A read-only script for the server that lists Caddy files, services, ports, users and timers, without contents of secrets. Correct the table above with it.

### 2. Separate the basics (most important)
- [ ] `server/setup.sh` here: packages, updates, swap, Node.js, SSH, logs, Caddyfile
- [ ] Quadrant Reign writes `/etc/caddy/sites/quadrant-reign.caddy` like the others, and its `setup-server.sh` no longer touches anything outside the game
- [ ] Test with the Caddy version of the server: before and after, the finished configuration (`caddy adapt`) has the same routes and headers for every site
- [ ] Switch on the server at a quiet time. Reloading Caddy can briefly interrupt WebSocket connections; the clients connect again by themselves.

Caddy must never read the site of Quadrant Reign twice. The new file and the shorter Caddyfile therefore go live together, in one step of the script.

### 3. One script for all sites
- [ ] `server/setup-site.sh` and `server/publish-site.sh` here, with the tests that exist in the projects today
- [ ] This website first, then Kevin, Parzelle, Ministry and Cubicle, one after the other
- [ ] The games use a fixed commit of the scripts, not the newest state. A change here reaches a game only through a pull request there.

Quadrant Reign keeps its own publishing: every world has its own version, and that does not fit a simple script.

### 4. Tidy up
- [ ] Operator details in one place, `/etc/softcapgames/imprint.json`, also for Quadrant Reign, which has its own copy today
- [ ] README of every project: point here for the server instead of to Quadrant Reign
- [ ] Remove folders left over from setting up, after looking at what is in them

## Not part of this

- **Backups:** Quadrant Reign and Cubicle Survivors have similar but different scripts, and real data of players depends on them. Look at them separately later.
- Turning off the former addresses.
- Other hosting, containers or tools such as Ansible: too much for one small server.

## Open decisions

1. How the games get the shared scripts: download a fixed commit in the workflow (proposal), or a reusable workflow of this repository. The second saves more lines but ties the secrets of the games to this repository.
2. Whether step 3 is worth it for all four games at once or only when a game is changed anyway. Step 2 is useful without it.
