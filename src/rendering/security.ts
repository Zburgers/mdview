import DOMPurify from "dompurify";

const allowedDataImagePattern =
  /^data:image\/(?:avif|bmp|gif|jpe?g|png|webp|x-icon|vnd\.microsoft\.icon)(?:;|,)/i;

// Raw HTML may only use classes the renderer itself emits. Otherwise a document
// could borrow the app's own dialog or toolbar styling to imitate its interface.
const rendererClassPattern =
  /^(?:hljs(?:$|-)|language-|callout(?:$|-)|math-(?:inline|block)$|footnote|front-matter$|markdown-blank-line$|task-list-item$|wikilink$|sr-only$|[a-z]+_{1,2}$)/;

export function sanitizeMarkdownHtml(html: string, markerPrefixes: readonly string[] = []): string {
  const sanitized = DOMPurify.sanitize(keepNamedAnchors(html), {
    ALLOWED_TAGS: [
      "a", "abbr", "b", "blockquote", "br", "caption", "cite", "code", "col", "colgroup", "dd", "del", "details", "dfn",
      "div", "dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "input",
      "ins", "kbd", "li", "mark", "ol", "p", "pre", "q", "rp", "rt", "ruby", "s", "samp", "section", "small", "span",
      "strike", "strong", "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
      "var", "wbr"
    ],
    ALLOWED_ATTR: [
      "align", "alt", "aria-describedby", "aria-label", "checked", "class", "colspan", "data-anchor", "data-block",
      "data-callout", "data-fold", "data-footnote-backref", "data-footnote-ref", "data-footnotes", "data-heading",
      "data-language", "data-line", "data-math", "data-wikilink", "disabled", "height", "href", "id", "open", "rel",
      "reversed", "rowspan", "scope", "span", "src", "start", "title", "type", "valign", "value", "width"
    ],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "audio", "video", "source"],
    ADD_ATTR: ["target"]
  });
  const document = new DOMParser().parseFromString(sanitized, "text/html");
  document.querySelectorAll("[id]").forEach((element) => {
    if (!isMarkedFootnoteId(element)) element.removeAttribute("id");
  });
  document.querySelectorAll("[class]").forEach((element) => {
    for (const name of Array.from(element.classList)) {
      if (!rendererClassPattern.test(name) && !markerPrefixes.some((prefix) => name.startsWith(prefix))) element.classList.remove(name);
    }
    if (element.classList.length === 0) element.removeAttribute("class");
  });
  document.querySelectorAll("[width], [height]").forEach((element) => {
    for (const name of ["width", "height"]) {
      const value = element.getAttribute(name);
      if (value !== null && !/^\d{1,5}(?:px|%)?$/.test(value.trim())) element.removeAttribute(name);
    }
  });
  return document.body.innerHTML;
}

/** Keeps `<a name>` and `id` link targets as inert data, without real document IDs. */
function keepNamedAnchors(html: string): string {
  if (!/<[a-z][^>]*\s(?:id|name)\s*=/i.test(html)) return html;
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("[data-anchor]").forEach((element) => element.removeAttribute("data-anchor"));
  document.querySelectorAll("[id], a[name]").forEach((element) => {
    const name = element.getAttribute("id") || element.getAttribute("name");
    if (name && !isMarkedFootnoteId(element)) element.setAttribute("data-anchor", name);
  });
  return document.body.innerHTML;
}

function isMarkedFootnoteId(element: Element): boolean {
  const id = element.getAttribute("id") ?? "";
  if (element.matches("section.footnotes[data-footnotes] h2.sr-only#footnote-label")) return true;
  if (element.matches("section.footnotes[data-footnotes] ol > li[id]") && /^footnote-[\w%-]+$/.test(id)) return true;
  return element.matches('a[id][href^="#footnote-"]') && /^footnote-ref-[\w%-]+$/.test(id);
}

export function sanitizeKaTeXHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["span"],
    ALLOWED_ATTR: ["aria-hidden", "class", "style", "title"],
    ALLOW_DATA_ATTR: false
  });
}

export function applyPreviewElementPolicy(html: string, allowRemoteImages: boolean): string {
  const document = new DOMParser().parseFromString(html, "text/html");

  document.querySelectorAll("a[href]").forEach((anchor) => {
    anchor.setAttribute("rel", "noreferrer");
  });

  document.querySelectorAll("input").forEach((input) => {
    const isDisabledCheckbox =
      input.getAttribute("type")?.toLowerCase() === "checkbox" && input.hasAttribute("disabled");
    if (!isDisabledCheckbox) input.remove();
  });

  document.querySelectorAll("img[src]").forEach((image) => {
    const originalSrc = image.getAttribute("src");
    if (!originalSrc) return;
    const src = originalSrc.trim();
    if (!src) {
      markImageSourceBlocked(image);
      return;
    }
    if (src !== originalSrc) image.setAttribute("src", src);
    if (src.startsWith("//")) {
      if (allowRemoteImages) image.setAttribute("src", `https:${src}`);
      else markImageSourceBlocked(image);
      return;
    }
    if (!isAllowedImageSource(src, allowRemoteImages, true)) markImageSourceBlocked(image);
  });

  return document.body.innerHTML;
}

function isAllowedImageSource(src: string, allowRemoteImages: boolean, allowRelative: boolean): boolean {
  if (!src) return false;
  try {
    const url = new URL(src);
    if (url.protocol === "http:" || url.protocol === "https:") return allowRemoteImages;
    if (url.protocol === "data:") return allowedDataImagePattern.test(src);
    return url.protocol === "blob:";
  } catch {
    return allowRelative;
  }
}

function markImageSourceBlocked(image: Element): void {
  image.removeAttribute("src");
  image.classList.add("blocked-image-source");
  image.setAttribute("title", "Image source blocked by mdview");
}
