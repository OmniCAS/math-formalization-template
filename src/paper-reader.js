// Continuous PDF reader for the papers stored with the site (public/papers/): all pages in one
// scrolling column, drawn with pdf.js as they come into view, with a selectable text layer (so
// the browser's find works on drawn pages) and a layer with the PDF's own links: links inside the
// document scroll the reader to their target (a "back" button returns), links to web pages open in
// a new tab. It reports the page in view (`onPage`), which the reader page uses to list the nodes
// on that page. Copied from the odd-singular-vector site.
//
// mountPaperReader(host, { url, initialPage, onPage, onOriginal }) → { goTo(page), destroy() }
import { AnnotationMode, getDocument, PDFWorker, TextLayer } from "pdfjs-dist";
import LocalPdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?worker";

import { tr } from "./i18n.js";

const assets = import.meta.glob("../node_modules/pdfjs-dist/{cmaps,standard_fonts}/*", { eager: true, query: "?url", import: "default" });
class LocalPdfDataFactory {
  async fetch({ kind, filename }) {
    const folder = kind === "cMapUrl" ? "cmaps" : kind === "standardFontDataUrl" ? "standard_fonts" : "";
    const url = assets[`../node_modules/pdfjs-dist/${folder}/${filename}`];
    if (!url) throw Error("resource unavailable");
    const response = await fetch(url, { credentials: "same-origin" });
    if (!response.ok) throw Error("resource unavailable");
    return new Uint8Array(await response.arrayBuffer());
  }
}

const ZOOMS = [
  ["1", () => tr("适合宽度", "Fit width")],
  ["1.25", () => "125%"],
  ["1.5", () => "150%"],
  ["2", () => "200%"],
];

export function mountPaperReader(host, { url, initialPage = 1, onPage, onOriginal }) {
  const controller = new AbortController();
  let disposed = false, pdf = null, task = null, worker = null, port = null;
  let zoom = 1, current = 0, observedWidth = 0, scrollFrame = 0, programmatic = 0;
  const sizes = [];           // unscaled viewport size of each page
  const returns = [];         // positions before following links inside the document: { top, page }
  const drawn = new Map();    // page → { width, render task, text layer }
  host.classList.add("paper-reader");
  host.innerHTML = `
    <div class="paper-toolbar">
      <button type="button" data-prev aria-label="${tr("上一页", "Previous page")}">‹</button>
      <label>${tr("第", "Page")} <input data-page type="number" min="1" value="${initialPage}" aria-label="${tr("页码", "Page number")}"> / <span data-count>…</span>${tr(" 页", "")}</label>
      <button type="button" data-next aria-label="${tr("下一页", "Next page")}">›</button>
      <select data-zoom aria-label="${tr("缩放", "Zoom")}">${ZOOMS.map(([value, label]) => `<option value="${value}">${label()}</option>`).join("")}</select>
      <button type="button" data-back hidden title="${tr("回到点链接之前的位置", "Return to where you were before following the link")}"></button>
      <span class="paper-toolbar-gap"></span>
      <button type="button" data-original title="${tr("用浏览器自带的 PDF 阅读器打开（可全文搜索、看缩略图）", "Open in the browser's own PDF viewer (full-text search, thumbnails)")}">${tr("浏览器阅读器", "Browser viewer")}</button>
    </div>
    <p class="paper-status" role="status">${tr("正在读取 PDF…", "Loading the PDF…")}</p>
    <div class="paper-scroll"><div class="paper-pages"></div></div>`;
  const q = selector => host.querySelector(selector);
  const status = q(".paper-status"), scroller = q(".paper-scroll"), column = q(".paper-pages"), input = q("[data-page]");
  const listen = (target, event, handler, options = {}) => target.addEventListener(event, handler, { ...options, signal: controller.signal });
  const fail = message => { status.hidden = false; status.textContent = message; };

  const pageWidth = () => Math.max(240, scroller.clientWidth - 40) * zoom;
  const pageElement = number => column.children[number - 1];

  function layout() {
    const width = pageWidth();
    sizes.forEach((size, index) => {
      const element = pageElement(index + 1);
      element.style.width = `${width}px`;
      element.style.height = `${(width * size.height) / size.width}px`;
    });
  }

  async function draw(number) {
    const width = pageWidth();
    const element = pageElement(number);
    if (!pdf || disposed || !element || drawn.get(number)?.width === width) return;
    drawn.get(number)?.render?.cancel();
    drawn.get(number)?.text?.cancel();
    const entry = { width };
    drawn.set(number, entry);
    try {
      const page = await pdf.getPage(number);
      if (disposed || drawn.get(number) !== entry) return;
      const viewport = page.getViewport({ scale: width / sizes[number - 1].width });
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 4000 / Math.max(viewport.width, viewport.height));
      const pixels = page.getViewport({ scale: viewport.scale * ratio });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(pixels.width);
      canvas.height = Math.ceil(pixels.height);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      canvas.setAttribute("aria-label", tr(`PDF 第 ${number} 页`, `PDF page ${number}`));
      const text = document.createElement("div");
      text.className = "paper-text textLayer";
      element.style.setProperty("--total-scale-factor", String(viewport.scale));
      entry.render = page.render({ canvas, viewport: pixels, annotationMode: AnnotationMode.DISABLE });
      await entry.render.promise;
      if (disposed || drawn.get(number) !== entry) return;
      const links = document.createElement("div");
      links.className = "paper-links";
      element.replaceChildren(canvas, text, links);
      element.classList.add("drawn");
      void addLinks(number, page, viewport, links, entry);
      entry.text = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport });
      await entry.text.render();
    } catch (error) {
      if (error?.name !== "RenderingCancelledException" && drawn.get(number) === entry) drawn.delete(number);
    }
  }

  /** The PDF's link annotations of a drawn page, as positioned links over the canvas. */
  async function addLinks(number, page, viewport, layer, entry) {
    let annotations;
    try { annotations = await page.getAnnotations({ intent: "display" }); } catch { return; }
    if (disposed || drawn.get(number) !== entry) return;
    for (const annotation of annotations) {
      if (annotation.subtype !== "Link" || !annotation.rect) continue;
      const url = typeof annotation.url === "string" && /^(https?:|mailto:)/i.test(annotation.url) ? annotation.url : null;
      const dest = annotation.dest ?? null;
      if (!url && dest == null) continue;
      // pdf.js 6 has no convertToViewportRectangle: convert the two corners.
      const [x1, y1] = viewport.convertToViewportPoint(annotation.rect[0], annotation.rect[1]);
      const [x2, y2] = viewport.convertToViewportPoint(annotation.rect[2], annotation.rect[3]);
      const link = document.createElement("a");
      link.className = "paper-link";
      link.style.left = `${Math.min(x1, x2)}px`;
      link.style.top = `${Math.min(y1, y2)}px`;
      link.style.width = `${Math.abs(x2 - x1)}px`;
      link.style.height = `${Math.abs(y2 - y1)}px`;
      if (url) {
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = url;
      } else {
        link.href = "#";
        link.classList.add("internal");
        listen(link, "click", event => { event.preventDefault(); void follow(dest); });
        listen(link, "mouseenter", async () => {
          const target = await resolve(dest);
          if (target) link.title = tr(`跳到第 ${target.page} 页`, `Go to page ${target.page}`);
        }, { once: true });
      }
      layer.append(link);
    }
  }

  /** Page and height (PDF units, from the bottom) of a destination inside the document. */
  async function resolve(dest) {
    try {
      const explicit = typeof dest === "string" ? await pdf.getDestination(dest) : dest;
      if (!Array.isArray(explicit)) return null;
      const [ref, mode, ...args] = explicit;
      const index = ref && typeof ref === "object" ? await pdf.getPageIndex(ref) : Number.isInteger(ref) ? ref : null;
      if (index == null || index < 0 || index >= sizes.length) return null;
      const name = mode?.name;
      const top = name === "XYZ" ? args[1] : name === "FitH" || name === "FitBH" ? args[0] : name === "FitR" ? args[3] : null;
      return { page: index + 1, top: typeof top === "number" ? top : null };
    } catch {
      return null;
    }
  }

  function showReturn() {
    const button = q("[data-back]");
    const last = returns.at(-1);
    button.hidden = !last;
    if (last) button.textContent = tr(`← 回到第 ${last.page} 页`, `← Back to p. ${last.page}`);
  }

  async function follow(dest) {
    const target = await resolve(dest);
    if (!target || disposed) return;
    let offset = 0;
    if (target.top != null) {
      const page = await pdf.getPage(target.page);
      const viewport = page.getViewport({ scale: pageWidth() / sizes[target.page - 1].width });
      offset = Math.max(0, viewport.convertToViewportPoint(0, target.top)[1]);
    }
    if (disposed) return;
    returns.push({ top: scroller.scrollTop, page: current });
    showReturn();
    programmatic = Date.now();
    scroller.scrollTo({ top: pageElement(target.page).offsetTop + offset - 24, behavior: "smooth" });
    setCurrent(target.page);
  }

  // Pages are drawn when they come near the visible part of the column.
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) void draw(Number(entry.target.dataset.page));
  }, { root: scroller, rootMargin: "800px 0px" });

  /** The page whose area covers the upper third of the visible part of the column. */
  function pageInView() {
    const mark = scroller.scrollTop + scroller.clientHeight / 3;
    let low = 1, high = sizes.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (pageElement(middle).offsetTop <= mark) low = middle; else high = middle - 1;
    }
    return low;
  }

  function setCurrent(number, report = true) {
    if (number === current) return;
    current = number;
    input.value = String(number);
    q("[data-prev]").disabled = number <= 1;
    q("[data-next]").disabled = number >= sizes.length;
    if (report) onPage?.(number);
  }

  function goTo(number, smooth = false) {
    if (!pdf) { initialPage = number; return; }
    const target = Math.min(Math.max(1, Number(number) || 1), sizes.length);
    programmatic = Date.now();
    scroller.scrollTo({ top: pageElement(target).offsetTop - 12, behavior: smooth ? "smooth" : "auto" });
    setCurrent(target);
  }

  listen(scroller, "scroll", () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (pdf && Date.now() - programmatic > 120) setCurrent(pageInView());
    });
  }, { passive: true });
  listen(q("[data-prev]"), "click", () => goTo(current - 1, true));
  listen(q("[data-next]"), "click", () => goTo(current + 1, true));
  listen(input, "change", () => goTo(Number(input.value)));
  listen(q("[data-zoom]"), "change", event => {
    const keep = current;
    zoom = Number(event.target.value);
    layout();
    goTo(keep);
    for (const element of column.children) if (element.classList.contains("drawn")) void draw(Number(element.dataset.page));
  });
  listen(q("[data-original]"), "click", () => onOriginal?.(current || 1));
  listen(q("[data-back]"), "click", () => {
    const last = returns.pop();
    showReturn();
    if (!last) return;
    programmatic = Date.now();
    scroller.scrollTo({ top: last.top, behavior: "smooth" });
    setCurrent(last.page);
  });
  const resize = new ResizeObserver(() => {
    if (!pdf || scroller.clientWidth === observedWidth) return;
    observedWidth = scroller.clientWidth;
    const keep = current;
    layout();
    goTo(keep);
  });
  resize.observe(scroller);

  void (async () => {
    try {
      const response = await fetch(url, { credentials: "same-origin", signal: controller.signal });
      if (!response.ok) throw Error("unavailable");
      const bytes = await response.arrayBuffer();
      if (disposed) return;
      port = new LocalPdfWorker();
      worker = new PDFWorker({ port });
      task = getDocument({ data: new Uint8Array(bytes), worker, useWorkerFetch: false, BinaryDataFactory: LocalPdfDataFactory, useWasm: false, enableXfa: false, maxImageSize: 16_000_000, canvasMaxAreaInBytes: 64 * 1024 * 1024, verbosity: 0 });
      pdf = await task.promise;
      if (disposed) return;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        if (disposed) return;
        const { width, height } = page.getViewport({ scale: 1 });
        sizes.push({ width, height });
      }
      q("[data-count]").textContent = String(pdf.numPages);
      input.max = String(pdf.numPages);
      column.innerHTML = sizes.map((_, index) => `<div class="paper-page" data-page="${index + 1}"><span class="paper-page-number">${index + 1}</span></div>`).join("");
      observedWidth = scroller.clientWidth;
      layout();
      for (const element of column.children) visible.observe(element);
      status.hidden = true;
      goTo(initialPage);
    } catch (error) {
      if (!disposed && error?.name !== "AbortError") fail(tr("PDF 暂时无法显示，可以用浏览器阅读器打开。", "The PDF cannot be shown here; open it in the browser's viewer instead."));
    }
  })();

  return {
    goTo: number => goTo(number, true),
    get page() { return current; },
    destroy() {
      disposed = true;
      controller.abort();
      visible.disconnect();
      resize.disconnect();
      cancelAnimationFrame(scrollFrame);
      for (const entry of drawn.values()) { entry.render?.cancel(); entry.text?.cancel(); }
      void Promise.resolve(task?.destroy()).catch(() => {}).finally(() => { worker?.destroy(); port?.terminate(); });
    },
  };
}
