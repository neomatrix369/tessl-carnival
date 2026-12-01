# Tessl Carnival

[![Play the carnival](https://img.shields.io/badge/Play-the%20carnival-ffcc33)](https://tesslio.github.io/tessl-carnival/)
[![Built with Tessl](https://img.shields.io/badge/Built%20with-Tessl-1b1035)](https://tessl.io/?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival)
[![Join the Tessl Discord](https://img.shields.io/badge/Discord-Join%20us-5865F2?logo=discord&logoColor=white)](https://discord.com/invite/jbb2vHnHZQ?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival)
[![MIT license](https://img.shields.io/badge/license-MIT-b9a9d9)](LICENSE)

![The Tessl Carnival midway: striped tents, a ferris wheel, a carousel and game booths along a path](docs/midway.jpg)

**[Play the carnival](https://tesslio.github.io/tessl-carnival/)** in your browser, and see what other people's
factories built in **[Show your carnival](https://github.com/tesslio/tessl-carnival/discussions/13)**.

Your coding agent writes code fast. Turning issues into pull requests, reviewing
them and keeping the repo healthy still waits on you. This repo is where you
build a software factory to take that work on, one skill at a time.

A **software factory** is a set of loops on your repository. Each loop is a
skill that runs on its own: when something happens, such as a label on an issue
or a time on the clock, an agent does one job the way the skill describes, and
code review checks the result before you merge.

## The workshop

Tessl Carnival is the starter repo for **Build your own software factory with
context**, a 90-minute hands-on workshop. Everyone in the room builds on this
same repo, so you can compare notes with the person next to you.

The room comes together three times: a 10-minute kick-off, a checkpoint and
show and tell. The rest you do at your own pace. Start at
[`WORKSHOP.md`](WORKSHOP.md) and pick your path:

- **[With your agent](workshop/agent.md).** Your coding agent sets up your fork
  and your factory from the terminal, and explains each choice as it goes.
- **[In the browser](workshop/browser.md).** Click through GitHub and the Tessl
  app, with nothing to install.

Both paths have the same shape:

- **The core path (about 40 minutes).** Get the carnival running, set up a
  factory on your fork, and ship your first issue without writing code: label
  it, and an agent opens the pull request. You're done when your change is live
  at your own GitHub Pages link. It's the only part everyone needs to finish.
- **Tracks (pick one, about 20 minutes).** Teach code review the carnival's
  house rules, add a maintenance loop that files issues on a schedule, grow
  your carnival with several issues at once, or set up a factory on a repo of
  your own.

On the agent path, open your coding agent in your clone and paste **Read
workshop/agent.md and take me through the core path, one step at a time**.
Before the session, ask it to **Check I'm ready for the workshop**: it follows
[`skills/check-workshop-ready`](skills/check-workshop-ready/SKILL.md) and tells
you anything to fix.

**Bring:** a laptop and a GitHub account. For the agent path, also bring git,
Node 22.13 or later, a coding agent (Claude Code, Codex, Cursor or similar), the
[GitHub CLI](https://cli.github.com) logged in with `gh auth login`, and the [Tessl CLI](https://tessl.io/?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival),
installed with `curl -fsSL https://get.tessl.io | sh`, or `winget install tessl.tessl`
on Windows. Not with npm: that package is deprecated.

**Facilitators:** [Hamza Oza](https://www.linkedin.com/in/hamzaoza/),
[James Moss](https://www.linkedin.com/in/jimbomoss/) and
[Joe Holdcroft](https://www.linkedin.com/in/joeholdcroft/), from Tessl. Raise
your hand at any point and one of us will come over.

**After the session,** your carnival stays live at your Pages link, so keep
building it, and come and find us to go further.

## The carnival

The carnival is a small browser game. It ships with one game, the **water
cannon**, and a midway you walk around: a fairground with tents, rides and
a booth for every game. Empty booths say "coming soon" until a game fills them.

The midway follows your own clock: its sky and light change through dawn,
morning, noon, afternoon, evening and a starry night, and a wash over the map
shows the season, turned round south of the equator. A badge at the top of the
midway shows the date, the time, your location, the time of day, the weather and
the season. The location is the city your browser's time zone names, and the
weather and latitude come from [Open-Meteo](https://open-meteo.com/); if that
can't be reached, the badge says "Unknown" for what it couldn't find.

The weather and the season show on the map too, kept faint so the midway stays
easy to see: a drizzle is a few light drops and a storm is heavy rain with the
odd flash of lightning, snow drifts down, and fog or an overcast sky lays a grey
mist. The season adds blossom in spring, floating seeds in summer, and leaves
and a breeze in autumn; the wind slants the rain and carries everything sideways.
With reduced motion turned on, only the mist shows.

People on the midway dress for it as well. In the warm they wear shorts and
bare arms, on a mild day long sleeves, and in the cold jackets. Rain or drizzle
brings out umbrellas and yellow raincoats, and snow means warm jackets and
beanies. Your temperature decides how warm the clothes are when it's known;
otherwise the season does. Under the badge, the **Weather**, **Season** and
**Time of day** dropdowns let you try other weather, seasons and times of day on
the map, its people and its floodlights, and **Current** goes back to your own.

Floodlights stand in the four corners of the midway and light it by how well
you can see: they're off in daylight, part way up at dawn and in the evening,
and full at night. Fog, heavy rain or snow turn them up, even by day. Each mast's
lamps burn white with a glare round them and throw a beam in toward the middle,
faint in clear air and plainer in fog, rain or snow. The beams lay pools of warm
light on the ground that meet in the middle and fade out the way real light
does, dimming with distance and with the slant it lands at, so the beams alone
decide where the light reaches and the field beyond them stays dark. The same badge ends by saying whether
the floodlights are on and how bright they are.

You grow your carnival by adding games through your factory. Each game lives in
its own folder, and the midway finds it there, so a new game touches no shared
file. Several games can be built at once without clashing, and everyone ends the
session with a different carnival.

## Get your own carnival

1. **Fork** this repository on GitHub, and clone your fork.
2. **Set it up.** Open your coding agent in the clone and ask it to
   **Set up my fork**. It turns on what the carnival needs, locks your fork
   down, deploys the carnival, and prints your Pages link.
3. **Play** at your Pages link,
   `https://<your-username>.github.io/tessl-carnival/`. Walk up to the water
   cannon booth and press **E**. Walk with WASD or the arrow keys, or click
   where you want to go. Walk round the midway to see it from any side with
   **[** and **]**, tilt it between a straight-down and a side-on view with
   **-** and **=**, or drag with the right mouse button (or with Shift held).
   Booths, tents, trees, the hedge and the floodlights turn with the ground
   and stay upright, so from behind you see their backs, and signs still read
   the right way round. Each floodlight's lamps face the middle and their
   light stays on top of the mast, so from behind a mast you see the back of
   its lamps and only a soft glow. **0** puts it back.
   Opening a game turns the midway back to its usual view first.

Every merge to `main` redeploys your carnival, so your factory's work shows up
at the same link. To see which change is live, click the **Build** badge in the
bottom right corner: it says what the change does, in the words of its pull
request's title, then the commit the site was built from, when that commit was
made, its message, the issue or pull request it names, and the GitHub Actions
run that built and deployed it. Below that, **Earlier changes** lists the ten
changes before it on the branch by title, collapsed: open one to see its commit,
message and issue or pull request.

**Run it on your laptop instead.** You need git and Node 22.13 or later. In
your clone:

```bash
npm ci
npm run dev
```

Then open http://localhost:5173.

**Can't run it on your laptop?** Open your fork in GitHub Codespaces instead:
on your fork's page, select **Code → Codespaces → Create codespace on main**. It
sets up Node, the GitHub CLI and the Tessl CLI, and installs everything, all in
your browser.
Run `npm run dev` in its terminal and the carnival opens in a new tab.

### Your fork is public

Anyone can see your fork's code, issues and pull requests, and its `tessl.json`
once you set up a factory. **Set up my fork** locks it down, so only you can open
issues, comment and open pull requests. Never put secrets in the repository: no
API keys, tokens or `.env` files.

## Set up your fork

GitHub switches a few things off when you fork a repository: Issues, Actions
and GitHub Pages. The quickest way to turn them on is to ask your coding agent,
in your clone:

> Set up my fork

It follows [`skills/set-up-your-fork`](skills/set-up-your-fork/SKILL.md): it
uses the [GitHub CLI](https://cli.github.com) (`gh`) with your own login to turn
on Issues, Actions and Pages, deploys the carnival, and gives you a link to
share. It also sets that link as your fork's website, in its **About** section,
and has GitHub delete each pull request's branch once it merges. Every merge to
`main` redeploys it. GitHub needs one click from you: open your
fork's **Actions** tab and enable workflows, which `gh` can't do.

It also locks your fork down:

- Only you and your collaborators can open issues, comment and open pull
  requests. The lock lasts six months, the longest GitHub allows, and asking
  for **Set up my fork** again renews it.
- Pull requests from anyone else need your approval before Actions run on them.

To do it by hand instead:

1. **Issues.** Go to **Settings → General → Features** and check **Issues**.
   Issues don't copy across with a fork, but the starter issues do as templates:
   open **Issues → New issue** and pick one, or use **Your own idea** to write up
   a change of your own.
2. **Actions.** Open the **Actions** tab and enable workflows. CI runs
   `npm run check` and the build on every pull request.
3. **Pages.** Go to **Settings → Pages**, set **Source** to **GitHub Actions**,
   then re-run the **Deploy to GitHub Pages** workflow or merge anything to
   `main`. Your carnival will be at
   `https://<your-username>.github.io/tessl-carnival/`.
4. **Interactions.** Go to **Settings → Moderation options → Interaction
   limits**, and limit interactions to repository collaborators for six months.
5. **Outside pull requests.** Go to **Settings → Actions → General**, and
   require approval for all external contributors before their pull requests
   run workflows.
6. **Website link.** On your fork's main page, select the gear next to
   **About**, and set **Website** to your carnival's link. A fork starts with
   the link to the original carnival.
7. **Tidy branches.** Go to **Settings → General → Pull Requests**, and check
   **Automatically delete head branches**, so merged branches don't pile up.

This repo doesn't include a `tessl.json`. To set up a factory, run `tessl init`
in your clone first, the same as you would in any repository of your own.

## Work with the factory

Once your factory is set up, GitHub issues are how you hand it work:

- **Ship an issue:** add the `tessl` label to an open issue. About 90 seconds
  later an agent starts on it, works on a `tessl/` branch, and opens a pull
  request.
- **Answer its questions:** if the agent asks something on the issue, reply
  there and it carries on.
- **Take it back:** remove the `tessl` label. Closing the issue also closes its
  pull request.
- **Who can start it:** anyone who can add labels to issues on your fork.
  That's you, unless you add collaborators.

On the agent's pull request, code review leaves its findings, and the agent
answers them and fixes any failing checks until it's ready for you to merge.

**Before you leave the session,** switch off your scheduled loops, because they
keep using credits. You can leave the label-to-pull request automation on to
keep building your carnival: it only runs when you add the label. To switch
everything off, ask your agent: **Switch off all my factory automations**. See
[Switch off what you don't need](workshop/agent.md#switch-off-what-you-dont-need).

## Share your carnival

Everyone starts from the same water cannon and ends up somewhere different.
Show people where yours went:

- **Post it in [Show your carnival](https://github.com/tesslio/tessl-carnival/discussions/13)** as soon as you finish the core
  path, so the room can see how everyone's doing: your carnival's link, what
  your factory built, and one thing it got right and one it got wrong.
- **Share it on [X](https://x.com/intent/post?text=I%20built%20a%20software%20factory%20on%20a%20browser%20carnival%20with%20%40tessl_io&url=https%3A%2F%2Fgithub.com%2Ftesslio%2Ftessl-carnival)
  or [LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2Ftesslio%2Ftessl-carnival):**
  add your carnival's link and tag Tessl, so we can see what you built.
- **Star this repo** if it helped, so other people find it.

## Commands

| Command          | What it does                                              |
| ---------------- | --------------------------------------------------------- |
| `npm run dev`    | Run the carnival locally                                  |
| `npm run format` | Format the repo with Prettier, skipping `.prettierignore` |
| `npm run check`  | Lint, check formatting, type-check and test everything    |
| `npm run build`  | Build the site into `dist/`                               |
| `npm run test`   | Run the tests once                                        |

## How it's built

TypeScript, Vite and plain HTML canvas, with Vitest for the game logic. No UI
framework and no native dependencies, so `npm ci` is the whole setup.

- `index.html` and `src/main.ts`: the page and the router.
- `src/midway/`: the walkable midway. Every registered game gets a booth along
  the avenue.
- `src/carnival/`: the shared base every game uses: the game registry, scores,
  prizes and theme.
- `src/games/<game-id>/`: one folder per game. The water cannon is the pattern
  to copy.
- `skills/`: skills that help an agent work on the carnival, such as adding a
  new game.
- `tessl-factory/skills/`: sample skills for maintenance loops that look for
  problems and file issues.

[`AGENTS.md`](AGENTS.md) is where your agent starts: how the carnival fits
together, the house rules every game follows, and how to work on an issue.

## About Tessl

A software factory runs on context. Agents do good work when they know how your
team builds software: your standards, your workflows, what good looks like.
Tessl is where you write that down and put it to work, from skills, to loops, to
factory.

- **Skills.** Capture how your team works in plain files that live in your repo,
  versioned and reviewed like code. Find more in the Tessl Registry, and score
  your own before your agents rely on them.
- **Loops.** Deploy a skill to run on its own, on a label, a pull request or a
  schedule: ship issues as pull requests, review code against your standards,
  keep docs and tests healthy. Improve the skill, and every run of the loop gets
  the change.
- **Factory.** Compose skills and loops into your whole delivery process. When
  review keeps catching the same mistake, a loop can write the rule down, so the
  next pull request gets it right.

You don't need to build it all at once. Start with one skill on one repo, run it
by hand until your team trusts it, then turn it into a loop. Everything Tessl
sets up stays in your repo, and it works with the coding agents you already
use, including Claude Code, Cursor and Codex.

**[Start free](https://tessl.io/?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival)** with 1,000 credits a month, no credit card required.

- **Learn:** [docs](https://docs.tessl.io/?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival),
  [Tessl Registry](https://tessl.io/registry?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival),
  [blog](https://tessl.io/blog?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival) and
  [podcast](https://tessl.io/podcast?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival).
- **Talk to us:** [Discord](https://discord.com/invite/jbb2vHnHZQ?utm_source=github&utm_medium=readme&utm_campaign=tessl-carnival).
- **Follow along:** [LinkedIn](https://linkedin.com/company/tesslio/),
  [X](https://x.com/tessl_io) and [YouTube](https://www.youtube.com/@tessl-ai).

## License

MIT, so you can fork the carnival, change it and take it home. See
[`LICENSE`](LICENSE).
