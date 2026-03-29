const STORAGE_KEY = "kitchen-diagram-items";
const EXPORT_VERSION = 1;

const initialItems = [
  { id: "cubiertos", label: "Cubiertos", frequency: "daily", location: "slot-6-top" },
  { id: "platos-llanos", label: "Platos llanos", frequency: "daily", location: "slot-8-bottom" },
  { id: "boles", label: "Boles", frequency: "regular", location: "slot-8-middle" },
  { id: "vasos", label: "Vasos", frequency: "daily", location: "slot-15" },
  { id: "tazas", label: "Tazas", frequency: "daily", location: "slot-14" },
  { id: "tuppers", label: "Tuppers", frequency: "regular", location: "slot-5-cabinet" },
  { id: "ollas", label: "Ollas", frequency: "regular", location: "slot-12-drawer-bottom" },
  { id: "sartenes", label: "Sartenes", frequency: "regular", location: "slot-12-drawer-top" },
  { id: "bandejas-horno", label: "Bandejas horno", frequency: "occasional", location: "slot-12-top" },
  { id: "conservas", label: "Conservas", frequency: "occasional", location: "slot-16" },
  { id: "especias", label: "Especias", frequency: "daily", location: "slot-5-drawer" },
  { id: "tablas-cortar", label: "Tablas", frequency: "regular", location: "unassigned" },
  { id: "papel-aluminio", label: "Papel / film", frequency: "regular", location: "unassigned" },
  { id: "copas", label: "Copas", frequency: "occasional", location: "unassigned" }
];

const frequencyMeta = {
  daily: { label: "Diario", rank: 3 },
  regular: { label: "Habitual", rank: 2 },
  occasional: { label: "Ocasional", rank: 1 },
  none: { label: "Sin nivel", rank: 0 }
};

let items = [];
let draggedItemId = null;

const statusMessage = document.getElementById("status-message");
const trayCount = document.getElementById("tray-count");
const addItemForm = document.getElementById("add-item-form");
const itemNameInput = document.getElementById("item-name");
const itemFrequencySelect = document.getElementById("item-frequency");
const exportJsonButton = document.getElementById("export-json");
const importJsonInput = document.getElementById("import-json-input");

function cloneInitialItems() {
  return initialItems.map((item) => ({ ...item }));
}

function getValidSlotIds() {
  return new Set(
    Array.from(document.querySelectorAll(".storage-slot"), (slot) => slot.dataset.slotId)
  );
}

function saveItems() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    formatStatus("No se ha podido guardar el estado local de la cocina.");
  }
}

function isValidItemShape(item) {
  return item
    && typeof item.id === "string"
    && typeof item.label === "string"
    && typeof item.location === "string"
    && Object.prototype.hasOwnProperty.call(frequencyMeta, item.frequency);
}

function isValidImportedItem(item, validSlotIds) {
  return isValidItemShape(item)
    && item.label.trim().length > 0
    && validSlotIds.has(item.location);
}

function loadItems() {
  try {
    const savedItems = localStorage.getItem(STORAGE_KEY);
    if (!savedItems) return cloneInitialItems();

    const parsedItems = JSON.parse(savedItems);
    const validSlotIds = getValidSlotIds();
    if (!Array.isArray(parsedItems) || !parsedItems.every((item) => isValidImportedItem(item, validSlotIds))) {
      return cloneInitialItems();
    }

    return parsedItems.map((item) => ({
      id: item.id,
      label: normalizeLabel(item.label),
      frequency: item.frequency,
      location: item.location
    }));
  } catch (error) {
    return cloneInitialItems();
  }
}

function normalizeLabel(label) {
  return label.trim().replace(/\s+/g, " ");
}

function slugifyLabel(label) {
  return normalizeLabel(label)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function createItemId(label) {
  const baseId = slugifyLabel(label) || "objeto";
  return `${baseId}-${Date.now()}`;
}

function createExportPayload() {
  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    items
  };
}

function downloadJsonFile(filename, content) {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function buildExportFilename() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `kitchen-diagram-${timestamp}.json`;
}

function getItemById(itemId) {
  return items.find((item) => item.id === itemId);
}

function getSlotFrequency(slot) {
  return slot?.dataset?.frequency ?? "none";
}

function isSuboptimalPlacement(item, slot) {
  const itemRank = frequencyMeta[item.frequency]?.rank ?? 0;
  const slotRank = frequencyMeta[getSlotFrequency(slot)]?.rank ?? 0;
  return slotRank > 0 && itemRank > slotRank;
}

function isRecommendedPlacement(item, slot) {
  const itemRank = frequencyMeta[item.frequency]?.rank ?? 0;
  const slotRank = frequencyMeta[getSlotFrequency(slot)]?.rank ?? 0;
  return slotRank > 0 && itemRank <= slotRank;
}

function formatStatus(message) {
  statusMessage.textContent = message;
}

function clearSlotStates() {
  document.querySelectorAll(".storage-slot").forEach((slot) => {
    slot.classList.remove("is-over", "is-recommended", "is-suboptimal");
  });
}

function createItemTag(item, slot) {
  const itemElement = document.createElement("button");
  itemElement.type = "button";
  itemElement.className = `item-tag item-tag--${item.frequency}`;
  itemElement.draggable = true;
  itemElement.dataset.itemId = item.id;
  itemElement.setAttribute("aria-grabbed", "false");
  itemElement.title = `${item.label} · ${frequencyMeta[item.frequency].label}`;

  if (slot && isSuboptimalPlacement(item, slot)) {
    itemElement.classList.add("is-suboptimal");
  }

  itemElement.innerHTML = `
    <span class="item-tag__label">${item.label}</span>
  `;

  itemElement.addEventListener("dragstart", handleDragStart);
  itemElement.addEventListener("dragend", handleDragEnd);

  return itemElement;
}

function renderItems() {
  document.querySelectorAll(".slot-items").forEach((container) => {
    container.innerHTML = "";
  });

  items.forEach((item) => {
    const slot = document.querySelector(`.storage-slot[data-slot-id="${item.location}"]`);
    const container = slot?.querySelector(".slot-items");

    if (!container) return;

    container.appendChild(createItemTag(item, slot));
  });

  const unassignedCount = items.filter((item) => item.location === "unassigned").length;
  trayCount.textContent = `${unassignedCount} ${unassignedCount === 1 ? "objeto" : "objetos"}`;
}

function updateItemLocation(itemId, slotId) {
  const item = getItemById(itemId);
  if (!item) return;

  item.location = slotId;
  saveItems();
}

function addItem(label, frequency) {
  const normalizedLabel = normalizeLabel(label);
  if (!normalizedLabel) {
    formatStatus("Escribe un nombre para crear el objeto.");
    return false;
  }

  const hasDuplicateLabel = items.some(
    (item) => item.label.toLowerCase() === normalizedLabel.toLowerCase()
  );

  if (hasDuplicateLabel) {
    formatStatus(`"${normalizedLabel}" ya existe. Usa otro nombre para distinguirlo.`);
    return false;
  }

  items.push({
    id: createItemId(normalizedLabel),
    label: normalizedLabel,
    frequency,
    location: "unassigned"
  });

  saveItems();
  renderItems();
  formatStatus(
    `Has añadido "${normalizedLabel}" como objeto de uso ${frequencyMeta[frequency].label.toLowerCase()}.`
  );
  return true;
}

function exportItemsToJson() {
  const payload = createExportPayload();
  downloadJsonFile(buildExportFilename(), JSON.stringify(payload, null, 2));
  formatStatus("Exportación completada. Se ha descargado un JSON con la distribución actual.");
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("read-error"));
    reader.readAsText(file);
  });
}

function extractImportedItems(parsedContent) {
  if (Array.isArray(parsedContent)) return parsedContent;
  if (parsedContent && Array.isArray(parsedContent.items)) return parsedContent.items;
  return null;
}

function importItemsFromText(fileText) {
  let parsedContent;

  try {
    parsedContent = JSON.parse(fileText);
  } catch (error) {
    formatStatus("JSON mal formado. Revisa el archivo e inténtalo de nuevo.");
    return false;
  }

  const importedItems = extractImportedItems(parsedContent);
  if (!importedItems) {
    formatStatus("Archivo inválido. Debe incluir una lista de objetos compatible.");
    return false;
  }

  const validSlotIds = getValidSlotIds();
  const hasInvalidItems = !importedItems.every((item) => isValidImportedItem(item, validSlotIds));
  if (hasInvalidItems) {
    formatStatus("Archivo inválido. Hay objetos con frecuencia o ubicación no válidas.");
    return false;
  }

  items = importedItems.map((item) => ({
    id: item.id,
    label: normalizeLabel(item.label),
    frequency: item.frequency,
    location: item.location
  }));

  saveItems();
  renderItems();
  formatStatus("Importación completada. Se ha cargado la distribución del archivo.");
  return true;
}

function handleDragStart(event) {
  const itemId = event.currentTarget.dataset.itemId;
  const item = getItemById(itemId);

  draggedItemId = itemId;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", itemId);
  event.currentTarget.classList.add("is-dragging");
  event.currentTarget.setAttribute("aria-grabbed", "true");

  formatStatus(`Moviendo "${item.label}". Su frecuencia es ${frequencyMeta[item.frequency].label.toLowerCase()}.`);
}

function handleDragEnd(event) {
  event.currentTarget.classList.remove("is-dragging");
  event.currentTarget.setAttribute("aria-grabbed", "false");
  draggedItemId = null;
  clearSlotStates();
}

function handleDragOver(event) {
  event.preventDefault();

  const slot = event.currentTarget;
  const item = getItemById(draggedItemId);
  if (!item) return;

  slot.classList.add("is-over");
  slot.classList.toggle("is-suboptimal", isSuboptimalPlacement(item, slot));
  slot.classList.toggle("is-recommended", isRecommendedPlacement(item, slot));
}

function handleDragLeave(event) {
  const slot = event.currentTarget;
  slot.classList.remove("is-over", "is-recommended", "is-suboptimal");
}

function handleDrop(event) {
  event.preventDefault();

  const slot = event.currentTarget;
  const itemId = event.dataTransfer.getData("text/plain") || draggedItemId;
  const item = getItemById(itemId);

  if (!item) return;

  updateItemLocation(itemId, slot.dataset.slotId);
  renderItems();
  clearSlotStates();

  const slotLabel = slot.dataset.slotLabel;
  const placementMessage = isSuboptimalPlacement(item, slot)
    ? `Has movido "${item.label}" a ${slotLabel}. Funciona, pero no es la ubicación más cómoda para un objeto de uso ${frequencyMeta[item.frequency].label.toLowerCase()}.`
    : `Has movido "${item.label}" a ${slotLabel}.`;

  formatStatus(placementMessage);
}

function handleAddItemSubmit(event) {
  event.preventDefault();

  const wasAdded = addItem(itemNameInput.value, itemFrequencySelect.value);
  if (!wasAdded) return;

  addItemForm.reset();
  itemFrequencySelect.value = "daily";
  itemNameInput.focus();
}

async function handleImportJsonChange(event) {
  const [file] = event.target.files;
  if (!file) return;

  const isJsonFile = file.type === "application/json" || file.name.toLowerCase().endsWith(".json");
  if (!isJsonFile) {
    formatStatus("Archivo inválido. Selecciona un archivo JSON.");
    importJsonInput.value = "";
    return;
  }

  try {
    const fileText = await readFileAsText(file);
    importItemsFromText(fileText);
  } catch (error) {
    formatStatus("No se ha podido leer el archivo seleccionado.");
  } finally {
    importJsonInput.value = "";
  }
}

function setupSlots() {
  document.querySelectorAll(".storage-slot").forEach((slot) => {
    slot.addEventListener("dragover", handleDragOver);
    slot.addEventListener("dragleave", handleDragLeave);
    slot.addEventListener("drop", handleDrop);
  });
}

function setupForm() {
  addItemForm.addEventListener("submit", handleAddItemSubmit);
}

function setupImportExport() {
  exportJsonButton.addEventListener("click", exportItemsToJson);
  importJsonInput.addEventListener("change", handleImportJsonChange);
}

function init() {
  items = loadItems();
  setupSlots();
  setupForm();
  setupImportExport();
  renderItems();
}

init();
