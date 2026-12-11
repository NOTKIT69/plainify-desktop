const toggle = document.getElementById("toggle");
const stateTitle = document.getElementById("stateTitle");
const stateDescription = document.getElementById("stateDescription");
const stateIcon = document.getElementById("stateIcon");

function renderStatus(data) {
  toggle.checked = data.enabled;
  stateTitle.textContent = data.enabled ? "Automatic cleaning is ON" : "Automatic cleaning is paused";
  stateDescription.textContent = data.enabled
    ? "Copy formatted text from any app. Plainify cleans it in the background."
    : "Clipboard monitoring is paused. Turn it on to clean copied rich text.";
  stateIcon.textContent = data.enabled ? "✓" : "Ⅱ";
  document.getElementById("cleanCount").textContent = data.cleaningCount.toLocaleString();
  document.getElementById("lastCleaned").textContent = data.lastCleanedAt || "—";
  document.getElementById("backgroundStatus").textContent = data.enabled ? "RUNNING" : "PAUSED";
}
toggle.addEventListener("change", async () => {
  const result = await window.plainify.setEnabled(toggle.checked);
  renderStatus({ ...await window.plainify.getStatus(), ...result });
});
window.plainify.onStatus(renderStatus);
window.plainify.getStatus().then(renderStatus);