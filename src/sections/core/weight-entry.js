function isWeightEntryKey(key = "") {
  const name = String(key).replace(/[^a-z]/gi, "").toLowerCase();
  if (/(rate|price|amount|percent|percentage|pct|mode|type|code|name|date|id)$/.test(name)) return false;
  return /(?:weight|wght|wgt|wt)$/.test(name) || /^(opening|closing|total)?(gross|stone|net)(add|less)?$/.test(name) || ["gross","stone","net","wastage","wstage","wstn","lessweight","mudless","carat","caratcent","dmdcarat","diamondwtcent","colourstonewt","colorstonewt","dmdwgt","diamondwgt","pure","fine","shortage"].includes(name);
}

function formatWeightEntry(input) {
  if (!input || input.tagName !== "INPUT" || ["checkbox","radio","date","password","hidden"].includes(input.type)) return;
  const keys = [input.name, input.id, ...Object.values(input.dataset || {}), input.getAttribute("aria-label")];
  const label = input.closest("label")?.querySelector("span");
  if (label) keys.push(label.textContent);
  if (!keys.some(isWeightEntryKey)) return;
  const raw = String(input.value || "").trim();
  if (!raw || !/^[+-]?(?:[\d,]+(?:\.\d*)?|\.\d+)$/.test(raw)) return;
  const value = Number(raw.replace(/,/g, ""));
  if (Number.isFinite(value)) input.value = value.toFixed(4);
}

function setupWeightEntryFormatting() {
  document.querySelectorAll("input").forEach(input => {
    if (input !== document.activeElement) formatWeightEntry(input);
  });
  // Capture also covers inputs in dialogs inserted after the screen was rendered.
  if (!setupWeightEntryFormatting.bound) {
    document.addEventListener("blur", event => formatWeightEntry(event.target), true);
    setupWeightEntryFormatting.bound = true;
  }
}

