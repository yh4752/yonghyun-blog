const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const easing = "cubic-bezier(0.33, 0, 0.2, 1)";

// Split text nodes only while the heading enters. Keep links, line breaks and
// highlighted phrases in place, and leave whitespace to the browser.
function revealHeading(heading: HTMLElement, delay: number) {
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  const words: HTMLElement[] = [];
  const primary = heading.tagName === "H1";
  for (const node of nodes) {
    const text = node.textContent ?? "";
    if (!text.trim()) continue;
    const fragment = document.createDocumentFragment();
    const parts = primary && /^[가-힣]{2,6}$/.test(text.trim())
      ? Array.from(text)
      : text.split(/(\s+)/);
    for (const part of parts) {
      if (!part.trim()) {
        fragment.append(part);
        continue;
      }
      const word = document.createElement("span");
      word.textContent = part;
      fragment.append(word);
      words.push(word);
    }
    node.parentNode!.replaceChild(fragment, node);
  }

  const step = Math.min(primary ? 125 : 85, (primary ? 580 : 320) / Math.max(1, words.length - 1));
  return words.map((word, i) => {
    const animation = word.animate(
      [{ opacity: 0, filter: primary ? "blur(10px)" : "blur(5px)" }, { opacity: 1, filter: "blur(0)" }],
      { duration: primary ? 950 : 750, delay: delay + i * step, easing, fill: "backwards" },
    );
    animation.onfinish = animation.oncancel = () => word.replaceWith(...word.childNodes);
    return animation;
  });
}

function enter(target: HTMLElement, delay: number) {
  const animations = target.matches("h1, h2, h3, .fname")
    ? revealHeading(target, delay)
    : [target.animate(
        [{ opacity: 0.1, translate: "0 16px" }, { opacity: 1, translate: "0 0" }],
        { duration: 950, delay, easing, fill: "backwards" },
      )];

  const showNow = () => animations.forEach(animation => animation.cancel());
  target.addEventListener("focusin", showNow);
  motion.addEventListener("change", showNow);
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    target.removeEventListener("focusin", showNow);
    motion.removeEventListener("change", showNow);
  });
}

if (motion.matches && "IntersectionObserver" in window && "animate" in Element.prototype) {
  const observer = new IntersectionObserver(entries => {
    let order = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (!(target instanceof HTMLElement) || target.matches(":focus-within, :target")) continue;
      enter(target, Math.min(order++, 3) * 100);
    }
  });

  const sections = [
    "main h1:not(.prose h1)", "main h2", "main h3", ".fname",
    ".intro .kicker", ".intro .support", ".intro .meta",
    ".page-header > p", ".page-header > span", ".project-card", ".project-hero > span",
    ".post-card", ".post-header > p", ".post-nav", ".related-posts",
    ".about-shell .kicker", ".about-shell .lede", ".about-shell .prose > p",
    ".about-shell .fact", ".about-shell .note p", ".about-shell .stack-card",
    ".about-shell .project-folder", ".about-shell .contact-row",
  ];
  document.querySelectorAll(sections.join(",")).forEach(element => observer.observe(element));
  motion.addEventListener("change", () => observer.disconnect(), { once: true });
}
