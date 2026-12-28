# Trailers

Each trailer has a folder of its own, with everything it is cut from:

- the edit file, named like the folder: the shots in order, with their captions, music and speaker
- `runs/`: the runs the shots show. They are copies, so new replays in `tests/` don't change a trailer
- `voice/`: the speaker's lines, a file each

Cut one with `mise exec -- node scripts/cut-film.mjs trailers/almost/almost.json`, which writes the film to `.playtest/films/almost.mp4`. The top of `scripts/cut-film.mjs` explains everything an edit file can say, and "Filming the game" in `CONTRIBUTING.md` how it works. A finished film can be kept beside its edit file; git ignores it there, for its size.

## Changing one

- **A caption:** change its `text`. `at` is when it appears and `for` how long it stays, in seconds from the start of the shot.
- **A shot:** take it out, move it or change how long it lasts with `for`. Captions, music and speaker follow their own shot. The music is at 120 beats a minute, so shots that last a whole number of half seconds keep the cuts on the beat.
- **The speaker:** replace the files in `voice/`, as WAV or MP3. Under another name, change `file` too. Move a line with `at` and make it louder with `volume`.
- **What a run does:** a run only goes the same way as long as the physics and its trail stay the same. After a change to either, the crashes have to be cast again before the shots can be filmed anew.

## The speaker's lines in "Almost"

| File             | Line                                | Room for it |
| ---------------- | ----------------------------------- | ----------- |
| `small-jump.wav` | It's just one small jump.           | 2.1 s       |
| `almost.wav`     | Almost. (used twice)                | 1.2 s       |
| `title.wav`      | Hjulben. A motorcycle trials game.  | 2.7 s       |
| `weather.wav`    | Dress for the weather.              | 1.9 s       |
| `or-dont.wav`    | Or don't.                           | 1.5 s       |
| `build.wav`      | Build your own trails.              | 2.4 s       |
| `ruin.wav`       | And ruin friendships.               | 1.5 s       |
| `made-it.wav`    | Made it.                            | 1.1 s       |
| `next-one.wav`   | Now, the next one.                  | 2.4 s       |
| `free.wav`       | Hjulben. Free, in your browser.     | 3.3 s       |
