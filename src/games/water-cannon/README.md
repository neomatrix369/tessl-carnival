# Water Cannon

Soak the targets on the three rails before your tank runs dry.

## How to play

- Move the mouse to aim the cannon, and click to fire a shot of water.
- You have 15 shots. The game ends when the tank is empty and the last shot has landed.
- Click again on the game over screen to play another round.

## Effects

- Each shot streaks across the booth and leaves a trail of mist behind it.
- A hit bursts into water droplets with a ring of spray, pops the points it
  scored (for example `+30`) above the target, shakes the booth and flashes it.
- A miss splashes where the shot leaves the booth, with a smaller burst, ring,
  shake and flash, and a `Miss` pop.
- The parts of each splash start within 0.15 seconds of each other, in a random
  order, so no two splashes look quite the same. The effects never change the
  score or the tank.

## Scoring

Each target scores 10 points for every 60 px/s of speed, rounded up:

| Rail   | Speed    | Points |
| ------ | -------- | ------ |
| Top    | 180 px/s | 30     |
| Middle | 120 px/s | 20     |
| Bottom | 60 px/s  | 10     |

Your final score is saved to the carnival's score board when the game ends.

## Options

Add `?shots=25` to the page URL to change the size of the tank, for example
`http://localhost:5173/?shots=25#/play/water-cannon`.

## Files

- `game.ts`: the game logic (`createState`, `fire`, `step`, `splash`, `scoreForHit`) and the
  `waterCannon` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
- `effects.ts`: droplet bursts, mist trails, rings, floating text, screen shake
  and flash. It knows nothing about Water Cannon: positions, sizes and theme
  colours come from the caller, so another game can reuse it.
- `effects.test.ts`: tests for the effects.
