// Tag plain prose when React creates it, not by rewriting hydrated DOM nodes.
// Both server render and client use this exact transform. Controls and SVG stay intact.
import { jsx as element, jsxs as elements, Fragment } from "react/jsx-runtime";
export { Fragment };
const prose = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "li",
  "td",
  "th",
  "dd",
  "dt",
  "strong",
  "b",
  "em",
  "blockquote",
]);
function decorate(child) {
  if (typeof child !== "string") return child;
  return globalThis.StudyTerms.split(child, (entry, word, offset) =>
    element(
      "span",
      {
        "data-term": entry.term,
        tabIndex: 0,
        role: "button",
        "aria-haspopup": "dialog",
        children: word,
      },
      "term-" + offset,
    ),
  );
}
function render(create) {
  return (type, props, key) => {
    if (
      globalThis.StudyTerms &&
      (prose.has(type) ||
        (type === "div" &&
          /^(row-title|callout-body|callout-lead|text|sec-caption)$/.test(
            props.className,
          )))
    ) {
      const c = props.children;
      const children = Array.isArray(c) ? c.map(decorate) : decorate(c);
      if (children !== c) props = { ...props, children };
    }
    return create(type, props, key);
  };
}
export const jsx = render(element);
export const jsxs = render(elements);
