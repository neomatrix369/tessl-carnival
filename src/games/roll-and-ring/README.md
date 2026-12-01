# Roll & Ring

Flick the ball up the lane, hit the hot ring, and ring the bell.

## How to play

- Press on the lane where you want the ball to start, then flick up and let go. The faster the
  flick, the further the ball goes. Flick a little sideways to bank it off a rail.
- The ball rolls down the lane, hops the ramp and lands on the board. A flick that is too gentle
  doesn't make the ramp: "Too soft!"
- Every few seconds one ring, or both corner pockets, lights up. Land in it for double points.
- The tower beside the lane shows your score. Reach 300 to ring the bell for a 100-point bonus.
- You have 9 balls, one at a time. Click on the game-over screen to play again.
- Press M, or click the speaker in the top right, to mute. Mute lasts until you reload the page.

## Scoring

| Target         | Points                          |
| -------------- | ------------------------------- |
| Rings          | 10, 20, 30, 40, 50 (the centre) |
| Corner pockets | 100                             |
| Hot ring       | × 2                             |
| Ring the bell  | +100, once a round              |
| Gutter         | 0                               |

Your final score is saved to the carnival's score board when the game ends.

## Sound

Every sound is made in code with WebAudio, and starts after your first click.

## Files

- `game.ts`: the 3D model, physics, scoring and the `rollAndRing` CarnivalGame export.
- `sfx.ts`: the sound recipes and `createSfx`.
- `game.test.ts`, `sfx.test.ts`: tests for the game logic and the sound recipes.
- Effects are imported from `../water-cannon/effects` (shared).
