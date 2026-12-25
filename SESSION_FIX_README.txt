Z STAR TRADER - PERSISTENT DATABASE + WEBSITE NOTICES

Updates:
- Saved data remains in zstar-site/data.json after closing and restarting the server.
- Every successful database save is written safely; a previous copy is kept as data.json.bak.
- The server no longer silently starts with an empty database if data.json is damaged.
- Browser pop-up alerts inside the dashboard are replaced by a matching in-page notice. The localhost:3100 browser title bar message is removed.
- Duplicate/approved deposit warning is shown inside the website design, not as a browser alert.

IMPORTANT DATA MIGRATION:
1. Stop the currently running server window (Ctrl+C).
2. Extract this ZIP into a NEW folder.
3. Copy your OLD zstar-site/data.json into the NEW zstar-site folder BEFORE running start.bat. If you have data.json.bak, copy that too.
4. Do not replace your old data.json with the empty starter file. The old file contains your actual users and requests.
5. Run start.bat. It opens the website and admin page; backend API runs on port 3100.
6. Keep the same extracted folder for every restart. Do not run two copies at once.

Database is a JSON file in the zstar-site folder, not inside the ZIP after runtime. Back it up regularly.
