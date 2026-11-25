# OpenUp

Trim an opening repertoire down to what you actually want to learn.

Upload a PGN and say whether you play White or Black. OpenUp walks you through every
position where the file offers more than one move. At each one you switch off the lines
you don't want, and then you download a smaller PGN.

Everything runs in the browser. Files never leave your device, and there is no server to run.

## Using it

1. **Load a PGN**: drop a file, paste text, or try one of the two samples. Both kinds of file
   work: one game with variations (ChessBase, books) and a study with many chapters (Lichess).
2. **Pick your side.** The board is shown from that side. Each branch point is marked
   **Your move** (you choose your repertoire move) or **Opponent's move** (you choose which
   replies to prepare for). A Lichess `Orientation` tag picks the side for you.
3. **Walk through the branch points.** The default order is **by depth**: every move-1
   choice first, then every move-2 choice, and so on (you can switch to line by line). Each
   candidate move shows how many lines and further branch points it holds, how deep it goes,
   its main continuation, its comments and which chapters it comes from. Hover a move to see
   it on the board.
   - **Similar positions.** At your own moves, OpenUp reminds you what you play in positions
     that look like this one, so you don't pick different moves in near-identical positions.
     A position counts if at most 4 squares differ, it is in another line (positions earlier
     or later on any route into this one are left out), and you have settled on one move
     there. Hover a reminder to see that
     position. Matching candidates get a "≈ Matches similar" badge, and one click keeps the
     same move here. The end-of-review summary lists any near-identical positions where your
     moves still differ.
4. **See Stockfish's score for every candidate.** Scores are from White's side (`+0.30`
   means White is better; `#3` is mate in 3). Once the analysis finishes, each move is
   graded against the best move in the position: green is best, amber is noticeably worse,
   red is much worse. If Stockfish's favourite move isn't in your file, it says so and draws
   it as a dotted blue arrow. The branch point on screen is analysed first and the next
   three in the background, so **Next** usually shows scores straight away. Depth 14, 18
   (the default) or 22, and an on/off switch, are in the Stockfish bar.
5. **Download** the reduced PGN. You can keep the chapters as separate games or merge them
   into one game, and you can drop comments or annotation symbols.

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

Progress is saved in the browser (localStorage), so a reload or a closed tab offers to
continue where you left off.

### Stockfish

The engine is [Stockfish 19](https://github.com/official-stockfish/Stockfish) compiled to
WebAssembly by [stockfish.js](https://github.com/nmrugg/stockfish.js): the *lite,
single-threaded* build (about 1.9 MB, loaded the first time it is needed). It runs in a Web
Worker on your own computer, works on any static host without special headers, and uses a
smaller neural network than desktop Stockfish. That makes it weaker than the full engine but
still far stronger than any human. For each branch point it runs two searches: one limited to
the file's moves (so every candidate gets its own score) and one open search to find its own
favourite.

### How the PGN is handled

- **Chapters are merged for the review.** If chapter 1 plays `3.Bb5` and chapter 2 plays
  `3.Bc4`, you see one branch point with both moves. On export each chapter is written on
  its own, and a chapter whose lines were all switched off is dropped.
- **Comments, NAGs (`!`, `?!`, `$14`…), Lichess `[%cal]`/`[%csl]` arrows, headers, `FEN`
  start positions and null moves are kept.** Line breaks inside comments are unwrapped.
- **Illegal or unreadable moves don't stop the import.** The rest of that line is skipped,
  and the problem is listed on the start page.
- Files in Windows-1252 (older ChessBase exports) are read correctly. The download is UTF-8.
- Identical moves at the same position are merged, so a branch point always means two or
  more *different* moves.

## Development

Requires Node 20.19+ (or 22.12+).

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # parser, writer, repertoire and engine-protocol tests (Vitest)
npm run build      # type-check, then build the static site into dist/
npm run preview    # serve dist/ locally
```

```
src/
  pgn/parse.ts       tokenizer + parser (move tree with variations, comments, NAGs)
  pgn/write.ts       PGN writer (80-column export format)
  repertoire.ts      merged review tree, branch points, stats, chapter survival
  export.ts          builds the downloadable PGN (separate chapters or merged)
  session.ts         autosave to localStorage
  engine/uci.ts      UCI conversation with Stockfish in a Web Worker
  engine/analysis.ts what to analyse and when, results cache, React hook
  engine/score.ts    score formatting and move grading
  ui/                React components (start page, review screen, board, dialog)
scripts/copy-engine.mjs  copies the engine from node_modules to public/engine/
tests/
```

`npm run dev` and `npm run build` first copy the engine files into `public/engine/`
(git-ignored), named after the installed `stockfish` package version.

## Hosting

`npm run build` produces a fully static site in `dist/` with relative asset paths, so it
works at a domain root or under any sub-path.

- **GitHub Pages:** push to `main`. The included workflow (`.github/workflows/deploy.yml`)
  tests, builds and publishes the site. One-time setup: **Settings → Pages → Source: GitHub
  Actions**. The site appears at `https://<user>.github.io/<repo>/`.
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
