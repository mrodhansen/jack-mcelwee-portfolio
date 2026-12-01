#!/usr/bin/env python3
"""Build the portfolio from content/stories.json.

Writes index.html, story/index.html, manage/index.html, and one page per story
at stories/<slug>/index.html.
Counts, word totals, story numbers and dates all come from the data file as a
static pre-hydration baseline; live updates are served by portfolio.mrodhansen.com.
Run from anywhere: python3 build.py
"""

import html
import json
import re
import shutil
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE_URL = "https://jackmcelwee.com/"
API_URL = "https://portfolio.mrodhansen.com"
PORTFOLIO_SLUG = "jack-mcelwee"
AUTHOR_PAGE = "https://www.arbiteronline.com/author/jackmcelwee/"
AUTHOR = "Jack McElwee"
SECTIONS = ("News", "Culture")
FIELDS = {
    "section",
    "date",
    "title",
    "dek",
    "url",
    "image",
    "image_alt",
    "credit",
    "authors",
    "paragraphs",
}
AP_MONTHS = (
    "Jan.",
    "Feb.",
    "March",
    "April",
    "May",
    "June",
    "July",
    "Aug.",
    "Sept.",
    "Oct.",
    "Nov.",
    "Dec.",
)
FAVICON = (
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E"
    "%3Crect width='32' height='32' fill='%23111'/%3E%3Ctext x='16' y='21' font-family='monospace' "
    "font-size='13' font-weight='700' fill='%23fff' text-anchor='middle'%3EJM%3C/text%3E%3C/svg%3E"
)
FONTS = (
    "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600"
    "&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:ital,wght@0,400;0,600;1,400&display=swap"
)


def e(text):
    return html.escape(text, quote=True)


def ap_date(iso):
    day = date.fromisoformat(iso)
    return f"{AP_MONTHS[day.month - 1]} {day.day}, {day.year}"


def count_words(paragraphs):
    return sum(len(re.sub(r"<[^>]+>", "", p).split()) for p in paragraphs)


def image_url(path, width):
    return f"https://i0.wp.com/www.arbiteronline.com/wp-content/uploads/{path}?w={width}&ssl=1"


def join_names(names):
    if len(names) == 1:
        return names[0]
    return ", ".join(names[:-1]) + " and " + names[-1]


def load_stories():
    stories = json.loads((ROOT / "content" / "stories.json").read_text())
    if not stories:
        raise SystemExit("content/stories.json has no stories")
    slugs = set()
    for i, story in enumerate(stories):
        where = f"story {i + 1} ({story.get('title', 'no title')})"
        if set(story) != FIELDS:
            raise SystemExit(
                f"{where}: fields must be exactly {sorted(FIELDS)}, got {sorted(story)}"
            )
        if story["section"] not in SECTIONS:
            raise SystemExit(f"{where}: section must be one of {SECTIONS}")
        if i and story["date"] > stories[i - 1]["date"]:
            raise SystemExit(f"{where}: stories must be listed newest first")
        if AUTHOR not in story["authors"]:
            raise SystemExit(f"{where}: authors must include {AUTHOR}")
        if not story["paragraphs"]:
            raise SystemExit(f"{where}: no paragraphs")
        match = re.fullmatch(
            r"https://www\.arbiteronline\.com/.+/([a-z0-9-]+)/", story["url"]
        )
        if not match:
            raise SystemExit(
                f"{where}: url must be an arbiteronline.com story link ending in /"
            )
        slug = match.group(1)
        if slug in slugs:
            raise SystemExit(f"{where}: two stories share the address {slug}")
        slugs.add(slug)
        story["slug"] = slug
        story["number"] = len(stories) - i
        story["nn"] = f"{story['number']:02d}"
        story["words"] = count_words(story["paragraphs"])
        story["when"] = ap_date(story["date"])
    return stories


def head(title, description, prefix, extra):
    return f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>{e(title)}</title>
    <meta name="description" content="{e(description)}" />
    <meta name="theme-color" content="#f6f6f4" />
    <meta name="portfolio-api" content="{e(API_URL)}" />
    <meta name="portfolio-slug" content="{e(PORTFOLIO_SLUG)}" />
{extra}
    <link rel="icon" href="{FAVICON}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="preconnect" href="https://i0.wp.com" />
    <link href="{e(FONTS)}" rel="stylesheet" />
    <link href="{prefix}assets/site.css" rel="stylesheet" />
    <link href="{prefix}assets/themes.css" rel="stylesheet" />
    <script src="{prefix}assets/theme.js"></script>
  </head>'''


def rail(prefix, total, on_story_page):
    work_current = ' aria-current="true"' if on_story_page else ""
    return f'''      <aside class="rail">
        <a class="mark" href="{prefix}#top">{AUTHOR}</a>
        <nav class="nav" aria-label="Sections">
          <a href="{prefix}#top">Overview</a>
          <a href="{prefix}#work"{work_current}>Work <span class="n" id="nav-work-count">{total}</span></a>
          <a href="{prefix}#documents" id="nav-documents" hidden>Documents <span class="n" id="nav-documents-count">0</span></a>
          <a href="{prefix}#about">About</a>
          <a class="out" href="{AUTHOR_PAGE}" target="_blank" rel="noopener"
            >Arbiter <span class="n" aria-hidden="true">↗</span></a
          >
        </nav>
        <p class="rail-foot">
          <strong id="rail-role">News Reporter</strong>
          <span id="rail-publication">The Arbiter · Boise State</span>
          <a class="rail-manage" href="{prefix}manage/">Manage</a>
        </p>
      </aside>'''


def footer_block(prefix, note):
    return f'''        <footer class="foot">
          <p id="footer-copy">© 2026 {AUTHOR}</p>
          <p id="footer-note">{e(note)}</p>
          <p><a class="foot-manage" href="{prefix}manage/">Manage</a></p>
        </footer>'''


def co_reporters(story):
    others = [name for name in story["authors"] if name != AUTHOR]
    if not others:
        return ""
    return f'\n                <p class="with">Co-reported with {e(join_names(others))}</p>'


def story_row(story, is_lead):
    lead = " lead" if is_lead else ""
    loading = "" if is_lead else '\n                    loading="lazy"'
    width = 1400 if is_lead else 900
    return f'''            <li class="story{lead}" id="s{story["nn"]}" data-section="{story["section"].lower()}">
              <span class="story-no" aria-hidden="true">{story["nn"]}</span>
              <figure class="story-media">
                <div class="story-img">
                  <img
                    src="{e(image_url(story["image"], width))}"
                    alt="{e(story["image_alt"])}"{loading}
                    onerror="this.parentNode.classList.add('broken')"
                  />
                </div>
                <figcaption class="credit">{e(story["credit"])}</figcaption>
              </figure>
              <div class="story-body">
                <p class="meta">
                  <span class="sec">{story["section"]}</span>
                  <time datetime="{story["date"]}">{story["when"]}</time>
                  <span class="words">{story["words"]} words</span>
                </p>
                <h3><a href="stories/{story["slug"]}/">{e(story["title"])}</a></h3>
                <p class="dek">{e(story["dek"])}</p>{co_reporters(story)}
              </div>
            </li>'''


def index_page(stories):
    total = len(stories)
    per_section = {
        name: sum(1 for s in stories if s["section"] == name) for name in SECTIONS
    }
    total_words = sum(s["words"] for s in stories)
    words_label = f"{total_words / 1000:.1f}k"
    rows = "\n\n".join(story_row(story, i == 0) for i, story in enumerate(stories))
    filters = "\n".join(
        f'''              <button type="button" data-filter="{name.lower()}" aria-pressed="false">
                {name} <span class="n">{per_section[name]}</span>
              </button>'''
        for name in SECTIONS
    )
    meta = f'''    <meta property="og:type" content="profile" />
    <meta property="og:title" content="{AUTHOR} · News Reporter" />
    <meta property="og:description" content="Reporting on Boise State, the city of Boise and Idaho for The Arbiter." />
    <meta property="og:image" content="{SITE_URL}assets/jack-mcelwee.jpg" />
    <meta name="twitter:card" content="summary" />'''
    description = (
        f"Portfolio of {AUTHOR}, news reporter for The Arbiter, "
        "Boise State University's independent student newspaper."
    )
    return f'''{head(f"{AUTHOR} · News Reporter", description, "", meta)}
  <body>
    <a class="skip" href="#work">Skip to stories</a>
    <div class="frame">
{rail("", total, False)}

      <main class="main" data-portfolio-page="home">
        <header class="hero section" id="top">
          <p class="label muted" id="hero-label">Portfolio · News Reporter</p>
          <h1 id="hero-name">{AUTHOR}</h1>
          <p class="lede" id="hero-lede">
            News reporter for The Arbiter, Boise State University's independent student
            newspaper, covering campus, the city of Boise and Idaho.
          </p>
          <div class="actions">
            <a class="btn btn-solid" href="#work">Read the work</a>
            <a class="btn" id="hero-author-link" href="{AUTHOR_PAGE}" target="_blank" rel="noopener"
              >Author page on The Arbiter <span aria-hidden="true">↗</span></a
            >
          </div>
          <dl class="stats" id="hero-stats">
            <div class="stat"><dt>Published stories</dt><dd>{total}</dd></div>
            <div class="stat"><dt>News</dt><dd>{per_section["News"]}</dd></div>
            <div class="stat"><dt>Culture</dt><dd>{per_section["Culture"]}</dd></div>
            <div class="stat"><dt>Words published</dt><dd>{words_label}</dd></div>
          </dl>
        </header>

        <section class="section" id="work" aria-labelledby="work-title">
          <div class="section-head">
            <h2 id="work-title">
              <span class="label">Published work</span>
              <span class="label muted" id="work-publication">The Arbiter, 2026</span>
            </h2>
            <div class="filters" role="group" aria-label="Filter stories by section">
              <button type="button" data-filter="all" aria-pressed="true">
                All <span class="n">{total}</span>
              </button>
{filters}
            </div>
          </div>
          <p class="sr-only" aria-live="polite" id="filter-status"></p>

          <ol class="stories" reversed>
{rows}
          </ol>
        </section>

        <section class="section" id="documents" aria-labelledby="documents-title" hidden>
          <div class="section-head">
            <h2 id="documents-title">
              <span class="label">Documents</span>
              <span class="label muted" id="documents-count-label"></span>
            </h2>
          </div>
          <ul class="documents-list" id="documents-list"></ul>
        </section>

        <section class="section" id="about" aria-labelledby="about-title">
          <div class="section-head">
            <h2 id="about-title"><span class="label">About</span></h2>
          </div>
          <div class="about">
            <figure class="portrait">
              <img id="about-portrait" src="assets/jack-mcelwee.jpg" alt="Portrait of {AUTHOR}" width="768" height="768" />
              <figcaption class="label muted" id="about-portrait-caption">{AUTHOR}</figcaption>
            </figure>
            <div>
              <div class="bio" id="about-bio">
                <p>
                  Jack McElwee is a news reporter for The Arbiter, Boise State University's
                  independent student newspaper.
                </p>
                <p>
                  Jack's reporting follows how federal programs, university decisions and the
                  weather play out on campus and across Boise: an $8 million federal grant to keep
                  new teachers in Idaho classrooms, opportunity zones that could open campus to new
                  development, a Labor Day flood that pushed students and classes out of the
                  engineering building, and a record-low snow year at Idaho's ski resorts.
                </p>
                <p>
                  Alongside breaking news, Jack writes about the people and places behind campus
                  life, from the student-run hall councils in the residence halls to the history
                  inside the Communication Building, built in 1942.
                </p>
              </div>
              <dl class="facts" id="about-facts">
                <div><dt>Role</dt><dd>News Reporter</dd></div>
                <div>
                  <dt>Publication</dt>
                  <dd>
                    <a href="https://www.arbiteronline.com/" target="_blank" rel="noopener"
                      >The Arbiter</a
                    >, Boise State University
                  </dd>
                </div>
                <div><dt>Coverage</dt><dd>Boise State, Boise, Idaho</dd></div>
                <div>
                  <dt>Topics</dt>
                  <dd>Campus development, education, public safety, student life, campus history</dd>
                </div>
                <div><dt>First byline</dt><dd>{stories[-1]["when"]}</dd></div>
                <div><dt>Latest byline</dt><dd>{stories[0]["when"]}</dd></div>
              </dl>
            </div>
          </div>
        </section>

{footer_block("", "Stories first published by The Arbiter. Photos belong to the photographers credited.")}
      </main>
    </div>
    <script src="assets/site.js"></script>
    <script src="assets/portfolio.js"></script>
  </body>
</html>
'''


def pager_link(story, direction):
    if story is None:
        return "        <span></span>"
    arrow_before = '<span aria-hidden="true">←</span> ' if direction == "Newer" else ""
    arrow_after = ' <span aria-hidden="true">→</span>' if direction == "Older" else ""
    return f'''        <a class="{direction.lower()}" href="../{story["slug"]}/">
          <span class="label muted">{arrow_before}{direction} · No. {story["nn"]}{arrow_after}</span>
          <span class="t">{e(story["title"])}</span>
        </a>'''


def story_page(story, newer, older, total):
    paragraphs = "\n".join(f"            <p>{p}</p>" for p in story["paragraphs"])
    meta = f'''    <meta property="og:type" content="article" />
    <meta property="og:title" content="{e(story["title"])}" />
    <meta property="og:description" content="{e(story["dek"])}" />
    <meta property="og:image" content="{e(image_url(story["image"], 1200))}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="canonical" href="{e(story["url"])}" />'''
    return f'''{head(f"{story['title']} · {AUTHOR}", story["dek"], "../../", meta)}
  <body>
    <a class="skip" href="#story">Skip to the story</a>
    <div class="frame">
{rail("../../", total, True)}

      <main class="main main-story" id="story" data-portfolio-page="static-story" data-article-slug="{e(story["slug"])}">
        <div class="topbar">
          <a class="back" href="../../#work"><span aria-hidden="true">←</span> All stories</a>
          <a class="source-bar" id="story-source-bar" href="{e(story["url"])}" target="_blank" rel="noopener">
            <span class="src-label" id="story-source-label">First published in The Arbiter · {story["when"]}</span>
            <span class="src-go" id="story-source-go">Read on The Arbiter <span aria-hidden="true">↗</span></span>
          </a>
        </div>

        <article>
          <header class="story-head">
            <p class="meta">
              <span class="no" id="story-no">No. {story["nn"]}</span>
              <span class="sec" id="story-sec">{story["section"]}</span>
              <time id="story-date" datetime="{story["date"]}">{story["when"]}</time>
              <span class="words" id="story-words">{story["words"]} words</span>
            </p>
            <h1 id="story-title">{e(story["title"])}</h1>
            <p class="dek" id="story-dek">{e(story["dek"])}</p>
            <p class="byline" id="story-byline">By <strong>{e(join_names(story["authors"]))}</strong> · The Arbiter</p>
          </header>

          <figure class="photo-figure" id="story-photo-figure">
            <div class="photo" id="story-photo-wrap">
              <img
                id="story-photo"
                src="{e(image_url(story["image"], 1600))}"
                alt="{e(story["image_alt"])}"
                onerror="this.parentNode.classList.add('broken')"
              />
            </div>
            <figcaption class="credit" id="story-credit">{e(story["credit"])}</figcaption>
          </figure>

          <div class="story-text" id="story-text">
{paragraphs}
          </div>
          <div class="story-attachment" id="story-attachment" hidden></div>
        </article>

        <nav class="pager" aria-label="More stories">
{pager_link(newer, "Newer")}
{pager_link(older, "Older")}
        </nav>

{footer_block("../../", f"First published by The Arbiter. {story['credit']}.")}
      </main>
    </div>
    <script src="../../assets/portfolio.js"></script>
  </body>
</html>
'''


def dynamic_story_page(total):
    description = f"Story reader for {AUTHOR}."
    return f'''{head(f"Story · {AUTHOR}", description, "../", "")}
  <body>
    <a class="skip" href="#story">Skip to the story</a>
    <div class="frame">
{rail("../", total, True)}

      <main class="main main-story" id="story" data-portfolio-page="story">
        <div class="topbar">
          <a class="back" href="../#work"><span aria-hidden="true">←</span> All stories</a>
          <a class="source-bar" id="story-source-bar" href="#" target="_blank" rel="noopener" hidden>
            <span class="src-label" id="story-source-label"></span>
            <span class="src-go" id="story-source-go">Read original <span aria-hidden="true">↗</span></span>
          </a>
        </div>

        <p class="status-banner" id="story-status">Loading story…</p>

        <article id="story-article" hidden>
          <header class="story-head">
            <p class="meta">
              <span class="no" id="story-no"></span>
              <span class="sec" id="story-sec"></span>
              <time id="story-date"></time>
              <span class="words" id="story-words"></span>
            </p>
            <h1 id="story-title"></h1>
            <p class="dek" id="story-dek"></p>
            <p class="byline" id="story-byline"></p>
          </header>

          <figure class="photo-figure" id="story-photo-figure" hidden>
            <div class="photo" id="story-photo-wrap">
              <img
                id="story-photo"
                src=""
                alt=""
                onerror="this.parentNode.classList.add('broken')"
              />
            </div>
            <figcaption class="credit" id="story-credit"></figcaption>
          </figure>

          <div class="story-text" id="story-text"></div>
          <div class="story-attachment" id="story-attachment" hidden></div>
        </article>

        <nav class="pager" id="story-pager" aria-label="More stories" hidden></nav>

{footer_block("../", "Stories and documents served from the portfolio server.")}
      </main>
    </div>
    <script src="../assets/portfolio.js"></script>
  </body>
</html>
'''


def manage_page(total):
    description = f"Owner management portal for {AUTHOR}."
    return f'''{head(f"Manage · {AUTHOR}", description, "../", "")}
  <body>
    <a class="skip" href="#manage">Skip to content</a>
    <div class="frame">
{rail("../", total, False)}

      <main class="main manage-main" id="manage">
        <div id="checking-view">
          <p class="label muted">Portfolio management</p>
          <p class="status-banner">Checking session…</p>
        </div>

        <section id="login-view" hidden>
          <p class="label muted">Owner access</p>
          <h1 class="manage-title">Sign in</h1>
          <p class="lede">Sign in with your portfolio account to edit info, pick a theme, and publish articles or documents.</p>
          <div class="login-card">
            <p class="status-banner" id="login-status" hidden></p>
            <form class="manage-form" id="login-form">
              <div class="field">
                <label for="login-username">Username</label>
                <input id="login-username" type="text" autocomplete="username" required />
              </div>
              <div class="field">
                <label for="login-password">Password</label>
                <input id="login-password" type="password" autocomplete="current-password" required />
              </div>
              <div class="form-actions">
                <button class="btn btn-solid" id="login-submit-btn" type="submit">Sign in</button>
                <a class="btn" href="../">Back to site</a>
              </div>
            </form>
          </div>
        </section>

        <section id="manage-view" hidden>
          <div class="manage-bar">
            <div>
              <p class="label muted">Portfolio management</p>
              <p class="manage-user" id="signed-in-user"></p>
            </div>
            <div class="manage-bar-actions">
              <a class="btn" href="../">View portfolio ↗</a>
              <button class="btn" id="logout-btn" type="button">Sign out</button>
            </div>
          </div>

          <div class="manage-tabs" role="tablist" aria-label="Management sections">
            <button type="button" data-manage-tab="articles" aria-pressed="true">Articles</button>
            <button type="button" data-manage-tab="documents" aria-pressed="false">Documents</button>
            <button type="button" data-manage-tab="profile" aria-pressed="false">Personal Info</button>
            <button type="button" data-manage-tab="theme" aria-pressed="false">Theme &amp; Account</button>
          </div>

          <!-- Articles Panel -->
          <div data-manage-panel="articles">
            <div class="manage-card">
              <h3 id="article-form-heading">New article</h3>
              <p class="status-banner" id="article-status" hidden></p>
              <form class="manage-form" id="article-form">
                <div class="field">
                  <label for="art-import-file">Import text from Word or Markdown (.docx, .txt, .md)</label>
                  <input id="art-import-file" type="file" accept=".docx,.txt,.md" />
                </div>
                <div class="field">
                  <label for="art-title">Headline</label>
                  <input id="art-title" type="text" required />
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="art-section">Section</label>
                    <select id="art-section"></select>
                  </div>
                  <div class="field">
                    <label for="art-date">Published date</label>
                    <input id="art-date" type="date" required />
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="art-authors">Authors (comma-separated)</label>
                    <input id="art-authors" type="text" />
                  </div>
                  <div class="field">
                    <label for="art-slug">URL slug (optional)</label>
                    <input id="art-slug" type="text" placeholder="auto-generated-from-title" />
                  </div>
                </div>
                <div class="field">
                  <label for="art-dek">Summary / Dek</label>
                  <input id="art-dek" type="text" />
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="art-source-url">Original link (optional)</label>
                    <input id="art-source-url" type="url" placeholder="https://..." />
                  </div>
                  <div class="field">
                    <label for="art-source-label">Publication name (optional)</label>
                    <input id="art-source-label" type="text" placeholder="The Arbiter" />
                  </div>
                </div>
                <div class="field">
                  <label for="art-image-file">Cover photo (upload image)</label>
                  <div class="field-row">
                    <input id="art-image-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
                    <span class="muted" id="art-image-status">No uploaded cover image</span>
                    <button class="btn" id="art-clear-image-btn" type="button" hidden>Remove uploaded photo</button>
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="art-ext-image">Or external photo URL</label>
                    <input id="art-ext-image" type="url" placeholder="https://..." />
                  </div>
                  <div class="field">
                    <label for="art-image-credit">Photo credit</label>
                    <input id="art-image-credit" type="text" placeholder="Photo: Name / Publication" />
                  </div>
                </div>
                <div class="field">
                  <label for="art-image-alt">Photo alt text</label>
                  <input id="art-image-alt" type="text" />
                </div>
                <div class="field">
                  <label for="art-attach-file">Optional downloadable file attachment (PDF, .docx, .txt)</label>
                  <div class="field-row">
                    <input id="art-attach-file" type="file" accept=".pdf,.docx,.txt,.md,.csv,image/jpeg,image/png,image/webp" />
                    <span class="muted" id="art-attach-status">No downloadable attachment</span>
                    <button class="btn" id="art-clear-attach-btn" type="button" hidden>Remove attachment</button>
                  </div>
                </div>
                <div class="field">
                  <label for="art-paragraphs">Article body (separate paragraphs with a blank line)</label>
                  <textarea class="textarea-lg" id="art-paragraphs" required></textarea>
                  <span class="muted" id="art-word-counter">0 paragraphs · 0 words</span>
                </div>
                <div class="form-actions">
                  <button class="btn btn-solid" id="art-submit-btn" type="submit">Publish article</button>
                  <button class="btn" id="art-cancel-btn" type="button" hidden>Cancel edit</button>
                </div>
              </form>
            </div>

            <div class="manage-card">
              <h3>Published articles</h3>
              <div class="manage-list" id="manage-articles-list"></div>
            </div>
          </div>

          <!-- Documents Panel -->
          <div data-manage-panel="documents" hidden>
            <div class="manage-card">
              <h3>Upload document</h3>
              <p class="status-banner" id="doc-status" hidden></p>
              <form class="manage-form" id="document-form">
                <div class="field">
                  <label for="doc-file">File (PDF, Word .docx, text, CSV, or image)</label>
                  <input id="doc-file" type="file" accept=".pdf,.docx,.txt,.md,.csv,image/jpeg,image/png,image/webp" required />
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="doc-title">Title</label>
                    <input id="doc-title" type="text" placeholder="Resume 2026" />
                  </div>
                  <div class="field">
                    <label for="doc-category">Category</label>
                    <input id="doc-category" type="text" placeholder="Resume / Clip / Press Kit" />
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="doc-date">Date</label>
                    <input id="doc-date" type="date" required />
                  </div>
                  <div class="field">
                    <label for="doc-description">Short description (optional)</label>
                    <input id="doc-description" type="text" />
                  </div>
                </div>
                <div class="form-actions">
                  <button class="btn btn-solid" id="doc-submit-btn" type="submit">Upload document</button>
                </div>
              </form>
            </div>

            <div class="manage-card">
              <h3>Uploaded documents</h3>
              <div class="manage-list" id="manage-documents-list"></div>
            </div>
          </div>

          <!-- Personal Info Panel -->
          <div data-manage-panel="profile" hidden>
            <div class="manage-card">
              <h3>Personal info</h3>
              <p class="status-banner" id="profile-status" hidden></p>
              <form class="manage-form" id="profile-form">
                <div class="form-grid-2">
                  <div class="field">
                    <label for="prof-name">Full name</label>
                    <input id="prof-name" type="text" required />
                  </div>
                  <div class="field">
                    <label for="prof-role">Role</label>
                    <input id="prof-role" type="text" required />
                  </div>
                </div>
                <div class="field">
                  <label for="prof-headline">Hero summary</label>
                  <textarea class="textarea-sm" id="prof-headline"></textarea>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="prof-publication">Publication / subtitle</label>
                    <input id="prof-publication" type="text" />
                  </div>
                  <div class="field">
                    <label for="prof-sections">Sections (comma-separated)</label>
                    <input id="prof-sections" type="text" />
                  </div>
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="prof-author-url">External profile URL</label>
                    <input id="prof-author-url" type="url" placeholder="https://..." />
                  </div>
                  <div class="field">
                    <label for="prof-author-label">External profile button text</label>
                    <input id="prof-author-label" type="text" />
                  </div>
                </div>
                <div class="field">
                  <label for="prof-portrait-file">Portrait photo</label>
                  <div class="field-row">
                    <img class="portrait-thumb" id="prof-portrait-preview" alt="Portrait preview" hidden />
                    <input id="prof-portrait-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
                    <button class="btn" id="prof-clear-portrait-btn" type="button" hidden>Use default portrait</button>
                  </div>
                </div>
                <div class="field">
                  <label for="prof-bio">About bio paragraphs (separate with a blank line)</label>
                  <textarea class="textarea-md" id="prof-bio"></textarea>
                </div>
                <div class="field">
                  <label>About facts</label>
                  <div id="facts-editor"></div>
                  <div>
                    <button class="btn" id="add-fact-btn" type="button">+ Add fact</button>
                  </div>
                </div>
                <div class="field">
                  <label for="prof-footer-note">Footer note</label>
                  <input id="prof-footer-note" type="text" />
                </div>
                <div class="form-actions">
                  <button class="btn btn-solid" id="prof-submit-btn" type="submit">Save personal info</button>
                </div>
              </form>
            </div>
          </div>

          <!-- Theme & Account Panel -->
          <div data-manage-panel="theme" hidden>
            <div class="manage-card">
              <h3>Site theme</h3>
              <p class="theme-note theme-note-spaced">
                Choose the look visitors see across your entire portfolio. Changes save immediately.
              </p>
              <p class="status-banner" id="theme-status" hidden></p>
              <div class="theme-options" id="manage-theme-options"></div>
            </div>

            <div class="manage-card">
              <h3>Change password</h3>
              <p class="status-banner" id="password-status" hidden></p>
              <form class="manage-form" id="password-form">
                <div class="field">
                  <label for="pw-current">Current password</label>
                  <input id="pw-current" type="password" autocomplete="current-password" required />
                </div>
                <div class="form-grid-2">
                  <div class="field">
                    <label for="pw-next">New password (min 8 characters)</label>
                    <input id="pw-next" type="password" autocomplete="new-password" minlength="8" required />
                  </div>
                  <div class="field">
                    <label for="pw-confirm">Confirm new password</label>
                    <input id="pw-confirm" type="password" autocomplete="new-password" minlength="8" required />
                  </div>
                </div>
                <div class="form-actions">
                  <button class="btn btn-solid" id="pw-submit-btn" type="submit">Update password</button>
                </div>
              </form>
            </div>
          </div>
        </section>

{footer_block("../", "Portfolio management")}
      </main>
    </div>
    <script src="../assets/manage.js"></script>
  </body>
</html>
'''


def main():
    stories = load_stories()
    (ROOT / "index.html").write_text(index_page(stories))

    out = ROOT / "stories"
    if out.exists():
        shutil.rmtree(out)
    for i, story in enumerate(stories):
        newer = stories[i - 1] if i > 0 else None
        older = stories[i + 1] if i + 1 < len(stories) else None
        page_dir = out / story["slug"]
        page_dir.mkdir(parents=True)
        (page_dir / "index.html").write_text(
            story_page(story, newer, older, len(stories))
        )

    story_dir = ROOT / "story"
    story_dir.mkdir(parents=True, exist_ok=True)
    (story_dir / "index.html").write_text(dynamic_story_page(len(stories)))

    manage_dir = ROOT / "manage"
    manage_dir.mkdir(parents=True, exist_ok=True)
    (manage_dir / "index.html").write_text(manage_page(len(stories)))

    total_words = sum(s["words"] for s in stories)
    print(
        f"built index.html, story/index.html, manage/index.html and {len(stories)} story pages ({total_words} words)"
    )


if __name__ == "__main__":
    main()
