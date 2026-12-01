# Jack McElwee — writing portfolio

A portfolio for Jack McElwee, news reporter for [The Arbiter](https://www.arbiteronline.com/author/jackmcelwee/), Boise State University's independent student newspaper.

Live site: https://jackmcelwee.com/
Backend API: https://portfolio.mrodhansen.com (Go + SQLite container, sleeps after 30 minutes of inactivity)

## How it works

The static site on GitHub Pages provides an immediate baseline and connects to `https://portfolio.mrodhansen.com/api/portfolios/jack-mcelwee` for live updates:

- **`index.html`**, **`story/`**, and **`stories/<name>/`**: Public pages. They sync the owner's selected theme, personal info, published articles, and uploaded documents from the server.
- **`manage/`**: Owner login and management page. Only after signing in with a portfolio-authorized account can the owner change the site theme, edit bio/personal info, upload standalone documents (PDF, Word, text, images), or publish/edit/delete articles (including importing `.docx`, `.txt`, or `.md` files). The page shows plain lists; previewing, writing and editing an article and uploading a document each open in a popup.

| File | What it is |
| --- | --- |
| `content/stories.json` | Initial baseline stories (newest first) used by `build.py`. |
| `build.py` | Generates `index.html`, `story/index.html`, `manage/index.html`, and `stories/<name>/index.html`. |
| `assets/site.css` | Shared layout and component styles using theme CSS variables. The management page's styles are the classes starting with `m-`. |
| `assets/themes.css` | The eight looks (Index, Broadsheet, Night Desk, Gallery, Sagebrush, Wire, Capitol, Sawtooth). |
| `assets/theme.js` | Applies the cached theme before paint and exports theme utilities. Lists the looks the theme picker offers. |
| `assets/sawtooth/` | The Sawtooth look's skyline artwork: sky details, mountain ridges and pines, as small SVG files that repeat sideways. |
| `draw_sawtooth.py` | Redraws the files in `assets/sawtooth/`. The site does not need it to run; use it only to change the mountains, the pines or their colours. |
| `assets/site.js` | Section filters and sidebar highlight. |
| `assets/portfolio.js` | Syncs public pages (`index.html`, `story/`, `stories/*/`) with the portfolio server. Also draws the article preview on `manage/`, so the preview matches the real story page. |
| `assets/manage.js` | Owner sign-in and sign-out, requests to the portfolio server, and loading the portfolio at `manage/`. |
| `assets/manage-content.js` | The article and document lists at `manage/`, and the popups for previewing, writing and editing articles and uploading documents. |
| `assets/manage-profile.js` | The profile form and the settings tab (theme and password) at `manage/`. |
| `assets/manage-ui.js` | The popup, confirmation and status-message helpers the three `manage` scripts share. |

Pages link to the CSS and JS files with a short hash of each file's contents (`site.css?v=…`), so browsers pick up a changed file right away instead of using a cached copy. Run `python3 build.py` after changing anything in `assets/` to refresh those links.

### Adding a look

A look has three parts, and the server has to know about it before the site offers it:

1. Its styles in `assets/themes.css`, under `[data-theme='<name>']`.
2. Its entry (name, one-line description, fonts) in the `THEMES` list in `assets/theme.js`.
3. Its name in `AllowedThemes` in the portfolio server (`internal/sanitize/sanitize.go`). The server refuses to save a theme that is not on that list, so deploy the server first and the site second.

## Connecting another GitHub Pages portfolio (e.g. `hailydanner.com`)

1. Copy the template (`assets/`, `story/`, `manage/`, `index.html` or `build.py`) and set the two `<meta>` tags in `<head>`:
   - `<meta name="portfolio-api" content="https://portfolio.mrodhansen.com" />`
   - `<meta name="portfolio-slug" content="haily-danner" />`
2. Seed the new portfolio and its owner account in SQLite on the box:
   - `docker compose run --rm -T portfolio create-portfolio --slug haily-danner --name "Haily Danner"`
   - `docker compose run --rm -T portfolio create-user --username haily --name "Haily Danner" --portfolio haily-danner --password-stdin`
   Because ownership is enforced per portfolio in `portfolio_owners`, Jack cannot sign into `haily-danner` and Haily cannot sign into `jack-mcelwee`.
