# Swiss Bracket

A simple Swiss tournament and top-cut bracket. The app needs no build step; Firebase's SDK is included from its CDN for the optional online features.

The page entry point is `index.html`. Styles and JavaScript live in `src/`, while tournament artwork is in `images/`. Firebase configuration and rules stay in the repository root. The JavaScript files are loaded in dependency order; keep shared state declarations in `src/app-state.js`.

## Run locally

Open `index.html` in a modern browser. Enter a tournament name and date, then enter one unique player name per line.

- Enter each player's game score for every best-of-three match. Record partial scores when time expires (for example 1-0 or 1-1); a tied Swiss match is a draw, while a tied top-cut match asks you to choose who advances. Round scores are saved together when you select **Next round**, **Finalize**, or the corresponding top-cut action.
- Generate another round whenever all current matches have results. The tournament can continue for as many rounds as you choose.
- Use **Undo last round** to remove a newly created Swiss round and return to the previous one. If you have entered scores in the round being removed, the app asks before discarding them.
- Finalize after any completed round, then choose how many top-seeded players advance.
- Top-cut matches pair the highest seed against the lowest seed. Enter scores and generate subsequent elimination rounds to find the champion.
- In local-only mode, choose the folder containing `index.html`. The app creates a `tournament-results` folder there and saves one JSON file per completed event. Open **Past events** to see a card for every JSON file and view its matchups. The browser asks permission to access the folder; this requires Chrome or Edge with the File System Access API.
- Each round keeps its matches in one column. A green bracket line follows only the match winner into the next round; losers and draws have no connector. The standings have their own tab.
- Standings update after every submitted score. They rank by match points (3 for a win, 1 for a draw, 0 for a loss), then the total points earned by opponents, then opponent strength.
- Opponent strength is the average win rate of the people you played. A higher percentage means you faced opponents who won more matches.
- Preview the complete bracket image in the browser and copy it to the clipboard. No image file is downloaded.
- In the tournament bracket view, edit the countdown directly while it is stopped (enter minutes, `MM:SS`, or `H:MM:SS`, from 1 minute to 24 hours), then start, pause, or reset it. It stops at zero. Use the sun/moon button to switch themes.

An odd-sized Swiss round gives a bye to the lowest-standing player who has not received one yet. If avoiding rematches is impossible, the pairing generator allows a rematch.

## Online accounts and tournaments

The app can use Firebase Authentication and Cloud Firestore for shared tournament listings, registration, permissions, and live standings. Without Firebase configuration it remains in local-only mode; local mode has no account security or shared data.

### Configure Firebase

1. Create a Firebase project. In **Authentication**, enable the Email/Password provider and create a **Cloud Firestore** database.
2. Register a Firebase web app. Its configuration is currently in `firebase-config.js`; replace it if you use a different Firebase project.
3. In Firestore **Rules**, publish the rules from your local `firestore.rules` file. This file is intentionally excluded from GitHub; deploy the rules separately from the website before sharing it.
4. Create an account on the site. In Firebase Console → Authentication, copy that account's UID. In Firestore, create `users/{UID}` with fields `email`, `displayName`, and `role: "admin"` (plus `createdAt` if desired). This bootstraps the first administrator.
5. To publish at `https://deeb313.github.io`, the repository must be named `DeeB313.github.io` (GitHub usernames are case-insensitive). Rename this repository in **Settings → General → Repository name**, or create a repository with that name and copy the project files into its root. Then open **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, and select the default branch and `/ (root)`. GitHub Pages will publish the site at the requested URL. Add `deeb313.github.io` under Firebase Authentication's **Authorized domains**. If you keep this repository named `bracket_generator`, its Pages URL will instead be `https://deeb313.github.io/bracket_generator/`. After renaming, update the local Git remote with `git remote set-url origin https://github.com/DeeB313/DeeB313.github.io.git`.

The Firebase web config is public client configuration, not a secret. Do not put service-account keys in this repository. Signed-in accounts use the role-aware navigation for **Current**, **Create**, **Past results**, and admin-only **Users**; mobile users open the same navigation from the upper-left menu. The **Swiss Bracket** title returns to current tournament listings. The upper-right avatar opens the profile screen, with the shared timer beside it during an active tournament. Current and past listings share angled artwork cards, using `images/ygo_betb.png`, `images/optcg_op18.png`, and `images/other_naruto.png`. Admins can drag to pan and use zoom buttons to adjust each game's default framing under **Create → Tournament card artwork**; these saved defaults are stored in Firestore. Admins and approved managers can use the pencil icon on current and past cards to edit details and a tournament-specific banner crop and zoom. Those metadata edits do not change match scores or round results. The preview can be dragged before saving. **View details** opens registration information before a tournament starts; after it starts, standings and the timer are visible. Tournament timer, scores, and round state sync through Firestore, and completed online events appear under **Past results**. Local-only mode still supports JSON files on the selected folder; online tournaments do not need a local save folder. Use **View bracket** or **Manage bracket** to open pairings and round controls; managers can still adjust scores or undo rounds there. Managers create listings with a location and can start the event from its details. A signed-in player's full bracket slot has a soft animated green highlight, and registered players' profile pictures appear beside their names. Profile pictures are snapshotted when a player registers, so existing registrations may not have one. Users can choose a bundled avatar or save an HTTPS image URL in their profile; external image hosts may see requests when profiles are viewed. No Firebase Storage bucket is needed. Tournament listings can be tagged as YGO, OPTCG, or Other. New accounts default to `user` and may register; admins can set an account to `approved` (tournament management) or `viewer` (spectator only). Publish the updated `firestore.rules` to Firebase for registration photo snapshots, artwork framing, zoom, and tournament listing edits to be accepted.

Tournament artwork is displayed in its original aspect ratio, so each card grows or shrinks to fit the image without a blurred background. The image scales to the available card width; saved zoom settings can still crop it intentionally.

## Suggested next additions

- Export/restore online events and scheduled backups.
- Registration limits, waitlists, and check-in.
- An audit trail for score approvals and tournament changes.
- Optional email notifications for pairings and round starts.
