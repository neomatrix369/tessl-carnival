# Pop & Topple

Knock down the tin-can pyramids before the balloon cans float away.

## How to play

- Move the mouse to aim; hold the mouse button to charge your shot.
  Release to fire. The longer you hold, the faster the ball travels, up to
  full speed after 1.5 seconds.
- A faint dotted arc shows where your ball will go.
- After 4 seconds the top can of each pyramid gains lift and starts
  drifting upward. Hit it before it escapes the top of the booth
  for a balloon bonus. A can that escapes scores nothing.
- You have 10 balls. The game ends when the last ball has landed.
- Click on the game-over screen to play again.

## Scoring

| Target               | Points    |
| -------------------- | --------- |
| Bottom can (row 0)   | 10        |
| Middle can (row 1)   | 20        |
| Top can (row 2)      | 30        |
| Drifting balloon hit | +20 bonus |
| Pyramid cleared      | +50 bonus |

A pyramid's bonus comes once, when you knock off the last can it has left. A
balloon can that escaped counts as gone, so the pyramid can still be cleared.
Missing costs nothing: a ball that leaves the booth just disappears. A perfect
round scores 450. Your final score is saved to the carnival's score board when
the game ends.

## Files

- `game.ts`: game logic and the `popAndTopple` CarnivalGame export.
- `game.test.ts`: unit tests for all pure functions.
- `effects.ts` is imported from `../water-cannon/effects` (shared).
