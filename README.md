# Jack McElwee — writing portfolio

A portfolio for Jack McElwee, news reporter for [The Arbiter](https://www.arbiteronline.com/author/jackmcelwee/), Boise State University's independent student newspaper.

Live site: https://jackmcelwee.com/
Backend API: https://portfolio.mrodhansen.com (Go + SQLite container, sleeps after 30 minutes of inactivity)

## How it works

The static site on GitHub Pages provides an immediate baseline and connects to `https://portfolio.mrodhansen.com/api/portfolios/jack-mcelwee` for live updates:

- **`index.html`**, **`story/`**, and **`stories/<name>/`**: Public pages. They sync the owner's selected theme, personal info, published articles, and uploaded documents from the server.
- **`manage/`**: Owner login and management page. Only after signing in with a portfolio-authorized account can the owner change the site theme, edit bio/personal info, upload standalone documents (PDF, Word, text, images), or publish/edit/delete articles (including importing `.docx`, `.txt`, or `.md` files).

| File | What it is |
| --- | --- |
| `content/stories.json` | Initial baseline stories (newest first) used by `build.py`. |
| `build.py` | Generates `index.html`, `story/index.html`, `manage/index.html`, and `stories/<name>/index.html`. |
| `assets/site.css` | Shared layout and component styles using theme CSS variables. |
| `assets/themes.css` | The seven looks (Index, Broadsheet, Night Desk, Gallery, Sagebrush, Wire, Capitol). |
| `assets/theme.js` | Applies the cached theme before paint and exports theme utilities. |
| `assets/site.js` | Section filters and sidebar highlight. |
| `assets/portfolio.js` | Syncs public pages (`index.html`, `story/`, `stories/*/`) with the portfolio server. |
| `assets/manage.js` | Handles owner sign-in, article publishing/importing, document uploads, personal info, and theme selection at `manage/`. |

## Connecting another GitHub Pages portfolio (e.g. `hailydanner.com`)

1. Copy the template (`assets/`, `story/`, `manage/`, `index.html` or `build.py`) and set the two `<meta>` tags in `<head>`:
   - `<meta name="portfolio-api" content="https://portfolio.mrodhansen.com" />`
   - `<meta name="portfolio-slug" content="haily-danner" />`
2. Seed the new portfolio and its owner account in SQLite on the box:
   - `docker compose run --rm -T portfolio create-portfolio --slug haily-danner --name "Haily Danner"`
   - `docker compose run --rm -T portfolio create-user --username haily --name "Haily Danner" --portfolio haily-danner --password-stdin`
   Because ownership is enforced per portfolio in `portfolio_owners`, Jack cannot sign into `haily-danner` and Haily cannot sign into `jack-mcelwee`.
