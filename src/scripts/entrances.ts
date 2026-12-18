const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const easing = "cubic-bezier(0.33, 0, 0.2, 1)";

// Split text nodes only while the heading enters. Keep links, line breaks and
// highlighted phrases in place, and leave whitespace to the browser.
function revealHeading(heading: HTMLElement, delay: number) {
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  const words: HTMLElement[] = [];
  for (const node of nodes) {
    const text = node.textContent ?? "";
    if (!text.trim()) continue;
    const fragment = document.createDocumentFragment();
    const parts = text.split(/(\s+)/);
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

  const step = Math.min(125, 580 / Math.max(1, words.length - 1));
  return words.map((word, i) => {
    const animation = word.animate(
      [{ opacity: 0, filter: "blur(10px)" }, { opacity: 1, filter: "blur(0)" }],
      { duration: 950, delay: delay + i * step, easing, fill: "backwards" },
    );
    animation.onfinish = animation.oncancel = () => word.replaceWith(...word.childNodes);
    return animation;
  });
}

function enter(target: HTMLElement, delay: number) {
  const isPost = target.matches(".post-card");
  const animations = target.matches("h1")
    ? revealHeading(target, delay)
    : [target.animate(
        isPost
          ? [{ opacity: 0.55 }, { opacity: 1 }]
          : [{ opacity: 0.15, translate: "0 12px" }, { opacity: 1, translate: "0 0" }],
        { duration: isPost ? 320 : 800, delay: isPost ? 0 : delay, easing, fill: "backwards" },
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
    ".home-hero h1", ".about-shell .hero h1",
    ".project-card", ".about-shell .project-folder", ".post-card",
  ];
  document.querySelectorAll(sections.join(",")).forEach(element => {
    if (!element.closest(".archive-window")) observer.observe(element);
  });
  motion.addEventListener("change", () => observer.disconnect(), { once: true });
}
