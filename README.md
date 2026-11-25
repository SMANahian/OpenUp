# OpenUp

Cut your opening repertoire down to what you want to learn, then learn it by playing it.

**Live:** https://smanahian.github.io/OpenUp/

OpenUp has two tools:

- **Reduce** walks you through every position where a repertoire PGN offers more than one
  move. You switch off the lines you don't want and download a smaller PGN.
- **Practice** drills a repertoire on the board. The book plays the opponent's moves and you
  play yours, line by line, as deep as you choose, with spaced repetition.

Each tool keeps a **White** and a **Black** repertoire, remembered separately in your browser.
There is no login and no server. Files never leave your device.

## Reduce

1. **Add a PGN** to the White or the Black slot: drop a file, paste text, or try a sample.
   Both kinds of file work: one game with variations (ChessBase, books) and a study with
   many chapters (Lichess). If a file looks like the other side's repertoire (a Lichess
   `Orientation` tag, or the choices are mostly the other side's), OpenUp asks which slot it
   belongs in.
2. **Walk through the branch points.** The board is shown from your side. Each branch point
   is marked **Your move** (you choose your repertoire move) or **Opponent's move** (you
   choose which replies to prepare for). The default order is **by depth**: every move-1
   choice first, then every move-2 choice, and so on (you can switch to line by line). Each
   candidate move shows how many lines and further branch points it holds, how deep it goes,
   its main continuation, its comments and which chapters it comes from. Hover a move to see
   it on the board.
   - **Similar positions.** At your own moves, OpenUp reminds you what you play in positions
     that look like this one, so you don't pick different moves in near-identical positions.
     A position counts if at most 4 squares differ, it is in another line (positions earlier
     or later on any route into this one are left out), and you have settled on one move
     there. Hover a reminder to see that position. Matching candidates get a "≈ Matches
     similar" badge, and one click keeps the same move here. The end-of-review summary lists
     any near-identical positions where your moves still differ.
3. **See Stockfish's score for every candidate.** Scores are from White's side (`+0.30`
   means White is better; `#3` is mate in 3). Once the analysis finishes, each move is
   graded against the best move in the position: green is best, amber is noticeably worse,
   red is much worse. If Stockfish's favourite move isn't in your file, it says so and draws
   it as a dotted blue arrow. The branch point on screen is analysed first and the next
   three in the background, so **Next** usually shows scores straight away. Depth 14, 18
   (the default) or 22, and an on/off switch, are in the Stockfish bar.
4. **Keep the result.** Download the reduced PGN (chapters kept as separate games or merged
   into one, with or without comments and annotation symbols), or send it straight to
   Practice with **Practice it** / **Practice these lines**.

Switching a move off removes everything after it. Branch points inside a removed line
disappear from the walkthrough, and they come back if you switch the move on again.

**Transpositions are handled by position, not by move order.** If two move orders reach
the same position (say 3.Nc3 … 5.Nf3 and 3.Nf3 … 5.Nc3 in the Slav), it is one branch point,
and your decision there applies to both. A position that any kept line reaches keeps its
whole continuation. If you keep only 3.Nf3, every main-line position your 3.Nf3 lines
transpose into stays in the walkthrough, and the download writes those moves after your
3.Nf3 line, even though the file had them under 3.Nc3. A continuation that is still written
under another kept line is not duplicated.

| Key | Action |
| --- | --- |
| `←` `→` | previous / next branch point |
| `1`–`9` | switch a candidate move on or off |
| `Shift` + `1`–`9` | keep only that move |
| `A` | keep all moves here |
| `N` | next branch point you haven't reviewed |
| `U` or `Ctrl/⌘+Z` | undo |

## Practice

1. **Add a PGN** to the White or the Black slot, or use **Use my reduced repertoire** to take
   the reduced version of the same side from Reduce. Any PGN works, reduced or not.
2. **Choose what to practice**: up to which move (6, 10, 15… or whole lines), which chapters,
   and whether a move you haven't seen yet is shown before you are asked for it.
3. **Play.** A session goes one line at a time from the starting position. The book plays
   the opponent's moves; you make yours by dragging or clicking. A new move is shown with an
   arrow the first time. A wrong move is shown, taken back, and you try again; a second wrong
   move (or **Hint**, `H`) shows the answer. At the end of a line you see which moves need
   work, and `Enter` starts the next one.

How lines are chosen:

- **Every way through the file is a line**, ending on your own move: an opponent move you
  have no answer to is nothing to practice. A move order that transposes into a position
  practiced in an earlier line stops there and says which line it joins.
- **Files with several moves of yours in one position** (unreduced files) are fine. Each
  of your moves is in its own line. If you play one of your other moves, OpenUp tells you
  it is in your repertoire too, without counting it as a mistake, and asks for the move
  of the line you are on.
- **Spaced repetition** works per move. Each of your moves (position plus move) climbs a
  ladder of waiting times when you recall it on time: 4 hours, 1 day, 3 days, 1 week,
  2 weeks, 1 month, 3 months, 6 months. A wrong move or a hint sends it back to the bottom,
  and it comes back in the same session. Due lines come first, then new lines in book order.
  A line you just learned is tested again after one other line. When nothing is left,
  **Keep practicing** goes through your weakest lines. Progress is kept by position, so it
  carries over when you change the depth, between move orders, and to a new version of the
  same file.
- Any line can also be practiced directly from the list of all lines.

| Key | Action |
| --- | --- |
| drag or click | make a move (drop the king on its rook to castle) |
| `H` | hint: first the piece, then the move |
| `R` | start the line again |
| `Enter` | next line |

## Saved data

Everything is stored in your browser (IndexedDB), per side and per tool, until you remove
it with **Remove** on its slot. Replacing a file in Reduce starts its review over; in
Practice, moves that are in both files keep their progress.

Browser storage belongs to one web address and one browser. **Back up your data** (in the
footer) downloads everything as one JSON file, and **Restore a backup** loads it back:
use it to move to another browser, or when the site moves to a new address. The single
review that versions before the White/Black slots kept in localStorage is moved into the
slot of its side automatically.

## Development

Requires Node 20.19+ (or 22.12+).

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # parser, writer, repertoire, practice, storage and engine-protocol tests (Vitest)
npm run build      # type-check, then build the static site into dist/
npm run preview    # serve dist/ locally
```

```
src/
  pgn/parse.ts          tokenizer + parser (move tree with variations, comments, NAGs)
  pgn/write.ts          PGN writer (80-column export format)
  repertoire.ts         merged review tree, positions, branch points, stats, chapter survival
  export.ts             builds the downloadable PGN (separate chapters or merged)
  doc.ts                parse cache, file checks, whose repertoire a file looks like
  router.ts             pages in the URL hash (#/reduce/white, #/practice/black)
  storage/kv.ts         small key-value store on IndexedDB (in memory if unavailable)
  storage/slots.ts      the White/Black slots of both tools, migration from older versions
  storage/backup.ts     backup and restore of everything saved
  practice/lines.ts     practice lines (depth, chapters, transpositions)
  practice/srs.ts       spaced repetition and choosing the next line
  practice/*.tsx        practice screens (overview, trainer, list of lines)
  engine/uci.ts         UCI conversation with Stockfish in a Web Worker
  engine/analysis.ts    what to analyse and when, results cache, React hook
  engine/score.ts       score formatting and move grading
  pages/                start pages, opening and filling slots
  ui/                   board, review screen, dialogs and other components
scripts/copy-engine.mjs  copies the engine from node_modules to public/engine/
tests/
```

`npm run dev` and `npm run build` first copy the engine files into `public/engine/`
(git-ignored), named after the installed `stockfish` package version.

## Hosting

`npm run build` produces a fully static site in `dist/`. Asset paths are relative and the
pages live in the URL hash, so the same build works at a domain root, under a sub-path, or
from a folder, and no server rewrites are needed.

- **GitHub Pages:** push to `main`. The included workflow (`.github/workflows/deploy.yml`)
  tests, builds and publishes the site. One-time setup: **Settings → Pages → Build and
  deployment → Source: GitHub Actions**. The site appears at `https://<user>.github.io/<repo>/`.
- **Moving to your own domain** (for example `openup.example.com`): add a DNS `CNAME`
  record for `openup` pointing to `<user>.github.io`, then enter the domain under
  **Settings → Pages → Custom domain** and turn on **Enforce HTTPS** once it is offered.
  No code changes are needed. Saved data stays with the old address, so use **Back up your
  data** there and **Restore a backup** on the new one.
- **Netlify / Vercel / Cloudflare Pages:** import the repository. The build command is
  `npm run build` and the output directory is `dist`.
- **Anywhere else:** upload the contents of `dist/`.

## Credits

- Move validation by [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause).
- Analysis by [Stockfish](https://github.com/official-stockfish/Stockfish) via
  [stockfish.js](https://github.com/nmrugg/stockfish.js), licensed
  [GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html). The site serves the engine files
  unmodified, together with their license (`engine/COPYING.txt`) and links to the source
  code in the footer. OpenUp only exchanges UCI text messages with the engine running in a
  separate Web Worker. Keep the license file and links if you publish the site.
- Chess pieces by Colin M.L. Burnett ([Cburnett](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard)),
  licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), as packaged in
  [cm-chessboard](https://github.com/shaack/cm-chessboard). Keep this attribution (it is also
  in the site footer) if you publish the site.
