# GlobalSkill Bridge

[Explore the directory](https://nauman-irshad.github.io/Free-Pak-Volunteer/) · [My applications](https://nauman-irshad.github.io/Free-Pak-Volunteer/#tracker)

A free guide to remote volunteering for students in Pakistan. Opportunities include direct projects, programmes that recruit volunteers and directories with multiple listings. The host organisation handles applications and sets requirements. Availability and recognition vary.

## Using the tracker

- Bookmark an opportunity to keep it in **Saved**. Use **View details** and **Track application** to add it to **My applications**. Changing a status only updates your own tracker.
- Use **Add application** for opportunities found elsewhere. You can keep a deadline, notes and a link.
- Under **Backup & restore**, download a JSON file before switching devices, clearing site data or leaving private browsing. On the new device choose **Restore file**, review the counts and confirm. Matching records are kept by default. You can also replace just the matching entries.
- Your backup contains plain text, including notes. Keep it private. Never add backups, CVs or student data to this public repository.

The browser uses IndexedDB on the current GitHub Pages origin. Browsers can remove site storage. Other people sharing the same browser profile may also see it. There is no automatic sync or user account. The app imports the previous tracker once from `gsb-apps` and removes the old copy after a successful transaction. Deleting a bookmark leaves any tracked application intact.

## Maintaining the directory

The public catalogue is built in SQLite. GitHub Pages serves a small JSON snapshot from the same build. The browser caches that version separately from personal entries. The site has no server-side student database.

1. Check the official source, eligibility and type of each entry. Edit `db/catalog.sql`. Keep existing IDs stable to preserve links to bookmarks and tracked applications. Use a unique HTTPS link and two skill labels per entry. Experience labels are editorial estimates.
2. From the repository root, run the following commands with Python 3 and Node.js 22.7 or newer.

```sh
python3 db/build.py
python3 db/build.py --check
node --test store.test.mjs
```

3. Commit the SQL, SQLite file and JSON snapshot together. GitHub Pages publishes the static files. Keep the relative paths unchanged. The original pilot is also available at [its previous address](https://nauman-irshad.github.io/GitHub-Pages-Live-websites/globalskill-bridge/).

To preview from a local checkout, run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and open [the local page](http://127.0.0.1:8000/). Test with synthetic data in a separate browser profile.

The DM Sans fonts in `assets` are distributed under the [SIL Open Font License](assets/OFL.txt).
