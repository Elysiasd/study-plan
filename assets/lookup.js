// Word lookup is local. A single floating panel lives outside the scrolling lesson
// and is shared with same-origin news frames, including long editions on mobile.
(function () {
  "use strict";
  const dictionary = window.StudyTerms;
  if (!dictionary) return;
  const root = document.getElementById("app");
  const selector = "[data-term]";
  const skip =
    "script,style,code,pre,kbd,textarea,select,svg,math,nav,.read-tools,.sa-vars,.sa-ctl,.sa-n,.nw-read-bar,.daynav,.filters,.nw-filter,.btn,[data-term],[contenteditable],.gloss td:not(:first-child)";
  function annotate(node) {
    if (
      !node.isConnected ||
      !node.parentElement ||
      node.parentElement.closest(skip)
    )
      return;
    const parent = node.parentElement;
    const control = parent.closest("a,button,summary");
    if (
      control &&
      !control.matches(".step,.nw-hero,.nw-item a,.nw-today,summary")
    )
      return;
    if (control && control.matches(".step") && !parent.closest("strong"))
      return;
    const parts = dictionary.split(node.data, (entry, word) => {
      const tag = document.createElement("span");
      tag.dataset.term = entry.term;
      tag.textContent = word;
      if (!control) {
        tag.tabIndex = 0;
        tag.setAttribute("role", "button");
        tag.setAttribute("aria-haspopup", "dialog");
      }
      return tag;
    });
    if (Array.isArray(parts)) node.replaceWith(...parts);
  }
  function scan(el) {
    if (el.nodeType === 3) return annotate(el);
    if (el.nodeType !== 1 || el.closest(skip)) return;
    const nodes = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(annotate);
  }
  if (root) {
    scan(root);
    new MutationObserver((records) => {
      for (const record of records) {
        if (
          !record.target.isConnected ||
          record.target.closest("svg,.sa-vars,.sa-n,.sa-ctl,[data-term]")
        )
          continue;
        record.addedNodes.forEach(scan);
      }
      if (active && !active.isConnected) close();
    }).observe(root, { childList: true, subtree: true });
  }

  // News text is marked in the React render itself. Never edit hydrated text nodes.
  if (window.parent !== window) {
    try {
      if (window.parent.studyLookup) {
        window.parent.studyLookup(document);
        return;
      }
    } catch (_) {
      /* cross-origin embed: keep the popup inside this document */
    }
  }
  const panel = document.createElement("aside");
  panel.className = "term-panel";
  panel.id = "term-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "term-title");
  panel.innerHTML = `<div class="term-bar"><span class="term-group"></span>
    <button type="button" class="term-close" aria-label="关闭释义"><svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>
    <h2 id="term-title"></h2><div class="term-full"></div>
    <p class="term-meaning"></p><p class="term-example"></p>
    <div class="term-foot"><a target="_blank" rel="noopener noreferrer"></a><button type="button" class="term-pin"></button></div>`;
  document.body.append(panel);
  const field = (cls) => panel.querySelector(cls);
  const pin = field(".term-pin"),
    dismiss = field(".term-close");
  let active = null,
    pinned = false,
    waiting,
    leaving,
    frame = null,
    line = 0,
    restoreFocus = false;
  function close(restore = false) {
    clearTimeout(waiting);
    clearTimeout(leaving);
    if (!active) return;
    const old = active;
    active = null;
    frame = null;
    pinned = false;
    old.removeAttribute("data-open");
    old.removeAttribute("aria-controls");
    panel.hidden = true;
    if (restore && old.isConnected && old.tabIndex >= 0) {
      restoreFocus = true;
      old.focus({ preventScroll: true });
      restoreFocus = false;
    }
  }
  function place() {
    if (!active) return;
    if (!active.isConnected || (frame && !frame.isConnected)) return close();
    const rects = active.getClientRects();
    if (!rects.length) return close();
    const box = rects[line] || rects[0];
    const offset = frame ? frame.getBoundingClientRect() : { top: 0, left: 0 };
    const top = box.top + offset.top,
      bottom = box.bottom + offset.top;
    const width = document.documentElement.clientWidth,
      height = window.innerHeight;
    const pane = active.closest("#reading");
    const clip = pane && pane.getBoundingClientRect();
    if (
      bottom < Math.max(0, clip?.top || 0) ||
      top > Math.min(height, clip?.bottom || height)
    )
      return close();
    const margin = 12,
      gap = 8;
    const down = height - bottom - margin - gap,
      up = top - margin - gap;
    const below = down >= panel.offsetHeight || down >= up;
    const x = box.left + offset.left + box.width / 2 - panel.offsetWidth / 2;
    const y = below ? bottom + gap : top - gap - panel.offsetHeight;
    panel.style.left =
      Math.max(margin, Math.min(x, width - margin - panel.offsetWidth)) + "px";
    panel.style.top =
      Math.max(margin, Math.min(y, height - margin - panel.offsetHeight)) +
      "px";
  }
  function setPin(value) {
    pinned = value;
    pin.textContent = value ? "已固定 · 取消" : "固定释义";
    pin.setAttribute("aria-pressed", String(value));
    place();
  }
  function open(el, fixed, pointerY) {
    clearTimeout(waiting);
    clearTimeout(leaving);
    if (!el.isConnected || (pinned && !fixed)) return;
    const entry = dictionary.lookup(el.dataset.term);
    if (!entry) return;
    close();
    active = el;
    frame = el.ownerDocument.defaultView.frameElement;
    line = Math.max(
      0,
      Array.from(el.getClientRects()).findIndex(
        (r) => r.top <= pointerY && r.bottom >= pointerY,
      ),
    );
    el.dataset.open = "true";
    el.setAttribute("aria-controls", panel.id);
    field(".term-group").textContent = entry.where;
    field("#term-title").textContent = entry.term;
    field(".term-full").textContent = entry.full;
    field(".term-meaning").textContent = entry.plain;
    field(".term-example").textContent = entry.example;
    const link = field("a");
    link.hidden = !entry.url;
    if (entry.url) {
      link.href = entry.url;
      link.textContent =
        "参考 · " + new URL(entry.url).hostname.replace(/^www\./, "") + " ↗";
    } else link.removeAttribute("href");
    panel.hidden = false;
    panel.scrollTop = 0;
    setPin(fixed);
  }
  function leave() {
    clearTimeout(waiting);
    clearTimeout(leaving);
    if (!pinned) leaving = setTimeout(() => close(), 230);
  }
  pin.onclick = () => setPin(!pinned);
  dismiss.onclick = () => close(true);
  panel.addEventListener("pointerenter", () => clearTimeout(leaving));
  panel.addEventListener("pointerleave", leave);
  const bound = new WeakSet();
  function bind(doc) {
    if (bound.has(doc)) return;
    bound.add(doc);
    doc.addEventListener("pointerover", (e) => {
      const word = e.target.closest(selector);
      if (!word || pinned || e.pointerType === "touch") return;
      clearTimeout(leaving);
      clearTimeout(waiting);
      if (word !== active)
        waiting = setTimeout(() => open(word, false, e.clientY), 180);
    });
    doc.addEventListener("pointerout", (e) => {
      if (e.target.closest(selector)) leave();
    });
    doc.addEventListener("focusin", (e) => {
      if (restoreFocus || panel.contains(e.target)) return;
      const word = e.target.closest(selector);
      if (word && word.matches(":focus-visible")) open(word, false);
      else if (!word && !pinned) close();
    });
    doc.addEventListener(
      "pointerdown",
      (e) => {
        if (!panel.contains(e.target) && !e.target.closest(selector)) close();
      },
      true,
    );
    doc.addEventListener(
      "click",
      (e) => {
        const word = e.target.closest(selector);
        if (
          !word ||
          e.button !== 0 ||
          e.ctrlKey ||
          e.metaKey ||
          e.shiftKey ||
          e.altKey
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (!doc.getSelection()?.isCollapsed) return;
        if (active === word && pinned) close();
        else open(word, true, e.clientY);
      },
      true,
    );
    doc.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && active) {
          e.stopPropagation();
          e.preventDefault();
          close(true);
          return;
        }
        const word = e.target.closest(selector);
        if (word && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          open(word, true);
          dismiss.focus({ preventScroll: true });
        }
      },
      true,
    );
    doc.addEventListener(
      "scroll",
      (e) => {
        if (e.target === panel) return;
        clearTimeout(waiting);
        if (pinned) place();
        else close();
      },
      true,
    );
  }
  window.studyLookup = bind;
  bind(document);
  window.addEventListener("resize", place);
  window.addEventListener("hashchange", () => close());
  if (window.ResizeObserver) new ResizeObserver(place).observe(panel);
})();
