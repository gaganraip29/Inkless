// plan.md Phase 5: "one icon on every screen — the microphone". The pages reused from the classic interface
// (Records, People, Overview, Settings, the correction forms) carry emoji and arrow glyphs in their text.
// Inside the single-mic interface those glyphs are removed from text nodes (and from accessible names),
// leaving the words. React keeps owning the nodes: we only rewrite their text, never add or remove nodes.
import { useLayoutEffect, type RefObject } from "react";
import { hasIcon, stripIcons } from "../lib/shell";

const ATTRS = ["aria-label", "title", "placeholder"];

function cleanText(n: Text) {
  const v = n.nodeValue;
  if (!v || !hasIcon(v)) return;
  let next = stripIcons(v);
  // A button or link that was only a glyph ("✕") gets its accessible name as visible text instead.
  if (!next.trim()) {
    const host = n.parentElement?.closest("button, a");
    if (host && !(host.textContent ?? "").replace(v, "").trim()) next = host.getAttribute("aria-label") ?? "";
  }
  n.nodeValue = next;
}
function cleanEl(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v && hasIcon(v)) el.setAttribute(a, stripIcons(v).trim());
  }
}
function cleanTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return cleanText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (el.closest("[data-keep-icon]")) return;
  cleanEl(el);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === Node.ELEMENT_NODE && (n as Element).hasAttribute("data-keep-icon") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) cleanText(n as Text);
    else cleanEl(n as Element);
  }
}

export function useIconFilter(ref: RefObject<HTMLElement>) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    cleanTree(root);
    const mo = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") cleanText(m.target as Text);
        else if (m.type === "attributes") cleanEl(m.target as Element);
        else m.addedNodes.forEach(cleanTree);
      }
    });
    mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return () => mo.disconnect();
  }, [ref]);
}
