/* Runs before the page is drawn, so a chosen Light or Dark never flashes the other one first. */
try {
  const t = (JSON.parse(localStorage.getItem("ma-ui") || "{}").theme) || "system";
  if (t === "light" || t === "dark" || t === "vhs" || t === "crystal") document.documentElement.dataset.theme = t;
} catch (e) {}
