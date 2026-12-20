# Swiss Bracket

A simple, dependency-free Swiss tournament and top-cut bracket that runs in your browser.

## Run

Open `index.html` in a modern browser. Enter a tournament name and date, then enter one unique player name per line.

- Enter each player's game score for every best-of-three match. Record partial scores when time expires (for example 1-0 or 1-1); a tied Swiss match is a draw, while a tied top-cut match asks you to choose who advances. Round scores are saved together when you select **Next round**, **Finalize**, or the corresponding top-cut action.
- Generate another round whenever all current matches have results. The tournament can continue for as many rounds as you choose.
- Finalize after any completed round, then choose how many top-seeded players advance.
- Top-cut matches pair the highest seed against the lowest seed. Enter scores and generate subsequent elimination rounds to find the champion.
- In the intro, choose the folder containing `index.html`. The app creates a `tournament-results` folder there and saves one JSON file per completed event. Open **Past events** to see a card for every JSON file and view its matchups. The browser asks permission to access the folder; this requires Chrome or Edge with the File System Access API.
- Each round keeps its matches in one column. A green bracket line follows only the match winner into the next round; losers and draws have no connector. The standings have their own tab.
- Standings update after every submitted score. They rank by match points (3 for a win, 1 for a draw, 0 for a loss), then the total points earned by opponents, then opponent strength.
- Opponent strength is the average win rate of the people you played. A higher percentage means you faced opponents who won more matches.
- Preview the complete bracket image in the browser and copy it to the clipboard. No image file is downloaded.
- Edit the corner countdown directly while it is stopped (enter minutes, `MM:SS`, or `H:MM:SS`, from 1 minute to 24 hours), then start, pause, or reset it. It stops at zero. Use the sun/moon button to switch themes.

An odd-sized Swiss round gives a bye to the lowest-standing player who has not received one yet. If avoiding rematches is impossible, the pairing generator allows a rematch.
