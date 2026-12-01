(function () {
  'use strict';

  var AP_MONTHS = [
    'Jan.', 'Feb.', 'March', 'April', 'May', 'June',
    'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.',
  ];

  function getMeta(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? (el.getAttribute('content') || '').trim() : '';
  }

  var apiBase = getMeta('portfolio-api').replace(/\/+$/, '');
  var slug = getMeta('portfolio-slug');
  if (!apiBase || !slug) return;

  function resolveApiUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (url.charAt(0) === '/') return apiBase + url;
    return apiBase + '/' + url;
  }

  function apDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
    var parts = iso.split('-');
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var label = AP_MONTHS[month - 1];
    if (!label) return iso;
    return label + ' ' + day + ', ' + year;
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function joinNames(names) {
    if (!names || names.length === 0) return '';
    if (names.length === 1) return names[0];
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function isSafeHttpUrl(raw) {
    try {
      var u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch (err) {
      return false;
    }
  }

  function appendSafeNodes(target, sourceNode) {
    for (var i = 0; i < sourceNode.childNodes.length; i += 1) {
      var child = sourceNode.childNodes[i];
      if (child.nodeType === Node.TEXT_NODE) {
        target.appendChild(document.createTextNode(child.nodeValue || ''));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        var tag = child.tagName.toLowerCase();
        if (tag === 'a') {
          var href = child.getAttribute('href') || '';
          if (isSafeHttpUrl(href)) {
            var a = document.createElement('a');
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener';
            appendSafeNodes(a, child);
            target.appendChild(a);
          } else {
            appendSafeNodes(target, child);
          }
        } else if (tag === 'em' || tag === 'strong') {
          var el = document.createElement(tag);
          appendSafeNodes(el, child);
          target.appendChild(el);
        } else {
          appendSafeNodes(target, child);
        }
      }
    }
  }

  function renderParagraph(rawHtml) {
    var p = document.createElement('p');
    var doc = new DOMParser().parseFromString('<div>' + rawHtml + '</div>', 'text/html');
    var wrapper = doc.body.firstChild;
    if (wrapper) {
      appendSafeNodes(p, wrapper);
    } else {
      p.textContent = rawHtml;
    }
    return p;
  }

  function applyPortfolioChrome(portfolio, totalArticles, totalDocuments) {
    if (window.PortfolioTheme) {
      window.PortfolioTheme.applyById(portfolio.theme);
      window.PortfolioTheme.cacheTheme(portfolio.theme);
    }

    var mark = document.querySelector('.rail .mark');
    if (mark) mark.textContent = portfolio.name;

    var navWorkCount = document.getElementById('nav-work-count');
    if (navWorkCount && typeof totalArticles === 'number') {
      navWorkCount.textContent = String(totalArticles);
    }

    var navDocsLink = document.getElementById('nav-documents');
    var navDocsCount = document.getElementById('nav-documents-count');
    if (navDocsLink && typeof totalDocuments === 'number') {
      navDocsLink.hidden = totalDocuments === 0;
      if (navDocsCount) navDocsCount.textContent = String(totalDocuments);
    }

    var navOut = document.querySelector('.rail .nav a.out');
    if (navOut) {
      if (portfolio.authorUrl && isSafeHttpUrl(portfolio.authorUrl)) {
        navOut.href = portfolio.authorUrl;
        navOut.hidden = false;
      } else {
        navOut.hidden = true;
      }
    }

    var railRole = document.getElementById('rail-role');
    if (railRole) railRole.textContent = portfolio.role || '';
    var railPub = document.getElementById('rail-publication');
    if (railPub) railPub.textContent = portfolio.publication || '';

    var footCopy = document.getElementById('footer-copy');
    if (footCopy) {
      footCopy.textContent = '© ' + new Date().getFullYear() + ' ' + portfolio.name;
    }
    var footNote = document.getElementById('footer-note');
    if (footNote && portfolio.footerNote) {
      footNote.textContent = portfolio.footerNote;
    }
  }

  function renderHome(data, prefix) {
    var portfolio = data.portfolio;
    var articles = data.articles || [];
    var documents = data.documents || [];

    document.title = portfolio.name + (portfolio.role ? ' · ' + portfolio.role : '');
    applyPortfolioChrome(portfolio, articles.length, documents.length);

    var heroLabel = document.getElementById('hero-label');
    if (heroLabel) heroLabel.textContent = 'Portfolio' + (portfolio.role ? ' · ' + portfolio.role : '');
    var heroName = document.getElementById('hero-name');
    if (heroName) heroName.textContent = portfolio.name;
    var heroLede = document.getElementById('hero-lede');
    if (heroLede) heroLede.textContent = portfolio.headline || '';

    var heroAuthor = document.getElementById('hero-author-link');
    if (heroAuthor) {
      if (portfolio.authorUrl && isSafeHttpUrl(portfolio.authorUrl)) {
        heroAuthor.href = portfolio.authorUrl;
        heroAuthor.hidden = false;
        heroAuthor.textContent = '';
        heroAuthor.appendChild(document.createTextNode((portfolio.authorLinkLabel || 'External profile') + ' '));
        var arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        heroAuthor.appendChild(arrow);
      } else {
        heroAuthor.hidden = true;
      }
    }

    // Stats grid
    var statsEl = document.getElementById('hero-stats');
    if (statsEl) {
      statsEl.textContent = '';
      var totalWords = articles.reduce(function (sum, a) {
        return sum + (Number(a.wordCount) || 0);
      }, 0);
      var wordsLabel = totalWords >= 1000 ? (totalWords / 1000).toFixed(1) + 'k' : String(totalWords);

      var sections = portfolio.sections && portfolio.sections.length ? portfolio.sections : [];
      var statItems = [{ label: 'Published stories', value: String(articles.length) }];
      sections.slice(0, 2).forEach(function (sec) {
        var count = articles.filter(function (a) {
          return (a.section || '').toLowerCase() === sec.toLowerCase();
        }).length;
        statItems.push({ label: sec, value: String(count) });
      });
      statItems.push({ label: 'Words published', value: wordsLabel });

      statItems.forEach(function (item) {
        var box = document.createElement('div');
        box.className = 'stat';
        var dt = document.createElement('dt');
        dt.textContent = item.label;
        var dd = document.createElement('dd');
        dd.textContent = item.value;
        box.appendChild(dt);
        box.appendChild(dd);
        statsEl.appendChild(box);
      });
    }

    // Section subtitle + filters
    var workPub = document.getElementById('work-publication');
    if (workPub) workPub.textContent = portfolio.publication || '';

    var filtersEl = document.querySelector('.filters');
    if (filtersEl) {
      var sectionSet = [];
      var seenSec = {};
      (portfolio.sections || []).forEach(function (s) {
        var key = s.toLowerCase();
        if (!seenSec[key]) {
          seenSec[key] = true;
          sectionSet.push(s);
        }
      });
      articles.forEach(function (a) {
        var s = (a.section || '').trim();
        var key = s.toLowerCase();
        if (s && !seenSec[key]) {
          seenSec[key] = true;
          sectionSet.push(s);
        }
      });

      filtersEl.textContent = '';
      var allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.setAttribute('data-filter', 'all');
      allBtn.setAttribute('aria-pressed', 'true');
      allBtn.appendChild(document.createTextNode('All '));
      var allCount = document.createElement('span');
      allCount.className = 'n';
      allCount.textContent = String(articles.length);
      allBtn.appendChild(allCount);
      filtersEl.appendChild(allBtn);

      sectionSet.forEach(function (sec) {
        var count = articles.filter(function (a) {
          return (a.section || '').toLowerCase() === sec.toLowerCase();
        }).length;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('data-filter', sec.toLowerCase());
        btn.setAttribute('aria-pressed', 'false');
        btn.appendChild(document.createTextNode(sec + ' '));
        var nSpan = document.createElement('span');
        nSpan.className = 'n';
        nSpan.textContent = String(count);
        btn.appendChild(nSpan);
        filtersEl.appendChild(btn);
      });
    }

    // Story list
    var listEl = document.querySelector('ol.stories');
    if (listEl) {
      listEl.textContent = '';
      if (articles.length === 0) {
        var empty = document.createElement('li');
        empty.className = 'empty-note';
        empty.textContent = 'No articles published yet.';
        listEl.appendChild(empty);
      } else {
        articles.forEach(function (article, idx) {
          var isLead = idx === 0;
          var nn = String(article.number).padStart(2, '0');
          var li = document.createElement('li');
          var hasImg = Boolean(article.imageUrl);
          li.className = 'story' + (isLead ? ' lead' : '') + (hasImg ? '' : ' no-image');
          li.id = 's' + nn;
          li.setAttribute('data-section', (article.section || '').toLowerCase());

          var numSpan = document.createElement('span');
          numSpan.className = 'story-no';
          numSpan.setAttribute('aria-hidden', 'true');
          numSpan.textContent = nn;
          li.appendChild(numSpan);

          if (hasImg) {
            var figure = document.createElement('figure');
            figure.className = 'story-media';
            var imgBox = document.createElement('div');
            imgBox.className = 'story-img';
            var img = document.createElement('img');
            img.src = resolveApiUrl(article.imageUrl);
            img.alt = article.imageAlt || article.title;
            if (!isLead) img.loading = 'lazy';
            img.addEventListener('error', function () {
              imgBox.classList.add('broken');
            });
            imgBox.appendChild(img);
            figure.appendChild(imgBox);
            if (article.credit) {
              var cap = document.createElement('figcaption');
              cap.className = 'credit';
              cap.textContent = article.credit;
              figure.appendChild(cap);
            }
            li.appendChild(figure);
          }

          var body = document.createElement('div');
          body.className = 'story-body';

          var meta = document.createElement('p');
          meta.className = 'meta';
          var secSpan = document.createElement('span');
          secSpan.className = 'sec';
          secSpan.textContent = article.section;
          var timeEl = document.createElement('time');
          timeEl.dateTime = article.date;
          timeEl.textContent = apDate(article.date);
          var wordsSpan = document.createElement('span');
          wordsSpan.className = 'words';
          wordsSpan.textContent = article.wordCount + ' words';
          meta.appendChild(secSpan);
          meta.appendChild(timeEl);
          meta.appendChild(wordsSpan);
          body.appendChild(meta);

          var h3 = document.createElement('h3');
          var link = document.createElement('a');
          link.href = prefix + 'story/?slug=' + encodeURIComponent(article.slug);
          link.textContent = article.title;
          h3.appendChild(link);
          body.appendChild(h3);

          if (article.dek) {
            var dek = document.createElement('p');
            dek.className = 'dek';
            dek.textContent = article.dek;
            body.appendChild(dek);
          }

          var others = (article.authors || []).filter(function (a) {
            return a !== portfolio.name;
          });
          if (others.length > 0) {
            var withP = document.createElement('p');
            withP.className = 'with';
            withP.textContent = 'Co-reported with ' + joinNames(others);
            body.appendChild(withP);
          }

          li.appendChild(body);
          listEl.appendChild(li);
        });
      }
    }

    // Documents section
    var docsSection = document.getElementById('documents');
    var docsList = document.getElementById('documents-list');
    var docsCountLabel = document.getElementById('documents-count-label');
    if (docsSection && docsList) {
      docsList.textContent = '';
      if (documents.length === 0) {
        docsSection.hidden = true;
      } else {
        docsSection.hidden = false;
        if (docsCountLabel) {
          docsCountLabel.textContent = documents.length + (documents.length === 1 ? ' file' : ' files');
        }
        documents.forEach(function (doc) {
          var item = document.createElement('li');
          item.className = 'doc-row';

          var info = document.createElement('div');
          info.className = 'doc-info';

          var meta = document.createElement('p');
          meta.className = 'meta';
          if (doc.category) {
            var cat = document.createElement('span');
            cat.className = 'sec';
            cat.textContent = doc.category;
            meta.appendChild(cat);
          }
          var t = document.createElement('time');
          t.dateTime = doc.date;
          t.textContent = apDate(doc.date);
          meta.appendChild(t);
          var sz = document.createElement('span');
          sz.className = 'words';
          sz.textContent = formatBytes(doc.sizeBytes);
          meta.appendChild(sz);
          info.appendChild(meta);

          var h3 = document.createElement('h3');
          h3.textContent = doc.title;
          info.appendChild(h3);

          if (doc.description) {
            var desc = document.createElement('p');
            desc.className = 'dek';
            desc.textContent = doc.description;
            info.appendChild(desc);
          }

          var fname = document.createElement('p');
          fname.className = 'credit';
          fname.textContent = doc.originalName;
          info.appendChild(fname);

          item.appendChild(info);

          var actions = document.createElement('div');
          actions.className = 'doc-actions';
          var canInline = doc.mimeType === 'application/pdf' || doc.mimeType.indexOf('image/') === 0;
          if (canInline) {
            var viewA = document.createElement('a');
            viewA.className = 'btn';
            viewA.href = resolveApiUrl(doc.viewUrl);
            viewA.target = '_blank';
            viewA.rel = 'noopener';
            viewA.textContent = 'View';
            actions.appendChild(viewA);
          }
          var dlA = document.createElement('a');
          dlA.className = 'btn btn-solid';
          dlA.href = resolveApiUrl(doc.downloadUrl);
          dlA.target = '_blank';
          dlA.rel = 'noopener';
          dlA.textContent = 'Download';
          actions.appendChild(dlA);

          item.appendChild(actions);
          docsList.appendChild(item);
        });
      }
    }

    // About section
    var portraitEl = document.getElementById('about-portrait');
    if (portraitEl && portfolio.portraitUrl) {
      portraitEl.src = resolveApiUrl(portfolio.portraitUrl);
      portraitEl.alt = 'Portrait of ' + portfolio.name;
    }
    var portraitCap = document.getElementById('about-portrait-caption');
    if (portraitCap) portraitCap.textContent = portfolio.name;

    var bioEl = document.getElementById('about-bio');
    if (bioEl && portfolio.bio && portfolio.bio.length > 0) {
      bioEl.textContent = '';
      portfolio.bio.forEach(function (para) {
        var p = document.createElement('p');
        p.textContent = para;
        bioEl.appendChild(p);
      });
    }

    var factsEl = document.getElementById('about-facts');
    if (factsEl) {
      factsEl.textContent = '';
      (portfolio.facts || []).forEach(function (fact) {
        var row = document.createElement('div');
        var dt = document.createElement('dt');
        dt.textContent = fact.label;
        var dd = document.createElement('dd');
        if (fact.url && isSafeHttpUrl(fact.url)) {
          var a = document.createElement('a');
          a.href = fact.url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = fact.value;
          dd.appendChild(a);
        } else {
          dd.textContent = fact.value;
        }
        row.appendChild(dt);
        row.appendChild(dd);
        factsEl.appendChild(row);
      });

      if (articles.length > 0) {
        var firstRow = document.createElement('div');
        var fdt = document.createElement('dt');
        fdt.textContent = 'First byline';
        var fdd = document.createElement('dd');
        fdd.textContent = apDate(articles[articles.length - 1].date);
        firstRow.appendChild(fdt);
        firstRow.appendChild(fdd);
        factsEl.appendChild(firstRow);

        var lastRow = document.createElement('div');
        var ldt = document.createElement('dt');
        ldt.textContent = 'Latest byline';
        var ldd = document.createElement('dd');
        ldd.textContent = apDate(articles[0].date);
        lastRow.appendChild(ldt);
        lastRow.appendChild(ldd);
        factsEl.appendChild(lastRow);
      }
    }

    if (window.PortfolioNav) {
      window.PortfolioNav.refresh();
    }
  }

  // Fills the story elements (ids starting with "story-") that are on the page. The story page and
  // the article preview popup in /manage/ both use it, so the preview matches what visitors see.
  function renderArticleBody(article, portfolio) {
    var nn = String(article.number).padStart(2, '0');

    var sourceBar = document.getElementById('story-source-bar');
    if (sourceBar) {
      if (article.sourceUrl && isSafeHttpUrl(article.sourceUrl)) {
        sourceBar.hidden = false;
        sourceBar.href = article.sourceUrl;
        var srcLabel = document.getElementById('story-source-label');
        if (srcLabel) {
          var pubName = article.sourceLabel || portfolio.publication || 'original source';
          srcLabel.textContent = 'First published in ' + pubName + ' · ' + apDate(article.date);
        }
        var srcGo = document.getElementById('story-source-go');
        if (srcGo) {
          srcGo.textContent = 'Read on ' + (article.sourceLabel || 'source') + ' ';
          var span = document.createElement('span');
          span.setAttribute('aria-hidden', 'true');
          span.textContent = '↗';
          srcGo.appendChild(span);
        }
      } else {
        sourceBar.hidden = true;
      }
    }

    var metaNo = document.getElementById('story-no');
    if (metaNo) metaNo.textContent = 'No. ' + nn;
    var metaSec = document.getElementById('story-sec');
    if (metaSec) metaSec.textContent = article.section;
    var metaTime = document.getElementById('story-date');
    if (metaTime) {
      metaTime.dateTime = article.date;
      metaTime.textContent = apDate(article.date);
    }
    var metaWords = document.getElementById('story-words');
    if (metaWords) metaWords.textContent = article.wordCount + ' words';

    var h1 = document.getElementById('story-title');
    if (h1) h1.textContent = article.title;
    var dek = document.getElementById('story-dek');
    if (dek) {
      dek.textContent = article.dek || '';
      dek.hidden = !article.dek;
    }

    var byline = document.getElementById('story-byline');
    if (byline) {
      byline.textContent = 'By ';
      var strong = document.createElement('strong');
      strong.textContent = joinNames(article.authors || [portfolio.name]);
      byline.appendChild(strong);
      var pubText = article.sourceLabel || portfolio.publication;
      if (pubText) {
        byline.appendChild(document.createTextNode(' · ' + pubText));
      }
    }

    var fig = document.getElementById('story-photo-figure');
    var imgWrap = document.getElementById('story-photo-wrap');
    var img = document.getElementById('story-photo');
    var credit = document.getElementById('story-credit');
    if (fig && img && imgWrap) {
      if (article.imageUrl) {
        fig.hidden = false;
        imgWrap.classList.remove('broken');
        img.src = resolveApiUrl(article.imageUrl);
        img.alt = article.imageAlt || article.title;
        if (credit) {
          credit.textContent = article.credit || '';
          credit.hidden = !article.credit;
        }
      } else {
        fig.hidden = true;
      }
    }

    var textEl = document.getElementById('story-text');
    if (textEl) {
      textEl.textContent = '';
      (article.paragraphs || []).forEach(function (paraHtml) {
        textEl.appendChild(renderParagraph(paraHtml));
      });
    }

    var attachEl = document.getElementById('story-attachment');
    if (attachEl) {
      attachEl.textContent = '';
      if (article.attachmentUrl) {
        attachEl.hidden = false;
        var label = document.createElement('span');
        label.className = 'label muted';
        label.textContent = 'Attached document · ' + (article.attachmentName || 'File') + ' (' + formatBytes(article.attachmentSize) + ')';
        var dl = document.createElement('a');
        dl.className = 'btn btn-solid';
        dl.href = resolveApiUrl(article.attachmentUrl);
        dl.target = '_blank';
        dl.rel = 'noopener';
        dl.textContent = 'Download attachment';
        attachEl.appendChild(label);
        attachEl.appendChild(dl);
      } else {
        attachEl.hidden = true;
      }
    }
  }

  function renderDynamicStory(data) {
    var portfolio = data.portfolio;
    var article = data.article;
    applyPortfolioChrome(portfolio, data.totalArticles, null);
    document.title = article.title + ' · ' + portfolio.name;
    renderArticleBody(article, portfolio);

    var statusEl = document.getElementById('story-status');
    if (statusEl) statusEl.hidden = true;
    var articleEl = document.getElementById('story-article');
    if (articleEl) articleEl.hidden = false;

    var pagerEl = document.getElementById('story-pager');
    if (pagerEl) {
      pagerEl.hidden = false;
      pagerEl.textContent = '';
      [
        { item: data.newer, dir: 'Newer', cls: 'newer' },
        { item: data.older, dir: 'Older', cls: 'older' },
      ].forEach(function (slot) {
        if (!slot.item) {
          pagerEl.appendChild(document.createElement('span'));
          return;
        }
        var a = document.createElement('a');
        a.className = slot.cls;
        a.href = '?slug=' + encodeURIComponent(slot.item.slug);
        var lbl = document.createElement('span');
        lbl.className = 'label muted';
        var numStr = String(slot.item.number).padStart(2, '0');
        lbl.textContent = (slot.dir === 'Newer' ? '← ' : '') + slot.dir + ' · No. ' + numStr + (slot.dir === 'Older' ? ' →' : '');
        var t = document.createElement('span');
        t.className = 't';
        t.textContent = slot.item.title;
        a.appendChild(lbl);
        a.appendChild(t);
        pagerEl.appendChild(a);
      });
    }
  }

  function init() {
    var pageEl = document.querySelector('[data-portfolio-page]');
    if (!pageEl) return;
    var mode = pageEl.getAttribute('data-portfolio-page');

    if (mode === 'home') {
      fetch(apiBase + '/api/portfolios/' + encodeURIComponent(slug), { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('Portfolio API returned ' + res.status);
          return res.json();
        })
        .then(function (data) {
          renderHome(data, '');
        })
        .catch(function (err) {
          console.warn('Live portfolio sync skipped:', err.message);
        });
      return;
    }

    if (mode === 'story') {
      var params = new URLSearchParams(window.location.search);
      var articleSlug = params.get('slug') || '';
      var statusEl = document.getElementById('story-status');
      if (!articleSlug) {
        if (statusEl) {
          statusEl.textContent = 'No story specified.';
          statusEl.hidden = false;
        }
        return;
      }
      fetch(
        apiBase + '/api/portfolios/' + encodeURIComponent(slug) + '/articles/' + encodeURIComponent(articleSlug),
        { cache: 'no-store' }
      )
        .then(function (res) {
          if (res.status === 404) throw new Error('This story could not be found.');
          if (!res.ok) throw new Error('Could not load story (status ' + res.status + ').');
          return res.json();
        })
        .then(renderDynamicStory)
        .catch(function (err) {
          if (statusEl) {
            statusEl.textContent = err.message;
            statusEl.hidden = false;
          }
        });
      return;
    }

    if (mode === 'static-story') {
      var staticSlug = pageEl.getAttribute('data-article-slug') || '';
      if (!staticSlug) return;
      fetch(
        apiBase + '/api/portfolios/' + encodeURIComponent(slug) + '/articles/' + encodeURIComponent(staticSlug),
        { cache: 'no-store' }
      )
        .then(function (res) {
          if (!res.ok) return null;
          return res.json();
        })
        .then(function (data) {
          if (!data) return;
          applyPortfolioChrome(data.portfolio, data.totalArticles, null);
        })
        .catch(function (err) {
          console.warn('Live story chrome sync skipped:', err.message);
        });
    }
  }

  // The management page (assets/manage.js) reuses these instead of keeping its own copies.
  window.PortfolioRender = {
    apiBase: apiBase,
    slug: slug,
    resolveApiUrl: resolveApiUrl,
    apDate: apDate,
    formatBytes: formatBytes,
    renderParagraph: renderParagraph,
    renderArticleBody: renderArticleBody,
  };

  document.addEventListener('DOMContentLoaded', init);
})();
