#!/usr/bin/env python3
"""Build the portfolio from content/stories.json.

Writes index.html, story/index.html, manage/index.html, and one page per story
at stories/<slug>/index.html.
Counts, word totals, story numbers and dates all come from the data file as a
static pre-hydration baseline; live updates are served by portfolio.mrodhansen.com.
Run from anywhere: python3 build.py
"""

import hashlib
import html
import json
import re
import shutil
import textwrap
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE_URL = "https://jackmcelwee.com/"
API_URL = "https://portfolio.mrodhansen.com"
PORTFOLIO_SLUG = "jack-mcelwee"
AUTHOR_PAGE = "https://www.arbiteronline.com/author/jackmcelwee/"
AUTHOR = "Jack McElwee"
PORTRAIT = "assets/jack-mcelwee.jpg"
SECTIONS = ("News", "Culture")
# File types the portfolio server accepts for photos and for documents.
IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/gif"
DOCUMENT_TYPES = ".pdf,.docx,.txt,.md,.csv,image/jpeg,image/png,image/webp"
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


def asset(prefix, name):
    """Address of a CSS or JS file, tagged with a hash of its contents.

    The tag changes whenever the file does, so a browser never pairs a freshly
    built page with an older copy of the file it still has cached.
    """
    digest = hashlib.sha256((ROOT / "assets" / name).read_bytes()).hexdigest()[:10]
    return f"{prefix}assets/{name}?v={digest}"


def indent(block, spaces):
    return textwrap.indent(block, " " * spaces)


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
    <link href="{asset(prefix, "site.css")}" rel="stylesheet" />
    <link href="{asset(prefix, "themes.css")}" rel="stylesheet" />
    <script src="{asset(prefix, "theme.js")}"></script>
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
    <meta property="og:image" content="{SITE_URL}{PORTRAIT}" />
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
              <img id="about-portrait" src="{PORTRAIT}" alt="Portrait of {AUTHOR}" width="768" height="768" />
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
    <script src="{asset("", "site.js")}"></script>
    <script src="{asset("", "portfolio.js")}"></script>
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
    <script src="{asset("../../", "portfolio.js")}"></script>
  </body>
</html>
'''


# The empty story layout that assets/portfolio.js fills in from the server. The
# story page and the article preview popup in manage/ share it, so the preview
# always has the same parts as the real page.
STORY_SOURCE_BAR = """<a class="source-bar" id="story-source-bar" href="#" target="_blank" rel="noopener" hidden>
  <span class="src-label" id="story-source-label"></span>
  <span class="src-go" id="story-source-go">Read original <span aria-hidden="true">↗</span></span>
</a>"""

STORY_BODY = """<header class="story-head">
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
<div class="story-attachment" id="story-attachment" hidden></div>"""


def dynamic_story_page(total):
    description = f"Story reader for {AUTHOR}."
    return f"""{head(f"Story · {AUTHOR}", description, "../", "")}
  <body>
    <a class="skip" href="#story">Skip to the story</a>
    <div class="frame">
{rail("../", total, True)}

      <main class="main main-story" id="story" data-portfolio-page="story">
        <div class="topbar">
          <a class="back" href="../#work"><span aria-hidden="true">←</span> All stories</a>
{indent(STORY_SOURCE_BAR, 10)}
        </div>

        <p class="status-banner" id="story-status">Loading story…</p>

        <article id="story-article" hidden>
{indent(STORY_BODY, 10)}
        </article>

        <nav class="pager" id="story-pager" aria-label="More stories" hidden></nav>

{footer_block("../", "Stories and documents served from the portfolio server.")}
      </main>
    </div>
    <script src="{asset("../", "portfolio.js")}"></script>
  </body>
</html>
"""


def manage_page(total):
    description = f"Owner management portal for {AUTHOR}."
    return f"""{head(f"Manage · {AUTHOR}", description, "../", "")}
  <body>
    <a class="skip" href="#manage">Skip to content</a>
    <div class="frame">
{rail("../", total, False)}

      <main class="main manage-main" id="manage">
        <div class="m-gate" id="checking-view">
          <p id="checking-text">Checking your sign-in…</p>
          <button class="m-btn" id="checking-retry-btn" type="button" hidden>Try again</button>
        </div>

        <section class="m-login" id="login-view" hidden>
          <h1 class="m-title">Sign in</h1>
          <p class="m-sub">Manage your articles, documents and profile.</p>
          <form class="m-form" id="login-form">
            <p class="m-alert" id="login-status" aria-live="polite" hidden></p>
            <div class="m-field">
              <label class="m-label" for="login-username">Username</label>
              <input
                class="m-input"
                id="login-username"
                type="text"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                required
              />
            </div>
            <div class="m-field">
              <label class="m-label" for="login-password">Password</label>
              <input class="m-input" id="login-password" type="password" autocomplete="current-password" required />
            </div>
            <button class="m-btn m-btn-primary" id="login-submit-btn" type="submit">Sign in</button>
          </form>
          <p class="m-login-back"><a href="../"><span aria-hidden="true">←</span> Back to the site</a></p>
        </section>

        <section id="manage-view" hidden>
          <header class="m-head">
            <div>
              <h1 class="m-title">Manage</h1>
              <p class="m-sub" id="signed-in-user"></p>
            </div>
            <div class="m-head-actions">
              <a class="m-btn m-btn-quiet" href="../" target="_blank" rel="noopener"
                >View site <span aria-hidden="true">↗</span></a
              >
              <button class="m-btn m-btn-quiet" id="logout-btn" type="button">Sign out</button>
            </div>
          </header>

          <div class="m-alert m-alert-row" id="manage-alert" role="alert" hidden>
            <span id="manage-alert-text"></span>
            <button class="m-btn m-btn-sm" id="manage-alert-retry-btn" type="button">Try again</button>
          </div>

          <div class="m-tabs" role="tablist" aria-label="What to manage">
            <button type="button" role="tab" id="tab-articles" aria-controls="panel-articles" aria-selected="true">
              Articles
            </button>
            <button
              type="button"
              role="tab"
              id="tab-documents"
              aria-controls="panel-documents"
              aria-selected="false"
              tabindex="-1"
            >
              Documents
            </button>
            <button
              type="button"
              role="tab"
              id="tab-profile"
              aria-controls="panel-profile"
              aria-selected="false"
              tabindex="-1"
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              id="tab-settings"
              aria-controls="panel-settings"
              aria-selected="false"
              tabindex="-1"
            >
              Settings
            </button>
          </div>

          <div role="tabpanel" id="panel-articles" aria-labelledby="tab-articles">
            <div class="m-toolbar">
              <p class="m-count" id="articles-count"></p>
              <button class="m-btn m-btn-primary" id="new-article-btn" type="button">New article</button>
            </div>
            <ul class="m-list" id="manage-articles-list"></ul>
          </div>

          <div role="tabpanel" id="panel-documents" aria-labelledby="tab-documents" hidden>
            <div class="m-toolbar">
              <p class="m-count" id="documents-count"></p>
              <button class="m-btn m-btn-primary" id="new-document-btn" type="button">Upload document</button>
            </div>
            <ul class="m-list" id="manage-documents-list"></ul>
          </div>

          <div role="tabpanel" id="panel-profile" aria-labelledby="tab-profile" hidden>
            <form class="m-panel m-form" id="profile-form">
              <section class="m-group" aria-labelledby="profile-basics-title">
                <h2 class="m-group-title" id="profile-basics-title">Basics</h2>
                <div class="m-grid-2">
                  <div class="m-field">
                    <label class="m-label" for="prof-name">Name</label>
                    <input class="m-input" id="prof-name" type="text" autocomplete="name" required />
                  </div>
                  <div class="m-field">
                    <label class="m-label" for="prof-role">Role</label>
                    <input class="m-input" id="prof-role" type="text" required />
                  </div>
                </div>
                <div class="m-field">
                  <label class="m-label" for="prof-publication">Publication</label>
                  <input class="m-input" id="prof-publication" type="text" aria-describedby="prof-publication-hint" />
                  <p class="m-hint" id="prof-publication-hint">
                    Where you publish. Shown around the site and in article bylines.
                  </p>
                </div>
                <div class="m-field">
                  <span class="m-label" id="prof-portrait-label">Photo</span>
                  <div class="m-portrait">
                    <img
                      class="m-portrait-img"
                      id="prof-portrait-preview"
                      src="../{PORTRAIT}"
                      data-default-src="../{PORTRAIT}"
                      alt="Your current photo"
                    />
                    <div class="m-portrait-side">
                      <div class="m-button-row">
                        <label class="m-btn m-btn-sm">
                          <input
                            class="sr-only"
                            id="prof-portrait-file"
                            type="file"
                            accept="{IMAGE_TYPES}"
                            aria-labelledby="prof-portrait-label"
                          />
                          Change photo
                        </label>
                        <button class="m-btn m-btn-sm m-btn-quiet" id="prof-clear-portrait-btn" type="button" hidden>
                          Use the default photo
                        </button>
                      </div>
                      <p class="m-hint" id="prof-portrait-note">JPG, PNG, WebP or GIF, up to 10 MB.</p>
                      <p class="m-field-error" id="prof-portrait-error" role="alert" hidden></p>
                    </div>
                  </div>
                </div>
              </section>

              <section class="m-group" aria-labelledby="profile-home-title">
                <h2 class="m-group-title" id="profile-home-title">Home page</h2>
                <div class="m-field">
                  <label class="m-label" for="prof-headline">Introduction</label>
                  <textarea
                    class="m-input"
                    id="prof-headline"
                    rows="3"
                    aria-describedby="prof-headline-hint"
                  ></textarea>
                  <p class="m-hint" id="prof-headline-hint">A sentence or two at the top of your home page.</p>
                </div>
                <div class="m-field">
                  <div class="m-grid-2">
                    <div class="m-field">
                      <label class="m-label" for="prof-author-url"
                        >Author page link <span class="m-optional">optional</span></label
                      >
                      <input class="m-input" id="prof-author-url" type="url" placeholder="https://" />
                    </div>
                    <div class="m-field">
                      <label class="m-label" for="prof-author-label">Button text</label>
                      <input class="m-input" id="prof-author-label" type="text" />
                    </div>
                  </div>
                  <p class="m-hint">Adds a button on your home page that leads to your author page elsewhere.</p>
                </div>
              </section>

              <section class="m-group" aria-labelledby="profile-about-title">
                <h2 class="m-group-title" id="profile-about-title">About</h2>
                <div class="m-field">
                  <label class="m-label" for="prof-bio">Bio</label>
                  <textarea class="m-input" id="prof-bio" rows="8" aria-describedby="prof-bio-hint"></textarea>
                  <p class="m-hint" id="prof-bio-hint">Leave a blank line between paragraphs.</p>
                </div>
                <div class="m-field">
                  <span class="m-label" id="facts-label">Quick facts</span>
                  <p class="m-hint">
                    A short list beside your bio. The dates of your first and latest articles are added for you.
                  </p>
                  <div class="m-facts" id="facts-editor" role="group" aria-labelledby="facts-label"></div>
                  <div>
                    <button class="m-btn m-btn-sm" id="add-fact-btn" type="button">Add a fact</button>
                  </div>
                </div>
              </section>

              <section class="m-group" aria-labelledby="profile-site-title">
                <h2 class="m-group-title" id="profile-site-title">Site details</h2>
                <div class="m-field">
                  <label class="m-label" for="prof-sections">Article sections</label>
                  <input class="m-input" id="prof-sections" type="text" required aria-describedby="prof-sections-hint" />
                  <p class="m-hint" id="prof-sections-hint">
                    The categories you file articles under, separated by commas.
                  </p>
                </div>
                <div class="m-field">
                  <label class="m-label" for="prof-footer-note">Footer note <span class="m-optional">optional</span></label>
                  <input class="m-input" id="prof-footer-note" type="text" aria-describedby="prof-footer-hint" />
                  <p class="m-hint" id="prof-footer-hint">Small print at the bottom of every page.</p>
                </div>
              </section>

              <div class="m-savebar">
                <p class="m-form-error" id="profile-error" role="alert" hidden></p>
                <p class="m-savebar-note" id="profile-unsaved-note" hidden>You have unsaved changes.</p>
                <button class="m-btn m-btn-primary" id="prof-submit-btn" type="submit">Save changes</button>
              </div>
            </form>
          </div>

          <div role="tabpanel" id="panel-settings" aria-labelledby="tab-settings" hidden>
            <section class="m-panel m-form" aria-labelledby="theme-title">
              <div>
                <h2 class="m-group-title" id="theme-title">Theme</h2>
                <p class="m-hint">How your site looks to visitors. Your choice is saved as soon as you pick it.</p>
              </div>
              <p class="m-form-error" id="theme-error" role="alert" hidden></p>
              <div
                class="theme-options m-theme-options"
                id="manage-theme-options"
                role="radiogroup"
                aria-labelledby="theme-title"
              ></div>
            </section>

            <form class="m-panel m-form" id="password-form" aria-labelledby="password-title">
              <h2 class="m-group-title" id="password-title">Password</h2>
              <input
                class="sr-only"
                id="pw-username"
                type="text"
                autocomplete="username"
                tabindex="-1"
                aria-hidden="true"
                readonly
              />
              <div class="m-field m-field-narrow">
                <label class="m-label" for="pw-current">Current password</label>
                <input class="m-input" id="pw-current" type="password" autocomplete="current-password" required />
              </div>
              <div class="m-grid-2">
                <div class="m-field">
                  <label class="m-label" for="pw-next">New password</label>
                  <input
                    class="m-input"
                    id="pw-next"
                    type="password"
                    autocomplete="new-password"
                    minlength="8"
                    required
                    aria-describedby="pw-next-hint"
                  />
                  <p class="m-hint" id="pw-next-hint">At least 8 characters.</p>
                </div>
                <div class="m-field">
                  <label class="m-label" for="pw-confirm">Repeat new password</label>
                  <input
                    class="m-input"
                    id="pw-confirm"
                    type="password"
                    autocomplete="new-password"
                    minlength="8"
                    required
                  />
                </div>
              </div>
              <p class="m-form-error" id="password-error" role="alert" hidden></p>
              <div>
                <button class="m-btn m-btn-primary" id="pw-submit-btn" type="submit">Update password</button>
              </div>
            </form>
          </div>
        </section>

{footer_block("../", "Portfolio management")}
      </main>
    </div>

    <dialog class="m-dialog" id="article-dialog" aria-labelledby="article-dialog-title">
      <form class="m-dialog-form" id="article-form">
        <header class="m-dialog-head">
          <h2 class="m-dialog-title" id="article-dialog-title">New article</h2>
          <button class="m-icon-btn" type="button" data-dialog-close aria-label="Close">×</button>
        </header>
        <div class="m-dialog-body m-form">
          <div class="m-field">
            <label class="m-label" for="art-title">Headline</label>
            <input class="m-input" id="art-title" type="text" required />
          </div>
          <div class="m-field">
            <label class="m-label" for="art-dek">Summary <span class="m-optional">optional</span></label>
            <textarea class="m-input" id="art-dek" rows="2" aria-describedby="art-dek-hint"></textarea>
            <p class="m-hint" id="art-dek-hint">One or two sentences shown under the headline.</p>
          </div>
          <div class="m-field">
            <div class="m-label-row">
              <label class="m-label" for="art-paragraphs">Article text</label>
              <label class="m-btn m-btn-sm m-btn-quiet">
                <input class="sr-only" id="art-import-file" type="file" accept=".docx,.txt,.md" />
                Import a Word or text file
              </label>
            </div>
            <textarea
              class="m-input m-input-body"
              id="art-paragraphs"
              rows="10"
              required
              aria-describedby="art-paragraphs-hint"
            ></textarea>
            <p class="m-hint m-hint-split">
              <span id="art-paragraphs-hint">Leave a blank line between paragraphs.</span>
              <span id="art-word-counter">0 words</span>
            </p>
            <p class="m-hint" id="art-import-status" role="status" hidden></p>
            <p class="m-field-error" id="art-import-error" role="alert" hidden></p>
          </div>
          <div class="m-grid-2">
            <div class="m-field">
              <label class="m-label" for="art-section">Section</label>
              <select class="m-input" id="art-section" required></select>
            </div>
            <div class="m-field">
              <label class="m-label" for="art-date">Date published</label>
              <input class="m-input" id="art-date" type="date" required />
            </div>
          </div>
          <div class="m-field">
            <span class="m-label" id="art-photo-label">Cover photo <span class="m-optional">optional</span></span>
            <label class="m-drop" id="art-photo-drop">
              <input
                class="sr-only"
                id="art-image-file"
                type="file"
                accept="{IMAGE_TYPES}"
                aria-labelledby="art-photo-label"
              />
              <span class="m-drop-main">Choose a photo</span>
              <span class="m-drop-hint">or drag one here. JPG, PNG, WebP or GIF, up to 10 MB.</span>
            </label>
            <div class="m-photo" id="art-photo-current" hidden>
              <img class="m-photo-img" id="art-photo-preview" alt="" />
              <div class="m-photo-side">
                <p class="m-hint" id="art-photo-status" role="status" hidden></p>
                <div class="m-button-row">
                  <button class="m-btn m-btn-sm" id="art-replace-image-btn" type="button">Replace</button>
                  <button class="m-btn m-btn-sm m-btn-quiet" id="art-clear-image-btn" type="button">Remove</button>
                </div>
              </div>
            </div>
            <p class="m-field-error" id="art-photo-error" role="alert" hidden></p>
          </div>
          <div class="m-grid-2" id="art-photo-details" hidden>
            <div class="m-field">
              <label class="m-label" for="art-image-credit">Photo credit <span class="m-optional">optional</span></label>
              <input class="m-input" id="art-image-credit" type="text" placeholder="Photo: Name / Publication" />
            </div>
            <div class="m-field">
              <label class="m-label" for="art-image-alt"
                >Photo description <span class="m-optional">optional</span></label
              >
              <input class="m-input" id="art-image-alt" type="text" aria-describedby="art-image-alt-hint" />
              <p class="m-hint" id="art-image-alt-hint">Read aloud to people who can’t see the photo.</p>
            </div>
          </div>

          <details class="m-more" id="art-more">
            <summary>More options</summary>
            <div class="m-more-body m-form">
              <div class="m-field">
                <label class="m-label" for="art-authors">Byline</label>
                <input class="m-input" id="art-authors" type="text" aria-describedby="art-authors-hint" />
                <p class="m-hint" id="art-authors-hint">
                  Who wrote it. Separate names with commas if you shared the byline.
                </p>
              </div>
              <div class="m-field">
                <div class="m-grid-2">
                  <div class="m-field">
                    <label class="m-label" for="art-source-url">Link to the original</label>
                    <input class="m-input" id="art-source-url" type="url" placeholder="https://" />
                  </div>
                  <div class="m-field">
                    <label class="m-label" for="art-source-label">Published by</label>
                    <input class="m-input" id="art-source-label" type="text" placeholder="The Arbiter" />
                  </div>
                </div>
                <p class="m-hint">If the article first ran somewhere else, readers get a link to the original.</p>
              </div>
              <div class="m-field">
                <label class="m-label" for="art-ext-image">Photo link</label>
                <input
                  class="m-input"
                  id="art-ext-image"
                  type="url"
                  placeholder="https://"
                  aria-describedby="art-ext-image-hint"
                />
                <p class="m-hint" id="art-ext-image-hint">
                  Use a photo that is already online as the cover, instead of uploading one.
                </p>
              </div>
              <div class="m-field">
                <span class="m-label" id="art-attach-label">File to download</span>
                <div class="m-button-row">
                  <span class="m-attach-name" id="art-attach-status">No file attached</span>
                  <label class="m-btn m-btn-sm">
                    <input
                      class="sr-only"
                      id="art-attach-file"
                      type="file"
                      accept="{DOCUMENT_TYPES}"
                      aria-labelledby="art-attach-label"
                    />
                    <span id="art-attach-pick-text">Attach a file</span>
                  </label>
                  <button class="m-btn m-btn-sm m-btn-quiet" id="art-clear-attach-btn" type="button" hidden>
                    Remove
                  </button>
                </div>
                <p class="m-hint">Readers can download it from the article, for example a PDF. Up to 25 MB.</p>
                <p class="m-field-error" id="art-attach-error" role="alert" hidden></p>
              </div>
              <div class="m-field">
                <label class="m-label" for="art-slug">Web address</label>
                <input
                  class="m-input"
                  id="art-slug"
                  type="text"
                  autocapitalize="none"
                  spellcheck="false"
                  aria-describedby="art-slug-hint"
                />
                <p class="m-hint" id="art-slug-hint"></p>
              </div>
            </div>
          </details>
        </div>
        <footer class="m-dialog-foot">
          <p class="m-form-error" id="article-error" role="alert" hidden></p>
          <button class="m-btn" type="button" data-dialog-close>Cancel</button>
          <button class="m-btn m-btn-primary" id="art-submit-btn" type="submit">Publish</button>
        </footer>
      </form>
    </dialog>

    <dialog class="m-dialog" id="article-view-dialog" aria-labelledby="article-view-title">
      <header class="m-dialog-head">
        <h2 class="m-dialog-title" id="article-view-title">Article preview</h2>
        <button class="m-icon-btn" type="button" data-dialog-close aria-label="Close">×</button>
      </header>
      <div class="m-dialog-body m-preview" id="article-view-body">
{indent(STORY_SOURCE_BAR, 8)}
        <article>
{indent(STORY_BODY, 10)}
        </article>
      </div>
      <footer class="m-dialog-foot">
        <a class="m-btn m-btn-quiet m-foot-start" id="article-view-open" href="../" target="_blank" rel="noopener"
          >Open on the site <span aria-hidden="true">↗</span></a
        >
        <button class="m-btn" type="button" data-dialog-close>Close</button>
        <button class="m-btn m-btn-primary" id="article-view-edit-btn" type="button">Edit</button>
      </footer>
    </dialog>

    <dialog class="m-dialog m-dialog-narrow" id="document-dialog" aria-labelledby="document-dialog-title">
      <form class="m-dialog-form" id="document-form">
        <header class="m-dialog-head">
          <h2 class="m-dialog-title" id="document-dialog-title">Upload document</h2>
          <button class="m-icon-btn" type="button" data-dialog-close aria-label="Close">×</button>
        </header>
        <div class="m-dialog-body m-form">
          <div class="m-field">
            <span class="m-label" id="doc-file-label">File</span>
            <label class="m-drop" id="doc-drop">
              <input
                class="sr-only"
                id="doc-file"
                type="file"
                accept="{DOCUMENT_TYPES}"
                aria-labelledby="doc-file-label"
              />
              <span class="m-drop-main" id="doc-drop-main">Choose a file</span>
              <span class="m-drop-hint" id="doc-drop-hint"
                >or drag it here. PDF, Word, text, CSV or image, up to 25 MB.</span
              >
            </label>
            <p class="m-field-error" id="doc-file-error" role="alert" hidden></p>
          </div>
          <div class="m-field">
            <label class="m-label" for="doc-title">Title</label>
            <input class="m-input" id="doc-title" type="text" placeholder="Resume 2026" />
          </div>
          <div class="m-grid-2">
            <div class="m-field">
              <label class="m-label" for="doc-category">Category <span class="m-optional">optional</span></label>
              <input class="m-input" id="doc-category" type="text" placeholder="Resume" />
            </div>
            <div class="m-field">
              <label class="m-label" for="doc-date">Date</label>
              <input class="m-input" id="doc-date" type="date" required />
            </div>
          </div>
          <div class="m-field">
            <label class="m-label" for="doc-description">Description <span class="m-optional">optional</span></label>
            <input class="m-input" id="doc-description" type="text" />
          </div>
        </div>
        <footer class="m-dialog-foot">
          <p class="m-form-error" id="document-error" role="alert" hidden></p>
          <button class="m-btn" type="button" data-dialog-close>Cancel</button>
          <button class="m-btn m-btn-primary" id="doc-submit-btn" type="submit">Upload</button>
        </footer>
      </form>
    </dialog>

    <dialog
      class="m-dialog m-dialog-confirm"
      id="confirm-dialog"
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
    >
      <div class="m-confirm">
        <h2 class="m-dialog-title" id="confirm-title"></h2>
        <p class="m-confirm-message" id="confirm-message"></p>
        <p class="m-form-error" id="confirm-error" role="alert" hidden></p>
        <div class="m-button-row m-button-row-end">
          <button class="m-btn" id="confirm-cancel-btn" type="button">Cancel</button>
          <button class="m-btn m-btn-primary" id="confirm-ok-btn" type="button">OK</button>
        </div>
      </div>
    </dialog>

    <div class="m-toasts" id="toasts" role="status" aria-live="polite"></div>

    <script src="{asset("../", "portfolio.js")}"></script>
    <script src="{asset("../", "manage-ui.js")}"></script>
    <script src="{asset("../", "manage.js")}"></script>
    <script src="{asset("../", "manage-content.js")}"></script>
    <script src="{asset("../", "manage-profile.js")}"></script>
  </body>
</html>
"""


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
