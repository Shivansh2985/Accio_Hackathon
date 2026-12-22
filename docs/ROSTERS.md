# Team and player library

The initial library uses the top ten sides in the [ICC men's T20I annual rankings update](https://www.icc-cricket.com/media-releases/india-and-australia-retain-top-positions-in-men-s-and-women-s-t20i-team-rankings-after-annual-update). Player lists draw on the [ICC tournament squads](https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/all-the-squads-for-icc-men-s-t20-world-cup-2026) and [Bangladesh squad announcement](https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/bangladesh-announce-squad-for-t20-world-cup-2026). The library is an editable snapshot. The suggested XI, order and primary player roles are application defaults. Confirm eligibility and update the roster for the format and match day.

The 002_rosters migration adds the role column and starter data on first use. Publishing a different playing side preserves the library's other players. Manage roles under Teams & tournaments. Search by name, code or a player's name. Use the role chips to narrow the list and tap two rows to swap a starter with a reserve. Pick the format before publishing.

The scorer sees eligible bowlers first and can find a fielder by typing a few letters. A catch, stumping or run-out can include a fielder from the active opposition. The server verifies the fielding side and recalculates credits during corrections.
