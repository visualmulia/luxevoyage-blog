# KAROONG Content Queue

This folder holds pre-audited, publication-ready dossiers waiting to be released automatically by `.github/workflows/daily-publish.yml`.

## Naming & Ordering
- Prefix filenames with the draft ID or sequence number so release order is deterministic, e.g.:
  - `03-necker-island-exclusive-use-what-you-get-when-you-book-the-whole-island.md`
  - `22-how-much-does-it-cost-to-charter-a-yacht-in-the-british-virgin-islands.md`
  - `43-which-venice-simplon-orient-express-cabins-have-a-private-bathroom.md`
- When `scripts/publish-next.mjs` runs, it strips the leading numeric prefix (`03-`) and publishes the clean slug to `src/content/blog/`.
- `date` in frontmatter is automatically updated to the release date (`YYYY-MM-DD`).
- `featured_image` and `ogImage` can be left blank (`""`) in the queue and added via Decap CMS (`/admin/`) after release.
