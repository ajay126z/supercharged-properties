/* Supercharged Properties — MIT. See LICENSE and NOTICE.md. */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  PropertiesView: () => PropertiesView,
  default: () => SuperchargedPropertiesPlugin
});
module.exports = __toCommonJS(main_exports);

// src/settings-tab.ts
var import_obsidian3 = require("obsidian");

// src/frontmatter-values.ts
var EMPTY = Object.freeze({ kind: "empty", text: "" });
var TRUE = Object.freeze({ kind: "boolean", text: "true" });
var FALSE = Object.freeze({ kind: "boolean", text: "false" });
function readPropertyValues(input) {
  switch (typeof input) {
    case "string": {
      const text = input.trim();
      return text ? [{ kind: "string", text }] : [EMPTY];
    }
    case "boolean":
      return input ? [TRUE] : [FALSE];
    case "number":
      return Number.isFinite(input) ? [{ kind: "number", text: String(input) }] : [];
    case "object":
      break;
    default:
      return [];
  }
  if (input === null) return [EMPTY];
  if (!Array.isArray(input)) return [];
  if (!input.length) return [EMPTY];
  return readList(input);
}
function readList(input) {
  const output = [];
  let items = input;
  let offset = 0;
  let parents;
  let ancestry;
  for (; ; ) {
    if (offset === items.length) {
      if (!parents?.length) break;
      ancestry?.delete(items);
      const parent = parents.pop();
      items = parent.items;
      offset = parent.offset;
      continue;
    }
    const item = items[offset++];
    switch (typeof item) {
      case "string": {
        const text = item.trim();
        if (text) output.push({ kind: "string", text });
        break;
      }
      case "number":
        if (Number.isFinite(item)) output.push({ kind: "number", text: String(item) });
        break;
      case "boolean":
        output.push(item ? TRUE : FALSE);
        break;
      case "object":
        if (item === null) {
          output.push(EMPTY);
          break;
        }
        if (!Array.isArray(item) || !item.length) break;
        parents ?? (parents = []);
        ancestry ?? (ancestry = /* @__PURE__ */ new Set([items]));
        if (!ancestry.has(item)) {
          parents.push({ items, offset });
          ancestry.add(item);
          items = item;
          offset = 0;
        }
        break;
    }
  }
  return output;
}

// src/index.ts
var fold = (text) => text.trim().normalize("NFC").toLowerCase();
var naturalCollator = new Intl.Collator(void 0, { numeric: true, sensitivity: "base" });
var natural = (a, b) => naturalCollator.compare(a, b);
var PropertyIndex = class _PropertyIndex {
  constructor() {
    this.properties = /* @__PURE__ */ new Map();
    this.memberships = /* @__PURE__ */ new Map();
  }
  remove(path) {
    for (const [key, values] of this.memberships.get(path) ?? []) {
      const property = this.properties.get(key);
      if (!property) continue;
      property.paths.delete(path);
      for (const value of values) {
        const node = property.values.get(value);
        node?.paths.delete(path);
        if (node?.paths.size === 0) property.values.delete(value);
      }
      if (!property.paths.size) this.properties.delete(key);
    }
    this.memberships.delete(path);
  }
  update(path, frontmatter) {
    this.remove(path);
    const membership = /* @__PURE__ */ new Map();
    this.memberships.set(path, membership);
    if (!frontmatter) return;
    for (const [rawKey, rawValue] of Object.entries(frontmatter)) {
      if (rawKey === "position") continue;
      const key = fold(rawKey);
      if (!key) continue;
      let property = this.properties.get(key);
      if (!property) {
        property = { id: key, label: rawKey, paths: /* @__PURE__ */ new Set(), values: /* @__PURE__ */ new Map() };
        this.properties.set(key, property);
      }
      property.paths.add(path);
      const values = membership.get(key) ?? /* @__PURE__ */ new Set();
      membership.set(key, values);
      for (const entry of readPropertyValues(rawValue)) {
        const id = JSON.stringify([entry.kind, fold(entry.text)]);
        let node = property.values.get(id);
        if (!node) {
          node = { id, label: entry.text || "(empty)", paths: /* @__PURE__ */ new Set() };
          property.values.set(id, node);
        }
        node.paths.add(path);
        values.add(id);
      }
    }
  }
  /** Includes successfully indexed notes with no properties, for missing-key filters. */
  indexedPaths() {
    return this.memberships.keys();
  }
  /** Distinct note paths represented by properties, including in a scoped index. */
  paths() {
    return new Set([...this.properties.values()].flatMap((property) => [...property.paths]));
  }
  /** Derive a read-only index for a note subset. Do not update the result. */
  scoped(paths, excludeKey) {
    const result = new _PropertyIndex();
    const intersect = (source) => new Set([...source].filter((path) => paths.has(path)));
    for (const [key, property] of this.properties) {
      if (typeof excludeKey === "string" ? key === excludeKey : excludeKey?.has(key)) continue;
      const propertyPaths = intersect(property.paths);
      if (!propertyPaths.size) continue;
      const values = /* @__PURE__ */ new Map();
      for (const [id, value] of property.values) {
        const valuePaths = intersect(value.paths);
        if (valuePaths.size) values.set(id, { ...value, paths: valuePaths });
      }
      result.properties.set(key, { ...property, paths: propertyPaths, values });
    }
    return result;
  }
};

// src/sorting.ts
var sortOptions = {
  name: "Property name (A to Z)",
  "name-desc": "Property name (Z to A)",
  count: "Frequency (high to low)",
  "count-asc": "Frequency (low to high)",
  manual: "Manual"
};
function sortOrder(value) {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(sortOptions, value) ? value : "name";
}
function sortNodes(nodes, order, name = (node) => node.label) {
  const keys = /* @__PURE__ */ new Map();
  const list = Array.from(nodes);
  for (const node of list) keys.set(node, order === "name" || order === "name-desc" || order === "manual" ? name(node) : node.label);
  return list.sort((a, b) => {
    const alphabetical = natural(keys.get(a), keys.get(b)) || a.id.localeCompare(b.id);
    if (order === "name-desc") return -alphabetical;
    if (order === "count") return b.paths.size - a.paths.size || alphabetical;
    if (order === "count-asc") return a.paths.size - b.paths.size || alphabetical;
    return alphabetical;
  });
}
function linkedValueSortKey(node, resolve) {
  const match = /^\[\[([^\]\n[]+)\]\]$/.exec(node.label.trim());
  if (!match) return node.label;
  const target = match[1].split("|", 1)[0].split(/[#^]/, 1)[0].trim();
  const source = [...node.paths].sort()[0] ?? "";
  const file = resolve(target, source);
  if (file) return file.basename;
  return target.slice(target.lastIndexOf("/") + 1).replace(/\.md$/i, "");
}

// src/property-rename.ts
function propertyNameError(name) {
  if (!name.trim()) return "Enter a property name.";
  if (/[\r\n]/.test(name) || name.includes(String.fromCharCode(0))) return "Property names cannot contain line breaks or null characters.";
  if (fold(name) === "position") return "The name position is reserved for metadata.";
  return void 0;
}
function matchingKeys(frontmatter, name) {
  return Object.keys(frontmatter).filter((key) => key !== "position" && fold(key) === fold(name));
}
function canRename(frontmatter, source, target) {
  const keys = matchingKeys(frontmatter, source);
  return !propertyNameError(target) && source !== target && keys.length === 1 && keys[0] === source && matchingKeys(frontmatter, target).every((key) => key === source);
}
function setOwnValue(frontmatter, key, value) {
  Object.defineProperty(frontmatter, key, { value, enumerable: true, writable: true, configurable: true });
}
function includeRenamedProperty(prefs, source, target) {
  const from = fold(source), to = fold(target);
  if (from === to) return;
  const include = (keys) => keys.some((key) => fold(key) === from) && !keys.some((key) => fold(key) === to) ? [...keys, to] : keys;
  if (prefs.scope) prefs.scope = include(prefs.scope);
  prefs.pinned = include(prefs.pinned);
  prefs.expanded = include(prefs.expanded);
  prefs.hidden = include(prefs.hidden.split("\n")).join("\n");
  const carryPins = (overrides) => {
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, from) && !Object.prototype.hasOwnProperty.call(overrides, to)) Object.defineProperty(overrides, to, { value: overrides[from], enumerable: true, configurable: true, writable: true });
  };
  const carryOrder = (order) => {
    if (!order || order.includes(to)) return;
    const index = order.indexOf(from);
    if (index >= 0) order.splice(index + 1, 0, to);
  };
  carryOrder(prefs.manualOrder);
  carryOrder(prefs.customOrder);
  carryPins(prefs.customPinOverrides);
  for (const profile of prefs.profiles) {
    profile.keys = include(profile.keys);
    carryPins(profile.pinOverrides);
    carryOrder(profile.order);
  }
}

// src/note-value-operations.ts
function textOnlyList(property) {
  return ["aliases", "cssclasses"].includes(fold(property));
}
function parseNoteNumber(text) {
  const value = text.trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) return void 0;
  const number = Number(value);
  if (!Number.isFinite(number) || Number.isInteger(number) && !Number.isSafeInteger(number)) return void 0;
  return number === 0 ? 0 : number;
}
function validNoteDate(text, withTime = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?)?$/.exec(text);
  if (!match || withTime !== (match[4] !== void 0)) return false;
  const [, yearText, monthText, dayText, hours, minutes, seconds] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1] && (!withTime || Number(hours) < 24 && Number(minutes) < 60 && Number(seconds ?? 0) < 60);
}
function noteEditError(edit, property) {
  if (edit.mode === "delete") return;
  if (edit.type === "list") {
    if (!["add", "remove"].includes(edit.mode) || !edit.values.length) return "Choose at least one list value.";
    if (edit.values.some((value) => typeof value === "string" ? !value.trim() || value.includes("\0") : typeof value !== "number" || !Number.isFinite(value))) return "Use nonblank text or finite numbers for list values.";
    if (textOnlyList(property) && edit.values.some((value) => typeof value !== "string")) return "Aliases and CSS classes require text list values.";
    return;
  }
  if (edit.mode !== "set") return "Choose a supported property operation.";
  if (edit.value === null) return;
  switch (edit.type) {
    case "text":
      return typeof edit.value === "string" && !!edit.value.trim() && !edit.value.includes("\0") ? void 0 : "Enter text or choose Set empty.";
    case "checkbox":
      return typeof edit.value === "boolean" ? void 0 : "Choose true, false, or Set empty.";
    case "number":
      return typeof edit.value === "number" && Number.isFinite(edit.value) && (!Number.isInteger(edit.value) || Number.isSafeInteger(edit.value)) ? void 0 : "Enter a finite number within the supported precision.";
    case "date":
      return typeof edit.value === "string" && validNoteDate(edit.value) ? void 0 : "Choose a valid date (YYYY-MM-DD).";
    case "datetime":
      return typeof edit.value === "string" && validNoteDate(edit.value, true) ? void 0 : "Choose a valid local date and time.";
  }
}
function transformNoteValue(original, edit, property) {
  const error = noteEditError(edit, property);
  if (error) return { error };
  if (edit.mode === "delete") return { remove: true };
  if (edit.type === "list") {
    const empty2 = original === null || original === "";
    if (!empty2 && (!Array.isArray(original) || !original.every((item) => typeof item === "string" || typeof item === "number" && Number.isFinite(item)))) return { error: "Only flat text/number lists or empty values are supported." };
    const items = empty2 ? [] : original;
    if (textOnlyList(property) && items.some((item) => typeof item !== "string")) return { error: "This property requires a text list." };
    if (edit.mode === "remove") return { value: empty2 ? original : items.filter((item) => !edit.values.includes(item)) };
    const result = [...items];
    for (const item of edit.values) if (!result.includes(item)) result.push(item);
    return { value: result };
  }
  const empty = original === null || original === "";
  const compatible = edit.type === "number" ? typeof original === "number" && Number.isFinite(original) : edit.type === "checkbox" ? typeof original === "boolean" : typeof original === "string";
  if (!empty && !compatible) return { error: `Stored value does not match the ${edit.type} property type.` };
  return { value: edit.value };
}

// src/bulk-properties.ts
var cloneBulkValue = (value) => structuredClone(value);
function sameBulkValue(a, b) {
  const seen = /* @__PURE__ */ new WeakMap();
  const equal = (left, right) => {
    if (Object.is(left, right)) return true;
    if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
    if (left instanceof Date || right instanceof Date) return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
    if (Array.isArray(left) !== Array.isArray(right)) return false;
    if (Array.isArray(left) && Array.isArray(right) && left.length !== right.length) return false;
    if (seen.get(left)?.has(right)) return true;
    const partners = seen.get(left) ?? /* @__PURE__ */ new WeakSet();
    partners.add(right);
    seen.set(left, partners);
    const x = left, y = right;
    const keys = Object.keys(x);
    return keys.length === Object.keys(y).length && keys.every((key) => Object.prototype.hasOwnProperty.call(y, key) && equal(x[key], y[key]));
  };
  return equal(a, b);
}
var isReserved = (key) => fold(key) === "position";
var isEmpty = (value) => value === void 0 || value === null || value === "" || Array.isArray(value) && value.length === 0;
function parseValue(type, raw, delimiter) {
  const text = raw.trim();
  if (type === "number") {
    const value = parseNoteNumber(text);
    return value === void 0 ? { ok: false, error: "Enter a number" } : { ok: true, value };
  }
  if (type === "checkbox")
    return ["true", "false"].includes(raw) ? { ok: true, value: raw === "true" } : { ok: false, error: "Choose checked or unchecked" };
  if (!text)
    return { ok: false, error: "Enter a value" };
  if (type === "list") {
    const values = [...new Set(raw.split(delimiter).map((item) => item.trim()).filter(Boolean))];
    const error2 = noteEditError({ type: "list", mode: "add", values }, "");
    return error2 ? { ok: false, error: values.length ? error2 : "Enter a value" } : { ok: true, value: values };
  }
  const error = noteEditError({ type, mode: "set", value: text }, "");
  return error ? { ok: false, error } : { ok: true, value: text };
}
function validateRows(rows2, delimiter) {
  const errors = /* @__PURE__ */ new Map(), used = /* @__PURE__ */ new Set();
  for (const row of rows2) {
    const parsed = parseValue(row.type, row.value, delimiter), key = fold(row.key);
    const error = !key ? "Enter a property name" : isReserved(key) ? `${row.key} is not supported yet` : used.has(key) ? "Already listed above" : propertyNameError(row.key) ?? ((textOnlyList(key) || fold(key) === "tags") && row.type !== "list" ? "Use List for this property" : !parsed.ok ? parsed.error : void 0);
    if (error)
      errors.set(row.id, error);
    used.add(key);
  }
  return errors;
}
function previewAdd(path, fm, rows2, mode, delimiter) {
  const result = { path, changes: [], skipped: [] };
  const errors = validateRows(rows2, delimiter);
  if (errors.size || rows2.length > 20 || !rows2.length)
    throw new Error([...errors.values()][0] ?? "Use 1 to 20 properties.");
  for (const row of rows2) {
    const matches3 = matchingKeys(fm, row.key);
    if (matches3.length > 1) {
      result.skipped.push({ key: row.key, reason: "ambiguous-key" });
      continue;
    }
    const key = matches3[0] ?? row.key.trim(), existed = !!matches3.length, before = existed ? fm[key] : void 0;
    const parsed = parseValue(row.type, row.value, delimiter);
    if (!parsed.ok)
      continue;
    let after = parsed.value;
    let action = !existed || isEmpty(before) ? "add" : "overwrite";
    if (existed && !isEmpty(before)) {
      if (mode === "skip") {
        result.skipped.push({ key, reason: "already-has" });
        continue;
      }
      if (mode === "merge" && (row.type === "text" || row.type === "list")) {
        const flat = Array.isArray(before) && before.every((v) => typeof v === "string" || typeof v === "number" && Number.isFinite(v));
        const text = typeof before === "string" && !validNoteDate(before) && !validNoteDate(before, true);
        if (!flat && !text || (textOnlyList(key) || fold(key) === "tags") && Array.isArray(before) && before.some((v) => typeof v !== "string")) {
          result.skipped.push({ key, reason: "unsupported-existing" });
          continue;
        }
        const items = Array.isArray(before) ? [...before] : [before];
        for (const item of Array.isArray(after) ? after : [after])
          if (!items.some((old) => sameBulkValue(old, item)))
            items.push(item);
        after = items;
        action = "merge";
      }
    }
    if (!existed || !sameBulkValue(before, after))
      result.changes.push({ key, action, existed, before: cloneBulkValue(before), after: cloneBulkValue(after) });
  }
  return result;
}
function previewRemove(path, fm, keys) {
  const result = { path, changes: [], skipped: [] };
  for (const requested of new Set(keys.map(fold))) {
    if (isReserved(requested))
      throw new Error(`${requested} is not supported yet`);
    const matches3 = matchingKeys(fm, requested);
    if (matches3.length > 1)
      result.skipped.push({ key: requested, reason: "ambiguous-key" });
    else if (matches3.length === 1) {
      const key = matches3[0];
      result.changes.push({ key, action: "remove", existed: true, before: cloneBulkValue(fm[key]), after: void 0 });
    }
  }
  return result;
}
function applyChanges(fm, changes) {
  for (const change of changes)
    if (change.action === "remove")
      delete fm[change.key];
    else
      setOwnValue(fm, change.key, cloneBulkValue(change.after));
}
var validDelimiter = (value) => typeof value === "string" && Array.from(value).length === 1 && value !== "\0";
function bulkSettings(raw) {
  return { bulkIncludeSubfolders: typeof raw.bulkIncludeSubfolders === "boolean" ? raw.bulkIncludeSubfolders : true, bulkExistsMode: ["skip", "merge", "overwrite"].includes(String(raw.bulkExistsMode)) ? raw.bulkExistsMode : "skip", bulkListDelimiter: validDelimiter(raw.bulkListDelimiter) ? raw.bulkListDelimiter : "," };
}

// src/explorer-counts/explorer-counts.ts
var import_obsidian = require("obsidian");

// src/explorer-counts/counting.ts
var ROOT_PATH = "/";
function folderOf(filePath) {
  const index = filePath.lastIndexOf("/");
  return index === -1 ? ROOT_PATH : filePath.slice(0, index);
}
function parentFolder(folderPath) {
  if (folderPath === ROOT_PATH) return null;
  const index = folderPath.lastIndexOf("/");
  return index === -1 ? ROOT_PATH : folderPath.slice(0, index);
}
function countByFolder(filePaths) {
  const counts = /* @__PURE__ */ new Map();
  const bump = (folder, field) => {
    const entry = counts.get(folder) ?? { direct: 0, total: 0 };
    entry[field] += 1;
    counts.set(folder, entry);
  };
  for (const path of filePaths) {
    const folder = folderOf(path);
    bump(folder, "direct");
    for (let current = folder; current !== null; current = parentFolder(current)) {
      bump(current, "total");
    }
  }
  return counts;
}
function formatCount(counts, mode, hideZero) {
  const value = counts ?? { direct: 0, total: 0 };
  const shown = mode === "direct" ? value.direct : value.total;
  if (hideZero && shown === 0) return null;
  if (mode === "direct") return String(value.direct);
  if (mode === "both") return `${value.direct} \xB7 ${value.total}`;
  return String(value.total);
}
function describeCount(counts, noun) {
  const value = counts ?? { direct: 0, total: 0 };
  const words = (n) => `${n} ${n === 1 ? noun.singular : noun.plural}`;
  return value.total === value.direct ? words(value.total) : `${words(value.total)}, ${value.direct} directly in this folder`;
}

// src/explorer-counts/explorer-counts.ts
var BADGE_CLASS = "pv-folder-count";
var EXPLORER_VIEW_TYPE = "file-explorer";
var FOLDER_TITLE_SELECTOR = ".nav-folder-title[data-path]";
var ExplorerCounts = class {
  constructor(app, getSettings, options = {}) {
    this.app = app;
    this.getSettings = getSettings;
    this.options = options;
    this.running = false;
    this.failed = false;
    this.ready = false;
    this.generation = 0;
    this.counts = /* @__PURE__ */ new Map();
    this.observers = /* @__PURE__ */ new Map();
    this.vaultRefs = [];
    this.workspaceRefs = [];
    this.scheduleRecount = () => {
      if (!this.running || !this.ready) return;
      window.clearTimeout(this.recountTimer);
      this.recountTimer = window.setTimeout(() => this.guard(() => {
        this.rebuild();
        this.render();
      }), 250);
    };
    this.scheduleRender = () => {
      if (!this.running || !this.ready) return;
      window.clearTimeout(this.renderTimer);
      this.renderTimer = window.setTimeout(() => this.guard(() => this.render()), 100);
    };
  }
  refreshDisplay() {
    this.scheduleRender();
  }
  exclusionsChanged() {
    if (this.getSettings().skipExcludedFolders) this.scheduleRecount();
  }
  /** Start listening and decorating. Safe to call repeatedly. */
  start() {
    if (this.running || this.failed) return;
    this.running = true;
    const generation = ++this.generation;
    this.app.workspace.onLayoutReady(() => {
      if (!this.running || generation !== this.generation) return;
      this.ready = true;
      this.guard(() => {
        const { vault, workspace } = this.app;
        this.vaultRefs.push(
          vault.on("create", () => this.scheduleRecount()),
          vault.on("delete", () => this.scheduleRecount()),
          vault.on("rename", () => this.scheduleRecount())
        );
        this.workspaceRefs.push(
          workspace.on("layout-change", () => {
            this.guard(() => {
              this.attach();
              this.scheduleRender();
            });
          })
        );
        this.rebuild();
        this.attach();
        this.render();
      });
    });
  }
  /** Stop everything and remove every badge. Safe to call repeatedly. */
  stop() {
    this.running = false;
    this.ready = false;
    this.generation++;
    window.clearTimeout(this.recountTimer);
    window.clearTimeout(this.renderTimer);
    for (const ref of this.vaultRefs) this.app.vault.offref(ref);
    for (const ref of this.workspaceRefs) this.app.workspace.offref(ref);
    this.vaultRefs = [];
    this.workspaceRefs = [];
    for (const [container, observer] of this.observers) {
      observer.disconnect();
      this.removeBadges(container);
    }
    this.observers.clear();
    this.counts.clear();
  }
  /** Call after the settings change: starts, stops, or refreshes to match `enabled`. */
  apply() {
    const enabled = this.getSettings().enabled;
    if (!enabled) this.failed = false;
    if (enabled && !this.running) this.start();
    else if (!enabled && this.running) this.stop();
    else if (this.running && this.ready) this.guard(() => {
      this.rebuild();
      this.render();
    });
  }
  rebuild() {
    const settings = this.getSettings();
    const { vault } = this.app;
    const files = settings.countAllFiles ? vault.getFiles() : vault.getMarkdownFiles();
    const skip = settings.skipExcludedFolders ? this.options.isExcluded : void 0;
    const paths = [];
    for (const file of files) {
      if (skip && skip(file.path)) continue;
      paths.push(file.path);
    }
    this.counts = countByFolder(paths);
  }
  /** Observe every File explorer leaf (including ones in popout windows). */
  attach() {
    const containers = /* @__PURE__ */ new Set();
    for (const leaf of this.app.workspace.getLeavesOfType(EXPLORER_VIEW_TYPE)) {
      containers.add(leaf.view.containerEl);
    }
    for (const [container, observer] of this.observers) {
      if (containers.has(container)) continue;
      observer.disconnect();
      this.removeBadges(container);
      this.observers.delete(container);
    }
    for (const container of containers) {
      if (this.observers.has(container)) continue;
      const Observer = container.ownerDocument.defaultView?.MutationObserver;
      if (!Observer) throw new Error("File explorer observation unavailable");
      const observer = new Observer(() => this.scheduleRender());
      observer.observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-path"]
      });
      this.observers.set(container, observer);
    }
  }
  render() {
    const settings = this.getSettings();
    const noun = settings.countAllFiles ? { singular: "file", plural: "files" } : { singular: "note", plural: "notes" };
    for (const [container, observer] of this.observers) {
      if (container.querySelector(".nav-folder") && !container.querySelector(FOLDER_TITLE_SELECTOR)) {
        throw new Error("File explorer folder rows not found");
      }
      container.querySelectorAll(FOLDER_TITLE_SELECTOR).forEach((title) => {
        const path = title.getAttribute("data-path") ?? "";
        const counts = this.counts.get(path);
        const text = formatCount(counts, settings.mode, settings.hideZero);
        let badge = title.querySelector(`:scope > .${BADGE_CLASS}`);
        if (text === null) {
          badge?.remove();
          return;
        }
        if (!badge) {
          badge = title.createSpan({ cls: BADGE_CLASS });
          badge.setAttribute("role", "img");
        }
        if (badge.textContent !== text) badge.textContent = text;
        const tooltip = describeCount(counts, noun);
        badge.setAttribute("aria-label", tooltip);
        if (this.options.showTooltips?.() === false) badge.removeAttribute("title");
        else if (badge.getAttribute("title") !== tooltip) badge.setAttribute("title", tooltip);
      });
      observer.takeRecords();
    }
  }
  removeBadges(container) {
    container.querySelectorAll(`.${BADGE_CLASS}`).forEach((element) => element.remove());
  }
  guard(action) {
    if (!this.running) return;
    try {
      action();
    } catch (error) {
      this.fail(error);
    }
  }
  fail(error) {
    if (this.failed) return;
    this.failed = true;
    console.error("[Supercharged Properties] Folder counts stopped after an error", error);
    this.stop();
    new import_obsidian.Notice("Folder counts were turned off for this session because the File explorer could not be updated.");
    this.options.onFailure?.(error);
  }
};
function explorerCountsSettingDefinitions(get, update) {
  return [
    {
      name: "File explorer counts",
      aliases: ["Show note counts in the File explorer"],
      desc: "Show folder totals in Obsidian\u2019s File explorer.",
      render: (setting) => {
        setting.addToggle(
          (toggle) => toggle.setValue(get().enabled).onChange(async (value) => {
            await update({ enabled: value });
          })
        );
      }
    },
    {
      name: "Folder count",
      aliases: ["File explorer count to show"],
      render: (setting) => {
        setting.addDropdown(
          (dropdown) => dropdown.addOptions({
            total: "Including subfolders",
            direct: "Directly in the folder",
            both: "Both (direct \xB7 total)"
          }).setValue(get().mode).onChange(async (value) => {
            await update({ mode: value });
          })
        );
      }
    },
    {
      name: "Hide zero counts",
      aliases: ["Hide zero counts in the File explorer"],
      render: (setting) => {
        setting.addToggle(
          (toggle) => toggle.setValue(get().hideZero).onChange(async (value) => {
            await update({ hideZero: value });
          })
        );
      }
    },
    {
      name: "Count all files",
      aliases: ["Count all files in the File explorer"],
      desc: "Include attachments and other file types.",
      render: (setting) => {
        setting.addToggle(
          (toggle) => toggle.setValue(get().countAllFiles).onChange(async (value) => {
            await update({ countAllFiles: value });
          })
        );
      }
    },
    {
      name: "Skip excluded folders",
      aliases: ["Skip excluded folders in the File explorer counts"],
      desc: "Use the exclusions in Folders & visibility.",
      render: (setting) => {
        setting.addToggle(
          (toggle) => toggle.setValue(get().skipExcludedFolders).onChange(async (value) => {
            await update({ skipExcludedFolders: value });
          })
        );
      }
    }
  ];
}

// src/settings-picker.ts
var import_obsidian2 = require("obsidian");

// src/folder-exclusions.ts
function excludedFolders(text) {
  return [...new Set(text.split("\n").map((line) => line.trim().replace(/\\/g, "/").split("/").filter((part) => part && part !== ".").join("/")).filter((path) => path && !path.split("/").includes("..")))];
}
function isFolderExcluded(path, folders) {
  return folders.some((folder) => path.startsWith(`${folder}/`));
}

// src/folder-filter.ts
function normalizeFolders(raw) {
  if (!Array.isArray(raw)) return [];
  const paths = excludedFolders(raw.filter((value) => typeof value === "string").join("\n")).sort();
  return paths.filter((path) => !isFolderExcluded(path, paths));
}
function sameFolders(a, b) {
  const left = normalizeFolders(a), right = normalizeFolders(b);
  return left.length === right.length && left.every((path, index) => path === right[index]);
}
function folderPaths(paths, folders, excluded = []) {
  return new Set([...paths].filter((path) => isFolderExcluded(path, folders) && !isFolderExcluded(path, excluded)));
}
function folderChoices(paths, selected, excluded) {
  return [...new Set(paths)].filter((path) => path && path !== "/" && !selected.includes(path) && !isFolderExcluded(path, selected) && !excluded.includes(path) && !isFolderExcluded(path, excluded)).sort();
}
function intersectPaths(left, right) {
  if (!left) return right ? new Set(right) : null;
  return new Set([...left].filter((path) => !right || right.has(path)));
}

// src/mobile-layout.ts
function usesNativeInterface(element) {
  const classes = element.ownerDocument.body.classList;
  return classes.contains("has-native-chrome") || classes.contains("is-sidebar-web-view");
}
function usesTouchLayout(element) {
  return element.ownerDocument.body.classList.contains("is-mobile") || usesNativeInterface(element) || !!element.ownerDocument.defaultView?.matchMedia?.("(pointer: coarse)").matches;
}
function fitVisibleViewport(element) {
  const win = element.ownerDocument.defaultView;
  if (!win) return () => {
  };
  let frame;
  const viewport = win.visualViewport;
  const update = () => {
    frame = void 0;
    if (!usesTouchLayout(element) || viewport && viewport.scale !== 1) {
      element.classList.remove("pv-compact-search");
      element.style.removeProperty("--pv-visible-height");
      return;
    }
    const bottom = viewport ? viewport.offsetTop + viewport.height : win.innerHeight;
    const height = Math.max(0, Math.floor(bottom - element.getBoundingClientRect().top));
    const focused = element.ownerDocument.activeElement;
    const typing = focused && element.contains(focused) && focused.matches(".pv-search-header input.pv-filter");
    element.classList.toggle("pv-compact-search", height < 420 && !!typing);
    element.style.setProperty("--pv-visible-height", `${height}px`);
  };
  const schedule = () => {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(update);
  };
  win.addEventListener("resize", schedule);
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", schedule);
  element.addEventListener("focusin", schedule);
  element.addEventListener("focusout", schedule);
  const observer = typeof ResizeObserver === "undefined" ? void 0 : new ResizeObserver(schedule);
  if (element.parentElement) observer?.observe(element.parentElement);
  schedule();
  return () => {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    win.removeEventListener("resize", schedule);
    viewport?.removeEventListener("resize", schedule);
    viewport?.removeEventListener("scroll", schedule);
    element.removeEventListener("focusin", schedule);
    element.removeEventListener("focusout", schedule);
    observer?.disconnect();
    element.classList.remove("pv-compact-search");
    element.style.removeProperty("--pv-visible-height");
  };
}

// src/modal-layout.ts
function fitModalViewport(container) {
  const win = container.ownerDocument.defaultView;
  if (!win) return () => {
  };
  const viewport = win.visualViewport;
  let frame;
  const clear = () => {
    container.classList.remove("pv-touch-modal");
    container.style.removeProperty("--pv-dialog-height");
    container.style.removeProperty("--pv-dialog-top");
  };
  const update = () => {
    frame = void 0;
    if (!usesTouchLayout(container)) {
      clear();
      return;
    }
    if (viewport && viewport.scale !== 1) return;
    container.classList.add("pv-touch-modal");
    container.style.setProperty("--pv-dialog-height", `${Math.max(0, Math.floor(viewport?.height ?? win.innerHeight))}px`);
    container.style.setProperty("--pv-dialog-top", `${Math.max(0, Math.floor(viewport?.offsetTop ?? 0))}px`);
  };
  const schedule = () => {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(update);
  };
  win.addEventListener("resize", schedule);
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", schedule);
  update();
  return () => {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    win.removeEventListener("resize", schedule);
    viewport?.removeEventListener("resize", schedule);
    viewport?.removeEventListener("scroll", schedule);
    clear();
  };
}

// src/settings-picker.ts
function entries(kind, raw) {
  if (kind === "folders") return excludedFolders(raw);
  const names = /* @__PURE__ */ new Map();
  for (const line of raw.split("\n")) if (fold(line)) names.set(fold(line), line.trim());
  return [...names.values()];
}
function chips(parent, values, remove) {
  parent.replaceChildren();
  values.forEach((value) => {
    const chip = parent.createSpan({ cls: "pv-pref-chip" });
    chip.createSpan({ text: value });
    const button2 = chip.createEl("button", { attr: { type: "button", "aria-label": "Remove " + value } });
    (0, import_obsidian2.setIcon)(button2, "x");
    button2.onclick = () => remove(value);
  });
}
function findField(parent, placeholder) {
  const box = parent.createDiv({ cls: "pv-pref-find" });
  (0, import_obsidian2.setIcon)(box.createSpan(), "search");
  return box.createEl("input", { attr: { type: "search", placeholder, "aria-label": placeholder } });
}
var SettingsPicker = class extends import_obsidian2.Modal {
  constructor(app, kind, heading, choices, initial, read, apply) {
    super(app);
    this.kind = kind;
    this.heading = heading;
    this.choices = choices;
    this.initial = initial;
    this.read = read;
    this.apply = apply;
  }
  onOpen() {
    this.containerEl.classList.add("pv-pref-container");
    this.modalEl.classList.add("pv-pref-modal");
    this.dispose = fitModalViewport(this.containerEl);
    this.titleEl.textContent = this.heading;
    const body = this.contentEl;
    const folders = this.kind === "folders";
    const id = (name) => folders ? name : fold(name);
    const selected = new Map(entries(this.kind, this.initial).map((value) => [id(value), value]));
    const search = findField(body, folders ? "Find a folder\u2026" : "Find a property\u2026");
    const tags = body.createDiv({ cls: "pv-pref-chips" });
    const list = body.createDiv({ cls: "pv-pref-options" });
    const footer = body.createDiv({ cls: "pv-pref-footer" });
    const count = footer.createSpan({ attr: { role: "status" } });
    footer.createEl("button", { text: "Cancel" }).onclick = () => this.close();
    footer.createEl("button", { text: "Apply", cls: "mod-cta" }).onclick = () => {
      if (this.read() !== this.initial) {
        new import_obsidian2.Notice("These settings changed. Reopen the picker to see the latest choices.");
        return;
      }
      this.apply([...selected.values()]);
      this.close();
    };
    const options = this.choices.sort((a, b) => natural(a.label, b.label));
    let limit = 100;
    const draw = (focus) => {
      const top = list.scrollTop;
      list.replaceChildren();
      const values = [...selected.values()];
      count.textContent = values.length + " selected";
      chips(tags, values, (value) => {
        selected.delete(id(value));
        draw(value);
      });
      const query = fold(search.value);
      const matches3 = options.filter(
        (o) => fold(o.label).includes(query) && !(folders && isFolderExcluded(o.label, values) && !selected.has(o.label))
      );
      const custom = entries(this.kind, search.value)[0];
      if (custom && !selected.has(id(custom)) && !options.some((o) => id(o.label) === id(custom)) && !(folders && isFolderExcluded(custom, values))) {
        matches3.push({ label: custom, icon: "plus", type: "Add by name" });
      }
      let target;
      for (const option of matches3.slice(0, limit)) {
        const key = id(option.label);
        const checked = selected.has(key);
        const button2 = list.createEl("button", {
          cls: "pv-pref-option",
          attr: {
            type: "button",
            "aria-pressed": String(checked),
            "aria-label": option.label + (option.type ? ", " + option.type : "")
          }
        });
        (0, import_obsidian2.setIcon)(button2.createSpan(), option.icon);
        button2.createSpan({ text: option.label, cls: "pv-pref-label" });
        if (option.type) button2.createEl("small", { text: option.type });
        if (checked) (0, import_obsidian2.setIcon)(button2.createSpan(), "check");
        if (focus === option.label) target = button2;
        button2.onclick = () => {
          if (checked) selected.delete(key);
          else if (folders) {
            const paths = normalizeFolders([...values, option.label]);
            selected.clear();
            for (const path of paths) selected.set(path, path);
          } else selected.set(key, option.label);
          draw(option.label);
        };
      }
      if (!matches3.length)
        list.createDiv({
          cls: "pv-pref-help",
          text: folders ? "No matching folders." : "No matching properties. You can also type a name."
        });
      if (matches3.length > limit)
        list.createEl("button", { text: "Show more" }).onclick = () => {
          const next = matches3[limit].label;
          limit += 100;
          draw(next);
        };
      list.scrollTop = top;
      if (focus) (target ?? search).focus({ preventScroll: true });
    };
    search.oninput = () => {
      limit = 100;
      list.scrollTop = 0;
      draw();
    };
    search.onkeydown = (event) => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "Enter") {
        event.preventDefault();
        const first = list.querySelector("button");
        if (event.key === "Enter") first?.click();
        else first?.focus();
      }
    };
    list.onkeydown = (event) => {
      const button2 = event.target;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const next = event.key === "ArrowDown" ? button2.nextElementSibling : button2.previousElementSibling ?? search;
      next?.focus();
    };
    draw();
    if (!usesTouchLayout(body)) search.focus();
    else {
      this.titleEl.tabIndex = -1;
      this.titleEl.focus();
    }
  }
  onClose() {
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
};

// src/settings-tab.ts
var types = {
  text: "Text",
  multitext: "List",
  number: "Number",
  checkbox: "Checkbox",
  date: "Date",
  datetime: "Date & time",
  tags: "Tags",
  aliases: "Aliases"
};
var PreferencesTab = class extends import_obsidian3.PluginSettingTab {
  constructor(plugin) {
    super(plugin.app, plugin);
    this.plugin = plugin;
  }
  choices(kind) {
    const plugin = this.plugin;
    if (kind === "folders")
      return plugin.app.vault.getAllFolders().filter((folder) => folder.path && folder.path !== "/").map((folder) => ({ label: folder.path, icon: "folder" }));
    const inline = kind === "inline";
    const index = inline ? plugin.inline.index : plugin.index;
    return [...index.properties.values()].filter((p) => !/[\r\n]/.test(p.label)).map((p) => ({
      label: p.label,
      icon: inline ? "text" : plugin.typeResolver.iconFor(p),
      type: inline ? "Text" : types[plugin.typeResolver.typeFor(p)] ?? "Text"
    }));
  }
  read(kind) {
    const prefs = this.plugin.prefs;
    return kind === "folders" ? prefs.excludedFolders : kind === "inline" ? prefs.inlineViews.hidden ?? "" : prefs.hidden;
  }
  listRow(kind, name, desc, refresh) {
    return {
      name,
      desc,
      aliases: kind === "yaml" ? ["Hidden properties"] : [],
      render: (setting) => {
        const root = setting.settingEl;
        root.classList.add("pv-pref-list");
        const tags = root.createDiv({ cls: "pv-pref-chips" });
        const read = () => this.read(kind);
        const commit = (values) => {
          const text = values.join("\n");
          if (text === read()) return;
          if (kind === "folders") void this.plugin.setExcludedFolders(text);
          else {
            const prefs = this.plugin.prefs;
            if (kind === "yaml") prefs.hidden = text;
            else prefs.inlineViews.hidden = text;
            void this.plugin.save();
          }
          draw();
          refresh();
        };
        const draw = () => chips(tags, entries(kind, read()), (value) => {
          commit(entries(kind, read()).filter((x) => x !== value));
          root.querySelector("button")?.focus({ preventScroll: true });
        });
        const add = setting.controlEl.createEl("button", {
          cls: "pv-pref-add",
          attr: {
            type: "button",
            "aria-haspopup": "dialog",
            "aria-label": "Add to " + name
          }
        });
        (0, import_obsidian3.setIcon)(add.createSpan(), "plus");
        add.createSpan({ text: kind === "folders" ? "Add folder" : "Add property" });
        add.onclick = () => new SettingsPicker(this.plugin.app, kind, name, this.choices(kind), read(), read, commit).open();
        draw();
      }
    };
  }
  preview(element, explorer) {
    const opts = this.plugin.explorerCountsSettings();
    const enabled = explorer ? opts.enabled : this.plugin.prefs.counts;
    element.replaceChildren();
    const tree = element.createDiv();
    const line = (label, value, child = false) => {
      const row = tree.createDiv({ cls: "pv-pref-line" });
      if (child) row.classList.add("pv-pref-child");
      (0, import_obsidian3.setIcon)(row.createSpan(), child ? "chevron-right" : "chevron-down");
      if (explorer || !child) (0, import_obsidian3.setIcon)(row.createSpan(), explorer ? "folder" : "text");
      row.createSpan({ text: label });
      if (enabled && value) row.createEl("strong", { text: value });
    };
    let hint = "Matching notes in this view";
    if (explorer) {
      const direct = opts.countAllFiles ? 4 : 3;
      const design = opts.countAllFiles ? 7 : 5;
      const total = direct + design + (opts.skipExcludedFolders ? 0 : 2);
      const badge = (direct2, total2 = direct2) => formatCount({ direct: direct2, total: total2 }, opts.mode, opts.hideZero);
      line("Projects", badge(direct, total));
      line("Design", badge(design), true);
      line("Drafts", badge(0), true);
      hint = { both: "Direct \xB7 total", direct: "Direct only", total: "Including subfolders" }[opts.mode];
    } else {
      line("status", "6");
      line("active", "4", true);
      line("done", "2", true);
    }
    element.createEl("small", { text: "Example \xB7 " + (enabled ? hint : "Counts hidden") });
  }
  groups(refresh, updates) {
    const plugin = this.plugin, prefs = plugin.prefs;
    const explorer = () => plugin.explorerCountsSettings();
    const toggle = (name, desc, value, change) => ({
      name,
      desc,
      render: (s) => {
        s.addToggle(
          (t) => t.setValue(value()).onChange(async (v) => {
            const result = change(v);
            refresh();
            await result;
          })
        );
      }
    });
    const preview = (row, folder) => ({
      ...row,
      render: (s) => {
        row.render(s);
        s.settingEl.classList.add("pv-pref-count");
        const example = s.settingEl.createDiv({ cls: "pv-pref-example" });
        const update = () => this.preview(example, folder);
        updates.push(update);
        update();
      }
    });
    const [master, ...options] = explorerCountsSettingDefinitions(explorer, async (patch) => {
      const result = plugin.updateExplorerCounts(patch);
      refresh();
      await result;
    });
    const count = (kind) => entries(kind, this.read(kind)).length;
    const mode = () => ({ skip: "Skip", merge: "Merge into list", overwrite: "Overwrite" })[prefs.bulkExistsMode];
    return [
      {
        name: "Sidebar",
        icon: "panels-top-left",
        summary: () => prefs.showInlineProperties ? "YAML + Inline" : "YAML",
        rows: [
          {
            name: "Sort properties by",
            aliases: ["Sort by"],
            render: (s) => {
              s.addDropdown(
                (d) => d.addOptions(sortOptions).setValue(prefs.sort).onChange(async (value) => {
                  if (prefs.sort !== "manual") prefs.lastAutomaticSort = prefs.sort;
                  prefs.sort = sortOrder(value);
                  if (prefs.sort !== "manual") prefs.lastAutomaticSort = prefs.sort;
                  await plugin.save();
                })
              );
            }
          },
          toggle(
            "Show tooltips",
            "Show hints when you hover over controls.",
            () => prefs.showTooltips,
            (v) => {
              prefs.showTooltips = v;
              plugin.explorerCounts?.refreshDisplay();
              return plugin.save();
            }
          ),
          toggle(
            "Show inline properties",
            "Read field:: value pairs in note bodies in a separate view. Dataview is optional.",
            () => prefs.showInlineProperties,
            (v) => plugin.setShowInlineProperties(v)
          )
        ]
      },
      {
        name: "Folders & visibility",
        icon: "eye-off",
        summary: () => {
          const n = count("folders");
          return n + (n === 1 ? " folder" : " folders") + " \xB7 " + (count("yaml") + count("inline")) + " hidden";
        },
        rows: [
          this.listRow(
            "folders",
            "Excluded folders",
            "Omit folders and subfolders from the tree, copied links and new bulk edits.",
            refresh
          ),
          this.listRow("yaml", "Hidden YAML properties", "Hide fields from the YAML tree only.", refresh),
          this.listRow("inline", "Hidden inline properties", "Hide fields from the Inline tree only.", refresh)
        ]
      },
      {
        name: "Note counts",
        icon: "layers",
        summary: () => [prefs.counts ? "Sidebar" : "", explorer().enabled ? "Explorer" : ""].filter(Boolean).join(" + ") || "Off",
        rows: [
          preview(
            {
              ...toggle(
                "Sidebar note counts",
                "Count matching notes beside each property and value.",
                () => prefs.counts,
                (v) => {
                  prefs.counts = v;
                  return plugin.save();
                }
              ),
              aliases: ["Show note counts"]
            },
            false
          ),
          preview(master, true),
          ...options.map((row) => ({ ...row, dependent: true }))
        ]
      },
      {
        name: "Bulk editing",
        icon: "list-checks",
        summary: mode,
        rows: [
          toggle(
            "Include subfolders",
            "Include nested notes in Add and Remove properties.",
            () => prefs.bulkIncludeSubfolders,
            (v) => {
              prefs.bulkIncludeSubfolders = v;
              return plugin.save();
            }
          ),
          {
            name: "Existing properties",
            desc: "When a note already has the property.",
            aliases: ["Default when a note already has the property"],
            render: (s) => {
              s.addDropdown(
                (d) => d.addOptions({ skip: "Skip", merge: "Merge into list", overwrite: "Overwrite" }).setValue(prefs.bulkExistsMode).onChange(async (v) => {
                  prefs.bulkExistsMode = bulkSettings({ bulkExistsMode: v }).bulkExistsMode;
                  refresh();
                  await plugin.save();
                })
              );
              const help = s.infoEl.createDiv({ cls: "pv-pref-help" });
              const explain = () => {
                help.textContent = {
                  skip: "Keep existing values.",
                  merge: "Combine existing and new values in a list.",
                  overwrite: "Replace the existing value after confirmation."
                }[prefs.bulkExistsMode];
              };
              updates.push(explain);
              explain();
            }
          },
          {
            name: "List delimiter",
            desc: "Separate list items with one character.",
            render: (s) => {
              s.addText((t) => {
                t.setValue(prefs.bulkListDelimiter).onChange(async (value) => {
                  if (!value) return;
                  if (!validDelimiter(value)) {
                    t.setValue(prefs.bulkListDelimiter);
                    new import_obsidian3.Notice("Use exactly one character.");
                    return;
                  }
                  prefs.bulkListDelimiter = value;
                  await plugin.save();
                });
                t.inputEl.addEventListener("blur", () => {
                  t.setValue(prefs.bulkListDelimiter);
                });
                t.inputEl.classList.add("pv-pref-delimiter");
              });
            }
          }
        ]
      },
      {
        name: "Maintenance",
        icon: "refresh-cw",
        summary: () => "Index",
        rows: [
          {
            name: "Refresh property index",
            desc: "Rebuild the tree and reread property types. Rescan inline fields when enabled.",
            render: (s) => {
              s.addButton(
                (b) => b.setButtonText("Refresh").onClick(() => {
                  plugin.rebuild(true);
                  new import_obsidian3.Notice("Property index refresh started.");
                })
              );
            }
          }
        ]
      }
    ];
  }
  // The host indexes these rows on 1.13+. The legacy display path renders the same controls.
  getSettingDefinitions() {
    let open = "Sidebar", query = "";
    let search, empty;
    const updates = [];
    const refresh = () => {
      for (const update of updates) update();
    };
    const sections = this.groups(refresh, updates);
    const matches3 = (group) => !query || fold([group.name, ...group.rows.flatMap((r) => [r.name, r.desc, ...r.aliases ?? []])].join(" ")).includes(
      query
    );
    const definitions = [
      {
        name: "Search settings",
        searchable: false,
        render: (s) => {
          updates.length = 0;
          const root = s.settingEl;
          root.replaceChildren();
          root.classList.add("pv-pref-search");
          search = findField(root, "Search settings\u2026");
          search.value = query;
          empty = root.createDiv({ cls: "pv-pref-help", text: "No matching settings.", attr: { role: "status" } });
          const filter = () => {
            empty.hidden = sections.some(matches3);
          };
          updates.push(filter);
          filter();
          search.oninput = () => {
            query = fold(search.value);
            refresh();
          };
        }
      }
    ];
    for (const group of sections) {
      const expanded = () => query ? matches3(group) : open === group.name;
      definitions.push({
        name: group.name,
        searchable: false,
        render: (s) => {
          const root = s.settingEl;
          root.classList.add("pv-pref-heading");
          root.replaceChildren();
          const button2 = root.createEl("button", { attr: { type: "button", "aria-label": group.name } });
          (0, import_obsidian3.setIcon)(button2.createSpan(), group.icon);
          button2.createSpan({ text: group.name });
          const summary = button2.createSpan({ cls: "pv-pref-summary" });
          const chevron = button2.createSpan();
          button2.onclick = () => {
            open = query || open !== group.name ? group.name : "";
            query = "";
            if (search) search.value = "";
            refresh();
            button2.scrollIntoView?.({ block: "nearest" });
          };
          const update = () => {
            root.hidden = !matches3(group);
            button2.setAttribute("aria-expanded", String(expanded()));
            (0, import_obsidian3.setIcon)(chevron, expanded() ? "chevron-down" : "chevron-right");
            summary.textContent = group.summary();
            button2.setAttribute("aria-description", summary.textContent);
          };
          updates.push(update);
          update();
        }
      });
      for (const row of group.rows) {
        definitions.push({
          ...row,
          aliases: [group.name, ...row.aliases ?? []],
          render: (s) => {
            s.settingEl.classList.add("pv-pref-row");
            if (row.dependent) s.settingEl.classList.add("pv-pref-dependent");
            const update = () => {
              s.settingEl.hidden = !expanded() || !!row.dependent && !this.plugin.explorerCountsSettings().enabled;
            };
            updates.push(update);
            update();
            row.render(s);
            if (s.controlEl?.querySelector("select")) s.settingEl.classList.add("pv-pref-dropdown");
          }
        });
      }
    }
    return definitions;
  }
  display() {
    this.containerEl.replaceChildren();
    for (const definition of this.getSettingDefinitions()) {
      const setting = new import_obsidian3.Setting(this.containerEl).setName(definition.name);
      if (definition.desc) setting.setDesc(definition.desc);
      definition.render(setting);
    }
  }
};

// src/tree-navigation.ts
var rows = ".pv-node, .pv-file, .pv-values > button, .pv-notes > button";
function navigateTree(event, flush) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const key = event.key;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
  const button2 = event.target;
  const group = button2.closest(".pv-group");
  if (!group || !button2.matches(rows)) return;
  event.preventDefault();
  event.stopPropagation();
  const property = (element) => element.querySelector(".pv-property-row .pv-node");
  const last = (element) => {
    flush(element);
    const items2 = element.querySelectorAll(rows);
    return items2[items2.length - 1];
  };
  if (key === "Home" || key === "End") {
    const tree = group.parentElement;
    const groups = tree.querySelectorAll(":scope > .pv-group");
    (key === "Home" ? property(groups[0]) : last(groups[groups.length - 1]))?.focus();
    return;
  }
  if (key === "ArrowLeft") {
    if (button2.getAttribute("aria-expanded") === "true") button2.click();
    else {
      const parent = button2.closest(".pv-notes")?.closest(".pv-value-group")?.querySelector(".pv-node");
      (parent ?? property(group))?.focus();
    }
    return;
  }
  if (key === "ArrowRight" && button2.getAttribute("aria-expanded") !== "true") {
    if (button2.hasAttribute("aria-expanded")) button2.click();
    return;
  }
  flush(group);
  const items = Array.from(group.querySelectorAll(rows));
  const index = items.indexOf(button2);
  const next = items[index + (key === "ArrowUp" ? -1 : 1)];
  if (next) {
    if (key !== "ArrowRight" || button2.parentElement?.parentElement?.contains(next)) next.focus();
    return;
  }
  if (key === "ArrowRight") return;
  const previous = key === "ArrowUp";
  const adjacent = previous ? group.previousElementSibling : group.nextElementSibling;
  if (adjacent?.matches(".pv-group")) (previous ? last(adjacent) : property(adjacent))?.focus();
}

// src/view-panel.ts
var import_obsidian6 = require("obsidian");

// src/manual-order.ts
function normalizeOrder(raw, fold2) {
  return Array.isArray(raw) ? [...new Set(raw.filter((value) => typeof value === "string").map(fold2).filter(Boolean))] : void 0;
}
function sortByOrder(nodes, order) {
  const positions = new Map(order.map((key, index) => [key, index]));
  return [...nodes].sort((a, b) => {
    const left = positions.get(a.id), right = positions.get(b.id);
    if (left !== void 0 || right !== void 0) return (left ?? Infinity) - (right ?? Infinity);
    return natural(a.label, b.label);
  });
}
function materializeOrder(stored, keysInDisplayOrder) {
  return [.../* @__PURE__ */ new Set([...stored, ...keysInDisplayOrder])];
}
function insert(order, key, target, after) {
  const result = order.filter((item) => item !== key);
  result.splice(result.indexOf(target) + Number(after), 0, key);
  return result;
}
function moveWithinGroup(order, key, group, action) {
  const result = materializeOrder(order, group), index = group.indexOf(key);
  if (index < 0) return result;
  const target = action === "up" ? index - 1 : action === "down" ? index + 1 : action === "top" ? 0 : group.length - 1;
  if (target < 0 || target >= group.length || target === index) return result;
  return insert(result, key, group[target], action === "down" || action === "bottom");
}
function placeInGroup(order, key, group, before) {
  const result = materializeOrder(order, group), index = group.indexOf(key);
  if (index < 0 || before === key || before !== null && !group.includes(before)) return result;
  if (before === (group[index + 1] ?? null)) return result;
  if (before !== null) return insert(result, key, before, false);
  return group.length > 1 ? insert(result, key, group[group.length - 1], true) : result;
}

// src/date-filter.ts
var dateOperators = ["is on", "is before", "is after", "is on or before", "is on or after", "is between"];
var presets = [
  "Specific date",
  "Today",
  "Yesterday",
  "Tomorrow",
  "This week",
  "Last week",
  "Next week",
  "This month",
  "Last month",
  "Next month",
  "Past N days",
  "Next N days"
];
function isDateOperator(op) {
  return dateOperators.some((item) => item === op);
}
function targetLabel({ preset, value }) {
  if (preset === "Specific date") return value.replace("T", " ");
  if (preset === "Past N days" || preset === "Next N days")
    return preset.replace("N days", value + (value === "1" ? " day" : " days"));
  return preset;
}
function isRelative(rule) {
  return rule.start.preset !== "Specific date" || !!rule.end && rule.end.preset !== "Specific date";
}
function bounds(target, withTime, now) {
  const { preset, value } = target;
  if (preset === "Specific date") {
    if (!validNoteDate(value, withTime)) return;
    const key = value.slice(0, 16);
    return [key, key];
  }
  const day = (offset, months = 0, first = false) => {
    const date = /* @__PURE__ */ new Date(0);
    date.setUTCFullYear(now.getFullYear(), now.getMonth() + months, (first ? 1 : now.getDate()) + offset);
    return date.toISOString().slice(0, 10);
  };
  let start, end;
  switch (preset) {
    case "Today":
    case "Yesterday":
    case "Tomorrow":
      start = end = day(preset === "Today" ? 0 : preset === "Yesterday" ? -1 : 1);
      break;
    case "Last week":
    case "This week":
    case "Next week": {
      const monday = -(now.getDay() + 6) % 7 + (preset === "Last week" ? -7 : preset === "Next week" ? 7 : 0);
      start = day(monday);
      end = day(monday + 6);
      break;
    }
    case "Last month":
    case "This month":
    case "Next month": {
      const month = preset === "Last month" ? -1 : preset === "Next month" ? 1 : 0;
      start = day(0, month, true);
      end = day(-1, month + 1, true);
      break;
    }
    case "Past N days":
    case "Next N days": {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 365e3) return;
      start = day(preset === "Past N days" ? 1 - n : 0);
      end = day(preset === "Next N days" ? n - 1 : 0);
      break;
    }
  }
  return withTime ? [start + "T00:00", end + "T23:59"] : [start, end];
}
function dateRange(op, rule, now) {
  const first = bounds(rule.start, rule.withTime, now);
  const last = op === "is between" ? rule.end && bounds(rule.end, rule.withTime, now) : first;
  if (!first || !last || first[0] > last[1]) return;
  return { low: first[0], high: last[1] };
}
function relativeDateHint(op, rule, now = /* @__PURE__ */ new Date()) {
  if (!isRelative(rule)) return "";
  const range = dateRange(op, rule, now);
  if (!range) return "No dates in this range";
  const { low, high } = range;
  const format = (key) => {
    const [year, month, day] = key.slice(0, 10).split("-").map(Number);
    const date = /* @__PURE__ */ new Date(0);
    date.setFullYear(year, month - 1, day);
    const text = date.toLocaleDateString(void 0, { month: "short", day: "numeric", year: "numeric" });
    return key.length > 10 ? text + " " + key.slice(11) : text;
  };
  switch (op) {
    case "is before":
      return "Before " + format(low);
    case "is after":
      return "After " + format(high);
    case "is on or before":
      return "Through " + format(high);
    case "is on or after":
      return "From " + format(low);
  }
  const today = bounds({ preset: "Today", value: "" }, false, now)[0];
  const include = low.slice(0, 10) <= today && today <= high.slice(0, 10);
  return low === high ? format(low) : format(low) + " \u2013 " + format(high) + (include ? " \xB7 Includes today" : "");
}
function datePredicate(op, rule, now) {
  const range = dateRange(op, rule, now);
  if (!range) return;
  const { low, high } = range;
  return (value) => {
    if (!validNoteDate(value, rule.withTime)) return false;
    const key = value.slice(0, 16);
    switch (op) {
      case "is before":
        return key < low;
      case "is after":
        return key > high;
      case "is on or before":
        return key <= high;
      case "is on or after":
        return key >= low;
      default:
        return key >= low && key <= high;
    }
  };
}

// src/value-filter.ts
var exact = ["is", "is not"];
var textOps = ["contains", "does not contain"];
var numberOps = [">", "\u2265", "<", "\u2264"];
var unary = ["is empty", "is not empty", "exists", "does not exist"];
function isOperator(value) {
  return [...exact, ...textOps, ...numberOps, ...dateOperators, ...unary].some((op) => op === value);
}
function needsValue(op) {
  return !unary.some((item) => item === op);
}
function inputKind(op) {
  if (isDateOperator(op)) return "date";
  if (textOps.some((item) => item === op)) return "text";
  if (numberOps.some((item) => item === op)) return "number";
}
function operatorsFor(property, configured) {
  if (configured === "date" || configured === "datetime") return [...exact, ...dateOperators, ...unary];
  let text = configured === "text" || configured === "multitext" || configured === "aliases" || configured === "tags";
  let number = configured === "number";
  if (!configured || configured === "multitext") {
    for (const id of property?.values.keys() ?? []) {
      const [kind] = JSON.parse(id);
      if (kind === "string") text = true;
      if (kind === "number") number = true;
      if (text && number) break;
    }
  }
  return [...exact, ...text ? textOps : [], ...number ? numberOps : [], ...unary];
}
var emptyId = JSON.stringify(["empty", ""]);
function fromValue(property, node, exclude = false) {
  const key = { property: property.id, propertyLabel: property.label };
  return node.id === emptyId ? { ...key, operator: exclude ? "is not empty" : "is empty" } : { ...key, operator: exclude ? "is not" : "is", value: node.id, label: node.label };
}
function changeCondition(current, i, next) {
  const conditions = current?.conditions.slice() ?? [];
  if (next) conditions.splice(i, 1, next);
  else conditions.splice(i, 1);
  if (!conditions.length) return null;
  if (conditions.length === 1) return { conditions, mode: "all" };
  if (current?.manual) return { ...current, conditions };
  const alternatives = conditions.every((c) => c.property === conditions[0].property && (c.operator === "is" || c.operator === "contains" || c.operator === "is on" || c.operator === "is empty"));
  return { conditions, mode: alternatives ? "any" : "all" };
}
function compareValues(property, op, value) {
  const result = /* @__PURE__ */ new Set();
  const needle = fold(value);
  const limit = Number(needle);
  const negative = op === "does not contain";
  const candidates = /* @__PURE__ */ new Set();
  if (!needle) return result;
  for (const node of property?.values.values() ?? []) {
    const [kind, text] = JSON.parse(node.id);
    let hit = false;
    if (op === "contains" || negative) {
      if (kind !== "string") continue;
      if (negative) for (const path of node.paths) candidates.add(path);
      hit = text.includes(needle);
    } else if (kind === "number") {
      const n = Number(text);
      switch (op) {
        case ">":
          hit = n > limit;
          break;
        case "\u2265":
          hit = n >= limit;
          break;
        case "<":
          hit = n < limit;
          break;
        case "\u2264":
          hit = n <= limit;
          break;
      }
    }
    if (hit) for (const path of node.paths) result.add(path);
  }
  if (!negative) return result;
  for (const path of result) candidates.delete(path);
  return candidates;
}
function hasRelativeDates(filter) {
  return !!filter?.conditions.some((c) => "value" in c && isDateOperator(c.operator) && isRelative(JSON.parse(c.value)));
}
function matches(index, condition, now) {
  const property = index.properties.get(condition.property);
  const present = property?.paths ?? /* @__PURE__ */ new Set();
  if ("value" in condition) {
    if (isDateOperator(condition.operator)) {
      const test = datePredicate(condition.operator, JSON.parse(condition.value), now);
      const result = /* @__PURE__ */ new Set();
      if (test) for (const node of property?.values.values() ?? []) {
        if (test(node.label)) for (const path of node.paths) result.add(path);
      }
      return result;
    }
    if (condition.operator !== "is" && condition.operator !== "is not")
      return compareValues(property, condition.operator, condition.value);
    const equal = property?.values.get(condition.value)?.paths ?? /* @__PURE__ */ new Set();
    return condition.operator === "is" ? equal : new Set([...present].filter((path) => !equal.has(path)));
  }
  if (condition.operator === "exists") return present;
  if (condition.operator === "does not exist")
    return new Set([...index.indexedPaths()].filter((path) => !present.has(path)));
  const populated = /* @__PURE__ */ new Set();
  for (const value of property?.values.values() ?? []) {
    if (value.id !== emptyId) for (const path of value.paths) populated.add(path);
  }
  if (condition.operator === "is not empty") return populated;
  return new Set([...property?.values.get(emptyId)?.paths ?? []].filter((path) => !populated.has(path)));
}
function matchingNotes(index, filter, now = /* @__PURE__ */ new Date()) {
  const sets = filter.conditions.map((condition) => matches(index, condition, now));
  if (filter.mode === "any") {
    const result = /* @__PURE__ */ new Set();
    for (const set of sets) for (const path of set) result.add(path);
    return result;
  }
  sets.sort((a, b) => a.size - b.size);
  return new Set([...sets[0] ?? []].filter((path) => sets.every((set) => set.has(path))));
}

// src/saved-filter.ts
function record(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validTarget(raw, withTime) {
  if (!record(raw) || typeof raw.value !== "string" || !presets.some((p) => p === raw.preset)) return false;
  if (raw.preset === "Specific date") return validNoteDate(raw.value, withTime);
  if (raw.preset === "Past N days" || raw.preset === "Next N days") {
    const days = Number(raw.value);
    return Number.isInteger(days) && days >= 1 && days <= 365e3;
  }
  return raw.value === "";
}
function validRule(raw, range) {
  return record(raw) && typeof raw.withTime === "boolean" && validTarget(raw.start, raw.withTime) && (range ? validTarget(raw.end, raw.withTime) : raw.end === void 0);
}
function loadCondition(raw) {
  if (!record(raw) || typeof raw.propertyLabel !== "string" || !fold(raw.propertyLabel) || raw.property !== fold(raw.propertyLabel) || !isOperator(raw.operator)) return;
  const { propertyLabel, operator } = raw;
  const key = { property: fold(propertyLabel), propertyLabel };
  if (!needsValue(operator)) return { ...key, operator };
  const { value, label } = raw;
  if (typeof value !== "string" || !value || typeof label !== "string" || !label.trim()) return;
  if (isDateOperator(operator)) {
    const rule = JSON.parse(value);
    if (!validRule(rule, operator === "is between")) return;
    return { ...key, operator, value, label: targetLabel(rule.start) + (rule.end ? " \u2013 " + targetLabel(rule.end) : "") };
  }
  if (inputKind(operator) === "number") {
    if (parseNoteNumber(label)?.toString() !== value) return;
  } else if (inputKind(operator) === "text") {
    if (fold(label) !== value) return;
  } else {
    const id = JSON.parse(value);
    if (!Array.isArray(id) || id.length !== 2 || typeof id[0] !== "string" || !["string", "number", "boolean"].includes(id[0]) || id[1] !== fold(label)) return;
  }
  return { ...key, operator, value, label };
}
function loadFilter(raw) {
  if (!record(raw) || raw.mode !== "any" && raw.mode !== "all" || !Array.isArray(raw.conditions) || !raw.conditions.length) return;
  const conditions = [];
  try {
    for (const item of raw.conditions) {
      const condition = loadCondition(item);
      if (!condition) return;
      conditions.push(condition);
    }
  } catch {
    return;
  }
  return { conditions, mode: raw.mode, ...raw.manual === true ? { manual: true } : {} };
}
function copyFilter(filter) {
  return { ...filter, conditions: filter.conditions.map((condition) => ({ ...condition })) };
}
function sameFilter(saved, current) {
  return !!current && saved.mode === current.mode && !!saved.manual === !!current.manual && saved.conditions.length === current.conditions.length && saved.conditions.every((a, i) => {
    const b = current.conditions[i];
    return a.property === b.property && a.operator === b.operator && (!("value" in a) || "value" in b && a.value === b.value);
  });
}

// src/profiles.ts
function loadProfiles(raw) {
  if (!Array.isArray(raw)) return [];
  const ids = /* @__PURE__ */ new Set();
  const names = /* @__PURE__ */ new Set();
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const value = entry;
    if (!value || typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !value.name.trim() || !Array.isArray(value.keys)) return [];
    if (ids.has(value.id) || names.has(fold(value.name))) return [];
    ids.add(value.id);
    names.add(fold(value.name));
    const filter = loadFilter(value.filter);
    const pinOverrides = loadPinOverrides(value.pinOverrides);
    return [{ ...typeof value.manual === "boolean" ? { manual: value.manual } : {}, ...filter ? { filter } : {}, ...normalizeOrder(value.order, fold) ? { order: normalizeOrder(value.order, fold) } : {}, ...value.folders !== void 0 ? { folders: normalizeFolders(value.folders) } : {}, ...pinOverrides ? { pinOverrides } : {}, id: value.id, name: value.name.trim(), keys: [...new Set(value.keys.filter((key) => typeof key === "string").map(fold).filter(Boolean))] }];
  });
}
function sameKeys(a, b) {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((key) => right.has(key));
}
function loadViewState(raw) {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const profiles = loadProfiles(value.profiles);
  return {
    profiles,
    ...normalizeOrder(value.manualOrder, fold) ? { manualOrder: normalizeOrder(value.manualOrder, fold) } : {},
    ...normalizeOrder(value.customOrder, fold) ? { customOrder: normalizeOrder(value.customOrder, fold) } : {},
    ...value.folders !== void 0 ? { folders: normalizeFolders(value.folders) } : {},
    ...value.pinned !== void 0 ? { pinned: Array.isArray(value.pinned) ? value.pinned.filter((v) => typeof v === "string").map(fold) : [] } : {},
    ...typeof value.hidden === "string" ? { hidden: value.hidden } : {},
    ...loadPinOverrides(value.customPinOverrides) ? { customPinOverrides: loadPinOverrides(value.customPinOverrides) } : {},
    scope: Array.isArray(value.scope) ? [...new Set(value.scope.filter((key) => typeof key === "string").map(fold).filter(Boolean))] : null,
    activeProfile: typeof value.activeProfile === "string" && profiles.some((profile) => profile.id === value.activeProfile) ? value.activeProfile : null
  };
}
function loadPinOverrides(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
  return Object.fromEntries(Object.entries(raw).filter(([key, value]) => fold(key) && typeof value === "boolean").map(([key, value]) => [fold(key), value]));
}

// src/filter-editor.ts
var import_obsidian5 = require("obsidian");

// src/filter-details.ts
var import_obsidian4 = require("obsidian");
function describeFilter(condition) {
  return [condition.propertyLabel, condition.operator, "label" in condition ? condition.label : ""].join(" ").trim();
}
var FilterDetails = class extends import_obsidian4.Modal {
  constructor(app, saved, cleared, restore, add) {
    super(app);
    this.saved = saved;
    this.cleared = cleared;
    this.restore = restore;
    this.add = add;
  }
  onOpen() {
    this.containerEl.classList.add("pv-filter-sheet");
    this.titleEl.textContent = this.cleared ? "Filters cleared" : "Temporary filters";
    const body = this.contentEl;
    if (this.saved) {
      const mode = this.saved.conditions.length > 1 ? this.saved.mode === "all" ? " \xB7 All (AND)" : " \xB7 Any (OR)" : "";
      body.createEl("strong", { text: "Saved filters" + mode });
      const list = body.createEl("ul");
      for (const condition of this.saved.conditions) list.createEl("li", { text: describeFilter(condition) });
      const restore = body.createEl("button", { cls: "mod-cta", text: "Restore saved filters" });
      restore.onclick = () => {
        this.close();
        this.restore();
      };
    } else {
      body.createEl("p", { text: "This view has no saved filters. Clear the temporary filters to show the original view." });
    }
    if (this.cleared) {
      const add = body.createEl("button", { text: "Add filter" });
      add.onclick = () => {
        this.close();
        this.add();
      };
    }
    body.createEl("button", { text: "Cancel" }).onclick = () => this.close();
  }
  onClose() {
    this.contentEl.replaceChildren();
  }
};

// src/date-filter-input.ts
function dateFilterInput(parent, op, withTime, initial, commit) {
  const group = parent.createDiv({ cls: "pv-date-filter" });
  const range = op === "is between";
  function endpoint(name, previous) {
    const line = group.createDiv({ cls: "pv-date-endpoint" });
    const select = line.createEl("select", { cls: "pv-rule-value" });
    select.setAttribute("aria-label", name + " choice");
    for (const preset of presets) select.createEl("option", { text: preset }).value = preset;
    select.value = previous?.preset ?? "Specific date";
    const field = line.createEl("input");
    const inputs = /* @__PURE__ */ new Map();
    if (previous) inputs.set(previous.preset, previous.value);
    const configure = () => {
      const absolute = select.value === "Specific date";
      field.hidden = !absolute && !select.value.includes("N days");
      field.type = absolute ? withTime ? "datetime-local" : "date" : "number";
      field.setAttribute("aria-label", absolute ? name : name + " number of days");
      field.min = absolute ? "" : "1";
      field.step = absolute && withTime ? "60" : "1";
      field.value = inputs.get(select.value) ?? (absolute ? "" : "7");
    };
    configure();
    select.onchange = () => {
      configure();
      validate();
    };
    field.oninput = () => {
      inputs.set(select.value, field.value);
      validate();
    };
    return () => ({ preset: select.value, value: field.hidden ? "" : field.value });
  }
  const start = endpoint(range ? "Start date" : "Filter date", initial?.start);
  if (range) group.createSpan({ text: "Through" });
  const end = range ? endpoint("End date", initial?.end) : void 0;
  const read = () => ({ withTime, start: start(), end: end?.() });
  const hint = group.createDiv({ cls: "pv-date-hint", attr: { role: "status" } });
  const error = group.createEl("small");
  const apply = group.createEl("button", { text: "Apply", cls: "pv-rule-apply" });
  apply.type = "button";
  apply.setAttribute("aria-label", "Apply filter value");
  function validate() {
    const rule = read();
    apply.disabled = !datePredicate(op, rule, /* @__PURE__ */ new Date());
    hint.textContent = apply.disabled ? "" : relativeDateHint(op, rule);
    hint.hidden = !hint.textContent;
    error.hidden = !apply.disabled || [rule.start, rule.end].some((t) => t?.preset === "Specific date" && !t.value);
    error.textContent = range ? "Check the dates, day counts and range order." : "Choose a valid date or positive whole day count.";
    return !apply.disabled;
  }
  validate();
  apply.onclick = () => {
    if (!validate()) return;
    const rule = read();
    commit({ id: JSON.stringify(rule), label: targetLabel(rule.start) + (rule.end ? " \u2013 " + targetLabel(rule.end) : "") });
  };
  group.onkeydown = (event) => {
    if (event.key === "Enter" && !event.isComposing && event.target?.tagName === "INPUT") {
      event.preventDefault();
      apply.click();
    }
  };
  return read;
}

// src/filter-editor.ts
var ChoicePicker = class extends import_obsidian5.FuzzySuggestModal {
  constructor(app, choices, pick) {
    super(app);
    this.choices = choices;
    this.pick = pick;
  }
  getItems() {
    return this.choices;
  }
  getItemText(choice) {
    return choice.description ?? choice.label;
  }
  onChooseItem(choice) {
    this.pick(choice);
  }
};
var FilterEditor = class {
  constructor(app, bar, controls, toggle, add, actions, callbacks) {
    this.app = app;
    this.bar = bar;
    this.controls = controls;
    this.toggle = toggle;
    this.add = add;
    this.actions = actions;
    this.callbacks = callbacks;
    this.day = "";
    this.filter = null;
    this.collapsed = false;
    this.revision = 0;
    if (!callbacks.embedded) {
      this.reminder = bar.parentElement.createDiv({ cls: "pv-filter-cleared" });
      bar.after(this.reminder);
    }
    this.bar.setAttribute("role", "group");
    this.bar.setAttribute("aria-label", "Property filters");
    this.add.textContent = "Add filter";
    this.icon(this.add, "plus");
    this.bar.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || this.callbacks.embedded && !this.draft) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.draft) this.cancel();
      else if (!this.collapsed) this.togglePanel();
      this.toggle.focus();
    });
    this.draw();
  }
  get pending() {
    return !!this.draft;
  }
  restore(filter, saved) {
    this.saved = saved;
    this.draft = void 0;
    this.filter = filter;
    this.collapsed = !!filter;
    this.draw();
  }
  sync(filter, saved) {
    const changed = saved !== this.saved;
    this.saved = saved;
    if (this.filter === filter) {
      if (changed || this.day && this.day !== (/* @__PURE__ */ new Date()).toDateString() && !this.draft) this.draw();
      return;
    }
    this.filter = filter;
    this.draft = void 0;
    this.collapsed = false;
    this.draw();
  }
  togglePanel() {
    if (!this.filter && !this.draft) {
      if (this.saved && usesTouchLayout(this.bar)) this.details();
      else this.addRow();
      return;
    }
    if (this.draft) {
      this.cancel();
      return;
    }
    this.collapsed = !this.collapsed;
    this.draw();
    if (this.bar.hidden) this.callbacks.hideNotes();
  }
  addRow() {
    const conditions = this.filter?.conditions ?? [];
    const last = conditions.at(-1);
    this.collapsed = false;
    this.draft = {
      index: conditions.length,
      operator: last ? this.defaultOperator(last.property) : "is",
      key: last && { id: last.property, label: last.propertyLabel }
    };
    this.draw();
    this.controls.querySelector(last ? ".pv-draft .pv-rule-value" : ".pv-draft .pv-rule-key")?.focus();
  }
  cancel() {
    this.draft = void 0;
    this.draw();
    (this.filter ? this.add : this.toggle).focus();
  }
  choose(title, items, apply) {
    const revision = this.revision;
    const picker = new ChoicePicker(this.app, items.sort((a, b) => natural(a.label, b.label)), (choice) => {
      if (revision === this.revision && this.bar.isConnected) apply(choice);
    });
    picker.setPlaceholder(title);
    picker.open();
  }
  icon(parent, name) {
    const icon2 = parent.createSpan({ cls: "pv-icon" });
    icon2.setAttribute("aria-hidden", "true");
    (0, import_obsidian5.setIcon)(icon2, name);
    parent.prepend(icon2);
  }
  button(parent, text, label, run) {
    const button2 = parent.createEl("button", { text });
    button2.type = "button";
    button2.setAttribute("aria-label", label);
    button2.onclick = run;
    return button2;
  }
  get temporary() {
    return this.saved ? !sameFilter(this.saved, this.filter) : !!this.filter;
  }
  reset() {
    if (!this.saved || this.draft) return;
    this.callbacks.match(copyFilter(this.saved));
    this.toggle.focus({ preventScroll: true });
  }
  details() {
    const saved = this.saved, current = this.filter;
    const valid = () => this.bar.isConnected && saved === this.saved && current === this.filter;
    new FilterDetails(
      this.app,
      saved,
      !current,
      () => {
        if (valid()) this.reset();
      },
      () => {
        if (valid()) this.addRow();
      }
    ).open();
  }
  drawState() {
    if (!this.reminder) return;
    const cleared = !!this.saved && !this.filter && !this.draft;
    const compact = usesTouchLayout(this.bar);
    this.reminder.hidden = !cleared || compact;
    this.reminder.replaceChildren();
    this.toggle.querySelector(".pv-filter-clock")?.remove();
    if (this.bar.hidden && this.temporary && (compact || !cleared)) {
      const badge = this.toggle.createSpan({ cls: "pv-filter-clock", attr: { "aria-hidden": "true" } });
      (0, import_obsidian5.setIcon)(badge, "clock-3");
      this.toggle.setAttribute("aria-description", cleared ? "Saved filters cleared. Open to restore." : "Temporary filters \xB7 " + this.filter.conditions.length);
    }
    if (!this.reminder.hidden && this.saved) {
      this.icon(this.reminder, "filter-x");
      const message2 = this.reminder.createDiv();
      message2.createEl("strong", { text: "Filters cleared" });
      message2.createDiv({ text: this.saved.conditions.length === 1 ? "Saved filter \xB7 " + describeFilter(this.saved.conditions[0]) : this.saved.conditions.length + " saved filters" });
      this.button(this.reminder, "Restore", "Restore saved filters", () => this.reset());
    }
  }
  status(head, count) {
    const compact = usesTouchLayout(this.bar);
    const multiple = count > 1;
    const temporary = this.temporary;
    const label = temporary ? "Temporary" : "Saved";
    const state = temporary && compact ? this.button(head, "", "Review temporary filters", () => this.details()) : head.createSpan({ attr: { "aria-label": label + " filters" } });
    state.classList.add("pv-filter-state");
    if (temporary && compact) {
      state.setAttribute("aria-haspopup", "dialog");
      state.toggleAttribute("disabled", !!this.draft);
    }
    state.classList.toggle("is-temporary", temporary);
    this.icon(state, temporary ? "clock-3" : "bookmark-check");
    if (!multiple) state.createSpan({ text: label });
    if (compact && multiple) head.classList.add("pv-compact-rules");
  }
  feedback() {
    if (usesTouchLayout(this.bar)) return;
    if (!this.callbacks.embedded && this.saved && this.temporary) {
      const saved = this.saved.conditions;
      const current = this.filter?.conditions;
      const one = saved.length === 1 && current?.length === 1 && saved[0].property === current[0].property && saved[0].operator === current[0].operator;
      const text = one && "label" in saved[0] ? "Saved value \xB7 " + saved[0].label : "Saved \xB7 " + saved.map(describeFilter).join(this.saved.mode === "all" ? " AND " : " OR ");
      const hint = this.list.createDiv({ cls: "pv-filter-original", text });
      this.icon(hint, "bookmark-check");
    }
  }
  draw() {
    this.revision++;
    const filter = this.filter;
    const count = filter?.conditions.length ?? 0;
    const scroll = this.list?.scrollTop ?? 0;
    this.controls.replaceChildren();
    this.bar.hidden = this.collapsed || !filter && !this.draft;
    if (this.callbacks.embedded) this.toggle.hidden = !this.bar.hidden;
    if (this.collapsed) this.toggle.dataset.filterCount = String(count);
    else delete this.toggle.dataset.filterCount;
    if (filter) this.toggle.setAttribute("aria-description", count + (count === 1 ? " active filter" : " active filters"));
    else this.toggle.removeAttribute("aria-description");
    this.toggle.setAttribute("aria-expanded", String(!this.bar.hidden));
    this.toggle.classList.toggle("is-filtered", !!filter);
    this.actions.hidden = !filter;
    this.add.disabled = !!this.draft;
    this.drawState();
    if (this.bar.hidden) return;
    const head = this.controls.createDiv({ cls: "pv-rule-header" });
    const compact = !this.callbacks.embedded && count > 1 && usesTouchLayout(this.bar);
    const title = compact ? String(count) : count ? count + (count === 1 ? " filter" : " filters") : "New filter";
    const collapse = this.button(head, title, "Toggle filter conditions", () => {
      this.togglePanel();
      (this.controls.querySelector("button") ?? this.toggle).focus();
    });
    this.icon(collapse, "chevron-down");
    if (this.callbacks.embedded) collapse.hidden = true;
    if (filter && !this.callbacks.embedded) this.status(head, count);
    if (filter && count > 1) {
      head.classList.add("pv-with-modes");
      const modes = head.createDiv({ cls: "pv-match-mode" });
      modes.setAttribute("role", "group");
      modes.setAttribute("aria-label", "Match conditions");
      for (const match of ["any", "all"]) {
        const label = match === "any" ? "Any (OR)" : "All (AND)";
        const button2 = this.button(modes, compact ? match === "any" ? "Any" : "All" : label, "Match " + label, () => {
          this.callbacks.match({ ...filter, mode: match, manual: true });
          this.controls.querySelector('[aria-pressed="true"]')?.focus();
        });
        button2.setAttribute("aria-pressed", String(filter.mode === match));
        button2.disabled = !!this.draft;
      }
    }
    if (filter && this.saved && this.temporary) {
      const reset = this.button(head, count > 1 ? "" : "Reset", "Reset to saved filters", () => this.reset());
      this.icon(reset, "rotate-ccw");
      reset.classList.add("pv-filter-reset");
      reset.disabled = !!this.draft;
    }
    this.list = this.controls.createDiv({ cls: "pv-condition-list" });
    filter?.conditions.forEach((condition, i) => this.row(i, condition));
    if (this.draft?.index === count) this.row(count);
    this.feedback();
    this.list.scrollTop = scroll;
    if (this.draft?.index === count) this.list.scrollTop = this.list.scrollHeight;
  }
  defaultOperator(property) {
    const type = this.callbacks.configuredType(property);
    return type === "date" || type === "datetime" ? "is on" : "is";
  }
  options(key) {
    return key ? operatorsFor(this.callbacks.source().properties.get(key.id), this.callbacks.configuredType(key.id)) : operatorsFor();
  }
  input(parent, kind, initial, commit) {
    const entry = parent.createDiv({ cls: "pv-rule-entry" });
    const field = entry.createEl("input", { cls: "pv-rule-value", type: "text" });
    field.placeholder = kind === "number" ? "Enter number\u2026" : "Enter text\u2026";
    field.setAttribute("aria-label", kind === "number" ? "Filter number" : "Filter text");
    field.enterKeyHint = "done";
    field.value = initial;
    const apply = this.button(entry, "Apply", "Apply filter value", () => {
      const label = field.value.trim();
      const id = kind === "number" ? parseNoteNumber(label)?.toString() : fold(label);
      if (id) commit({ id, label });
    });
    apply.className = "pv-rule-apply";
    const hint = entry.createEl("small", { text: "Enter a valid number, such as 3.5." });
    hint.setAttribute("role", "status");
    const validate = () => {
      const invalid = kind === "number" && parseNoteNumber(field.value) === void 0;
      apply.disabled = !field.value.trim() || invalid;
      hint.hidden = !invalid || !field.value.trim();
      field.setAttribute("aria-invalid", String(!!field.value.trim() && invalid));
    };
    field.oninput = validate;
    validate();
    field.onkeydown = (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        apply.click();
      }
    };
  }
  row(i, current) {
    const draft = this.draft?.index === i ? this.draft : void 0;
    const key = draft ? draft.key : current && { id: current.property, label: current.propertyLabel };
    const operator = draft?.operator ?? current?.operator ?? "is";
    const value = !draft && current && "value" in current ? { id: current.value, label: current.label } : void 0;
    const row = this.list.createDiv({ cls: "pv-condition-row" });
    row.classList.toggle("pv-draft", !!draft);
    const label = row.createDiv({ cls: "pv-filter-label" });
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Filter " + (i + 1));
    const description = [key?.label, operator, value?.label].filter(Boolean).join(" ");
    let readDates;
    const change = (choice, op, item) => {
      if (!choice || needsValue(op) && !item) {
        const next = { index: i, operator: op, key: choice };
        if (draft && choice?.id === key?.id && inputKind(operator) === inputKind(op)) {
          next.input = row.querySelector(".pv-rule-entry input")?.value;
          if (readDates) {
            const dates = readDates();
            next.dates = { ...dates, end: dates.end ?? draft.dates?.end };
          }
        }
        this.draft = next;
        this.draw();
        this.controls.querySelector(choice ? ".pv-draft .pv-rule-value" : ".pv-draft .pv-rule-key")?.focus();
        return;
      }
      const property = { property: choice.id, propertyLabel: choice.label };
      if (needsValue(op)) {
        if (item) this.callbacks.change(i, { ...property, operator: op, value: item.id, label: item.label });
      } else this.callbacks.change(i, { ...property, operator: op });
      if (row.isConnected) this.draw();
      this.list.querySelectorAll(".pv-rule-key")[i]?.focus();
    };
    const name = this.button(label, key?.label ?? "Choose property\u2026", draft ? "Choose filter property" : "Edit filter " + description, () => {
      this.choose("Find a property\u2026", [...this.callbacks.source().properties.values()], (choice) => {
        if (choice.id === key?.id) return;
        const keep = operator !== "is" && this.options(choice).includes(operator);
        change(choice, keep ? operator : this.defaultOperator(choice.id));
      });
    });
    name.className = "pv-rule-key";
    const remove = () => {
      const button2 = this.button(
        row,
        "",
        draft ? "Cancel filter edit" : "Remove filter " + description,
        () => draft ? this.cancel() : this.callbacks.change(i)
      );
      button2.className = "pv-rule-remove";
      this.icon(button2, "x");
    };
    if (!key) {
      name.classList.add("pv-choose-key");
      this.icon(name, "search");
      remove();
      return;
    }
    this.icon(name, this.callbacks.propertyIcon(key.id));
    const comparison = label.createDiv({ cls: "pv-comparison" });
    const caption = comparison.createSpan({ text: operator });
    caption.setAttribute("aria-hidden", "true");
    this.icon(comparison, "chevron-down");
    const select = comparison.createEl("select");
    select.setAttribute("aria-label", "Condition " + (i + 1));
    const options = this.options(key);
    if (!options.includes(operator)) options.push(operator);
    for (const op of options) select.createEl("option", { text: op }).value = op;
    select.value = operator;
    const kind = inputKind(operator);
    select.onchange = () => {
      const next = select.value;
      const sameShape = operator === "is between" === (next === "is between");
      change(key, next, sameShape && inputKind(next) === kind ? value : void 0);
    };
    let noValues = false;
    if (draft && isDateOperator(operator)) {
      this.list.classList.add("pv-editing-date");
      const initial = current && current.property === key.id && "value" in current && isDateOperator(current.operator) ? JSON.parse(current.value) : void 0;
      readDates = dateFilterInput(
        row,
        operator,
        this.callbacks.configuredType(key.id) === "datetime",
        draft.dates ?? initial,
        (item) => change(key, operator, item)
      );
    } else if (kind && kind !== "date" && draft) {
      const initial = current && current.property === key?.id && "label" in current && inputKind(current.operator) === kind ? current.label : "";
      this.input(row, kind, draft.input ?? initial, (item) => change(key, operator, item));
    } else if (needsValue(operator)) {
      const pick = this.button(label, value?.label ?? "Choose value\u2026", draft ? "Choose filter value" : "Edit value for " + description, () => {
        if (kind) {
          change(key, operator);
          return;
        }
        const values = this.callbacks.source().properties.get(key.id)?.values;
        const choices = [...values?.values() ?? []].filter((v) => v.id !== emptyId).map(({ id, label: label2 }) => {
          const [kind2] = JSON.parse(id);
          return { id, label: label2, description: kind2 === "string" ? label2 : label2 + " (" + kind2 + ")" };
        });
        this.choose("Find a value\u2026", choices, (item) => change(key, operator, item));
      });
      pick.className = "pv-rule-value";
      if (value && isDateOperator(operator) && !usesTouchLayout(this.bar)) {
        const text = relativeDateHint(operator, JSON.parse(value.id));
        if (text) {
          this.day = (/* @__PURE__ */ new Date()).toDateString();
          const hint = row.createDiv({ cls: "pv-date-hint", text });
          this.icon(hint, "calendar-days");
        }
      }
      if (value && value.label.length > 18) pick.classList.add("pv-long-value");
      if (draft) {
        const values = this.callbacks.source().properties.get(key.id)?.values;
        if (!values?.size || values.size === 1 && values.has(emptyId)) {
          pick.disabled = true;
          noValues = true;
        }
      }
    }
    remove();
    if (noValues) row.createEl("small", { text: "No values to choose. Try \u201Cis empty\u201D or \u201Cexists\u201D." });
    if (this.draft && !draft) row.querySelectorAll("button,select").forEach((control) => control.setAttribute("disabled", ""));
    if (draft && current) {
      const previous = [current.propertyLabel, current.operator, "label" in current ? current.label : ""].join(" ").trim();
      row.createEl("small", { text: "Still applied: " + previous });
    }
  }
};

// src/manual-order-drag.ts
function attachManualOrderDrag({ rows: rows2, keys, scrollEl, onDrop, onStart, onEnd }) {
  const doc = scrollEl.ownerDocument, win = doc.defaultView;
  let state;
  let indicator, frame;
  let before;
  const header = (row) => row.querySelector(".pv-property-row") ?? row;
  const clear = (notify = true) => {
    const previous = state;
    state = void 0;
    before = void 0;
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    frame = void 0;
    indicator?.remove();
    indicator = void 0;
    scrollEl.classList.remove("pv-dragging");
    scrollEl.querySelectorAll(".pv-drag-other-group").forEach((row) => row.classList.remove("pv-drag-other-group"));
    try {
      if (previous?.grip.hasPointerCapture?.(previous.id)) previous.grip.releasePointerCapture(previous.id);
    } catch {
    }
    if (previous && notify) onEnd?.();
  };
  const update = () => {
    if (!state?.active || !indicator) return;
    const y = state.currentY, viewport = scrollEl.getBoundingClientRect();
    const allRows = Array.from(scrollEl.querySelectorAll(":scope > .pv-group"));
    const firstIndex = allRows.indexOf(rows2[0]), lastIndex = allRows.indexOf(rows2[rows2.length - 1]);
    const first = header(rows2[0]).getBoundingClientRect(), last = rows2[rows2.length - 1].getBoundingClientRect();
    const top = firstIndex > 0 ? first.top : viewport.top;
    const bottom = lastIndex < allRows.length - 1 ? allRows[lastIndex + 1].getBoundingClientRect().top : viewport.bottom;
    if (state.currentX < viewport.left || state.currentX > viewport.right || y < Math.max(top, viewport.top) || y >= Math.min(bottom, viewport.bottom)) {
      before = void 0;
      indicator.hidden = true;
      return;
    }
    const target = rows2.findIndex((row) => {
      const rect = header(row).getBoundingClientRect();
      return y < rect.top + rect.height / 2;
    });
    before = target < 0 ? null : keys[target];
    indicator.hidden = false;
    const indicatorTop = target < 0 ? last.bottom : header(rows2[target]).getBoundingClientRect().top;
    indicator.style.top = `${indicatorTop - viewport.top + scrollEl.scrollTop}px`;
  };
  const tick = () => {
    if (!state?.active) return;
    const rect = scrollEl.getBoundingClientRect(), y = state.currentY;
    const delta = y < rect.top + 40 ? -Math.min(12, (rect.top + 40 - y) / 3) : y > rect.bottom - 40 ? Math.min(12, (y - rect.bottom + 40) / 3) : 0;
    if (delta) scrollEl.scrollTop += delta;
    update();
    frame = win.requestAnimationFrame(tick);
  };
  const down = (event) => {
    if (event.button !== 0 || event.isPrimary === false || state) return;
    const grip = event.target.closest(".pv-grip");
    const row = grip?.closest(".pv-group"), index = row ? rows2.indexOf(row) : -1;
    if (!grip || index < 0 || rows2.length < 2) return;
    grip.focus({ preventScroll: true });
    state = { id: event.pointerId, key: keys[index], grip, x: event.clientX, y: event.clientY, currentY: event.clientY, currentX: event.clientX, active: false };
    onStart?.();
    try {
      grip.setPointerCapture(event.pointerId);
    } catch {
    }
  };
  const move = (event) => {
    if (!state || state.id !== event.pointerId) return;
    state.currentY = event.clientY;
    state.currentX = event.clientX;
    if (!state.active && Math.hypot(event.clientX - state.x, event.clientY - state.y) >= 4) {
      state.active = true;
      scrollEl.classList.add("pv-dragging");
      scrollEl.querySelectorAll(":scope > .pv-group").forEach((row) => row.classList.toggle("pv-drag-other-group", !rows2.includes(row)));
      indicator = scrollEl.createDiv({ cls: "pv-drop-indicator" });
      indicator.setAttribute("aria-hidden", "true");
      frame = win.requestAnimationFrame(tick);
    }
    if (state.active) {
      event.preventDefault();
      update();
    }
  };
  const up = (event) => {
    if (!state || state.id !== event.pointerId) return;
    const { key, active } = state;
    state.currentY = event.clientY;
    state.currentX = event.clientX;
    update();
    const target = before;
    clear(false);
    if (!active) {
      onEnd?.();
      return;
    }
    event.preventDefault();
    const suppress = (click) => {
      click.preventDefault();
      click.stopImmediatePropagation();
      remove();
    };
    const remove = () => {
      doc.removeEventListener("click", suppress, true);
      doc.removeEventListener("pointerdown", remove, true);
      win.clearTimeout(timer);
    };
    const timer = win.setTimeout(remove, 500);
    doc.addEventListener("click", suppress, true);
    doc.addEventListener("pointerdown", remove, true);
    try {
      if (target !== void 0) onDrop(key, target);
    } finally {
      onEnd?.();
    }
  };
  const cancel = (event) => {
    if (state?.id === event.pointerId) clear();
  };
  const keydown = (event) => {
    if (state && event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      clear();
    }
  };
  scrollEl.addEventListener("pointerdown", down);
  doc.addEventListener("pointermove", move, { passive: false });
  doc.addEventListener("pointerup", up);
  doc.addEventListener("pointercancel", cancel);
  doc.addEventListener("lostpointercapture", cancel);
  doc.addEventListener("keydown", keydown, true);
  return () => {
    clear();
    scrollEl.removeEventListener("pointerdown", down);
    doc.removeEventListener("pointermove", move);
    doc.removeEventListener("pointerup", up);
    doc.removeEventListener("pointercancel", cancel);
    doc.removeEventListener("lostpointercapture", cancel);
    doc.removeEventListener("keydown", keydown, true);
  };
}

// src/view-panel.ts
function icon(parent, name) {
  const span = parent.createSpan({ cls: "pv-icon" });
  (0, import_obsidian6.setIcon)(span, name);
  return span;
}
function button(parent, label, run, glyph) {
  const item = parent.createEl("button", { attr: { type: "button", "aria-label": label } });
  if (glyph) icon(item, glyph);
  else item.textContent = label;
  item.addEventListener("click", run);
  return item;
}
var ViewPanel = class _ViewPanel {
  constructor(host, title, action, save, close) {
    this.host = host;
    this.detach = [];
    host.classList.add("pv-configuring");
    this.root = host.createDiv({ cls: "pv-view-editor" });
    this.header = this.root.createDiv({ cls: "pv-edit-head" });
    icon(this.header, "panels-top-left");
    this.header.createEl("strong", { text: title });
    button(this.header, "Close without saving", close, "x");
    this.body = this.root.createDiv({ cls: "pv-edit-body" });
    const foot = this.root.createDiv({ cls: "pv-edit-foot" });
    this.total = foot.createDiv({ attr: { role: "status" } });
    button(foot, "Cancel", close);
    this.submit = button(foot, action, save);
    this.submit.classList.add("mod-cta");
    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    });
    this.header.querySelector("button")?.focus({ preventScroll: true });
  }
  cleanup() {
    this.detach.splice(0).forEach((dispose) => dispose());
  }
  destroy() {
    this.cleanup();
    this.root.remove();
    this.host.classList.remove("pv-configuring");
  }
  rows(list, keys, label, move, decorate, glyph) {
    if (!keys.length) return;
    const drop = (key, before) => {
      const result = placeInGroup(keys, key, keys, before);
      move(result);
    };
    const rows2 = keys.map((key, i) => {
      const row = list.createDiv({ cls: "pv-group pv-edit-row" });
      const handle = icon(row, "grip-vertical");
      handle.classList.add("pv-grip");
      handle.tabIndex = -1;
      if (glyph) icon(row, glyph(key));
      row.createSpan({ cls: "pv-edit-label", text: label(key) });
      decorate(row, key);
      for (const up of [true, false]) {
        const action = "Move " + label(key) + (up ? " up" : " down");
        const arrow = button(row, action, () => {
          drop(key, up ? keys[i - 1] : keys[i + 2] ?? null);
          const next = Array.from(list.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === action);
          (next?.disabled ? next.parentElement?.querySelector("button:enabled") : next)?.focus();
        }, up ? "arrow-up" : "arrow-down");
        arrow.disabled = up ? i === 0 : i === keys.length - 1;
      }
      return row;
    });
    this.detach.push(attachManualOrderDrag({ rows: rows2, keys, scrollEl: list, onDrop: drop }));
  }
  static manage(host, groups, save, close) {
    const initial = groups.map((group) => [...group.profiles()]);
    const drafts = initial.map((profiles) => [...profiles]);
    const panel = new _ViewPanel(host, "Manage views", "Save order", () => {
      if (groups.some((g, i) => g.profiles().length !== initial[i].length || g.profiles().some((p, j) => p !== initial[i][j]))) {
        new import_obsidian6.Notice("Views changed. Reopen Manage views to try again.");
        return;
      }
      groups.forEach((g, i) => g.profiles().splice(0, initial[i].length, ...drafts[i]));
      save();
    }, close);
    const count = drafts.flat().length;
    panel.total.textContent = count + (count === 1 ? " saved view" : " saved views");
    const draw = () => {
      panel.cleanup();
      const list = panel.body, top = list.scrollTop;
      list.replaceChildren();
      list.createEl("p", { text: "Move saved views within each group. The default view stays first." });
      groups.forEach((group, i) => {
        list.createDiv({ cls: "pv-view-group", text: group.name });
        const fixed = list.createDiv({ cls: "pv-edit-row" });
        icon(fixed, i ? "text-quote" : "layers");
        fixed.createSpan({ cls: "pv-edit-label", text: group.builtin });
        fixed.createSpan({ text: "Default" });
        const byId = new Map(drafts[i].map((p) => [p.id, p]));
        panel.rows(list, [...byId.keys()], (id) => byId.get(id).name, (order) => {
          drafts[i] = order.map((id) => byId.get(id));
          draw();
        }, (row, id) => {
          row.classList.toggle("is-active", group.active === id);
          row.createSpan({ text: String(group.count(byId.get(id))) });
        });
      });
      list.scrollTop = top;
    };
    draw();
    return panel;
  }
  static edit(host, o, close) {
    let original = o.active;
    const keys = new Set(o.keys);
    let folders = normalizeFolders(o.folders);
    let filter = original?.filter ? copyFilter(original.filter) : original ? null : o.current && copyFilter(o.current);
    let order = o.order?.slice(), manual = o.manual, override = o.manualOverride;
    const panel = new _ViewPanel(host, original ? "Edit view" : "New view", original ? "Save changes" : "Create view", () => {
      const name = input.value.trim();
      if (!name) {
        new import_obsidian6.Notice("Enter a name for this view.");
        input.focus();
        return;
      }
      if (["all properties", "inline properties"].includes(fold(name)) || o.profiles.some((p) => p !== original && fold(p.name) === fold(name))) {
        new import_obsidian6.Notice("A view with that name already exists.");
        input.focus();
        return;
      }
      if (!keys.size) {
        new import_obsidian6.Notice("Please select at least one property.");
        return;
      }
      if (editor.pending) {
        new import_obsidian6.Notice("Finish or cancel the pending filter first.");
        open(filters);
        return;
      }
      if (!folders.length && !filter && sameKeys([...keys], [...o.source.properties.keys()])) {
        new import_obsidian6.Notice("Choose fewer properties or add a folder or filter to create a distinct view.");
        return;
      }
      const draft = {
        id: original?.id ?? host.ownerDocument.defaultView.crypto.randomUUID(),
        name,
        keys: [...keys],
        folders,
        order,
        manual: override,
        filter: filter ? copyFilter(filter) : void 0
      };
      o.save(original, draft, original?.filter ? !sameFilter(original.filter, filter) : !!filter);
    }, close);
    const body = panel.body;
    const nameLabel = body.createEl("label", { cls: "pv-edit-name", text: "View name" });
    const input = nameLabel.createEl("input", { cls: "pv-profile-name", attr: { type: "text", maxlength: "80", placeholder: "View name, e.g. Writing" } });
    input.value = original?.name ?? "";
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) panel.submit.click();
    });
    const sections = [];
    function open(section2) {
      sections.forEach((part) => {
        const expanded = part === section2;
        part.querySelector("button").setAttribute("aria-expanded", String(expanded));
        part.lastElementChild.hidden = !expanded;
      });
    }
    function section(title, glyph) {
      const part = body.createDiv({ cls: "pv-edit-section" });
      sections.push(part);
      const toggle = button(part, title, () => open(content2.hidden ? part : void 0), glyph);
      toggle.createSpan({ cls: "pv-edit-label", text: title });
      toggle.createSpan({ cls: "pv-edit-info" });
      icon(toggle, "chevron-right");
      const content2 = part.createDiv({ cls: "pv-edit-content" });
      return part;
    }
    const props = section("Properties", "panels-top-left"), paths = section("Folders", "folder");
    const filters = section("Filters", "filter"), ordering = section("Property order", "list-ordered");
    const content = (part) => part.querySelector(".pv-edit-content");
    const info = (part, text) => {
      part.querySelector(".pv-edit-info").textContent = text;
    };
    open(props);
    if (original) {
      const duplicate = button(panel.header, "Duplicate", () => {
        const from = original.name;
        original = void 0;
        duplicate.remove();
        panel.header.querySelector("strong").textContent = "Duplicate view";
        panel.submit.textContent = "Create view";
        panel.submit.setAttribute("aria-label", "Create view");
        const note = body.createDiv({ cls: "pv-copy-note", text: "Copy settings from " + from + ". Changes here won\u2019t affect the original view." });
        body.prepend(note);
        let number = 1;
        do {
          const suffix = " copy" + (number === 1 ? "" : " " + number);
          input.value = from.slice(0, 80 - suffix.length) + suffix;
          number++;
        } while (o.profiles.some((p) => fold(p.name) === fold(input.value)));
        open();
        body.scrollTop = 0;
        if (!usesTouchLayout(host)) input.select();
      }, "copy");
      duplicate.createSpan({ text: "Duplicate" });
      panel.header.insertBefore(duplicate, panel.header.querySelector("button"));
    } else if (!usesTouchLayout(host)) input.focus();
    const tools = content(props).createDiv({ cls: "pv-edit-tools" });
    const search = tools.createEl("input", { attr: { type: "search", placeholder: "Find properties\u2026", "aria-label": "Find properties" } });
    button(tools, "All", () => {
      for (const key of o.source.properties.keys()) keys.add(key);
      drawChoices();
    });
    button(tools, "None", () => {
      keys.clear();
      drawChoices();
    });
    const choices = content(props).createDiv();
    search.addEventListener("input", () => drawChoices(false));
    const filterArea = content(filters);
    filterArea.createEl("p", { text: "Apply these filters whenever the view opens." });
    const temporary = o.current;
    if (original && temporary && !sameFilter(temporary, filter)) {
      button(filterArea, "Use current filters", () => set(copyFilter(temporary)));
    }
    const start = button(filterArea, "Add filter", () => editor.togglePanel());
    const bar = filterArea.createDiv({ cls: "pv-filter-bar" });
    const controls = bar.createDiv({ cls: "pv-filter-controls" });
    const actions = bar.createDiv({ cls: "pv-filter-actions" });
    const add = button(actions, "Add filter", () => editor.addRow());
    button(actions, "Clear", () => set(null));
    filterArea.createEl("p", { text: "Temporary changes stay with this view until you save them." });
    const editor = new FilterEditor(o.app, bar, controls, start, add, actions, {
      source: () => o.source,
      propertyIcon: o.glyph,
      configuredType: o.type,
      match: set,
      hideNotes: () => {
      },
      embedded: true,
      change: (i, next) => {
        if (next && filter?.conditions.some((c, j) => i !== j && c.property === next.property && c.operator === next.operator && (!("value" in c) || "value" in next && c.value === next.value))) {
          new import_obsidian6.Notice("This filter already exists.");
          return;
        }
        set(changeCondition(filter, i, next));
      }
    });
    function set(next) {
      filter = next;
      editor.sync(filter);
      refresh();
    }
    const mode = content(ordering).createDiv({ cls: "pv-order-mode" });
    const auto = button(mode, "Default", () => {
      override = manual = false;
      drawOrder();
    });
    const custom = button(mode, "Manual", () => {
      override = manual = true;
      order ?? (order = [...o.keys]);
      drawOrder();
    });
    const list = content(ordering).createDiv({ cls: "pv-edit-list" });
    let eligible = [], matches3 = null;
    const label = (id) => o.source.properties.get(id)?.label ?? id;
    function drawOrder() {
      panel.cleanup();
      const top = list.scrollTop;
      list.replaceChildren();
      auto.setAttribute("aria-pressed", String(!manual));
      custom.setAttribute("aria-pressed", String(manual));
      info(ordering, manual ? "Manual" : "Default");
      if (!manual) return;
      const selected = eligible.filter((key) => keys.has(key));
      const sorted = sortByOrder(selected.map((id) => ({ id, label: label(id) })), order ?? o.keys).map((n) => n.id);
      for (const pinned of [true, false]) {
        const group = sorted.filter((key) => o.pins.has(key) === pinned);
        panel.rows(list, group, label, (next) => {
          override = true;
          const members = new Set(group);
          const full = [.../* @__PURE__ */ new Set([...order ?? [], ...sorted])];
          let i = 0;
          order = full.map((key) => members.has(key) ? next[i++] : key);
          drawOrder();
        }, (row) => {
          if (pinned) icon(row, "pin");
        }, o.glyph);
      }
      list.scrollTop = top;
    }
    function update() {
      const selected = eligible.filter((k) => keys.has(k));
      const paths2 = /* @__PURE__ */ new Set();
      if (!matches3) for (const key of selected) o.source.properties.get(key)?.paths.forEach((path) => paths2.add(path));
      const n = matches3?.size ?? paths2.size;
      info(props, selected.length + " of " + eligible.length);
      panel.total.replaceChildren();
      panel.total.createEl("strong", { text: selected.length + (selected.length === 1 ? " property" : " properties") });
      panel.total.createSpan({ text: n + (n === 1 ? " matching note" : " matching notes") });
      drawOrder();
    }
    function drawChoices(recount = true) {
      choices.replaceChildren();
      const query = fold(search.value);
      for (const key of eligible) {
        if (!fold(label(key)).includes(query)) continue;
        const row = choices.createEl("label", { cls: "pv-edit-choice" });
        const check = row.createEl("input", { attr: { type: "checkbox" } });
        check.checked = keys.has(key);
        check.addEventListener("change", () => {
          if (check.checked) keys.add(key);
          else keys.delete(key);
          update();
        });
        icon(row, o.glyph(key));
        row.createSpan({ text: label(key) });
      }
      if (!choices.childElementCount) choices.createEl("p", { text: "No matching properties." });
      if (recount) update();
    }
    function refresh() {
      const holder = content(paths);
      holder.replaceChildren();
      info(paths, folders.length === 1 ? folders[0] : folders.length ? folders.length + " folders" : "Entire vault");
      holder.createEl("p", { text: "Include notes in these folders and their subfolders." });
      const chips2 = holder.createDiv({ cls: "pv-edit-folders" });
      for (const path of folders) {
        const chip = chips2.createDiv({ cls: "pv-edit-row is-active" });
        icon(chip, "folder");
        chip.createSpan({ cls: "pv-edit-label", text: path });
        chip.classList.toggle("is-unavailable", !o.available(path));
        button(chip, "Remove " + path, () => {
          folders = folders.filter((p) => p !== path);
          refresh();
        }, "x");
      }
      const include = (path) => {
        if (!panel.root.isConnected) return;
        folders = normalizeFolders([...folders, path]);
        refresh();
      };
      button(chips2, "+ Add folder", () => o.choose(folders, include));
      info(filters, filter ? filter.conditions.length + " saved" : "None");
      const included = folders.length ? folderPaths(filter ? o.source.indexedPaths() : o.source.paths(), folders, o.excluded) : null;
      const filtered = filter ? matchingNotes(o.source, filter) : null;
      matches3 = intersectPaths(included, filtered);
      const counts = /* @__PURE__ */ new Map();
      for (const path of filtered ?? o.source.paths()) {
        for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
          const folder = path.slice(0, i);
          counts.set(folder, (counts.get(folder) ?? 0) + 1);
        }
      }
      const suggestions = folderChoices([...counts.keys()], folders, o.excluded).filter((path) => !folders.some((f) => f.startsWith(path + "/")) && o.available(path)).sort((a, b) => counts.get(b) - counts.get(a) || natural(a, b));
      for (const path of suggestions.slice(0, 3)) {
        const n = counts.get(path);
        const option = button(chips2, "Include folder " + path, () => include(path), "folder");
        option.createSpan({ cls: "pv-edit-label", text: path });
        option.createSpan({ text: n + (n === 1 ? " note" : " notes") });
      }
      const omit = new Set(filter?.conditions.map((c) => c.property));
      eligible = [...o.source.properties.values()].filter((p) => !omit.has(p.id) && !o.hidden.has(p.id) && (!matches3 || Array.from(p.paths).some((path) => matches3.has(path)))).map((p) => p.id);
      eligible.sort((a, b) => natural(label(a), label(b)));
      drawChoices();
    }
    set(filter);
    return panel;
  }
};

// src/search-tree-renderer.ts
var SearchTreeRenderer = class {
  constructor(root) {
    this.root = root;
    this.pending = /* @__PURE__ */ new Map();
    this.ready = [];
    this.generation = 0;
    this.win = root.ownerDocument.defaultView;
  }
  reset() {
    this.generation++;
    this.observer?.disconnect();
    this.observer = void 0;
    this.pending.clear();
    this.ready = [];
    if (this.frame !== void 0) this.win.cancelAnimationFrame(this.frame);
    this.frame = void 0;
  }
  add(parent, height, render, eager = false) {
    if (eager || !this.win.IntersectionObserver) {
      render();
      return;
    }
    if (!this.observer) {
      const generation = this.generation;
      this.observer = new this.win.IntersectionObserver((entries2) => {
        if (generation !== this.generation) return;
        for (const entry of entries2) if (entry.isIntersecting && this.pending.has(entry.target)) {
          this.observer?.unobserve(entry.target);
          this.ready.push(entry.target);
        }
        this.schedule();
      }, { root: this.root, rootMargin: "300px 0px" });
    }
    parent.style.minHeight = `${Math.max(28, height)}px`;
    parent.setAttribute("aria-busy", "true");
    parent.classList.add("pv-search-pending");
    this.pending.set(parent, render);
    this.observer.observe(parent);
  }
  /** Keyboard navigation and range selection need the complete branch in DOM order. */
  flush(root) {
    for (const [parent, render] of this.pending) {
      if (root === parent || root.contains(parent)) {
        this.pending.delete(parent);
        this.observer?.unobserve(parent);
        parent.style.removeProperty("min-height");
        parent.removeAttribute("aria-busy");
        parent.classList.remove("pv-search-pending");
        render();
      }
    }
  }
  schedule() {
    if (this.frame !== void 0 || !this.ready.length) return;
    const generation = this.generation;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = void 0;
      if (generation !== this.generation) return;
      const start = this.win.performance.now();
      this.ready.sort((a, b) => a.compareDocumentPosition(b) & this.win.Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      while (this.ready.length) {
        const parent = this.ready.shift(), render = this.pending.get(parent);
        this.pending.delete(parent);
        if (render && parent.isConnected) {
          parent.style.removeProperty("min-height");
          parent.removeAttribute("aria-busy");
          parent.classList.remove("pv-search-pending");
          render();
          if (generation !== this.generation) return;
        }
        if (this.win.performance.now() - start >= 6) break;
      }
      this.schedule();
    });
  }
};

// src/bulk-scope.ts
var import_obsidian7 = require("obsidian");
function resolveSelectionScope(targets, recursive, includes) {
  const all = /* @__PURE__ */ new Map();
  const visited = /* @__PURE__ */ new Set();
  let folders = false;
  const visit = (file, depth) => {
    if (file instanceof import_obsidian7.TFile) {
      all.set(file.path, file);
      return;
    }
    if (!(file instanceof import_obsidian7.TFolder) || visited.has(file.path))
      return;
    if (depth > 0 && !recursive)
      return;
    visited.add(file.path);
    folders = true;
    for (const child of file.children)
      visit(child, depth + 1);
  };
  for (const target of targets)
    visit(target, 0);
  let skippedExcluded = 0, skippedNonMarkdown = 0;
  const paths = [];
  for (const file of all.values())
    if (file.extension.toLowerCase() !== "md")
      skippedNonMarkdown++;
    else if (!includes(file.path))
      skippedExcluded++;
    else
      paths.push(file.path);
  paths.sort();
  const folder = targets.length === 1 && targets[0] instanceof import_obsidian7.TFolder;
  return { kind: folder ? "folder" : "selection", label: folder ? targets[0].path : `${paths.length} selected notes`, paths, ...folders ? { includeSubfolders: recursive } : {}, skippedExcluded, skippedNonMarkdown };
}
function resolveTreeScope(vault, paths, label, includes, treeProperty) {
  const files = [...new Set(paths)].map((path) => vault.getAbstractFileByPath(path)).filter((file) => file instanceof import_obsidian7.TFile);
  return { ...resolveSelectionScope(files, false, includes), kind: "tree", label, treeProperty };
}

// src/property-catalog.ts
var typeLabels = { text: "Text", list: "List", number: "Number", checkbox: "Checkbox", date: "Date", datetime: "Date and time" };
var typeIcons = { text: "text", list: "list", number: "hash", checkbox: "check-square", date: "calendar", datetime: "calendar-clock" };
function inferType(values) {
  const counts = /* @__PURE__ */ new Map();
  for (const value of values.filter((v) => !isEmpty(v))) {
    const type = Array.isArray(value) ? "list" : typeof value === "number" ? "number" : typeof value === "boolean" ? "checkbox" : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? "date" : typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) ? "datetime" : "text";
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return { type: sorted.length && sorted[0][1] !== sorted[1]?.[1] ? sorted[0][0] : "text", mixed: counts.size > 1 };
}
function propertyCatalog(index, paths, configured, getFrontmatter) {
  const scope = new Set(paths), scoped = index.scoped(scope);
  return [...index.properties.values()].map((property) => {
    const samples = [...property.paths].sort((a, b) => Number(scope.has(b)) - Number(scope.has(a)) || natural(a, b)).slice(0, 200).map((path) => {
      const fm = getFrontmatter(path) ?? {};
      const keys = matchingKeys(fm, property.label);
      return keys.length === 1 ? fm[keys[0]] : void 0;
    });
    const inferred = inferType(samples);
    return { key: property.label, type: fold(property.label) === "tags" ? "list" : configured(property.label) ?? inferred.type, mixed: inferred.mixed, inScope: scoped.properties.get(property.id)?.paths.size ?? 0, ...isReserved(property.label) ? { disabledReason: "Unavailable" } : {} };
  }).sort((a, b) => natural(a.key, b.key));
}
function matchChoices(choices, query, used) {
  const q = fold(query);
  return choices.filter((c) => fold(c.key).includes(q) && !used.has(fold(c.key))).sort((a, b) => Number(fold(b.key).startsWith(q)) - Number(fold(a.key).startsWith(q)) || b.inScope - a.inScope || natural(a.key, b.key)).slice(0, 50);
}
function valueSuggestions(index, key, paths) {
  const scope = new Set(paths);
  return [...index.properties.get(fold(key))?.values.values() ?? []].filter((v) => JSON.parse(v.id)[0] === "string" || JSON.parse(v.id)[0] === "number").map((v) => ({ label: v.label, count: [...v.paths].filter((path) => scope.has(path)).length })).sort((a, b) => b.count - a.count || natural(a.label, b.label)).slice(0, 20).map((v) => v.label);
}

// src/bulk-properties-service.ts
var NoChanges = class extends Error {
};
var BulkPropertiesService = class {
  constructor(host, editor) {
    this.host = host;
    this.editor = editor;
  }
  preview(paths, request) {
    const mode = "rows" in request ? "add" : "remove", keys = "rows" in request ? request.rows.map((r) => r.key) : request.keys;
    const notes2 = [...new Set(paths)].map((path) => {
      if (!this.host.eligible(path))
        return { path, changes: [], skipped: [{ key: "", reason: "not-found or excluded" }] };
      const fm = this.host.frontmatter(path);
      if (!fm)
        return { path, changes: [], skipped: [], error: "Metadata is not ready. Refresh and preview again." };
      try {
        return "rows" in request ? previewAdd(path, fm, request.rows, request.exists, request.delimiter) : previewRemove(path, fm, request.keys);
      } catch (error) {
        return { path, changes: [], skipped: [], error: String(error) };
      }
    });
    return { mode, notes: notes2, keys, types: new Map(keys.map((key) => [key, this.host.configuredType(key)])) };
  }
  async apply(plan, progress = () => {
  }) {
    return this.editor.runExclusive(async () => {
      const results = [], snapshots = [];
      const notes2 = plan.notes.filter((note) => note.changes.length);
      for (const [index, note] of notes2.entries()) {
        const result = { path: note.path, changes: [], skipped: [...note.skipped] };
        if (!this.host.eligible(note.path))
          result.skipped.push({ key: "", reason: "not-found or excluded" });
        else
          try {
            await this.host.process(note.path, (fm) => {
              if (!this.host.eligible(note.path)) {
                result.skipped.push({ key: "", reason: "not-found or excluded" });
                throw new NoChanges();
              }
              const changes = [];
              for (const planned of note.changes) {
                const matches3 = matchingKeys(fm, planned.key), current = matches3.length === 1 ? fm[matches3[0]] : void 0;
                const requestKey = plan.keys.find((key) => matchingKeys({ [planned.key]: true }, key).length) ?? planned.key;
                const reason = matches3.length > 1 ? "ambiguous-key" : matches3.length === 1 !== planned.existed || !sameBulkValue(current, planned.before) || this.host.configuredType(requestKey) !== plan.types.get(requestKey) ? "changed-since-preview" : void 0;
                if (reason) {
                  result.skipped.push({ key: planned.key, reason });
                  continue;
                }
                changes.push({ ...planned, key: matches3[0] ?? planned.key, before: cloneBulkValue(current), after: cloneBulkValue(planned.after) });
              }
              if (!changes.length)
                throw new NoChanges();
              applyChanges(fm, changes);
              result.changes = changes;
            });
            if (result.changes.length)
              snapshots.push({ path: note.path, changes: result.changes });
          } catch (error) {
            result.changes = [];
            if (!(error instanceof NoChanges))
              result.error = error instanceof Error ? error.message : String(error);
          }
        results.push(result);
        progress(index + 1, notes2.length);
        if ((index + 1) % 25 === 0)
          await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
      if (snapshots.length) {
        let pending = snapshots;
        this.editor.rememberUndo(async () => {
          const remaining = [], failures = [];
          let restored = 0, skipped = 0;
          for (const snapshot of pending) {
            if (!this.host.eligible(snapshot.path)) {
              remaining.push(snapshot);
              skipped++;
              continue;
            }
            let successful = 0;
            const conflicts = [];
            try {
              await this.host.process(snapshot.path, (fm) => {
                if (!this.host.eligible(snapshot.path))
                  throw new NoChanges();
                for (const entry of snapshot.changes) {
                  const keys = matchingKeys(fm, entry.key), absent = entry.action === "remove";
                  if (keys.length > 1 || (absent ? keys.length !== 0 : keys.length !== 1 || !sameBulkValue(fm[keys[0]], entry.after))) {
                    conflicts.push(entry);
                    continue;
                  }
                  if (entry.existed)
                    setOwnValue(fm, keys[0] ?? entry.key, cloneBulkValue(entry.before));
                  else
                    delete fm[keys[0]];
                  successful++;
                }
                if (!successful)
                  throw new NoChanges();
              });
              if (successful)
                restored++;
              if (conflicts.length) {
                remaining.push({ path: snapshot.path, changes: conflicts });
                skipped++;
              }
            } catch (error) {
              remaining.push(snapshot);
              if (error instanceof NoChanges)
                skipped++;
              else
                failures.push({ path: snapshot.path, message: String(error) });
            }
          }
          pending = remaining;
          return { restored, skipped, failures };
        }, true);
      }
      return [...plan.notes.filter((note) => !note.changes.length), ...results];
    });
  }
};

// src/bulk-properties-modal.ts
var import_obsidian10 = require("obsidian");

// src/edit-review.ts
var import_obsidian8 = require("obsidian");
var notes = (count) => count + (count === 1 ? " note" : " notes");
function reviewLayout(modal, icon2) {
  const { containerEl, modalEl, contentEl, titleEl } = modal;
  containerEl.classList.add("pv-note-modal-container", "pv-review-container");
  modalEl.classList.add("pv-note-value-modal", "pv-review-modal");
  contentEl.classList.add("pv-edit-modal", "pv-note-edit");
  const symbol = titleEl.createSpan({ cls: "pv-review-symbol" });
  (0, import_obsidian8.setIcon)(symbol, icon2);
  titleEl.prepend(symbol);
  const fields2 = contentEl.createDiv({ cls: "pv-note-edit-scroll" });
  const disposeViewport = fitModalViewport(containerEl);
  const win = contentEl.ownerDocument.defaultView;
  let frame;
  const reveal = () => {
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => {
      frame = void 0;
      const active = contentEl.ownerDocument.activeElement;
      if (!active || !fields2.contains(active)) return;
      const field = active.getBoundingClientRect(), area = fields2.getBoundingClientRect();
      if (field.bottom > area.bottom) fields2.scrollTop += field.bottom - area.bottom;
      else if (field.top < area.top) fields2.scrollTop -= area.top - field.top;
    });
  };
  win.visualViewport?.addEventListener("resize", reveal);
  win.visualViewport?.addEventListener("scroll", reveal);
  win.addEventListener("resize", reveal);
  fields2.addEventListener("focusin", reveal);
  return { fields: fields2, dispose: () => {
    disposeViewport();
    if (frame !== void 0) win.cancelAnimationFrame(frame);
    win.visualViewport?.removeEventListener("resize", reveal);
    win.visualViewport?.removeEventListener("scroll", reveal);
    win.removeEventListener("resize", reveal);
    fields2.removeEventListener("focusin", reveal);
  } };
}
function reviewScope(parent, scope, prefix) {
  const line = parent.createDiv({ cls: "pv-review-scope" });
  (0, import_obsidian8.setIcon)(line.createSpan(), scope?.search ? "search" : "folder");
  line.createSpan({ text: [prefix, scope?.label ?? "All included folders"].filter(Boolean).join(" \xB7 ") });
}
function currentField(parent, name, value) {
  const pair = parent.createDiv({ cls: "pv-review-pair" });
  const field = pair.createDiv({ cls: "pv-edit-field" });
  field.createSpan({ text: name });
  field.createDiv({ cls: "pv-current", text: value });
  return pair;
}
function editDetails(parent, text, inline = false) {
  const info = parent.createEl("details", { cls: "pv-review-info" });
  info.createEl("summary", { text: "Edit details" });
  info.createEl("p", { text });
  info.createEl("p", { text: inline ? "Undo last inline property edit restores the last successful inline batch. Notes edited afterward are skipped." : "Undo last property edit restores the last successful batch. Later edits are protected. YAML comments and quoting may change." });
  const line = parent.createDiv({ cls: "pv-review-undo" });
  (0, import_obsidian8.setIcon)(line.createSpan(), "undo-2");
  line.createSpan({ text: "Undo lasts until the next successful " + (inline ? "inline " : "") + "edit or plugin reload." });
}
function warning(parent, message2, danger = false) {
  const box = parent.createDiv({ cls: danger ? "pv-review-warning is-danger" : "pv-review-warning" });
  (0, import_obsidian8.setIcon)(box.createSpan(), danger ? "trash-2" : "alert-triangle");
  box.createSpan({ text: message2 });
}
function noteLabel(parent, path) {
  const slash = path.lastIndexOf("/");
  const note = parent.createDiv({ cls: "pv-edit-path", attr: { title: path } });
  (0, import_obsidian8.setIcon)(note.createSpan(), "file-text");
  const name = note.createDiv();
  name.createEl("strong", { text: path.slice(slash + 1).replace(/\.md$/i, "") });
  if (slash >= 0) name.createEl("small", { text: path.slice(0, slash) });
}
function diff(parent, before, after, removed = false) {
  parent.classList.add("pv-with-diff");
  const values = parent.createDiv({ cls: "pv-edit-values" });
  values.createSpan({ text: before });
  values.createSpan({ text: "\u2192", cls: "pv-diff-arrow" });
  values.createSpan({ text: after, cls: removed ? "pv-diff-removed" : "pv-diff-after" });
}
function reviewTabs(parent, total, issues, unchanged = 0) {
  const tabs = parent.createDiv({ cls: "pv-review-tabs" });
  const changes = parent.createDiv({ cls: "pv-review-changes" });
  const skipped = parent.createDiv({ cls: "pv-review-skipped" });
  const show = (problems) => {
    changes.hidden = problems;
    skipped.hidden = !problems;
    first.setAttribute("aria-pressed", String(!problems));
    second.setAttribute("aria-pressed", String(problems));
  };
  const first = tabs.createEl("button", { text: "Changes " + total, attr: { type: "button" } });
  const second = tabs.createEl("button", { text: "Skipped " + issues.length, attr: { type: "button" } });
  second.disabled = !issues.length;
  first.addEventListener("click", () => show(false));
  second.addEventListener("click", () => show(true));
  if (unchanged) tabs.createSpan({ text: unchanged + " already match" });
  if (issues.length) {
    let shown = 0;
    const list = skipped.createDiv();
    const more = skipped.createEl("button", { text: "Show more skipped notes", attr: { type: "button" } });
    const render = () => {
      for (const text of issues.slice(shown, shown + 50)) list.createEl("p", { text });
      shown += 50;
      more.hidden = shown >= issues.length;
    };
    more.addEventListener("click", render);
    render();
  }
  show(!total && !!issues.length);
  return changes;
}
function searchWarning(parent, scope, changes) {
  if (!scope?.search || !scope.visible) return;
  const visible = scope.visible;
  const hidden = changes.filter((c) => !visible.has(c.path));
  if (hidden.length) warning(parent, "This edit includes " + notes(hidden.length) + " hidden by \u201C" + scope.search + "\u201D" + (hidden.length === 1 ? " (" + hidden[0].path + ")" : "") + ".");
}
function reviewChanges(parent, plan, scope, deletion = false) {
  const conflicts = plan.conflicts ?? [];
  searchWarning(parent, scope, plan.changes);
  if (conflicts.length) warning(parent, conflicts.length === 1 ? conflicts[0].path + ": " + conflicts[0].message : notes(conflicts.length) + " will be skipped. Review the reasons under Skipped.");
  const list = reviewTabs(parent, plan.changes.length, conflicts.map((c) => c.path + ": " + c.message), plan.unchanged);
  let shown = 0;
  const rows2 = list.createDiv();
  const more = list.createEl("button", { text: "Show more changes", attr: { type: "button" } });
  const render = () => {
    for (const change of plan.changes.slice(shown, shown + 50)) {
      const row = rows2.createDiv({ cls: "pv-edit-change" });
      noteLabel(row, change.path);
      const before = deletion || change.targetKey ? change.key + ": " + change.before : change.before;
      const after = change.targetKey ? change.targetKey + ": " + change.before : deletion ? "Removed" : change.after === "null" ? "(empty)" : change.after;
      diff(row, before, after, deletion || change.remove);
    }
    shown += 50;
    more.hidden = shown >= plan.changes.length;
  };
  more.addEventListener("click", render);
  render();
}

// src/bulk-property-suggest.ts
var import_obsidian9 = require("obsidian");
var BulkNameSuggest = class extends import_obsidian9.AbstractInputSuggest {
  constructor(app, input, choices, used, select) {
    super(app, input);
    this.choices = choices;
    this.used = used;
    this.select = select;
    this.limit = 50;
  }
  getSuggestions(query) {
    return matchChoices(this.choices(), query, this.used());
  }
  renderSuggestion(choice, el3) {
    el3.classList.add("pv-bulk-suggestion");
    (0, import_obsidian9.setIcon)(el3.createSpan(), typeIcons[choice.type]);
    el3.createEl("strong", { text: choice.key });
    el3.createEl("small", { text: choice.disabledReason ?? (choice.inScope ? `${typeLabels[choice.type]} \xB7 ${choice.inScope} ${choice.inScope === 1 ? "note" : "notes"}` : "Not in these notes") });
    el3.setAttribute("aria-disabled", String(!!choice.disabledReason));
  }
  selectSuggestion(choice, event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (choice.disabledReason)
      return;
    this.close();
    this.select(choice);
  }
};
function replaceListToken(raw, start, end, value, delimiter) {
  const previous = start === 0 ? -1 : raw.lastIndexOf(delimiter, start - 1);
  const tokenStart = previous < 0 ? 0 : previous + delimiter.length;
  const next = raw.indexOf(delimiter, end), right = next < 0 ? raw.length : next;
  const prefix = raw.slice(0, tokenStart) + (tokenStart ? " " : "");
  const text = prefix + value + raw.slice(right);
  return { text, cursor: prefix.length + value.length };
}
var BulkValueSuggest = class extends import_obsidian9.AbstractInputSuggest {
  constructor(app, input, values, delimiter, changed) {
    super(app, input);
    this.input = input;
    this.values = values;
    this.delimiter = delimiter;
    this.changed = changed;
    this.opened = false;
    this.limit = 20;
  }
  open() {
    super.open();
    this.opened = true;
  }
  close() {
    super.close();
    this.opened = false;
  }
  getSuggestions(query) {
    const delimiter = this.delimiter();
    const position = this.input.selectionStart ?? query.length;
    const previous = delimiter && position > 0 ? query.lastIndexOf(delimiter, position - 1) : -1;
    const token = delimiter ? query.slice(previous < 0 ? 0 : previous + delimiter.length, query.indexOf(delimiter, position) < 0 ? void 0 : query.indexOf(delimiter, position)) : query;
    return this.values().filter((value) => fold(value).includes(fold(token))).slice(0, 20);
  }
  renderSuggestion(value, el3) {
    el3.textContent = value;
  }
  selectSuggestion(value, event) {
    event?.preventDefault();
    event?.stopPropagation();
    const delimiter = this.delimiter();
    if (delimiter) {
      const result = replaceListToken(this.input.value, this.input.selectionStart ?? this.input.value.length, this.input.selectionEnd ?? this.input.value.length, value, delimiter);
      this.input.value = result.text;
      this.input.setSelectionRange(result.cursor, result.cursor);
    } else
      this.input.value = value;
    this.changed();
    this.close();
  }
};

// src/bulk-properties-modal.ts
function displayValue(value) {
  try {
    return JSON.stringify(value) ?? "(unset)";
  } catch {
    return "(recursive YAML value)";
  }
}
var rowId = 0;
var blank = () => ({ id: `bulk-${++rowId}`, key: "", type: "text", value: "" });
var BulkPropertiesModal = class extends import_obsidian10.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.rows = [blank()];
    this.selected = /* @__PURE__ */ new Set();
    this.picked = /* @__PURE__ */ new Set();
    this.filter = "";
    this.pickFilter = "";
    this.choices = [];
    this.suggesters = [];
    this.busy = false;
    this.closed = false;
    this.origin = null;
    this.results = [];
    this.screen = options.mode;
    this.recursive = options.settings.bulkIncludeSubfolders;
    this.exists = options.settings.bulkExistsMode;
  }
  onOpen() {
    this.origin = this.contentEl.ownerDocument.activeElement;
    this.contentEl.classList.add("pv-note-edit", "pv-edit-modal", "pv-bulk-editor");
    this.modalEl.classList.add("pv-note-value-modal");
    this.containerEl.classList.add("pv-note-modal-container");
    this.body = this.contentEl.createDiv({ cls: "pv-note-edit-scroll" });
    this.footer = this.contentEl.createDiv({ cls: "pv-edit-actions" });
    const stop = fitModalViewport(this.containerEl), win = this.contentEl.ownerDocument.defaultView;
    let frame;
    const reveal = () => {
      if (frame !== void 0)
        win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        const active = this.contentEl.ownerDocument.activeElement;
        if (!active || !this.body.contains(active))
          return;
        const field = active.getBoundingClientRect(), area = this.body.getBoundingClientRect();
        if (field.bottom > area.bottom)
          this.body.scrollTop += field.bottom - area.bottom;
        else if (field.top < area.top)
          this.body.scrollTop -= area.top - field.top;
      });
    };
    this.body.addEventListener("focusin", reveal);
    win.visualViewport?.addEventListener("resize", reveal);
    win.visualViewport?.addEventListener("scroll", reveal);
    this.dispose = () => {
      stop();
      if (frame !== void 0)
        win.cancelAnimationFrame(frame);
      this.body.removeEventListener("focusin", reveal);
      win.visualViewport?.removeEventListener("resize", reveal);
      win.visualViewport?.removeEventListener("scroll", reveal);
    };
    this.contentEl.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        this.primary?.click();
      }
    });
    this.refreshScope();
    this.render();
  }
  refreshScope() {
    this.bulkScope = this.options.scope(this.recursive);
    this.choices = this.options.catalog(this.bulkScope.paths);
  }
  button(parent, text, run, primary = false) {
    const button2 = parent.createEl("button", { text, attr: { type: "button" } });
    if (primary) {
      button2.classList.add("mod-cta");
      this.primary = button2;
    }
    button2.addEventListener("click", () => {
      if (!this.busy)
        run();
    });
    return button2;
  }
  render() {
    if (this.closed)
      return;
    this.suggesters.forEach((s) => s.close());
    this.suggesters = [];
    this.body.replaceChildren();
    this.footer.replaceChildren();
    this.primary = void 0;
    this.titleEl.textContent = this.screen === "pick" ? "Choose from existing properties" : this.screen === "preview" ? "Review changes" : this.screen === "done" ? "Changes complete" : this.screen === "add" ? "Add properties" : "Remove properties";
    if (this.screen === "add" || this.screen === "remove")
      this.header();
    if (this.screen === "add")
      this.addView();
    else if (this.screen === "pick")
      this.pickView();
    else if (this.screen === "remove")
      this.removeView();
    else if (this.screen === "preview")
      this.previewView();
    else
      this.doneView();
    this.body.scrollTop = 0;
    this.body.querySelector("input:not([type=checkbox])")?.focus();
  }
  header() {
    const scope = this.body.createDiv({ cls: "pv-bulk-scope" });
    (0, import_obsidian10.setIcon)(scope.createSpan(), this.bulkScope.kind === "tree" ? "filter" : "folder");
    scope.createSpan({ text: this.bulkScope.label });
    scope.createEl("strong", { text: `${this.bulkScope.paths.length} ${this.bulkScope.paths.length === 1 ? "note" : "notes"}` });
    if (this.bulkScope.includeSubfolders !== void 0) {
      const label = this.body.createEl("label", { cls: "pv-scope-choice" }), toggle = label.createEl("input");
      toggle.type = "checkbox";
      toggle.checked = this.recursive;
      toggle.setAttribute("aria-label", "Include subfolders");
      label.createSpan({ text: "Include subfolders" });
      toggle.addEventListener("change", () => {
        this.recursive = toggle.checked;
        this.refreshScope();
        const present = new Set(this.choices.filter((c) => c.inScope).map((c) => fold(c.key)));
        this.selected = new Set([...this.selected].filter((key) => present.has(key)));
        this.render();
      });
    }
    if (this.bulkScope.kind === "tree")
      this.body.createEl("p", { cls: "pv-edit-hint", text: `The notes behind this ${this.bulkScope.treeProperty ? "property" : "value"}, with active filters applied.` });
    if (this.bulkScope.skippedExcluded)
      this.body.createEl("p", { cls: "pv-edit-hint", text: `${this.bulkScope.skippedExcluded} notes in excluded folders are skipped.` });
    if (this.bulkScope.skippedNonMarkdown)
      this.body.createEl("p", { cls: "pv-edit-hint", text: `${this.bulkScope.skippedNonMarkdown} non-Markdown files are skipped.` });
    if (!this.bulkScope.paths.length)
      this.body.createEl("p", { text: "No notes to change." });
  }
  choice(key) {
    return this.choices.find((c) => fold(c.key) === fold(key));
  }
  addView() {
    const rowsEl = this.body.createDiv();
    const addButtons = [];
    const updateCap = () => addButtons.forEach((button2) => {
      button2.disabled = this.rows.length >= 20;
      button2.title = button2.disabled ? "You can add up to 20 properties at once." : "";
    });
    const rowViews = /* @__PURE__ */ new Map();
    const append = (row) => {
      const wrapper = rowsEl.createDiv(), grid = wrapper.createDiv({ cls: "pv-bulk-row" }), info = wrapper.createDiv({ cls: "pv-bulk-info" }), error = wrapper.createDiv({ cls: "pv-bulk-error" });
      error.id = `${row.id}-error`;
      error.setAttribute("role", "alert");
      const type = this.button(grid, "", () => {
        const menu = new import_obsidian10.Menu();
        for (const [key, label] of Object.entries(typeLabels))
          menu.addItem((item) => item.setTitle(label).setIcon(typeIcons[key]).setChecked(row.type === key).onClick(() => {
            row.type = key;
            row.value = row.type === "checkbox" ? "true" : "";
            renderValue();
            updateInfo();
            value.focus();
          }));
        const rect = type.getBoundingClientRect();
        menu.showAtPosition({ x: rect.left, y: rect.bottom });
      });
      const name = grid.createEl("input");
      name.value = row.key;
      name.placeholder = "Property name";
      name.setAttribute("aria-label", "Property name");
      name.setAttribute("aria-describedby", error.id);
      const valueCell = grid.createDiv();
      let value;
      let valueSuggester;
      const remove = this.button(grid, "\xD7", () => {
        this.rows = this.rows.filter((item) => item !== row);
        if (!this.rows.length)
          this.rows = [blank()];
        this.render();
      });
      remove.setAttribute("aria-label", "Remove property row");
      const updateInfo = () => {
        const choice = this.choice(row.key);
        info.replaceChildren();
        info.hidden = !row.key.trim();
        if (!row.key.trim())
          return;
        if (!choice) {
          (0, import_obsidian10.setIcon)(info.createSpan(), "plus");
          info.createSpan({ text: "New property" });
        } else {
          info.createSpan({ text: `Already on ${choice.inScope} of ${this.bulkScope.paths.length} notes` });
          if (choice.type !== row.type)
            info.createSpan({ cls: "pv-warn", text: ` \xB7 Used as ${typeLabels[choice.type]} in ${choice.inScope} notes` });
          if (choice.mixed)
            info.createSpan({ text: " \xB7 Mixed types" });
        }
      };
      const renderValue = () => {
        valueSuggester?.close();
        valueCell.replaceChildren();
        (0, import_obsidian10.setIcon)(type, typeIcons[row.type]);
        type.setAttribute("aria-label", `Property type: ${typeLabels[row.type]}`);
        type.setAttribute("aria-haspopup", "menu");
        type.title = typeLabels[row.type];
        if (row.type === "checkbox") {
          const select = valueCell.createEl("select");
          for (const [key, label] of [["true", "Checked"], ["false", "Unchecked"]])
            select.createEl("option", { text: label }).value = key;
          value = select;
        } else {
          const input = valueCell.createEl("input");
          input.type = row.type === "list" ? "text" : row.type === "datetime" ? "datetime-local" : row.type;
          if (row.type === "number")
            input.step = "any";
          if (row.type === "datetime")
            input.step = "0.001";
          if (row.type === "date" || row.type === "datetime")
            input.min = row.type === "date" ? "0001-01-01" : "0001-01-01T00:00";
          input.placeholder = row.type === "list" ? `a${this.options.settings.bulkListDelimiter} b${this.options.settings.bulkListDelimiter} c` : "Value";
          value = input;
        }
        value.value = row.value;
        value.setAttribute("aria-label", "Value");
        value.setAttribute("aria-describedby", error.id);
        const changed = () => {
          row.value = value.value;
          error.textContent = "";
        };
        value.addEventListener("input", changed);
        value.addEventListener("change", changed);
        if (row.type === "text" || row.type === "list") {
          valueSuggester = new BulkValueSuggest(this.app, value, () => this.choice(row.key) ? this.options.values(row.key, this.bulkScope.paths) : [], () => row.type === "list" ? this.options.settings.bulkListDelimiter : void 0, changed);
          this.suggesters.push(valueSuggester);
        }
        value.addEventListener("keydown", (rawEvent) => {
          const event = rawEvent;
          if (event.defaultPrevented || valueSuggester?.opened)
            return;
          if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && this.rows.at(-1) === row && !validateRows([row], this.options.settings.bulkListDelimiter).size && this.rows.length < 20) {
            event.preventDefault();
            const next = blank();
            this.rows.push(next);
            append(next);
            updateCap();
            rowViews.get(next.id)?.name.focus();
          }
        });
        rowViews.set(row.id, { name, value, error });
      };
      name.addEventListener("input", () => {
        row.key = name.value;
        error.textContent = "";
        updateInfo();
      });
      name.addEventListener("change", () => {
        const choice = this.choice(name.value);
        if (choice) {
          row.key = choice.key;
          name.value = choice.key;
        }
        if (fold(row.key) === "tags" && row.type !== "list") {
          row.type = "list";
          renderValue();
        }
        updateInfo();
      });
      const suggester = new BulkNameSuggest(this.app, name, () => this.choices, () => new Set(this.rows.filter((r) => r !== row).map((r) => fold(r.key))), (choice) => {
        row.key = choice.key;
        row.type = choice.type;
        row.value = row.type === "checkbox" ? "true" : "";
        name.value = row.key;
        renderValue();
        updateInfo();
        value.focus();
      });
      this.suggesters.push(suggester);
      renderValue();
      updateInfo();
    };
    for (const row of this.rows)
      append(row);
    const buttons = this.body.createDiv({ cls: "pv-bulk-add-buttons" });
    addButtons.push(this.button(buttons, "Add property", () => {
      const row = blank();
      this.rows.push(row);
      append(row);
      updateCap();
      rowViews.get(row.id)?.name.focus();
    }));
    addButtons.push(this.button(buttons, "Choose from existing", () => {
      this.picked.clear();
      this.screen = "pick";
      this.render();
    }));
    updateCap();
    this.body.createEl("p", { text: "If a note already has the property" });
    const conflict = this.body.createDiv({ cls: "pv-bulk-conflict", attr: { role: "group", "aria-label": "If a note already has the property" } });
    for (const [key, text] of [["skip", "Skip"], ["merge", "Merge into list"], ["overwrite", "Overwrite"]]) {
      const button2 = this.button(conflict, text, () => {
        this.exists = key;
        for (const item of Array.from(conflict.querySelectorAll("button")))
          item.setAttribute("aria-pressed", String(item === button2));
      });
      button2.setAttribute("aria-pressed", String(this.exists === key));
    }
    this.body.createEl("p", { cls: "pv-edit-hint", text: "Merge into list combines text and list values into one list. Other types are overwritten." });
    this.button(this.footer, "Cancel", () => this.close());
    const primary = this.button(this.footer, "Preview changes", () => {
      const errors = validateRows(this.rows, this.options.settings.bulkListDelimiter);
      for (const row of this.rows) {
        const view = rowViews.get(row.id);
        view.error.textContent = errors.get(row.id) ?? "";
        view.name.removeAttribute("aria-invalid");
        view.value.removeAttribute("aria-invalid");
      }
      if (errors.size) {
        const row = this.rows.find((r) => errors.has(r.id)), view = rowViews.get(row.id);
        const parsed = parseValue(row.type, row.value, this.options.settings.bulkListDelimiter);
        const field = !row.key.trim() || errors.get(row.id) === "Already listed above" || errors.get(row.id)?.includes("not supported") || parsed.ok ? view.name : view.value;
        field.setAttribute("aria-invalid", "true");
        field.focus();
        return;
      }
      const rows2 = this.rows.map((row) => ({ ...row, key: this.choice(row.key)?.key ?? row.key.trim() }));
      this.plan = this.options.preview(this.bulkScope.paths, { rows: rows2, exists: this.exists, delimiter: this.options.settings.bulkListDelimiter });
      this.screen = "preview";
      this.render();
    }, true);
    primary.disabled = !this.bulkScope.paths.length;
  }
  filterInput(value, changed) {
    const input = this.body.createEl("input", { cls: "pv-bulk-filter" });
    input.type = "search";
    input.placeholder = "Filter properties";
    input.setAttribute("aria-label", "Filter properties");
    input.value = value;
    input.addEventListener("input", () => changed(input.value));
    return input;
  }
  pickView() {
    this.filterInput(this.pickFilter, (value) => {
      this.pickFilter = value;
      renderList();
    });
    this.body.createEl("p", { text: this.bulkScope.kind === "tree" ? "Properties used in this view" : "Properties used in this vault" });
    const list = this.body.createDiv({ cls: "pv-bulk-choice-list" }), message2 = this.body.createDiv({ cls: "pv-bulk-error" });
    const count = this.footer.createSpan();
    this.button(this.footer, "Cancel", () => {
      this.screen = "add";
      this.render();
    });
    const confirm = this.button(this.footer, "Add 0 properties", () => {
      this.rows = this.rows.filter((row) => row.key.trim() || row.value.trim());
      const added = this.choices.filter((c) => this.picked.has(fold(c.key)));
      for (const choice of added)
        this.rows.push({ ...blank(), key: choice.key, type: choice.type, value: choice.type === "checkbox" ? "true" : "" });
      this.screen = "add";
      this.render();
      const position = this.rows.length - added.length;
      this.body.querySelectorAll('[aria-label="Value"]')[position]?.focus();
    }, true);
    const update = () => {
      count.textContent = `${this.picked.size} selected`;
      confirm.textContent = `Add ${this.picked.size} ${this.picked.size === 1 ? "property" : "properties"}`;
      confirm.disabled = !this.picked.size;
    };
    const renderList = () => {
      list.replaceChildren();
      const used = new Set(this.rows.map((r) => fold(r.key))), occupied = this.rows.filter((row) => row.key.trim() || row.value.trim()).length;
      for (const choice of this.choices.filter((c) => fold(c.key).includes(fold(this.pickFilter)))) {
        const key = fold(choice.key), added = used.has(key), label = list.createEl("label", { cls: "pv-bulk-choice" }), check = label.createEl("input");
        check.type = "checkbox";
        check.checked = added || this.picked.has(key);
        check.disabled = added || !!choice.disabledReason;
        check.setAttribute("aria-label", `Choose ${choice.key}`);
        label.createEl("strong", { text: choice.key });
        (0, import_obsidian10.setIcon)(label.createSpan(), typeIcons[choice.type]);
        label.createEl("small", { text: choice.disabledReason ?? (added ? "Added" : `${choice.inScope} of ${this.bulkScope.paths.length}`) });
        check.addEventListener("change", () => {
          if (check.checked && occupied + this.picked.size >= 20) {
            check.checked = false;
            message2.textContent = "You can add up to 20 properties at once.";
            return;
          }
          if (check.checked)
            this.picked.add(key);
          else
            this.picked.delete(key);
          message2.textContent = "";
          update();
        });
      }
      update();
    };
    renderList();
  }
  removeView() {
    this.filterInput(this.filter, (value) => {
      this.filter = value;
      renderList();
    });
    const selectAll = this.button(this.body, "Select all", () => {
      for (const c of visible())
        if (!c.disabledReason)
          this.selected.add(fold(c.key));
      renderList();
    });
    this.button(this.body, "Select none", () => {
      this.selected.clear();
      error.textContent = "";
      renderList();
    });
    this.body.createEl("p", { text: "Properties found in these notes" });
    const list = this.body.createDiv({ cls: "pv-bulk-choice-list" }), error = this.body.createDiv({ cls: "pv-bulk-error" });
    const count = this.footer.createSpan();
    this.button(this.footer, "Cancel", () => this.close());
    const primary = this.button(this.footer, "Preview changes", () => {
      if (!this.selected.size) {
        error.textContent = "Select at least one property";
        list.querySelector("input:not(:disabled)")?.focus();
        return;
      }
      this.plan = this.options.preview(this.bulkScope.paths, { keys: this.choices.filter((c) => this.selected.has(fold(c.key))).map((c) => c.key) });
      this.screen = "preview";
      this.render();
    }, true);
    primary.disabled = !this.bulkScope.paths.length;
    const visible = () => this.choices.filter((c) => c.inScope && fold(c.key).includes(fold(this.filter))).sort((a, b) => b.inScope - a.inScope || natural(a.key, b.key));
    const renderList = () => {
      list.replaceChildren();
      selectAll.textContent = this.filter ? "Select shown" : "Select all";
      for (const c of visible()) {
        const label = list.createEl("label", { cls: "pv-bulk-choice" }), check = label.createEl("input");
        check.type = "checkbox";
        check.checked = this.selected.has(fold(c.key));
        check.disabled = !!c.disabledReason;
        check.setAttribute("aria-label", `Remove ${c.key}`);
        label.createEl("strong", { text: c.key });
        (0, import_obsidian10.setIcon)(label.createSpan(), typeIcons[c.type]);
        label.createEl("small", { text: c.disabledReason ?? `${c.inScope} of ${this.bulkScope.paths.length}` });
        check.addEventListener("change", () => {
          if (check.checked)
            this.selected.add(fold(c.key));
          else
            this.selected.delete(fold(c.key));
          count.textContent = `${this.selected.size} selected`;
          error.textContent = "";
        });
      }
      if (!visible().length)
        list.createEl("p", { text: "No properties match" });
      count.textContent = `${this.selected.size} selected`;
    };
    renderList();
  }
  previewView() {
    const plan = this.plan, changed = plan.notes.filter((n) => n.changes.length);
    reviewScope(this.body, { label: this.bulkScope.label });
    if (plan.mode === "remove" && changed.length) warning(this.body, "Remove the selected properties and their values. The notes themselves will remain.", true);
    const summary = this.body.createDiv({ cls: "pv-bulk-summary" });
    for (const key of plan.keys) {
      const changes = plan.notes.flatMap((n) => n.changes).filter((c) => fold(c.key) === fold(key));
      const skipped = plan.notes.flatMap((n) => n.skipped).filter((s) => fold(s.key) === fold(key));
      const count = (action) => changes.filter((c) => c.action === action).length;
      let text = plan.mode === "remove" ? changes.length ? `Remove ${key} from ${changes.length} notes` : `No notes have ${key}, nothing to remove` : `Add ${key} to ${count("add")} notes`;
      if (count("merge"))
        text += `, merge into ${count("merge")} that already have it`;
      if (count("overwrite"))
        text += `, overwrite ${count("overwrite")} that already have it`;
      const converted = changes.filter((c) => c.action === "merge" && typeof c.before === "string").length;
      if (converted)
        text += `, ${converted} become lists`;
      const already = skipped.filter((s) => s.reason === "already-has").length, ambiguous = skipped.filter((s) => s.reason === "ambiguous-key").length;
      if (already)
        text += `, skip ${already} that already have it`;
      if (ambiguous)
        text += `, skip ${ambiguous} with duplicate keys`;
      summary.createEl("p", { text });
    }
    if (changed.length > 200)
      this.body.createEl("p", { text: `This changes ${changed.length} notes. You can undo the last batch until the plugin reloads.` });
    const issues = plan.notes.filter((n) => n.error || n.skipped.length);
    const panel = reviewTabs(this.body, changed.length, issues.map((n) => n.path + ": " + (n.error ?? n.skipped.map((s) => s.key + " \u2014 " + s.reason.replace(/-/g, " ")).join(", "))));
    const list = panel.createDiv();
    let shown = 0;
    const remaining = panel.createEl("p", { cls: "pv-edit-hint" });
    const more = this.button(panel, "Show more", () => show());
    const show = () => {
      for (const note of changed.slice(shown, shown + 20)) {
        const entry = list.createDiv({ cls: "pv-edit-change" });
        noteLabel(entry, note.path);
        for (const c of note.changes) {
          if (c.existed)
            entry.createDiv({ cls: "pv-bulk-diff-remove", text: `\u2212 ${c.key}: ${displayValue(c.before)}` });
          if (c.action !== "remove")
            entry.createDiv({ cls: "pv-bulk-diff-add", text: `+ ${c.key}: ${displayValue(c.after)}` });
        }
      }
      shown = Math.min(shown + 20, changed.length);
      more.hidden = shown >= changed.length;
      remaining.textContent = shown < changed.length ? `and ${changed.length - shown} more notes` : "";
    };
    show();
    this.body.createEl("p", { cls: "pv-review-undo", text: "Undo lasts until the next successful edit or plugin reload." });
    this.button(this.footer, "Back", () => {
      this.screen = this.options.mode;
      this.render();
    });
    this.button(this.footer, changed.length ? `${plan.mode === "add" ? "Add to" : "Remove from"} ${changed.length} ${changed.length === 1 ? "note" : "notes"}` : "Nothing to change", () => {
      void this.apply();
    }, true).disabled = !changed.length;
    if (plan.mode === "remove") this.primary?.classList.add("mod-warning");
  }
  async apply() {
    this.busy = true;
    this.suggesters.forEach((s) => s.close());
    this.footer.querySelectorAll("button").forEach((b) => {
      b.disabled = true;
    });
    try {
      this.results = await this.options.apply(this.plan, (done, total) => {
        if (total > 50 && this.primary)
          this.primary.textContent = `Updating ${done} of ${total}\u2026`;
      });
      this.screen = "done";
    } catch (error) {
      new import_obsidian10.Notice(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy = false;
      this.render();
    }
  }
  doneView() {
    const updated = this.results.filter((n) => n.changes.length).length;
    this.body.createEl("p", { cls: "pv-bulk-success", text: `Updated ${updated} notes` });
    this.body.createEl("p", { cls: "pv-edit-hint", text: this.options.canUndo() ? "One undo step is available until the plugin reloads. YAML comments and quoting may change." : "No changes were written by this batch." });
    const issues = this.results.filter((n) => n.error || n.skipped.length);
    if (issues.length) {
      const details = this.body.createEl("details");
      details.createEl("summary", { text: `Skipped or failed: ${issues.length} notes` });
      const list = details.createDiv();
      let shown = 0;
      const more = this.button(details, "Show more", () => show());
      const show = () => {
        for (const n of issues.slice(shown, shown + 10))
          list.createEl("p", { text: `${n.path}: ${n.error ?? n.skipped.map((s) => `${s.key}: ${s.reason}`).join("; ")}` });
        shown += 10;
        more.hidden = shown >= issues.length;
      };
      show();
    }
    const message2 = this.body.createEl("p", { attr: { "aria-live": "polite" } });
    const undo = this.button(this.footer, "Undo", () => {
      this.busy = true;
      undo.disabled = true;
      void this.options.undo().then((result) => {
        message2.textContent = `Restored ${result.restored} notes; skipped ${result.skipped}; ${result.failures.length} failed.`;
      }).catch((error) => {
        message2.textContent = String(error);
      }).finally(() => {
        this.busy = false;
        undo.disabled = !this.options.canUndo();
      });
    });
    undo.disabled = !this.options.canUndo();
    this.button(this.footer, "Close", () => this.close(), true);
  }
  onClose() {
    this.closed = true;
    this.dispose?.();
    this.suggesters.forEach((s) => s.close());
    this.contentEl.replaceChildren();
    if (this.origin?.isConnected)
      this.origin.focus();
  }
};

// src/explorer-menu.ts
var import_obsidian11 = require("obsidian");
function registerBulkMenus(plugin, open) {
  const seen = /* @__PURE__ */ new WeakMap();
  const title = (mode, folder) => `${mode === "add" ? "Add properties to" : "Remove properties from"} ${folder ? "folder's notes" : "selected notes"}\u2026`;
  const add = (menu, targets, folder) => {
    const existing = seen.get(menu);
    if (existing) {
      if (!folder) {
        existing.targets = targets;
        existing.items.forEach((item, i) => item.setTitle(title(i === 0 ? "add" : "remove", false)));
      }
      return;
    }
    const entry = { targets, items: [] };
    seen.set(menu, entry);
    for (const mode of ["add", "remove"])
      menu.addItem((item) => {
        entry.items.push(item);
        return item.setTitle(title(mode, folder)).setIcon(mode === "add" ? "list-plus" : "list-minus").onClick(() => open(mode, entry.targets));
      });
  };
  plugin.registerEvent(plugin.app.workspace.on("file-menu", (menu, file) => {
    if (file instanceof import_obsidian11.TFolder)
      add(menu, [file], true);
  }));
  plugin.registerEvent(plugin.app.workspace.on("files-menu", (menu, files) => {
    if (files.length > 1)
      add(menu, files, false);
  }));
}

// src/inline-conversion.ts
var import_obsidian12 = require("obsidian");

// src/inline-properties.ts
function parseInlineProperties(source) {
  const fields2 = /* @__PURE__ */ Object.create(null);
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  let frontmatter = lines[0]?.trim() === "---";
  let fence;
  const listIndents = [];
  const prose = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (frontmatter) {
      if (i > 0 && /^(---|\.\.\.)\s*$/.test(line)) frontmatter = false;
      continue;
    }
    const unquoted = line.replace(/^(?: {0,3}> ?)+/, "").replace(/^[ \t]+/, (whitespace) => {
      let columns = 0;
      for (const char of whitespace) columns += char === "	" ? 4 - columns % 4 : 1;
      return " ".repeat(columns);
    });
    if (fence) {
      const closing = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(unquoted.slice(fence.indent));
      if (closing && closing[1][0] === fence.char && closing[1].length >= fence.length) fence = void 0;
      continue;
    }
    if (!unquoted.trim()) {
      prose.push("");
      continue;
    }
    const indent = unquoted.length - unquoted.trimStart().length;
    while (listIndents.length && indent < listIndents[listIndents.length - 1]) listIndents.pop();
    const containerIndent = listIndents[listIndents.length - 1] ?? 0;
    if (indent - containerIndent >= 4) continue;
    let content = unquoted.slice(containerIndent);
    let contentIndent = containerIndent;
    const list = /^ {0,3}(?:[-*+]|\d+[.)]) +/.exec(content);
    if (list) {
      contentIndent += list[0].length;
      listIndents.push(contentIndent);
      content = content.slice(list[0].length).replace(/^\[[ xX]\] /, "");
    }
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(content);
    if (marker) {
      fence = { char: marker[1][0], length: marker[1].length, indent: contentIndent };
      continue;
    }
    prose.push(content);
  }
  const text = prose.join("\n").replace(/<!--[\s\S]*?(?:-->|$)|%%[\s\S]*?(?:%%|$)/g, (match) => match.replace(/[^\n]/g, " ")).replace(/(`+)([\s\S]*?)\1(?!`)/g, (match) => match.replace(/[^\n]/g, " "));
  const add = (raw) => {
    const colon = raw.indexOf("::");
    if (colon < 0) return false;
    const key = raw.slice(0, colon).trim().replace(/^\*\*(.*?)\*\*$/, "$1").trim();
    if (!key || /[[\]():`\\]/.test(key) || key === "position") return false;
    const value = raw.slice(colon + 2).trim();
    (fields2[key] ?? (fields2[key] = [])).push(value || null);
    return true;
  };
  for (const line of text.split("\n")) {
    const plain = line.replace(/^\s*(?:[-*+] |\d+[.)] )(?:\[[ xX]\] )?/, "").trim();
    if (add(plain)) continue;
    const stack = [];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\") {
        i++;
        continue;
      }
      if (line[i] === "[" || line[i] === "(") stack.push({ at: i, close: line[i] === "[" ? "]" : ")" });
      else if (stack.length && line[i] === stack[stack.length - 1].close) {
        const start = stack.pop();
        add(line.slice(start.at + 1, i));
      }
    }
  }
  return fields2;
}

// src/inline-edit.ts
var validKey = (key) => !!key.trim() && !/[\r\n[\]():`\\*]/.test(key) && fold(key) !== "position";
function fields(source, property) {
  const candidates = [];
  let offset = 0;
  const add = (raw, at, start, end) => {
    const colon = raw.indexOf("::");
    if (colon < 0) return;
    const rawKey = raw.slice(0, colon), trimmed = rawKey.trim();
    const bold = trimmed.startsWith("**") && trimmed.endsWith("**");
    const key = bold ? trimmed.slice(2, -2).trim() : trimmed;
    if (fold(key) !== fold(property) || !validKey(key)) return;
    const keyStart = at + rawKey.indexOf(key);
    const tail = raw.slice(colon + 2), value = tail.trim();
    const valueStart = at + colon + 2 + (value ? tail.indexOf(value) : tail.length);
    candidates.push({ key, value, keyStart, keyEnd: keyStart + key.length, valueStart, valueEnd: valueStart + value.length, start, end });
  };
  for (const part of source.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)) {
    if (!part[0]) continue;
    const line = part[0].replace(/[\r\n]+$/, "");
    const prefix = /^(?:\uFEFF)?\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/.exec(line)[0];
    add(line.slice(prefix.length), offset + prefix.length, offset, offset + part[0].length);
    const stack = [];
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\") {
        i++;
        continue;
      }
      if (line[i] === "[" || line[i] === "(") stack.push({ at: i, close: line[i] === "[" ? "]" : ")" });
      else if (stack.length && line[i] === stack[stack.length - 1].close) {
        const open = stack.pop();
        add(line.slice(open.at + 1, i), offset + open.at + 1, offset + open.at, offset + i + 1);
      }
    }
    offset += part[0].length;
  }
  return candidates.filter((field, i) => {
    let probe = `supercharged_probe_${i}`;
    while (source.includes(probe)) probe += "_";
    const changed = source.slice(0, field.keyStart) + probe + source.slice(field.keyEnd);
    const values = parseInlineProperties(changed)[probe];
    return Array.isArray(values) && values.length === 1 && values[0] === (field.value || null);
  });
}
function inlineEditError(edit) {
  if (edit.mode === "rename-property" && !validKey(edit.replacement)) return "Enter a valid inline property name without brackets, colons, backticks, or line breaks.";
  if (edit.mode === "replace-values" && (!edit.replacement.trim() || /[\r\n]/.test(edit.replacement))) return "Enter a nonempty value on one line.";
  if (edit.mode === "replace-values" && !edit.values?.length) return "Select at least one value.";
  return void 0;
}
function normalized(source) {
  const values = /* @__PURE__ */ new Map();
  for (const [key, items] of Object.entries(parseInlineProperties(source))) values.set(fold(key), [...values.get(fold(key)) ?? [], ...items.map((v) => v ?? "")]);
  return JSON.stringify([...values].map(([key, items]) => [key, items.sort()]).sort());
}
function transformInline(source, edit) {
  const error = inlineEditError(edit);
  if (error) throw new Error(error);
  const parsed = parseInlineProperties(source);
  if (edit.mode === "rename-property" && fold(edit.replacement) !== fold(edit.property) && Object.keys(parsed).some((key) => fold(key) === fold(edit.replacement))) throw new Error("Destination inline property already exists.");
  const selected = new Set(edit.values?.map(fold));
  const matches3 = fields(source, edit.property).filter((field) => edit.mode !== "replace-values" || selected.has(fold(field.value)));
  const expected = /* @__PURE__ */ Object.create(null);
  let expectedCount = 0;
  for (const [key, raw] of Object.entries(parsed)) {
    const values = raw;
    if (fold(key) !== fold(edit.property)) {
      expected[key] = values;
      continue;
    }
    if (edit.mode === "delete-property") {
      expectedCount += values.length;
      continue;
    }
    if (edit.mode === "rename-property") {
      expectedCount += values.length;
      expected[edit.replacement.trim()] = [...expected[edit.replacement.trim()] ?? [], ...values];
    } else expected[key] = values.map((value) => {
      if (!selected.has(fold(value ?? ""))) return value;
      expectedCount++;
      return edit.replacement.trim();
    });
  }
  if (expectedCount !== matches3.length) throw new Error("Some matching inline fields use unsupported or ambiguous formatting; note skipped.");
  const replacements = matches3.map((field) => edit.mode === "delete-property" ? { start: field.start, end: field.end, text: "" } : edit.mode === "rename-property" ? { start: field.keyStart, end: field.keyEnd, text: edit.replacement.trim() } : { start: field.valueStart, end: field.valueEnd, text: edit.replacement.trim() }).sort((a, b) => b.start - a.start);
  let output = source, last = source.length;
  for (const item of replacements) {
    if (item.end > last) throw new Error("Overlapping inline fields; note skipped.");
    output = output.slice(0, item.start) + item.text + output.slice(item.end);
    last = item.start;
  }
  const canonical = (raw) => {
    const result = /* @__PURE__ */ new Map();
    for (const [key, items] of Object.entries(raw)) result.set(fold(key), [...result.get(fold(key)) ?? [], ...items.map((v) => v ?? "")]);
    return JSON.stringify([...result].map(([key, items]) => [key, items.sort()]).sort());
  };
  if (normalized(output) !== canonical(expected)) throw new Error("This edit would change inline field syntax or other fields; note skipped.");
  return output;
}
function inlineQuery(property, value) {
  const quote = (text) => JSON.stringify(text);
  return `line:(${quote(property)} ${quote("::")}${value === void 0 ? "" : ` ${quote(value)}`})`;
}
function inlineRemovalFragments(source, property) {
  transformInline(source, { property, mode: "delete-property", replacement: "" });
  return fields(source, property).map((field) => source.slice(field.start, field.end));
}

// src/value-operations.ts
function propertyKey(frontmatter, property) {
  const target = fold(property);
  for (const key of Object.keys(frontmatter)) {
    if (key !== "position" && fold(key) === target) return key;
  }
  return void 0;
}
function getPropertyValue(frontmatter, property) {
  const key = propertyKey(frontmatter, property);
  return key === void 0 ? void 0 : frontmatter[key];
}
function previewValue(raw, request) {
  return transformValue(raw, request, false);
}
function isWikilink(text) {
  return /^\[\[[\s\S]*\]\]$/.test(text.trim());
}
function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === "object") {
    const copy = {};
    for (const [key, item] of Object.entries(value)) Object.defineProperty(copy, key, { value: cloneValue(item), enumerable: true, writable: true, configurable: true });
    return copy;
  }
  return value;
}
function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const left = a;
    const right = b;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && sameValue(left[key], right[key]));
  }
  return false;
}
function transformValue(raw, request, inList) {
  if (Array.isArray(raw)) {
    if (request.mode === "delete") return deleteFromList(raw, request);
    let changed = 0;
    let value2 = raw.map((item) => {
      const result = transformValue(item, request, true);
      changed += result.changed;
      return result.value;
    });
    if (changed && (request.mode === "merge" || request.mode === "rename")) {
      value2 = value2.filter((item, index) => value2.findIndex((other) => sameValue(item, other)) === index);
    }
    return changed ? { changed, value: value2 } : { changed: 0, value: raw };
  }
  if (!matches2(raw, request)) return { changed: 0, value: raw };
  if (request.mode === "delete") return { changed: 1, value: raw, remove: true };
  const value = transformScalar(raw, request, inList);
  return sameValue(value, raw) ? { changed: 0, value: raw } : { changed: 1, value };
}
function deleteFromList(items, request) {
  let changed = 0;
  const value = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      const result = deleteFromList(item, request);
      changed += result.changed;
      if (result.remove) continue;
      value.push(result.value);
    } else if (matches2(item, request)) {
      changed++;
    } else {
      value.push(item);
    }
  }
  return changed ? { changed, value, remove: value.length === 0 } : { changed: 0, value: items };
}
function matches2(raw, request) {
  if (request.kind === "empty") return false;
  if (request.kind === "string") {
    return typeof raw === "string" && raw.trim() !== "" && fold(raw) === fold(request.value);
  }
  if (request.kind === "number") return typeof raw === "number" && Number.isFinite(raw) && String(raw) === request.value;
  return typeof raw === "boolean" && String(raw) === request.value;
}
function transformScalar(raw, request, inList) {
  switch (request.mode) {
    case "rename":
    case "merge":
      return coerce(request.kind, request.replacement ?? "");
    case "wikilink": {
      if (typeof raw !== "string") return raw;
      const text = raw.trim();
      if (!text || isWikilink(text) || /[\r\n[\]]/.test(text)) return raw;
      return `[[${text}]]`;
    }
    case "split": {
      if (inList || typeof raw !== "string") return raw;
      const delimiter = request.delimiter ?? ",";
      if (!delimiter) return raw;
      const parts2 = raw.split(delimiter).map((part) => part.trim()).filter(Boolean);
      return parts2.length > 1 ? parts2 : raw;
    }
    case "delete":
      return raw;
  }
}
function coerce(kind, replacement) {
  const text = replacement.trim();
  if (kind === "number" && text !== "" && Number.isFinite(Number(text))) return Number(text);
  if (kind === "boolean") {
    const lower = text.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
  }
  return replacement;
}

// src/inline-conversion.ts
function parts(source) {
  const info = (0, import_obsidian12.getFrontMatterInfo)(source);
  const raw = info.exists ? (0, import_obsidian12.parseYaml)(info.frontmatter) : {};
  if (raw !== null && (typeof raw !== "object" || Array.isArray(raw))) throw new Error("Frontmatter must be a property mapping.");
  if (!info.exists && /^\uFEFF?---\s*(?:\r?\n|$)/.test(source)) throw new Error("Unclosed frontmatter.");
  return { body: source.slice(info.exists ? info.contentStart : 0), prefix: source.slice(0, info.exists ? info.contentStart : 0), frontmatter: raw ?? {} };
}
function detect(text) {
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === "true";
  return parseNoteNumber(text) ?? text;
}
function planConversion(source, options, path) {
  if (["position", "tags", "aliases", "cssclasses"].includes(fold(options.property))) throw new Error("Reserved and built-in properties cannot be converted.");
  const parsed = parseInlineProperties(source), keys = Object.keys(parsed).filter((key2) => fold(key2) === fold(options.property));
  if (keys.length !== 1) throw new Error(keys.length ? "Ambiguous folded inline keys." : "Inline property is missing.");
  const key = keys[0], originalParts = parts(source), fm = originalParts.frontmatter;
  const existing = matchingKeys(fm, key);
  if (existing.length > 1 || existing.length === 1 && existing[0] !== key) throw new Error("Folded YAML key collision.");
  const existed = existing.length === 1;
  if (existed && options.conflict === "skip") throw new Error("YAML property already exists.");
  const texts = parsed[key].map((value) => value ?? "");
  const values = texts.map((value) => options.detect ? detect(value) : value);
  let replacement = values.length === 1 ? values[0] : values;
  if (existed && options.conflict === "merge") {
    const original = fm[key];
    if (original !== null && typeof original === "object" && !Array.isArray(original)) throw new Error("Cannot merge a YAML object into a property list.");
    const merged = Array.isArray(original) ? [...original] : [original];
    if (merged.some((value) => value !== null && typeof value === "object")) throw new Error("Cannot merge nested YAML values.");
    for (const value of values) if (!merged.some((item) => sameValue(item, value))) merged.push(value);
    replacement = merged;
  }
  const removed = transformInline(source, { property: key, mode: "delete-property", replacement: "" });
  return { path, before: source, removed: options.move ? inlineRemovalFragments(source, key) : [], body: originalParts.body, afterBody: options.move ? parts(removed).body : originalParts.body, key, existed, original: cloneValue(fm[key]), replacement, frontmatter: fm };
}
var InlineConverter = class {
  constructor(app, editor, includes) {
    this.app = app;
    this.editor = editor;
    this.includes = includes;
  }
  async preview(options, paths) {
    const plan = { options: { ...options }, changes: [], skipped: [] };
    for (const path of new Set(paths)) {
      const file = this.app.vault.getFileByPath(path);
      if (!file || !this.includes(path)) {
        plan.skipped.push({ path, reason: "Note missing or folder excluded." });
        continue;
      }
      try {
        plan.changes.push(planConversion(await this.app.vault.read(file), options, path));
      } catch (error) {
        plan.skipped.push({ path, reason: error instanceof Error ? error.message : "Could not read note." });
      }
    }
    return plan;
  }
  async apply(plan, drift) {
    return this.editor.runExclusive(async () => {
      const snapshots = [], failures = [];
      let skipped = 0, updated = 0;
      for (const change of plan.changes) {
        const file = this.app.vault.getFileByPath(change.path);
        if (!file || !this.includes(change.path)) {
          drift?.push(change.path + ": Note changed or no longer eligible.");
          skipped++;
          continue;
        }
        let stage;
        try {
          if (await this.app.vault.read(file) !== change.before) {
            drift?.push(change.path + ": Note changed or no longer eligible.");
            skipped++;
            continue;
          }
          let wrote = false;
          await this.app.fileManager.processFrontMatter(file, (fm) => {
            if (file.path !== change.path || !this.includes(file.path) || !sameValue(fm, change.frontmatter)) throw new Error("Note changed since preview.");
            setOwnValue(fm, change.key, cloneValue(change.replacement));
            wrote = true;
          });
          if (!wrote) {
            drift?.push(change.path + ": Note changed or no longer eligible.");
            skipped++;
            continue;
          }
          const written = await this.app.vault.read(file);
          const current = parts(written);
          const expected = { ...change.frontmatter };
          setOwnValue(expected, change.key, change.replacement);
          if (!sameValue(current.frontmatter, expected) || current.body !== change.body) {
            await this.app.fileManager.processFrontMatter(file, (fm) => {
              if (!sameValue(fm, expected)) throw new Error("Note changed during conversion; YAML may have been copied. Review the note.");
              if (change.existed) setOwnValue(fm, change.key, cloneValue(change.original));
              else delete fm[change.key];
            });
            throw new Error("Note changed during conversion; YAML assignment reverted and source fields retained.");
          }
          stage = written;
          let after = stage;
          if (plan.options.move) {
            let removed = false;
            await this.app.vault.process(file, (text) => {
              if (text !== stage || file.path !== change.path || !this.includes(file.path)) return text;
              const verified = planConversion(text, { ...plan.options, conflict: "overwrite" }, change.path);
              if (verified.body !== change.body || verified.afterBody !== change.afterBody) return text;
              after = parts(text).prefix + change.afterBody;
              removed = true;
              return after;
            });
            if (!removed) throw new Error("Note changed during conversion; source fields retained.");
          }
          snapshots.push({ change, after });
          updated++;
        } catch (error) {
          if (stage !== void 0) {
            const current = await this.app.vault.read(file).catch(() => void 0);
            if (current === stage || current === void 0) snapshots.push({ change, after: stage });
            else {
              const expected = { ...change.frontmatter };
              setOwnValue(expected, change.key, change.replacement);
              try {
                await this.app.fileManager.processFrontMatter(file, (fm) => {
                  if (!sameValue(fm, expected)) throw new Error("Frontmatter also changed.");
                  if (change.existed) setOwnValue(fm, change.key, cloneValue(change.original));
                  else delete fm[change.key];
                });
              } catch {
                failures.push(`${change.path}: Could not revert the YAML copy; review this note.`);
              }
            }
          }
          failures.push(`${change.path}: ${error instanceof Error ? error.message : "Write failed."}`);
        }
      }
      if (snapshots.length) this.editor.rememberUndo(() => this.undo(snapshots));
      return { updated, skipped, failures };
    });
  }
  async undo(snapshots) {
    let restored = 0, skipped = 0;
    const failures = [];
    for (const { change, after } of snapshots) {
      const file = this.app.vault.getFileByPath(change.path);
      if (!file || !this.includes(change.path)) {
        skipped++;
        continue;
      }
      try {
        let done = false;
        await this.app.vault.process(file, (text) => {
          if (text !== after || file.path !== change.path || !this.includes(file.path)) return text;
          done = true;
          return change.before;
        });
        if (done) restored++;
        else skipped++;
      } catch (error) {
        failures.push({ path: change.path, message: error instanceof Error ? error.message : "Undo failed." });
      }
    }
    return { restored, skipped, failures };
  }
};

// src/inline-conversion-dialog.ts
var import_obsidian13 = require("obsidian");
var InlineConversionModal = class extends import_obsidian13.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.revision = 0;
  }
  onOpen() {
    this.titleEl.textContent = "Convert to YAML property";
    const { fields: scroll, dispose } = reviewLayout(this, "arrow-right-left");
    this.dispose = dispose;
    reviewScope(scroll, this.options.scope, this.options.property);
    scroll.createEl("p", { text: "Repeated inline fields become a list. Choose notes and preview before confirming." });
    const options = { property: this.options.property, move: true, detect: false, conflict: "skip" };
    const inputs = [];
    const select = (name, choices, update) => {
      const label2 = scroll.createEl("label", { cls: "pv-edit-field" });
      label2.createSpan({ text: name });
      const input = label2.createEl("select");
      input.setAttribute("aria-label", name);
      inputs.push(input);
      for (const [value, text] of choices) input.createEl("option", { value, text });
      input.addEventListener("change", () => {
        update(input.value);
        invalidate();
      });
    };
    select("Source text", [["move", "Move \u2014 remove inline fields"], ["keep", "Keep \u2014 copy only"]], (value) => {
      options.move = value === "move";
    });
    select("Existing YAML property", [["skip", "Skip"], ["merge", "Merge into list"], ["overwrite", "Overwrite"]], (value) => {
      options.conflict = value;
    });
    const label = scroll.createEl("label", { cls: "pv-scope-choice" }), detection = label.createEl("input");
    detection.type = "checkbox";
    inputs.push(detection);
    label.createSpan({ text: "Detect numbers, checkboxes, and dates" });
    detection.setAttribute("aria-label", "Detect numbers, checkboxes, and dates");
    detection.addEventListener("change", () => {
      options.detect = detection.checked;
      invalidate();
    });
    scroll.createEl("p", { text: "Default: literal text, including links and leading zeros. Detection converts numeric text and true/false; ISO dates remain date-compatible text. Property display types are managed by Obsidian." });
    const selected = new Set(this.options.paths);
    const notes2 = scroll.createEl("details");
    notes2.createEl("summary", { text: `${selected.size} eligible notes \u2014 choose notes` });
    let shown = 0;
    const more = notes2.createEl("button", { text: "Show more notes" });
    const showNotes = () => {
      for (const path of this.options.paths.slice(shown, shown + 50)) {
        const row = notes2.createEl("label", { cls: "pv-scope-choice" }), input = row.createEl("input");
        input.type = "checkbox";
        input.checked = selected.has(path);
        inputs.push(input);
        row.createSpan({ text: path });
        input.addEventListener("change", () => {
          if (input.checked) selected.add(path);
          else selected.delete(path);
          invalidate();
        });
        notes2.insertBefore(row, more);
      }
      shown += 50;
      more.hidden = shown >= this.options.paths.length;
    };
    more.addEventListener("click", showNotes);
    showNotes();
    const preview = scroll.createDiv({ cls: "pv-edit-preview" });
    preview.setAttribute("aria-live", "polite");
    editDetails(scroll, "All occurrences in the selected notes are converted. Tree search does not limit conversion. Excerpts are limited to 4,000 characters.");
    const actions = this.contentEl.createDiv({ cls: "pv-edit-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
    const inspect = actions.createEl("button", { text: "Preview changes" }), apply = actions.createEl("button", { text: "Confirm conversion", cls: "mod-cta" });
    apply.disabled = true;
    let plan;
    const invalidate = () => {
      this.revision++;
      plan = void 0;
      apply.disabled = true;
      apply.textContent = "Confirm conversion";
      preview.replaceChildren();
    };
    inspect.addEventListener("click", () => {
      const revision = ++this.revision;
      apply.disabled = true;
      inspect.disabled = true;
      preview.textContent = "Reading notes\u2026";
      void this.options.preview({ ...options }, [...selected]).then((result) => {
        if (revision !== this.revision) return;
        plan = result;
        preview.replaceChildren();
        searchWarning(preview, this.options.scope, result.changes);
        const list = reviewTabs(preview, result.changes.length, result.skipped.map((s) => s.path + ": " + s.reason));
        for (const change of result.changes.slice(0, 50)) {
          const row = list.createDiv({ cls: "pv-edit-change" });
          noteLabel(row, change.path);
          row.createEl("pre", { text: `YAML ${change.key}
Before: ${change.existed ? JSON.stringify(change.original) : "(missing)"}
After: ${JSON.stringify(change.replacement)}`.slice(0, 4e3) });
          row.createEl("pre", { text: result.options.move ? `Removed from body:
${change.removed.join("\n").slice(0, 4e3)}
Body after:
${change.afterBody.slice(0, 4e3)}` : "Inline fields kept." });
        }
        apply.textContent = "Convert in " + notes(result.changes.length);
        if (result.changes.length > 50) list.createEl("p", { text: "Showing the first 50 changes." });
        apply.disabled = !result.changes.length;
      }).catch(() => {
        if (revision === this.revision) preview.textContent = "Could not preview conversion.";
      }).finally(() => {
        inspect.disabled = false;
      });
    });
    apply.addEventListener("click", () => {
      if (!plan || apply.disabled) return;
      apply.disabled = true;
      inspect.disabled = true;
      cancel.disabled = true;
      more.disabled = true;
      inputs.forEach((input) => {
        input.disabled = true;
      });
      void this.options.apply(plan).then(() => this.close()).catch((error) => {
        new import_obsidian13.Notice(error instanceof Error ? error.message : "Conversion failed.");
        invalidate();
        inspect.disabled = false;
        cancel.disabled = false;
        more.disabled = false;
        inputs.forEach((input) => {
          input.disabled = false;
        });
      });
    });
  }
  onClose() {
    this.revision++;
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
};

// src/inline-editor.ts
var InlineEditor = class {
  constructor(app, includes, coordinator) {
    this.app = app;
    this.includes = includes;
    this.coordinator = coordinator;
    this.last = [];
    this.busy = false;
    this.revision = 0;
  }
  canUndo() {
    return !!this.last.length && !this.busy;
  }
  async preview(edit, paths) {
    const plan = { edit, changes: [], skipped: [], error: inlineEditError(edit) };
    if (plan.error) return plan;
    for (const path of new Set(paths)) {
      const file = this.app.vault.getFileByPath(path);
      if (!file || !this.includes(path)) continue;
      try {
        const before = await this.app.vault.read(file), after = transformInline(before, edit);
        if (after !== before) plan.changes.push({ path, before, after });
      } catch (error) {
        plan.skipped.push({ path, reason: error instanceof Error ? error.message : "Could not read note." });
      }
    }
    return plan;
  }
  async apply(plan, details) {
    if (this.coordinator) return this.coordinator.runExclusive(() => this.applyUnlocked(plan, details));
    return this.applyUnlocked(plan, details);
  }
  async applyUnlocked(plan, details) {
    if (this.busy) throw new Error("Another inline edit is running.");
    if (plan.error) throw new Error(plan.error);
    this.busy = true;
    const applied = [];
    let skipped = 0, failed = 0;
    try {
      for (const change of plan.changes) {
        const file = this.app.vault.getFileByPath(change.path);
        if (!file || !this.includes(change.path)) {
          details?.push(change.path + ": Missing or excluded.");
          skipped++;
          continue;
        }
        let wrote = false;
        try {
          await this.app.vault.process(file, (current) => {
            if (current !== change.before || !this.includes(file.path) || file.path !== change.path) return current;
            wrote = true;
            return change.after;
          });
          if (wrote) applied.push(change);
          else {
            details?.push(change.path + ": Changed since preview.");
            skipped++;
          }
        } catch {
          details?.push(change.path + ": Write failed.");
          failed++;
        }
      }
      if (applied.length) {
        this.revision++;
        this.last = applied;
      }
      return { updated: applied.length, skipped, failed };
    } finally {
      this.busy = false;
    }
  }
  async undo() {
    const changes = this.last.map((c) => ({ path: c.path, before: c.after, after: c.before }));
    const result = await this.apply({ edit: { mode: "delete-property", property: "", replacement: "" }, changes, skipped: [] });
    this.last = [];
    return result;
  }
};

// src/inline-dialog.ts
var import_obsidian14 = require("obsidian");
var InlineEditModal = class extends import_obsidian14.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.revision = 0;
  }
  onOpen() {
    const edit = { ...this.options.edit, values: [...this.options.edit.values ?? []] };
    this.titleEl.textContent = edit.mode === "rename-property" ? "Rename inline property" : edit.mode === "delete-property" ? "Delete inline property" : "Replace inline values";
    const { fields: fields2, dispose } = reviewLayout(this, edit.mode === "delete-property" ? "trash-2" : "pencil");
    this.dispose = dispose;
    reviewScope(fields2, this.options.scope, edit.property);
    const controls = fields2.createDiv();
    const inputs = [];
    if (edit.mode === "replace-values") {
      controls.createEl("p", { text: "Select values to replace with one new text value:" });
      for (const value of this.options.values) {
        const label = controls.createEl("label", { cls: "pv-scope-choice" }), input = label.createEl("input");
        input.type = "checkbox";
        const raw = JSON.parse(value.id), text = raw[0] === "empty" ? "" : value.label;
        input.checked = edit.values.includes(text);
        input.setAttribute("aria-label", `Replace ${value.label}`);
        label.createSpan({ text: value.label });
        inputs.push(input);
        input.addEventListener("change", () => {
          edit.values = input.checked ? [...edit.values, text] : edit.values.filter((v) => v !== text);
          invalidate();
        });
      }
    }
    if (edit.mode !== "delete-property") {
      const label = controls.createEl("label", { cls: "pv-edit-field" });
      label.createSpan({ text: edit.mode === "rename-property" ? "New property name" : "New value" });
      const input = label.createEl("input");
      input.type = "text";
      input.value = edit.replacement;
      input.setAttribute("aria-label", edit.mode === "rename-property" ? "New inline property name" : "New inline value");
      inputs.push(input);
      input.addEventListener("input", () => {
        edit.replacement = input.value;
        invalidate();
      });
    } else controls.createEl("p", { text: "Deletes every occurrence of this inline property and its values. Surrounding prose and other fields are preserved." });
    const preview = fields2.createDiv({ cls: "pv-edit-preview" });
    preview.setAttribute("aria-live", "polite");
    editDetails(fields2, "Only inline fields are edited. Tree search does not restrict this batch. Notes changed since preview are skipped.", true);
    const actions = this.contentEl.createDiv({ cls: "pv-edit-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.addEventListener("click", () => this.close());
    const inspect = actions.createEl("button", { text: "Preview changes" });
    const apply = actions.createEl("button", { text: "Confirm changes", cls: "mod-cta" });
    apply.disabled = true;
    let plan;
    const invalidate = () => {
      this.revision++;
      plan = void 0;
      apply.disabled = true;
      apply.textContent = "Confirm changes";
      preview.replaceChildren();
    };
    inspect.addEventListener("click", () => {
      const revision = ++this.revision;
      apply.disabled = true;
      inspect.disabled = true;
      preview.textContent = "Reading notes\u2026";
      void this.options.preview({ ...edit, values: [...edit.values] }).then((result) => {
        if (revision !== this.revision) return;
        plan = result;
        preview.replaceChildren();
        if (result.error) {
          preview.textContent = result.error;
          return;
        }
        searchWarning(preview, this.options.scope, result.changes);
        const list = reviewTabs(preview, result.changes.length, result.skipped.map((s) => s.path + ": " + s.reason));
        for (const change of result.changes.slice(0, 50)) {
          const row = list.createDiv({ cls: "pv-edit-change" });
          noteLabel(row, change.path);
          row.createEl("pre", { text: "Before:\n" + change.before + "\nAfter:\n" + change.after });
        }
        apply.classList.toggle("mod-warning", edit.mode === "delete-property");
        apply.textContent = (edit.mode === "delete-property" ? "Delete from " : "Apply to ") + notes(result.changes.length);
        if (result.changes.length > 50) list.createEl("p", { text: "Showing the first 50 changes." });
        apply.disabled = !!result.error || !result.changes.length;
      }).catch(() => {
        if (revision === this.revision) preview.textContent = "Could not preview inline edits.";
      }).finally(() => {
        inspect.disabled = false;
      });
    });
    apply.addEventListener("click", () => {
      if (!plan || apply.disabled) return;
      apply.disabled = true;
      inspect.disabled = true;
      cancel.disabled = true;
      for (const input of inputs) input.disabled = true;
      void this.options.apply(plan).then(() => this.close()).catch((error) => {
        new import_obsidian14.Notice(error instanceof Error ? error.message : "Could not edit inline properties.");
        invalidate();
        inspect.disabled = false;
        cancel.disabled = false;
        for (const input of inputs) input.disabled = false;
      });
    });
  }
  onClose() {
    this.revision++;
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
};

// src/tooltips.ts
function applyTooltips(root, enabled) {
  const selector = "[title], [data-pv-tooltip-title], [aria-label], [data-tooltip-classes]";
  const elements = Array.from(root.querySelectorAll(selector));
  if (root.matches(selector)) elements.push(root);
  for (const element of elements) {
    if (!enabled) {
      if (element.hasAttribute("title")) {
        element.dataset.pvTooltipTitle = element.getAttribute("title");
        element.removeAttribute("title");
      }
    } else if (element.dataset.pvTooltipTitle !== void 0) {
      if (!element.hasAttribute("title")) element.title = element.dataset.pvTooltipTitle;
      delete element.dataset.pvTooltipTitle;
    }
    const classes = new Set((element.getAttribute("data-tooltip-classes") ?? "").split(/\s+/).filter(Boolean));
    if (!enabled && element.hasAttribute("aria-label")) classes.add("pv-tooltip-disabled");
    else classes.delete("pv-tooltip-disabled");
    if (classes.size) element.setAttribute("data-tooltip-classes", [...classes].join(" "));
    else element.removeAttribute("data-tooltip-classes");
  }
}

// src/main.ts
var import_obsidian24 = require("obsidian");

// src/search.ts
function propertyQuery(key, value, empty = false) {
  const quote = (text) => JSON.stringify(text);
  return value === void 0 ? `[${quote(key)}]` : `[${quote(key)}:${empty ? "null" : quote(value)}]`;
}

// src/property-types.ts
var import_obsidian15 = require("obsidian");
var TYPE_ICONS = /* @__PURE__ */ new Map([
  ["text", "text"],
  ["multitext", "list"],
  ["aliases", "list"],
  ["tags", "tags"],
  ["number", "hash"],
  ["checkbox", "check-square"],
  ["date", "calendar"],
  ["datetime", "calendar-clock"]
]);
var BUILTIN_TYPES = /* @__PURE__ */ new Map([
  ["tags", "tags"],
  ["aliases", "aliases"],
  ["cssclasses", "multitext"]
]);
var PropertyTypeResolver = class {
  constructor(app) {
    this.app = app;
    this.types = /* @__PURE__ */ new Map();
  }
  /** Reload types.json. Missing, malformed, or unreadable files keep the built-in fallbacks. */
  async load() {
    let raw;
    try {
      const path = (0, import_obsidian15.normalizePath)(`${this.app.vault.configDir}/types.json`);
      if (!await this.app.vault.adapter.exists(path)) {
        this.types.clear();
        return;
      }
      const parsed = JSON.parse(await this.app.vault.adapter.read(path));
      raw = parsed?.types;
    } catch {
      return;
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
    const types2 = /* @__PURE__ */ new Map();
    for (const [key, value] of Object.entries(raw)) {
      if (typeof value !== "string") continue;
      const normalizedKey = fold(key);
      const normalizedType = fold(value);
      if (normalizedKey && normalizedType) types2.set(normalizedKey, normalizedType);
    }
    this.types = types2;
  }
  configuredTypeFor(key) {
    return this.types.get(fold(key)) ?? BUILTIN_TYPES.get(fold(key));
  }
  typeFor(property) {
    const id = fold(property.id);
    return this.types.get(id) ?? BUILTIN_TYPES.get(id) ?? "text";
  }
  iconFor(property) {
    return TYPE_ICONS.get(this.typeFor(property)) ?? "text";
  }
};
function noteEditType(property, resolver) {
  const id = fold(property.id), type = resolver.typeFor(property);
  if (id === "tags" || type === "tags") return void 0;
  if (id === "aliases" || id === "cssclasses" || ["multitext", "list", "aliases"].includes(type)) return "list";
  if (["text", "number", "checkbox", "date", "datetime"].includes(type)) return type;
  return void 0;
}
function supportsTextSplit(property, resolver) {
  return !BUILTIN_TYPES.has(fold(property.id)) && resolver.typeFor(property) === "text";
}

// src/edit-notice.ts
var import_obsidian16 = require("obsidian");
var EditIssues = class extends import_obsidian16.Modal {
  constructor(app, details) {
    super(app);
    this.details = details;
  }
  onOpen() {
    this.titleEl.textContent = "Edit details";
    const list = this.contentEl.createDiv({ cls: "pv-review-skipped" });
    const more = this.contentEl.createEl("button", { text: "Show more" });
    let shown = 0;
    const render = () => {
      for (const text of this.details.slice(shown, shown + 50)) list.createEl("p", { text });
      shown += 50;
      more.hidden = shown >= this.details.length;
    };
    more.addEventListener("click", render);
    render();
  }
};
function editNotice(app, report, undo) {
  const fragment = createFragment();
  const root = fragment.createDiv({ cls: "pv-edit-notice" });
  const totals = [report.verb + " " + notes(report.updated)];
  if (report.skipped) totals.push(report.skipped + " skipped");
  if (report.failed) totals.push(report.failed + " failed");
  root.createEl("strong", { text: totals.join(" \xB7 ") });
  if (report.summary) root.createDiv({ text: report.summary, cls: "pv-notice-summary" });
  const actions = root.createDiv({ cls: "pv-notice-actions" });
  const notice = new import_obsidian16.Notice(fragment, 1e4);
  const button2 = (text, run) => {
    const control = actions.createEl("button", { text, attr: { type: "button" } });
    control.addEventListener("click", (event) => {
      event.stopPropagation();
      run();
    });
    return control;
  };
  if (report.details.length) button2("View details", () => new EditIssues(app, report.details).open());
  if (undo) {
    const restore = button2("Undo", () => {
      restore.disabled = true;
      void undo().then(() => notice.hide()).catch((error) => {
        restore.disabled = false;
        new import_obsidian16.Notice(error instanceof Error ? error.message : "Could not undo this edit.");
      });
    });
    restore.classList.add("pv-notice-undo");
  }
}

// src/value-editor.ts
var import_obsidian17 = require("obsidian");
var ValueEditor = class {
  constructor(app, includesPath = () => true, noteEditType2 = () => "text") {
    this.app = app;
    this.includesPath = includesPath;
    this.noteEditType = noteEditType2;
    this.busy = false;
    this.revision = 0;
    this.retryExternalUndo = false;
  }
  async runExclusive(action) {
    if (this.busy) throw new Error("Another property edit is running.");
    this.busy = true;
    try {
      return await action();
    } finally {
      this.busy = false;
    }
  }
  rememberUndo(action, retryConflicts = false) {
    this.revision++;
    this.last = void 0;
    this.externalUndo = action;
    this.retryExternalUndo = retryConflicts;
  }
  canUndo() {
    return (!!this.last || !!this.externalUndo) && !this.busy;
  }
  preview(request, paths) {
    const changes = [];
    for (const path of new Set(paths)) {
      if (!this.includesPath(path)) continue;
      const file = this.file(path);
      if (!file) continue;
      const frontmatter = this.frontmatter(file);
      if (!frontmatter) continue;
      const raw = getPropertyValue(frontmatter, request.property);
      if (raw === void 0) continue;
      const result = previewValue(raw, request);
      if (!result.changed) continue;
      const remove = result.remove === true;
      if (remove && matchingKeys(frontmatter, request.property).length !== 1) continue;
      changes.push({ path, key: propertyKey(frontmatter, request.property), original: cloneValue(raw), replacement: remove ? void 0 : cloneValue(result.value), remove, before: JSON.stringify(raw), after: remove ? "(removed)" : JSON.stringify(result.value) });
    }
    return { total: changes.length, changes };
  }
  previewNoteValue(property, replacement, paths) {
    return this.previewNoteEdit(property, { type: "text", mode: "set", value: replacement }, paths);
  }
  /** Preview typed edits on explicit paths, retaining each note's original key spelling. */
  previewNoteEdit(property, edit, paths) {
    const changes = [], conflicts = [];
    let unchanged = 0;
    for (const path of new Set(paths)) {
      const skip = (message2) => conflicts.push({ path, message: message2 });
      if (!this.includesPath(path)) {
        skip("Folder is excluded.");
        continue;
      }
      if (this.noteEditType(property) !== edit.type) {
        skip("Property type changed or is unsupported.");
        continue;
      }
      const error = noteEditError(edit, property);
      if (error) {
        skip(error);
        continue;
      }
      const file = this.file(path);
      const frontmatter = file ? this.frontmatter(file) : void 0;
      if (!frontmatter) {
        skip("Note or metadata unavailable.");
        continue;
      }
      const keys = matchingKeys(frontmatter, property);
      if (keys.length !== 1) {
        skip(keys.length ? "Ambiguous property keys." : "Property is missing.");
        continue;
      }
      const key = keys[0], original = frontmatter[key];
      const result = transformNoteValue(original, edit, property);
      if (result.error) {
        skip(result.error);
        continue;
      }
      if (!result.remove && sameValue(original, result.value)) {
        unchanged++;
        continue;
      }
      changes.push({ path, key, original: cloneValue(original), replacement: cloneValue(result.value), remove: result.remove === true, noteEditType: edit.type, before: JSON.stringify(original), after: result.remove ? "(property removed)" : JSON.stringify(result.value) });
    }
    return { total: changes.length, changes, conflicts, unchanged };
  }
  previewPropertyDelete(property, paths) {
    const changes = [], conflicts = [];
    for (const path of new Set(paths)) {
      if (!this.includesPath(path)) continue;
      const file = this.file(path);
      const frontmatter = file ? this.frontmatter(file) : void 0;
      if (!frontmatter) {
        conflicts.push({ path, message: "Note or metadata unavailable." });
        continue;
      }
      const keys = matchingKeys(frontmatter, property);
      if (!keys.length) continue;
      if (keys.length !== 1) {
        conflicts.push({ path, message: "Ambiguous source keys." });
        continue;
      }
      const key = keys[0];
      const original = cloneValue(frontmatter[key]);
      changes.push({ path, key, original, replacement: void 0, remove: true, before: JSON.stringify(original), after: "(removed)" });
    }
    return { property, total: changes.length, changes, conflicts };
  }
  previewPropertyRename(source, name, paths) {
    const target = name.trim();
    const error = propertyNameError(name);
    const changes = [], conflicts = [];
    if (error) return { source, target, total: 0, changes, conflicts, error };
    for (const path of new Set(paths)) {
      if (!this.includesPath(path)) continue;
      const file = this.file(path);
      const frontmatter = file ? this.frontmatter(file) : void 0;
      if (!frontmatter) {
        conflicts.push({ path, message: "Note or metadata unavailable." });
        continue;
      }
      const keys = matchingKeys(frontmatter, source);
      if (keys.length !== 1) {
        conflicts.push({ path, message: keys.length ? "Ambiguous source keys." : "Source property is missing." });
        continue;
      }
      const key = keys[0];
      if (key === target) continue;
      if (!canRename(frontmatter, key, target)) {
        conflicts.push({ path, message: "Destination property already exists." });
        continue;
      }
      const original = cloneValue(frontmatter[key]);
      changes.push({ path, key, targetKey: target, original, replacement: cloneValue(original), before: JSON.stringify(original), after: JSON.stringify(original) });
    }
    return { source, target, total: changes.length, changes, conflicts };
  }
  async apply(preview, skipped) {
    if (this.busy) throw new Error("Another value edit is running.");
    this.busy = true;
    const snapshots = [];
    const failures = [];
    let unchanged = 0;
    try {
      for (const change of preview.changes) {
        if (!this.includesPath(change.path)) {
          skipped?.push(change.path);
          unchanged++;
          continue;
        }
        const file = this.file(change.path);
        if (!file) {
          failures.push({ path: change.path, message: "Note not found." });
          continue;
        }
        let snapshot;
        try {
          await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
            if (!this.includesPath(change.path)) return;
            if (!Object.prototype.hasOwnProperty.call(frontmatter, change.key) || !sameValue(frontmatter[change.key], change.original)) return;
            if ((change.remove || change.noteEditType) && matchingKeys(frontmatter, change.key).length !== 1) return;
            if (change.noteEditType && this.noteEditType(change.key) !== change.noteEditType) return;
            if (change.targetKey !== void 0 && !canRename(frontmatter, change.key, change.targetKey)) return;
            const remove = change.remove === true;
            snapshot = { path: change.path, key: change.key, before: cloneValue(change.original), after: remove ? void 0 : cloneValue(change.replacement), targetKey: change.targetKey, remove };
            if (remove) delete frontmatter[change.key];
            else {
              setOwnValue(frontmatter, change.targetKey ?? change.key, cloneValue(change.replacement));
              if (change.targetKey !== void 0) delete frontmatter[change.key];
            }
          });
          if (snapshot) snapshots.push(snapshot);
          else {
            skipped?.push(change.path);
            unchanged++;
          }
        } catch (error) {
          failures.push({ path: change.path, message: message(error) });
        }
      }
      if (snapshots.length) {
        this.revision++;
        this.last = { snapshots };
        this.externalUndo = void 0;
      }
      return { updated: snapshots.length, unchanged, failures };
    } finally {
      this.busy = false;
    }
  }
  async undo() {
    if (this.busy) throw new Error("Another value edit is running.");
    if (this.externalUndo) {
      const undo = this.externalUndo;
      return this.runExclusive(async () => {
        const result = await undo();
        if (!this.retryExternalUndo || !result.skipped && !result.failures.length) this.externalUndo = void 0;
        return result;
      });
    }
    const last = this.last;
    if (!last) return { restored: 0, skipped: 0, failures: [] };
    this.busy = true;
    const remaining = [];
    const failures = [];
    let restored = 0;
    let skipped = 0;
    for (const snapshot of last.snapshots) {
      const file = this.file(snapshot.path);
      if (!file) {
        failures.push({ path: snapshot.path, message: "Note not found." });
        remaining.push(snapshot);
        continue;
      }
      let matched = false;
      try {
        await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
          if (snapshot.remove) {
            if (matchingKeys(frontmatter, snapshot.key).length) {
              skipped++;
              remaining.push(snapshot);
              return;
            }
            matched = true;
            setOwnValue(frontmatter, snapshot.key, cloneValue(snapshot.before));
            return;
          }
          const currentKey = snapshot.targetKey ?? snapshot.key;
          const safeKey = snapshot.targetKey === void 0 || canRename(frontmatter, currentKey, snapshot.key);
          if (!safeKey || !Object.prototype.hasOwnProperty.call(frontmatter, currentKey) || !sameValue(frontmatter[currentKey], snapshot.after)) {
            skipped++;
            remaining.push(snapshot);
            return;
          }
          matched = true;
          setOwnValue(frontmatter, snapshot.key, cloneValue(snapshot.before));
          if (snapshot.targetKey !== void 0) delete frontmatter[snapshot.targetKey];
        });
        if (matched) restored++;
      } catch (error) {
        failures.push({ path: snapshot.path, message: message(error) });
        remaining.push(snapshot);
      }
    }
    this.last = remaining.length ? { snapshots: remaining } : void 0;
    this.busy = false;
    return { restored, skipped, failures };
  }
  file(path) {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof import_obsidian17.TFile ? file : void 0;
  }
  frontmatter(file) {
    return this.app.metadataCache.getFileCache(file)?.frontmatter;
  }
};
function message(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/property-rename-dialog.ts
var import_obsidian18 = require("obsidian");
var PropertyRenameModal = class extends import_obsidian18.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.busy = false;
  }
  onOpen() {
    this.titleEl.textContent = "Rename property";
    const layout = reviewLayout(this, "text-cursor-input");
    this.dispose = layout.dispose;
    const content = layout.fields;
    reviewScope(content, this.options.scope, this.options.property);
    const pair = currentField(content, "Current property", this.options.property);
    const label = pair.createEl("label", { cls: "pv-edit-field" });
    label.createSpan({ text: "New property name" });
    const input = label.createEl("input", { cls: "pv-edit-input" });
    input.type = "text";
    input.value = this.options.property;
    input.setAttribute("aria-label", "New property name");
    const previewEl = content.createDiv({ cls: "pv-edit-preview" });
    previewEl.setAttribute("aria-live", "polite");
    editDetails(content, "Values and their stored types are preserved. Check the new property type in Obsidian. Type configuration is not renamed. Saved views retain both names for skipped notes and undo.");
    const actions = this.contentEl.createDiv({ cls: "pv-edit-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.type = "button";
    cancel.addEventListener("click", () => this.close());
    const apply = actions.createEl("button", { text: "Rename", cls: "mod-cta" });
    apply.type = "button";
    const render = () => {
      this.displayed = this.options.preview(input.value);
      const plan = this.displayed;
      previewEl.replaceChildren();
      apply.textContent = `Rename in ${notes(plan.total)}`;
      apply.disabled = this.busy || !!plan.error || plan.total === 0;
      if (plan.error) {
        previewEl.createEl("p", { text: plan.error });
        return;
      }
      reviewChanges(previewEl, plan, this.options.scope);
    };
    input.addEventListener("input", render);
    apply.addEventListener("click", () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true;
      input.disabled = true;
      apply.disabled = true;
      cancel.disabled = true;
      apply.textContent = "Renaming\u2026";
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false;
        input.disabled = false;
        cancel.disabled = false;
        render();
        new import_obsidian18.Notice("Could not rename properties.");
      });
    });
    render();
    input.focus();
    input.select();
  }
  onClose() {
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
};

// src/property-delete-dialog.ts
var import_obsidian19 = require("obsidian");
var PropertyDeleteModal = class extends import_obsidian19.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.busy = false;
  }
  onOpen() {
    this.titleEl.textContent = "Delete property";
    const layout = reviewLayout(this, "trash-2");
    this.dispose = layout.dispose;
    const content = layout.fields;
    reviewScope(content, this.options.scope, this.options.property);
    warning(content, "Remove " + this.options.property + " and its values from the notes below. The notes themselves will remain.", true);
    const previewEl = content.createDiv({ cls: "pv-edit-preview" });
    previewEl.setAttribute("aria-live", "polite");
    editDetails(content, "Notes with ambiguous keys or unavailable metadata are skipped. Excluded folders stay untouched.");
    const actions = this.contentEl.createDiv({ cls: "pv-edit-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.type = "button";
    cancel.addEventListener("click", () => this.close());
    const apply = actions.createEl("button", { text: "Delete", cls: "mod-warning" });
    apply.type = "button";
    const render = () => {
      this.displayed = this.options.preview();
      const plan = this.displayed;
      previewEl.replaceChildren();
      apply.textContent = `Delete from ${notes(plan.total)}`;
      apply.disabled = this.busy || plan.total === 0;
      reviewChanges(previewEl, plan, this.options.scope, true);
    };
    apply.addEventListener("click", () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true;
      cancel.disabled = true;
      apply.disabled = true;
      apply.textContent = "Deleting\u2026";
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false;
        cancel.disabled = false;
        new import_obsidian19.Notice("Could not delete properties.");
        render();
      });
    });
    render();
    cancel.focus();
  }
  onClose() {
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
};

// src/value-dialog.ts
var import_obsidian20 = require("obsidian");
var ValueEditModal = class extends import_obsidian20.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.busy = false;
    this.request = { ...options.request };
  }
  onOpen() {
    this.titleEl.textContent = titleFor(this.request.mode);
    const layout = reviewLayout(this, this.request.mode === "delete" ? "trash-2" : this.request.mode === "merge" ? "merge" : "pencil");
    this.dispose = layout.dispose;
    const content = layout.fields;
    reviewScope(content, this.options.scope, this.request.property);
    this.fields = currentField(content, "Current value", this.request.value);
    if (this.request.mode === "rename") {
      this.field("New value", this.request.value, (value) => {
        this.request = { ...this.request, replacement: value };
      });
    } else if (this.request.mode === "merge") {
      const label = el(this.fields, "label", "pv-edit-field");
      el(label, "span", "pv-edit-field-label", "Merge into");
      this.select = el(label, "select", "pv-edit-select");
      this.select.setAttribute("aria-label", "Merge into value");
      for (const sibling of this.options.siblings) {
        const option = el(this.select, "option", "", sibling);
        option.value = sibling;
      }
      this.select.value = this.request.replacement ?? this.options.siblings[0] ?? "";
      this.request = { ...this.request, replacement: this.select.value };
      this.select.addEventListener("change", () => {
        this.request = { ...this.request, replacement: this.select.value };
        this.updatePreview();
      });
    } else if (this.request.mode === "wikilink") {
      el(content, "p", "pv-edit-hint", `Every matching note will use ${`[[${this.request.value}]]`}.`);
    } else if (this.request.mode === "delete") {
      warning(content, "Matching values will be removed. If the value is the entire property, its key will also be removed.", true);
    } else {
      this.field("Delimiter", this.request.delimiter ?? ",", (value) => {
        this.request = { ...this.request, delimiter: value };
      }, "Split the current text into a list. Each trimmed part becomes an item.");
    }
    this.previewEl = el(content, "div", "pv-edit-preview");
    this.previewEl.setAttribute("aria-live", "polite");
    editDetails(content, "Matching values in the current folder and value filters are included. Tree search does not restrict this edit. Excluded folders are skipped.");
    const actions = el(this.contentEl, "div", "pv-edit-actions");
    const cancel = el(actions, "button", "", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.close());
    this.applyButton = el(actions, "button", "mod-cta", "Apply");
    this.applyButton.type = "button";
    if (this.request.mode === "delete") this.applyButton.classList.add("mod-warning");
    this.applyButton.addEventListener("click", () => {
      void this.submit();
    });
    this.updatePreview();
  }
  onClose() {
    window.clearTimeout(this.timer);
    this.dispose?.();
    this.contentEl.replaceChildren();
  }
  field(labelText, value, update, hint) {
    const label = el(this.fields, "label", "pv-edit-field");
    el(label, "span", "pv-edit-field-label", labelText);
    this.input = el(label, "input", "pv-edit-input");
    this.input.type = "text";
    this.input.value = value;
    this.input.setAttribute("aria-label", labelText);
    this.input.addEventListener("input", () => {
      update(this.input.value);
      this.schedulePreview();
    });
    if (hint) el(this.fields, "p", "pv-edit-hint", hint);
  }
  schedulePreview() {
    this.applyButton.disabled = true;
    this.displayed = void 0;
    this.previewEl.textContent = "Updating preview\u2026";
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.updatePreview(), 120);
  }
  valid() {
    if (this.request.mode === "rename" || this.request.mode === "merge") return !!this.request.replacement?.trim();
    if (this.request.mode === "split") return !!this.request.delimiter;
    return true;
  }
  applyLabel(total) {
    const verb = this.request.mode === "delete" ? "Delete from" : this.request.mode === "merge" ? "Merge in" : "Apply to";
    return `${verb} ${total} note${total === 1 ? "" : "s"}`;
  }
  updatePreview() {
    this.previewEl.replaceChildren();
    if (!this.valid()) {
      this.applyButton.disabled = true;
      el(this.previewEl, "p", "pv-edit-hint", "Enter a value to continue.");
      return;
    }
    const preview = this.options.preview(this.request);
    this.displayed = preview;
    this.applyButton.textContent = this.applyLabel(preview.total);
    this.applyButton.disabled = this.busy || preview.total === 0;
    reviewChanges(this.previewEl, preview, this.options.scope);
  }
  async submit() {
    if (this.busy || this.applyButton.disabled || !this.displayed) return;
    this.busy = true;
    if (this.input) this.input.disabled = true;
    if (this.select) this.select.disabled = true;
    this.applyButton.disabled = true;
    this.applyButton.textContent = "Updating\u2026";
    try {
      await this.options.apply(this.displayed);
      this.close();
    } catch {
      this.busy = false;
      if (this.input) this.input.disabled = false;
      if (this.select) this.select.disabled = false;
      this.applyButton.textContent = this.applyLabel(this.displayed?.total ?? 0);
      this.updatePreview();
      new import_obsidian20.Notice("Could not update property values.");
    }
  }
};
function titleFor(mode) {
  switch (mode) {
    case "rename":
      return "Rename value";
    case "merge":
      return "Merge value";
    case "wikilink":
      return "Convert to wikilink";
    case "split":
      return "Split into list";
    case "delete":
      return "Delete value";
  }
}
function el(parent, tag, cls = "", text = "") {
  return parent.createEl(tag, { cls, text });
}

// src/note-value-dialog.ts
var import_obsidian21 = require("obsidian");

// src/note-value-input.ts
function createNoteValueInput(parent, options, changed) {
  const controls = [];
  const field = (name) => {
    const label = parent.createEl("label", { cls: "pv-edit-field" });
    label.createSpan({ text: name });
    return label;
  };
  const select = (label, name, choices) => {
    const element = label.createEl("select");
    element.setAttribute("aria-label", name);
    for (const [value, text] of choices) element.createEl("option", { text }).value = value;
    element.addEventListener("change", changed);
    controls.push(element);
    return element;
  };
  const validate = (edit) => {
    const error = noteEditError(edit, options.property);
    return error ? { error } : { edit };
  };
  let read;
  if (options.type === "list") {
    const operation = select(field("List operation"), "List operation", [["add", "Add values"], ["remove", "Remove values"], ["delete", "Remove property"]]);
    const choices = parent.createEl("fieldset", { cls: "pv-list-choices" });
    choices.createEl("legend", { text: "Existing list values" });
    const selected = /* @__PURE__ */ new Map();
    for (const value of options.values) {
      const label = choices.createEl("label", { cls: "pv-list-choice" });
      const checkbox = label.createEl("input");
      checkbox.type = "checkbox";
      const description = `${JSON.stringify(value)} (${typeof value === "number" ? "number" : "text"})`;
      label.createSpan({ text: description });
      checkbox.setAttribute("aria-label", `Select list value ${description}`);
      selected.set(checkbox, value);
      controls.push(checkbox);
      checkbox.addEventListener("change", changed);
    }
    if (!options.values.length) choices.createEl("p", { text: "No existing values. Enter values below." });
    const itemTypeLabel = field("Entered value type");
    itemTypeLabel.hidden = textOnlyList(options.property);
    const itemType = select(itemTypeLabel, "Entered value type", [["text", "Text"], ["number", "Number"]]);
    const input = field("Values, one per line").createEl("textarea", { cls: "pv-edit-input" });
    input.rows = 3;
    input.setAttribute("aria-label", "Values, one per line");
    input.placeholder = "One value per line";
    controls.push(input);
    input.addEventListener("input", changed);
    const hint = parent.createEl("p", { cls: "pv-edit-hint", text: "Choose existing items, enter values, or both. Text matching is case-sensitive; numbers and text stay distinct. Add keeps existing items and skips duplicates. Remove deletes all exact matches and keeps an empty list when no items remain." });
    read = () => {
      const removingProperty = operation.value === "delete";
      choices.hidden = input.parentElement.hidden = hint.hidden = removingProperty;
      itemTypeLabel.hidden = removingProperty || textOnlyList(options.property);
      if (removingProperty) return validate({ type: "list", mode: "delete" });
      const values = [...selected].filter(([checkbox]) => checkbox.checked).map(([, value]) => value);
      for (const line of input.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
        if (itemType.value === "number") {
          const number = parseNoteNumber(line);
          if (number === void 0) return { error: `Invalid number: ${line}` };
          values.push(number);
        } else values.push(line);
      }
      return validate({ type: "list", mode: operation.value === "remove" ? "remove" : "add", values: [...new Set(values)] });
    };
  } else {
    const type = options.type;
    const choices = [["", "Choose a value\u2026"]];
    if (type === "checkbox") choices.push(["true", "True (checked)"], ["false", "False (unchecked)"]);
    else {
      for (const [index, value] of options.values.entries()) choices.push([`value:${index}`, String(value)]);
      choices.push(["custom", type === "date" || type === "datetime" ? "Choose a date\u2026" : "Enter new value\u2026"]);
    }
    choices.push(["empty", "Set empty (keep property)"], ["delete", "Remove property"]);
    const destination = select(field("Destination value"), "Destination value", choices);
    const custom = field(type === "date" ? "New date" : type === "datetime" ? "New date and time" : "New value");
    const input = custom.createEl("input", { cls: "pv-edit-input" });
    input.type = type === "number" ? "number" : type === "date" ? "date" : type === "datetime" ? "datetime-local" : "text";
    input.setAttribute("aria-label", type === "date" ? "New date" : type === "datetime" ? "New date and time" : "New value");
    if (type === "number") input.step = "any";
    if (type === "date" || type === "datetime") {
      input.min = type === "date" ? "0001-01-01" : "0001-01-01T00:00";
      input.max = type === "date" ? "9999-12-31" : "9999-12-31T23:59:59";
      if (type === "datetime") input.step = "0.001";
    }
    controls.push(input);
    input.addEventListener("input", changed);
    input.addEventListener("change", changed);
    read = () => {
      custom.hidden = destination.value !== "custom";
      if (destination.value === "delete") return validate({ type, mode: "delete" });
      let value;
      if (destination.value === "empty") value = null;
      else if (type === "checkbox" && ["true", "false"].includes(destination.value)) value = destination.value === "true";
      else if (destination.value === "custom") {
        if (type === "number") {
          const number = parseNoteNumber(input.value);
          if (number === void 0) return { error: "Enter a finite integer or decimal number, or choose Set empty." };
          value = number;
        } else value = type === "datetime" ? input.value.trim().replace(/\.0+$/, "") : input.value.trim();
      } else if (destination.value.startsWith("value:")) value = options.values[Number(destination.value.slice(6))];
      else return {};
      return validate({ type, mode: "set", value });
    };
  }
  return { read, setDisabled: (disabled) => controls.forEach((control) => {
    control.disabled = disabled;
  }), blur: () => controls.forEach((control) => control.blur()) };
}

// src/note-value-dialog.ts
var NoteValueModal = class extends import_obsidian21.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
    this.busy = false;
  }
  onOpen() {
    this.titleEl.textContent = `Change ${this.options.property}`;
    const content = this.contentEl;
    const { fields: fields2, dispose } = reviewLayout(this, "pencil");
    this.disposeViewport = dispose;
    reviewScope(fields2, this.options.scope ?? { label: this.options.count + " selected notes" });
    const editor = createNoteValueInput(fields2, this.options, () => render());
    const previewEl = fields2.createDiv({ cls: "pv-edit-preview" });
    previewEl.setAttribute("aria-live", "polite");
    editDetails(fields2, "Only the selected notes change. Incompatible stored values are skipped.");
    const actions = content.createDiv({ cls: "pv-edit-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.type = "button";
    cancel.addEventListener("click", () => this.close());
    const apply = actions.createEl("button", { text: "Apply", cls: "mod-cta" });
    apply.type = "button";
    const render = () => {
      previewEl.replaceChildren();
      this.displayed = void 0;
      apply.disabled = true;
      apply.textContent = "Apply";
      apply.classList.remove("mod-warning");
      const result = editor.read();
      if (result.error) {
        previewEl.createEl("p", { text: result.error });
        return;
      }
      if (!result.edit) return;
      const preview = this.options.preview(result.edit);
      this.displayed = preview;
      apply.disabled = this.busy || preview.total === 0;
      const removingProperty = result.edit.mode === "delete";
      apply.classList.toggle("mod-warning", removingProperty);
      apply.textContent = `${removingProperty ? "Remove property from" : "Apply to"} ${preview.total} note${preview.total === 1 ? "" : "s"}`;
      if (removingProperty) warning(previewEl, "The entire " + this.options.property + " property and all its values will be removed from the selected notes.", true);
      reviewChanges(previewEl, preview);
    };
    apply.addEventListener("click", () => {
      if (this.busy || apply.disabled || !this.displayed) return;
      this.busy = true;
      editor.setDisabled(true);
      cancel.disabled = apply.disabled = true;
      apply.textContent = this.displayed.changes.some((change) => change.remove) ? "Removing\u2026" : "Updating\u2026";
      editor.blur();
      void this.options.apply(this.displayed).then(() => this.close()).catch(() => {
        this.busy = false;
        editor.setDisabled(false);
        cancel.disabled = false;
        render();
        new import_obsidian21.Notice("Could not change property values. Review the preview before retrying.");
      });
    });
    render();
  }
  onClose() {
    this.disposeViewport?.();
    this.disposeViewport = void 0;
    this.contentEl.replaceChildren();
  }
};

// src/inline-index.ts
var InlineIndex = class {
  constructor(read, included, changed) {
    this.read = read;
    this.included = included;
    this.changed = changed;
    this.index = new PropertyIndex();
    this.enabled = false;
    this.failures = /* @__PURE__ */ new Set();
    this.epoch = 0;
    this.active = 0;
    this.requests = /* @__PURE__ */ new Map();
    this.queue = /* @__PURE__ */ new Map();
    this.stamps = /* @__PURE__ */ new Map();
  }
  get pending() {
    return this.requests.size;
  }
  stamp(file) {
    return `${file.stat?.mtime}:${file.stat?.size}`;
  }
  setEnabled(enabled, notify = true) {
    this.epoch++;
    this.enabled = enabled;
    this.requests.clear();
    this.queue.clear();
    this.stamps.clear();
    this.failures.clear();
    this.index = new PropertyIndex();
    if (notify) this.changed();
  }
  sync(files, force = false) {
    if (!this.enabled) return;
    const included = new Set(files.filter((file) => this.included(file.path)).map((file) => file.path));
    for (const path of /* @__PURE__ */ new Set([...this.stamps.keys(), ...this.requests.keys(), ...this.failures])) if (!included.has(path)) this.remove(path);
    for (const file of files) if (included.has(file.path) && (force || this.stamps.get(file.path) !== this.stamp(file))) this.update(file);
  }
  update(file, content) {
    const path = file.path;
    if (!this.enabled) return;
    if (file.extension !== "md" || !this.included(path)) {
      this.remove(path);
      return;
    }
    if (content !== void 0) {
      this.requests.delete(path);
      this.queue.delete(path);
      this.failures.delete(path);
      this.index.update(path, parseInlineProperties(content));
      this.stamps.set(path, this.stamp(file));
      this.changed();
      return;
    }
    const request = { file, stamp: this.stamp(file), epoch: this.epoch };
    this.requests.set(path, request);
    this.queue.set(path, request);
    this.pump();
    this.changed();
  }
  remove(path) {
    this.requests.delete(path);
    this.queue.delete(path);
    this.stamps.delete(path);
    this.failures.delete(path);
    this.index.remove(path);
    this.changed();
  }
  pump() {
    while (this.active < 4 && this.queue.size) {
      const [path, request] = this.queue.entries().next().value;
      this.queue.delete(path);
      this.active++;
      void this.load(path, request);
    }
  }
  async load(path, request) {
    const current = () => this.enabled && request.epoch === this.epoch && this.requests.get(path) === request && request.file.path === path && this.included(path);
    try {
      const content = await this.read(request.file);
      if (current()) {
        this.index.update(path, parseInlineProperties(content));
        this.stamps.set(path, request.stamp);
        this.failures.delete(path);
      }
    } catch {
      if (current()) {
        this.index.remove(path);
        this.failures.add(path);
      }
    } finally {
      if (this.requests.get(path) === request) this.requests.delete(path);
      this.active--;
      this.pump();
      if (this.enabled) this.changed();
    }
  }
};

// src/view-picker.ts
var import_obsidian22 = require("obsidian");
var ViewPicker = class {
  constructor(parent, change, showTooltips = () => true, edit, chooseProperties) {
    this.change = change;
    this.showTooltips = showTooltips;
    this.edit = edit;
    this.chooseProperties = chooseProperties;
    this.choices = [];
    this.filtered = [];
    this.active = 0;
    this.typed = "";
    this.typedAt = 0;
    this.keydown = (event) => {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.close();
        return;
      }
      if (event.key === "Tab") {
        if (!this.edit) this.close();
        else if (event.shiftKey && this.list.contains(event.target)) {
          event.preventDefault();
          this.search.focus();
        }
        return;
      }
      const last = this.filtered.length - 1;
      if (event.target === this.search) {
        if (last < 0) return;
        if (event.key === "Enter") {
          event.preventDefault();
          this.list.querySelector(".pv-view-option")?.click();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          this.active = event.key === "ArrowDown" ? 0 : last;
          this.focusOption();
        }
        return;
      }
      if (!this.list.contains(event.target)) return;
      if (event.key === "ArrowUp" && this.active === 0) {
        event.preventDefault();
        this.search.focus();
        return;
      }
      if (event.key === "ArrowDown") this.active = Math.min(last, this.active + 1);
      else if (event.key === "ArrowUp") this.active = Math.max(0, this.active - 1);
      else if (event.key === "Home") this.active = 0;
      else if (event.key === "End") this.active = last;
      else if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now = Date.now();
        this.typed = (now - this.typedAt < 700 ? this.typed : "") + event.key.toLocaleLowerCase();
        this.typedAt = now;
        const match = this.filtered.findIndex((choice) => choice.label.toLocaleLowerCase().startsWith(this.typed));
        if (match >= 0) this.active = match;
      } else return;
      event.preventDefault();
      this.focusOption();
    };
    this.position = () => {
      if (!this.popup) return;
      const win = this.button.ownerDocument.defaultView;
      const viewport = win.visualViewport;
      const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? win.innerWidth, height = viewport?.height ?? win.innerHeight;
      const rect = this.button.getBoundingClientRect();
      const sheet = this.popup.classList.contains("is-sheet");
      const anchor = this.button.closest(".pv-header")?.getBoundingClientRect() ?? rect;
      if (sheet) {
        const pane = this.button.closest(".pv-view")?.getBoundingClientRect();
        const start = Math.max(left, pane?.width ? pane.left : left);
        const end = Math.min(left + width, pane?.width ? pane.right : left + width);
        const popupWidth2 = Math.max(0, Math.min(440, end - start - 16));
        const bottom = Math.min(top + height, pane?.height ? pane.bottom : win.innerHeight, win.innerHeight - 56);
        const y2 = Math.max(top + 8, Math.min(anchor.bottom + 4, bottom - 216));
        this.popup.style.left = `${start + (end - start - popupWidth2) / 2}px`;
        this.popup.style.width = `${popupWidth2}px`;
        this.popup.style.top = `${y2}px`;
        this.popup.style.maxHeight = `${Math.max(0, bottom - y2 - 8)}px`;
        return;
      }
      const popupWidth = Math.max(0, Math.min(Math.max(anchor.width, 270), width - 16));
      const y = anchor.bottom + 4;
      this.popup.style.left = `${Math.max(left + 8, Math.min(anchor.left, left + width - popupWidth - 8))}px`;
      this.popup.style.top = `${y}px`;
      this.popup.style.width = `${popupWidth}px`;
      this.popup.style.maxHeight = `${Math.max(0, Math.min(540, top + height - y - 8))}px`;
    };
    this.button = parent.createEl("button", { cls: "pv-profile-select", attr: { type: "button", "aria-label": "Property view", "aria-haspopup": "dialog", "aria-expanded": "false" } });
    this.label = this.button.createSpan({ cls: "pv-profile-label" });
    (0, import_obsidian22.setIcon)(this.button.createSpan({ cls: "pv-profile-chevron" }), "chevron-down");
    this.button.addEventListener("click", () => this.popup ? this.close() : this.open());
    this.button.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        this.open(event.key === "ArrowUp");
      }
    });
  }
  setChoices(choices, value) {
    this.choices = choices;
    this.button.value = value;
    const fullLabel = choices.find((choice) => choice.value === value)?.label ?? "Choose a view";
    this.label.textContent = fullLabel.replace(/ \(\d+\)$/, "");
    this.button.title = fullLabel;
    this.button.setAttribute("aria-description", fullLabel);
    applyTooltips(this.button, this.showTooltips());
    if (this.popup) {
      const focused = this.list.contains(this.button.ownerDocument.activeElement);
      const scroll = this.list.scrollTop;
      this.renderOptions();
      this.position();
      if (focused) this.focusOption(false);
      this.list.scrollTop = scroll;
    }
  }
  open(last = false) {
    if (this.popup || !this.choices.length) return;
    const doc = this.button.ownerDocument;
    const win = doc.defaultView;
    const touch = usesTouchLayout(this.button);
    const shade = touch ? doc.body.createDiv({ cls: "pv-picker-shade" }) : void 0;
    this.popup = doc.body.createDiv({ cls: "pv-view-menu", attr: { role: "dialog", "aria-label": "Property views" } });
    this.popup.classList.toggle("is-sheet", touch);
    const field = this.popup.createDiv({ cls: "pv-view-find" });
    (0, import_obsidian22.setIcon)(field.createSpan(), "search");
    this.search = field.createEl("input", { attr: { type: "search", placeholder: "Find a view\u2026", "aria-label": "Find a view" } });
    this.list = this.popup.createDiv({ cls: "pv-view-options", attr: { role: "listbox", "aria-label": "Views" } });
    this.search.addEventListener("input", () => {
      this.active = 0;
      this.renderOptions();
      this.list.scrollTop = 0;
    });
    if (this.chooseProperties) {
      const choose = this.popup.createEl("button", { cls: "pv-view-choose", attr: { type: "button", "aria-label": "Choose properties to show" } });
      (0, import_obsidian22.setIcon)(choose.createSpan(), "list-checks");
      choose.createSpan({ text: "Choose properties to show" });
      choose.addEventListener("click", () => {
        this.close();
        this.chooseProperties?.();
      });
    }
    if (this.edit) {
      const footer = this.popup.createDiv({ cls: "pv-view-footer" });
      for (const [name, icon2, create] of [["New view", "plus", true], ["Manage views", "settings-2", false]]) {
        const action = footer.createEl("button", { attr: { type: "button" } });
        (0, import_obsidian22.setIcon)(action.createSpan(), icon2);
        action.createSpan({ text: name });
        action.addEventListener("click", () => {
          this.close();
          this.edit?.(create);
        });
      }
    }
    this.popup.id = `pv-views-${win.crypto.randomUUID()}`;
    this.button.setAttribute("aria-controls", this.popup.id);
    this.button.setAttribute("aria-expanded", "true");
    this.active = last ? this.choices.length - 1 : 0;
    this.typed = "";
    this.renderOptions();
    this.position();
    this.focusOption();
    const outside = (event) => {
      if (event.target instanceof win.Node && !this.popup?.contains(event.target) && !this.button.contains(event.target)) this.close(false);
    };
    const scroll = (event) => {
      if (event.target !== this.popup && event.target !== this.list) this.position();
    };
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside);
    doc.addEventListener("scroll", scroll, true);
    const resize = () => {
      this.position();
      if (this.list.contains(doc.activeElement)) this.focusOption();
    };
    win.addEventListener("resize", resize);
    win.visualViewport?.addEventListener("resize", resize);
    win.visualViewport?.addEventListener("scroll", this.position);
    this.popup.addEventListener("keydown", this.keydown);
    this.removeListeners = () => {
      shade?.remove();
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside);
      doc.removeEventListener("scroll", scroll, true);
      win.removeEventListener("resize", resize);
      win.visualViewport?.removeEventListener("resize", resize);
      win.visualViewport?.removeEventListener("scroll", this.position);
    };
  }
  renderOptions() {
    this.list.replaceChildren();
    const query = fold(this.search.value);
    this.filtered = this.choices.filter((choice) => fold(choice.label.replace(/ \(\d+\)$/, "")).includes(query));
    this.active = Math.max(0, Math.min(this.active, this.filtered.length - 1));
    let group;
    for (const [index, choice] of this.filtered.entries()) {
      const inline = choice.value === "inline" || choice.value.startsWith("inline:");
      const source = inline ? "Inline properties" : "YAML properties";
      if (source !== group) {
        group = source;
        this.list.createDiv({ cls: "pv-view-group", text: source, attr: { role: "presentation" } });
      }
      const selected = choice.value === this.button.value;
      const option = this.list.createEl("button", { cls: "pv-view-option", attr: { type: "button", role: "option", "aria-label": choice.label, "aria-selected": String(selected), tabindex: "-1" } });
      (0, import_obsidian22.setIcon)(option.createSpan(), selected ? "check" : choice.value === "all" ? "layers" : choice.value === "inline" ? "text-quote" : "panels-top-left");
      const match = /^(.*) \((\d+)\)$/.exec(choice.label);
      const name = match?.[1] ?? choice.label;
      option.createSpan({ cls: "pv-option-name", text: inline ? name.replace(/^Inline: /, "") : name });
      if (match) option.createSpan({ cls: "pv-option-count", text: match[2] });
      option.dataset.value = choice.value;
      option.addEventListener("click", () => {
        this.close();
        this.change(choice.value);
      });
      option.addEventListener("focus", () => {
        this.active = index;
      });
    }
    if (!this.filtered.length) this.list.createDiv({ cls: "pv-view-none", text: "No matching views", attr: { role: "status" } });
    applyTooltips(this.popup, this.showTooltips());
  }
  focusOption(scroll = true) {
    const option = this.list.querySelectorAll(".pv-view-option")[this.active];
    option?.focus({ preventScroll: true });
    if (scroll && option && this.popup) {
      if (option.offsetTop < this.list.scrollTop) this.list.scrollTop = option.offsetTop;
      else if (option.offsetTop + option.offsetHeight > this.list.scrollTop + this.list.clientHeight) this.list.scrollTop = option.offsetTop + option.offsetHeight - this.list.clientHeight;
    }
  }
  close(restoreFocus = true) {
    if (!this.popup) return;
    this.removeListeners?.();
    this.removeListeners = void 0;
    this.popup.replaceChildren();
    this.popup.remove();
    this.popup = void 0;
    this.button.setAttribute("aria-expanded", "false");
    this.button.removeAttribute("aria-controls");
    if (restoreFocus) this.button.focus({ preventScroll: true });
  }
};

// src/filter-note-list.ts
var import_obsidian23 = require("obsidian");
var nextListId = 0;
var batchSize = 200;
function noteRows(paths, descending = false) {
  return [...paths].map((path) => {
    const slash = path.lastIndexOf("/");
    return { path, name: path.slice(slash + 1).replace(/\.md$/i, ""), folder: slash < 0 ? "" : path.slice(0, slash) };
  }).sort((a, b) => (descending ? -1 : 1) * (natural(a.name, b.name) || a.path.localeCompare(b.path)));
}
var FilterNoteList = class {
  constructor(app, bar, panel, clear, hoverParent, source, showTooltips = () => true) {
    this.app = app;
    this.panel = panel;
    this.clear = clear;
    this.hoverParent = hoverParent;
    this.source = source;
    this.showTooltips = showTooltips;
    this.paths = /* @__PURE__ */ new Set();
    this.open = false;
    this.limit = batchSize;
    panel.id = `pv-filter-notes-${++nextListId}`;
    panel.hidden = true;
    this.toggle = bar.createEl("button", { cls: "pv-filter-toggle" });
    this.toggle.type = "button";
    bar.insertBefore(this.toggle, clear);
    this.opener = this.toggle;
    this.count = this.toggle.createSpan();
    this.icon = this.toggle.createSpan({ cls: "pv-icon" });
    this.icon.setAttribute("aria-hidden", "true");
    this.bindToggle(this.toggle);
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.collapse(event);
    });
  }
  addFooterToggle(parent) {
    this.footer = parent.createEl("button", { cls: "pv-summary-notes", attr: { type: "button" } });
    this.bindToggle(this.footer);
  }
  bindToggle(button2) {
    button2.setAttribute("aria-controls", this.panel.id);
    button2.addEventListener("click", () => {
      this.opener = button2;
      this.open = !this.open;
      this.render();
    });
    button2.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" && this.paths.size) {
        event.preventDefault();
        event.stopPropagation();
        this.opener = button2;
        this.open = true;
        this.render();
        this.buttons()[0]?.focus();
      } else if (event.key === "Escape" && this.open) this.collapse(event);
    });
  }
  reset() {
    this.open = false;
    this.limit = batchSize;
    this.panel.scrollTop = 0;
  }
  hide() {
    this.reset();
    this.render();
  }
  update(paths, preserveOpenWhenEmpty = false) {
    if (this.footer) this.footer.hidden = paths === null;
    if (!paths?.size && !preserveOpenWhenEmpty) this.reset();
    this.paths = paths ?? /* @__PURE__ */ new Set();
    this.render();
  }
  buttons() {
    return Array.from(this.panel.querySelectorAll(".pv-filter-note"));
  }
  collapse(event) {
    event.preventDefault();
    event.stopPropagation();
    this.open = false;
    this.render();
    this.opener.focus({ preventScroll: true });
  }
  openNote(path, event) {
    const file = this.app.vault.getFileByPath(path);
    if (!file) return;
    void this.app.workspace.getLeaf(import_obsidian23.Keymap.isModEvent(event)).openFile(file).catch(() => new import_obsidian23.Notice("Could not open this note. It may have been moved or deleted."));
  }
  render() {
    const active = this.panel.ownerDocument.activeElement;
    const hadFocus = !!active && this.panel.contains(active);
    const oldButtons = this.buttons();
    const oldIndex = oldButtons.findIndex((button2) => button2 === active);
    const activePath = active?.dataset.path;
    const moreFocused = active?.classList.contains("pv-filter-note-more-button");
    const scroll = this.panel.scrollTop;
    const n = this.paths.size;
    this.count.textContent = `${n} ${n === 1 ? "note" : "notes"}`;
    this.toggle.disabled = n === 0;
    this.toggle.setAttribute("aria-expanded", String(this.open && n > 0));
    this.toggle.setAttribute("aria-label", `${this.open ? "Hide" : "Show"} ${n} filtered ${n === 1 ? "note" : "notes"}`);
    this.toggle.title = this.open ? "Hide matching notes" : "Show matching notes";
    (0, import_obsidian23.setIcon)(this.icon, this.open ? "chevron-up" : "chevron-down");
    applyTooltips(this.toggle, this.showTooltips());
    if (this.footer) {
      this.footer.disabled = !n;
      this.footer.setAttribute("aria-expanded", String(this.open && n > 0));
      this.footer.replaceChildren();
      if (!this.footer.hidden) {
        const label = n + (n === 1 ? " matching note" : " matching notes");
        this.footer.setAttribute("aria-label", (this.open && n ? "Hide " : "Show ") + label);
        this.footer.createSpan({ text: label });
        if (n) (0, import_obsidian23.setIcon)(this.footer.createSpan({ attr: { "aria-hidden": "true" } }), this.open ? "chevron-up" : "chevron-down");
      }
    }
    this.panel.hidden = !this.open || !n;
    this.panel.parentElement?.classList.toggle("pv-filter-notes-open", !this.panel.hidden);
    this.panel.replaceChildren();
    if (this.panel.hidden) {
      if (hadFocus || !n && (active === this.toggle || active === this.footer)) {
        const fallback = this.clear.closest("[hidden]") ? this.panel.parentElement?.querySelector(".pv-filter-button") : this.clear;
        (n ? this.opener : fallback)?.focus({ preventScroll: true });
      }
      return;
    }
    const rows2 = noteRows(this.paths).slice(0, this.limit);
    const ul = this.panel.createEl("ul", { cls: "pv-filter-note-list" });
    ul.setAttribute("aria-label", "Matching notes");
    const openPath = this.app.workspace.getActiveFile?.()?.path;
    for (const row of rows2) {
      const li = ul.createEl("li");
      const button2 = li.createEl("button", { cls: "pv-filter-note" });
      if (row.path === openPath) button2.setAttribute("aria-current", "true");
      button2.type = "button";
      button2.dataset.path = row.path;
      button2.title = row.path;
      button2.setAttribute("aria-label", `Open ${row.name}${row.folder ? ` in ${row.folder}` : ""}`);
      const icon2 = button2.createSpan({ cls: "pv-icon" });
      icon2.setAttribute("aria-hidden", "true");
      (0, import_obsidian23.setIcon)(icon2, "file-text");
      button2.createSpan({ cls: "pv-filter-note-name", text: row.name });
      if (row.folder) button2.createSpan({ cls: "pv-filter-note-folder", text: row.folder });
      button2.addEventListener("click", (event) => this.openNote(row.path, event));
      button2.addEventListener("auxclick", (event) => {
        if (event.button === 1) {
          event.preventDefault();
          this.openNote(row.path, event);
        }
      });
      button2.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          this.openNote(row.path, event);
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const buttons = this.buttons(), index = buttons.indexOf(button2);
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : index + (event.key === "ArrowDown" ? 1 : -1);
        buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus();
      });
      button2.addEventListener("pointerenter", (event) => {
        if (event.pointerType !== "mouse" || button2.ownerDocument.body.classList.contains("is-mobile")) return;
        this.app.workspace.trigger("hover-link", { event, source: this.source, hoverParent: this.hoverParent, targetEl: button2, linktext: row.path, sourcePath: "" });
      });
    }
    if (n > rows2.length) {
      const footer = this.panel.createDiv({ cls: "pv-filter-note-more" });
      footer.createSpan({ text: `Showing ${rows2.length} of ${n} notes` });
      const more = footer.createEl("button", { cls: "pv-filter-note-more-button", text: `Show ${Math.min(batchSize, n - rows2.length)} more` });
      more.type = "button";
      more.addEventListener("click", () => {
        const firstNew = rows2.length;
        this.limit += batchSize;
        this.render();
        this.buttons()[firstNew]?.focus();
      });
    }
    applyTooltips(this.panel, this.showTooltips());
    this.panel.scrollTop = scroll;
    if (hadFocus) {
      const buttons = this.buttons();
      const target = buttons.find((button2) => button2.dataset.path === activePath) ?? (moreFocused ? this.panel.querySelector(".pv-filter-note-more-button") : null) ?? buttons[moreFocused ? buttons.length - 1 : Math.max(0, Math.min(oldIndex, buttons.length - 1))];
      target?.focus({ preventScroll: true });
    }
  }
};

// src/note-menu.ts
function attachNoteMenu(element, open) {
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  if (!win) return () => {
  };
  let timer;
  let start;
  let suppressed = false;
  let opened = false;
  let moved = false;
  const cancel = () => {
    win.clearTimeout(timer);
    timer = void 0;
    doc.removeEventListener("scroll", scroll, true);
  };
  const scroll = () => {
    moved = true;
    suppressed = true;
    cancel();
  };
  const down = (event) => {
    cancel();
    if (event.isPrimary === false) {
      moved = true;
      return;
    }
    suppressed = opened = moved = false;
    start = void 0;
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    doc.addEventListener("scroll", scroll, true);
    timer = win.setTimeout(() => {
      timer = void 0;
      suppressed = opened = true;
      open({ x: event.clientX, y: event.clientY });
    }, 500);
  };
  const move = (event) => {
    if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
      moved = true;
      suppressed = true;
      cancel();
    }
  };
  const up = () => {
    cancel();
    start = void 0;
  };
  const abort = (event) => {
    if (!start || start.id !== event.pointerId) return;
    moved = true;
    suppressed = true;
    up();
  };
  const context = (event) => {
    event.preventDefault();
    cancel();
    if (opened || moved) return;
    suppressed = true;
    opened = !!start;
    open({ x: event.clientX, y: event.clientY });
  };
  const click = (event) => {
    if (suppressed) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  const key = (event) => {
    if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10") {
      event.preventDefault();
      cancel();
      const rect = element.getBoundingClientRect();
      open({ x: rect.left, y: rect.bottom });
    } else if (event.key === "Enter" || event.key === " ") suppressed = false;
  };
  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", abort);
  element.addEventListener("pointerleave", abort);
  element.addEventListener("contextmenu", context);
  element.addEventListener("click", click, true);
  element.addEventListener("keydown", key);
  return () => {
    cancel();
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", abort);
    element.removeEventListener("pointerleave", abort);
    element.removeEventListener("contextmenu", context);
    element.removeEventListener("click", click, true);
    element.removeEventListener("keydown", key);
  };
}

// src/explorer-counts/settings.ts
var DEFAULT_EXPLORER_COUNTS = {
  enabled: false,
  mode: "total",
  hideZero: true,
  countAllFiles: false,
  skipExcludedFolders: false
};
function normalizeExplorerCounts(raw) {
  const source = raw !== null && typeof raw === "object" ? raw : {};
  const bool = (value, fallback) => typeof value === "boolean" ? value : fallback;
  const mode = source.mode === "direct" || source.mode === "both" || source.mode === "total" ? source.mode : DEFAULT_EXPLORER_COUNTS.mode;
  return {
    enabled: bool(source.enabled, DEFAULT_EXPLORER_COUNTS.enabled),
    mode,
    hideZero: bool(source.hideZero, DEFAULT_EXPLORER_COUNTS.hideZero),
    countAllFiles: bool(source.countAllFiles, DEFAULT_EXPLORER_COUNTS.countAllFiles),
    skipExcludedFolders: bool(source.skipExcludedFolders, DEFAULT_EXPLORER_COUNTS.skipExcludedFolders)
  };
}

// src/main.ts
var VIEW = "supercharged-properties";
var searchScopes = [
  ["any", "Search everything", "Find properties, values, notes\u2026"],
  ["key", "Property names", "Find property names\u2026"],
  ["value", "Values", "Find values\u2026"],
  ["note", "Note names / paths", "Find note names or paths\u2026"]
];
var defaults = { ...bulkSettings({}), searchScope: "any", showTooltips: true, inlineViews: loadViewState(null), showInlineProperties: false, counts: true, sort: "name", hidden: "", excludedFolders: "", expanded: [], pinned: [], scope: null, profiles: [], activeProfile: null };
var SuperchargedPropertiesPlugin = class extends import_obsidian24.Plugin {
  constructor() {
    super(...arguments);
    this.index = new PropertyIndex();
    this.prefs = { ...defaults, inlineViews: loadViewState(null) };
    this.saveQueue = Promise.resolve();
    this.editsClosed = false;
  }
  async onload() {
    const loaded = await this.loadData();
    const saved = loaded && typeof loaded === "object" && !Array.isArray(loaded) ? loaded : {};
    const profiles = loadProfiles(saved?.profiles);
    this.prefs = {
      ...bulkSettings(saved),
      searchScope: searchScopes.find(([id]) => id === saved.searchScope)?.[0] ?? defaults.searchScope,
      showInlineProperties: saved.showInlineProperties === true,
      showTooltips: saved.showTooltips !== false,
      inlineViews: loadViewState(saved.inlineViews),
      profiles,
      ...saved.folders !== void 0 ? { folders: normalizeFolders(saved.folders) } : {},
      ...saved.explorerCounts !== void 0 ? { explorerCounts: normalizeExplorerCounts(saved.explorerCounts) } : {},
      customPinOverrides: loadPinOverrides(saved.customPinOverrides),
      ...normalizeOrder(saved.manualOrder, fold) ? { manualOrder: normalizeOrder(saved.manualOrder, fold) } : {},
      ...normalizeOrder(saved.customOrder, fold) ? { customOrder: normalizeOrder(saved.customOrder, fold) } : {},
      activeProfile: typeof saved.activeProfile === "string" && profiles.some((profile) => profile.id === saved.activeProfile) ? saved.activeProfile : null,
      scope: Array.isArray(saved?.scope) ? saved.scope.filter((v) => typeof v === "string") : null,
      pinned: Array.isArray(saved?.pinned) ? saved.pinned.filter((v) => typeof v === "string") : [],
      counts: typeof saved?.counts === "boolean" ? saved.counts : true,
      sort: sortOrder(saved?.sort),
      ...saved.lastAutomaticSort !== void 0 ? { lastAutomaticSort: sortOrder(saved.lastAutomaticSort) === "manual" ? "name" : sortOrder(saved.lastAutomaticSort) } : {},
      excludedFolders: typeof saved.excludedFolders === "string" ? saved.excludedFolders : "",
      hidden: typeof saved?.hidden === "string" ? saved.hidden : "",
      expanded: Array.isArray(saved?.expanded) ? saved.expanded.filter((v) => typeof v === "string") : []
    };
    this.inline = new InlineIndex((file) => this.app.vault.cachedRead(file), (path) => this.includesPath(path), () => this.refresh());
    this.inline.setEnabled(this.prefs.showInlineProperties);
    this.typeResolver = new PropertyTypeResolver(this.app);
    await this.typeResolver.load();
    this.valueEditor = new ValueEditor(this.app, (path) => this.includesPath(path), (id) => noteEditType({ id }, this.typeResolver));
    this.inlineEditor = new InlineEditor(this.app, (path) => this.includesPath(path), this.valueEditor);
    this.inlineConverter = new InlineConverter(this.app, this.valueEditor, (path) => this.includesPath(path));
    this.registerHoverLinkSource(VIEW, { display: "Supercharged Properties", defaultMod: true });
    this.registerView(VIEW, (leaf) => new PropertiesView(leaf, this));
    this.addRibbonIcon("list-tree", "Open Supercharged Properties", () => {
      void this.open();
    });
    this.addCommand({ id: "open", name: "Open sidebar", callback: () => {
      void this.open();
    } });
    this.addCommand({ id: "open-tab", name: "Open in tab", callback: () => {
      void this.openTab();
    } });
    this.addCommand({ id: "rebuild", name: "Refresh property index", callback: () => this.rebuild(true) });
    this.addCommand({
      id: "undo-value-edit",
      name: "Undo last property edit",
      checkCallback: (checking) => {
        if (!this.valueEditor.canUndo()) return false;
        if (!checking) void this.undoValueEdit();
        return true;
      }
    });
    this.addCommand({ id: "undo-inline-edit", name: "Undo last inline property edit", checkCallback: (checking) => {
      if (!this.inlineEditor.canUndo()) return false;
      if (!checking) void this.undoInlineEdit();
      return true;
    } });
    registerBulkMenus(this, (mode, targets) => this.openBulkProperties(mode, (recursive) => resolveSelectionScope(targets, recursive, (path) => this.includesPath(path))));
    this.addSettingTab(new PreferencesTab(this));
    this.registerEvent(this.app.workspace.on("file-open", (file) => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
        if (leaf.view instanceof PropertiesView) leaf.view.highlightOpenNote(file?.path);
      }
    }));
    this.registerEvent(this.app.metadataCache.on("changed", (file, _data, cache) => {
      this.updateIndexedNote(file.path, cache.frontmatter);
      this.inline.update(file, _data);
      this.refresh();
    }));
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.scheduleRebuild()));
    this.registerEvent(this.app.vault.on("create", (file) => {
      if (file instanceof import_obsidian24.TFile && file.extension === "md" && this.includesPath(file.path)) {
        this.inline.update(file);
        const cache = this.app.metadataCache.getFileCache(file);
        if (cache) {
          this.updateIndexedNote(file.path, cache.frontmatter);
          this.refresh();
        }
      }
    }));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof import_obsidian24.TFile) this.inline.update(file);
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file instanceof import_obsidian24.TFile) {
        this.index.remove(file.path);
        this.inline.remove(file.path);
        this.refresh();
      } else this.scheduleRebuild();
    }));
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      if (file instanceof import_obsidian24.TFile) {
        this.index.remove(oldPath);
        this.inline.remove(oldPath);
        this.inline.update(file);
        if (file.extension === "md" && this.includesPath(file.path)) this.updateIndexedNote(file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
        this.refresh();
      } else this.scheduleRebuild();
    }));
    this.register(() => {
      this.editsClosed = true;
      this.inline.setEnabled(false, false);
      window.clearTimeout(this.timer);
      window.clearTimeout(this.rebuildTimer);
    });
    this.explorerCounts = new ExplorerCounts(this.app, () => this.explorerCountsSettings(), {
      isExcluded: (path) => !this.includesPath(path),
      showTooltips: () => this.prefs.showTooltips
    });
    this.register(() => this.explorerCounts.stop());
    this.addCommand({
      id: "toggle-folder-counts",
      name: "Toggle folder counts",
      callback: () => {
        void this.updateExplorerCounts({ enabled: !this.explorerCountsSettings().enabled });
      }
    });
    this.explorerCounts.apply();
    this.app.workspace.onLayoutReady(() => this.rebuild());
  }
  includesPath(path) {
    return !isFolderExcluded(path, excludedFolders(this.prefs.excludedFolders));
  }
  updateIndexedNote(path, frontmatter) {
    if (this.includesPath(path)) this.index.update(path, frontmatter);
    else this.index.remove(path);
  }
  async setExcludedFolders(value) {
    this.prefs.excludedFolders = value;
    this.explorerCounts?.exclusionsChanged();
    this.rebuild();
    await this.save();
  }
  async setShowInlineProperties(enabled) {
    this.prefs.showInlineProperties = enabled;
    this.inline.setEnabled(enabled);
    if (enabled) this.inline.sync(this.app.vault.getMarkdownFiles());
    await this.save();
  }
  explorerCountsSettings() {
    return this.prefs.explorerCounts ?? DEFAULT_EXPLORER_COUNTS;
  }
  async updateExplorerCounts(patch) {
    this.prefs.explorerCounts = { ...this.explorerCountsSettings(), ...patch };
    this.explorerCounts.apply();
    await this.save();
  }
  scheduleRebuild() {
    window.clearTimeout(this.rebuildTimer);
    this.rebuildTimer = window.setTimeout(() => this.rebuild(), 150);
  }
  rebuild(forceInline = false) {
    window.clearTimeout(this.rebuildTimer);
    this.index = new PropertyIndex();
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (this.includesPath(file.path)) this.updateIndexedNote(file.path, this.app.metadataCache.getFileCache(file)?.frontmatter);
    }
    this.inline.sync(this.app.vault.getMarkdownFiles(), forceInline);
    void this.reloadTypes();
  }
  async reloadTypes() {
    await this.typeResolver.load();
    this.refresh();
  }
  refresh() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
        if (leaf.view instanceof PropertiesView) leaf.view.render();
      }
    }, 100);
  }
  save() {
    const snapshot = JSON.parse(JSON.stringify(this.prefs));
    this.saveQueue = this.saveQueue.then(() => this.saveData(snapshot)).catch(() => {
      new import_obsidian24.Notice("Could not save Supercharged Properties settings. Check vault permissions and available storage.");
    });
    this.refresh();
    return this.saveQueue;
  }
  undoAction(editor) {
    const revision = editor.revision;
    return async () => {
      if (this.editsClosed || revision !== editor.revision || !editor.canUndo()) {
        throw new Error("Undo is no longer available for this batch.");
      }
      if (editor === this.inlineEditor) await this.undoInlineEdit();
      else await this.undoValueEdit();
    };
  }
  async undoInlineEdit() {
    const result = await this.inlineEditor.undo();
    editNotice(this.app, { verb: "Restored", updated: result.updated, skipped: result.skipped, failed: result.failed, details: [] });
    this.rebuild(true);
  }
  async applyValueEdit(preview, verb = "Updated", conflicts = [], matched = 0) {
    const drift = [];
    const result = await this.valueEditor.apply(preview, drift);
    const details = [
      ...conflicts.map((c) => c.path + ": " + c.message),
      ...drift.map((path) => path + ": Changed or no longer eligible since preview."),
      ...result.failures.map((c) => c.path + ": " + c.message)
    ];
    if (matched) details.unshift(matched + " already matched.");
    const sample = preview.changes[0];
    const same = sample && preview.changes.every((c) => c.before === sample.before && c.after === sample.after && c.key === sample.key);
    const summary = same && result.updated && !sample.targetKey && !sample.remove ? sample.key + " \xB7 " + sample.before + " \u2192 " + sample.after : void 0;
    editNotice(this.app, {
      verb,
      updated: result.updated,
      skipped: conflicts.length + result.unchanged,
      failed: result.failures.length,
      details,
      summary: details[0] ?? summary
    }, result.updated ? this.undoAction(this.valueEditor) : void 0);
    this.rebuild();
    return result.updated;
  }
  async undoValueEdit() {
    const result = await this.valueEditor.undo();
    editNotice(this.app, {
      verb: "Restored",
      updated: result.restored,
      skipped: result.skipped,
      failed: result.failures.length,
      details: result.failures.map((f) => f.path + ": " + f.message)
    });
    this.rebuild(true);
  }
  openBulkProperties(mode, scope) {
    const fileAt = (path) => {
      const file = this.app.vault.getAbstractFileByPath(path);
      return file instanceof import_obsidian24.TFile && file.extension.toLowerCase() === "md" ? file : void 0;
    };
    const frontmatter = (path) => {
      const file = fileAt(path);
      if (!file) return void 0;
      const cache = this.app.metadataCache.getFileCache(file);
      return cache ? cache.frontmatter ?? {} : void 0;
    };
    const configuredType = (key) => this.typeResolver.configuredTypeFor(key);
    const service = new BulkPropertiesService({ eligible: (path) => !!fileAt(path) && this.includesPath(path), frontmatter, configuredType, process: async (path, update) => {
      const file = fileAt(path);
      if (!file) throw new Error("Note not found.");
      await this.app.fileManager.processFrontMatter(file, update);
    } }, this.valueEditor);
    let revision;
    const canUndo = () => !this.editsClosed && revision === this.valueEditor.revision && this.valueEditor.canUndo();
    new BulkPropertiesModal(this.app, {
      mode,
      settings: this.prefs,
      scope,
      catalog: (paths) => propertyCatalog(this.index, paths, (key) => configuredType(key) ? noteEditType({ id: fold(key) }, this.typeResolver) : void 0, frontmatter),
      values: (key, paths) => valueSuggestions(this.index, key, paths),
      preview: (paths, request) => service.preview(paths, request),
      apply: async (plan, progress) => {
        const results = await service.apply(plan, progress);
        if (results.some((note) => note.changes.length)) revision = this.valueEditor.revision;
        return results;
      },
      undo: () => {
        if (!canUndo()) return Promise.reject(new Error("Undo is no longer available for this batch."));
        return this.valueEditor.undo();
      },
      canUndo
    }).open();
  }
  convertInline(property, paths, scope) {
    new InlineConversionModal(this.app, {
      property: property.label,
      paths,
      scope,
      preview: (options, selected) => this.inlineConverter.preview(options, selected),
      apply: async (plan) => {
        const previous = this.valueEditor.revision;
        const drift = [];
        const result = await this.inlineConverter.apply(plan, drift);
        const details = [...plan.skipped.map((c) => c.path + ": " + c.reason), ...drift, ...result.failures];
        editNotice(this.app, {
          verb: "Converted",
          updated: result.updated,
          skipped: plan.skipped.length + result.skipped,
          failed: result.failures.length,
          details,
          summary: details[0]
        }, previous !== this.valueEditor.revision ? this.undoAction(this.valueEditor) : void 0);
        this.rebuild(true);
      }
    }).open();
  }
  editInline(property, mode, value, scope) {
    const selected = value ? [JSON.parse(value.id)[0] === "empty" ? "" : value.label] : [];
    new InlineEditModal(this.app, {
      scope,
      edit: { property: property.label, mode, replacement: mode === "rename-property" ? property.label : selected[0] ?? "", values: selected },
      values: [...property.values.values()].sort((a, b) => natural(a.label, b.label)),
      preview: (edit) => this.inlineEditor.preview(edit, property.paths),
      apply: async (plan) => {
        const details = plan.skipped.map((c) => c.path + ": " + c.reason);
        const result = await this.inlineEditor.apply(plan, details);
        const undo = this.undoAction(this.inlineEditor);
        if (result.updated && mode === "rename-property") {
          const state = this.prefs.inlineViews;
          const prefs = { scope: state.scope, profiles: state.profiles, pinned: state.pinned ?? [], hidden: state.hidden ?? "", expanded: [], manualOrder: state.manualOrder, customOrder: state.customOrder, customPinOverrides: state.customPinOverrides };
          includeRenamedProperty(prefs, property.id, plan.edit.replacement);
          Object.assign(state, { scope: prefs.scope, pinned: prefs.pinned, hidden: prefs.hidden });
          await this.save();
        }
        editNotice(this.app, {
          verb: "Updated",
          updated: result.updated,
          skipped: plan.skipped.length + result.skipped,
          failed: result.failed,
          details,
          summary: details[0]
        }, result.updated ? undo : void 0);
        this.rebuild(true);
      }
    }).open();
  }
  renameProperty(property, scope) {
    new PropertyRenameModal(this.app, {
      property: property.label,
      scope,
      preview: (target) => this.valueEditor.previewPropertyRename(property.id, target, property.paths),
      apply: async (preview) => {
        const updated = await this.applyValueEdit(preview, "Renamed in", preview.conflicts);
        if (updated) {
          includeRenamedProperty(this.prefs, preview.source, preview.target);
          await this.save();
        }
      }
    }).open();
  }
  deleteProperty(property, scope) {
    new PropertyDeleteModal(this.app, {
      property: property.label,
      scope,
      preview: () => this.valueEditor.previewPropertyDelete(property.id, property.paths),
      apply: async (preview) => {
        await this.applyValueEdit(preview, "Deleted " + property.label + " from", preview.conflicts);
      }
    }).open();
  }
  changeNoteValue(property, paths, complete) {
    const type = noteEditType(property, this.typeResolver);
    if (!type) return;
    const selected = [...new Set(paths)];
    const values = [];
    for (const node of property.values.values()) {
      const [kind] = JSON.parse(node.id);
      if (kind !== "string" && kind !== "number") continue;
      const value = kind === "number" ? Number(node.label) : node.label;
      if (type === "list") {
        if (!textOnlyList(property.id) || typeof value === "string") values.push(value);
      } else if (!noteEditError({ type, mode: "set", value }, property.id)) values.push(value);
    }
    values.sort((a, b) => natural(String(a), String(b)));
    const common = type === "list" ? void 0 : [...property.values.values()].find((value) => selected.every((path) => value.paths.has(path)));
    const selection = selected.length + (selected.length === 1 ? " selected note" : " selected notes");
    new NoteValueModal(this.app, {
      property: property.label,
      count: selected.length,
      scope: { label: common ? selection + " \xB7 " + common.paths.size + " with " + common.label : selection },
      type,
      values,
      preview: (edit) => this.valueEditor.previewNoteEdit(property.id, edit, selected),
      apply: async (preview) => {
        await this.typeResolver.load();
        const action = preview.changes.some((change) => change.remove) ? "Removed property from" : "Updated";
        await this.applyValueEdit(preview, action, preview.conflicts, preview.unchanged);
        complete();
      }
    }).open();
  }
  editValue(property, node, mode, scope) {
    const [kind] = JSON.parse(node.id);
    if (mode === "split" && (kind !== "string" || !supportsTextSplit(property, this.typeResolver))) return;
    const request = { property: property.id, kind, value: node.label, mode, replacement: node.label };
    const siblings = [...property.values.values()].filter((value) => value !== node && JSON.parse(value.id)[0] === kind).map((value) => value.label);
    new ValueEditModal(this.app, {
      request: mode === "merge" ? { ...request, replacement: siblings[0] } : request,
      siblings,
      scope,
      preview: (edit) => edit.mode === "split" && !supportsTextSplit(property, this.typeResolver) ? { total: 0, changes: [] } : this.valueEditor.preview(edit, node.paths),
      apply: (preview) => {
        if (mode === "split" && !supportsTextSplit(property, this.typeResolver)) {
          new import_obsidian24.Notice("Split into list is only available for text properties.");
          return Promise.resolve();
        }
        return this.applyValueEdit(preview, mode === "delete" ? "Deleted from" : "Updated");
      }
    }).open();
  }
  async openTab() {
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
  async open() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW, active: true });
    }
    await this.app.workspace.revealLeaf(leaf);
  }
};
function markMatches(target, query, source = target.textContent ?? "", offset = 0) {
  const text = target.textContent ?? "";
  const normalized2 = source.normalize("NFC").toLowerCase();
  const start = source.slice(0, offset).normalize("NFC").toLowerCase().length;
  const display = text.normalize("NFC");
  let cursor = 0;
  for (let i = normalized2.indexOf(query); i >= 0; i = normalized2.indexOf(query, i + query.length)) {
    const from = Math.max(0, i - start), to = Math.min(display.length, i + query.length - start);
    if (from >= to) continue;
    if (!cursor) target.replaceChildren();
    target.append(display.slice(cursor, from));
    el2(target, "mark", "", display.slice(from, to));
    cursor = to;
  }
  if (cursor) target.append(display.slice(cursor));
}
function el2(parent, tag, cls = "", text = "") {
  return parent.createEl(tag, { cls, text });
}
var PropertiesView = class extends import_obsidian24.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.renderedNotes = /* @__PURE__ */ new Map();
    this.noteMenuDisposers = [];
    this.query = "";
    this.searchScope = defaults.searchScope;
    this.searchExpanded = true;
    this.autoExpandSearchNotes = true;
    this.searchPropertyExpansion = /* @__PURE__ */ new Map();
    this.searchValueExpansion = /* @__PURE__ */ new Map();
    this.expansionContext = "";
    this.filter = null;
    this.inlineView = false;
    this.inlineExpanded = [];
    this.orderDisposers = [];
    this.orderDragging = false;
    this.orderRenderPending = false;
    this.manualHintShown = false;
    this.temporaryFilters = /* @__PURE__ */ new WeakMap();
    this.scopeQuery = "";
    this.visibleKeys = [];
    this.allExpanded = false;
    this.expandedValues = /* @__PURE__ */ new Set();
    this.limits = /* @__PURE__ */ new Map();
    this.onSelectionKeydown = (event) => {
      if (event.key === "Escape" && this.selectedNotes) {
        event.preventDefault();
        event.stopPropagation();
        this.selectedNotes = void 0;
        this.noteAnchor = void 0;
        this.render();
      }
    };
  }
  getViewType() {
    return VIEW;
  }
  getDisplayText() {
    return "Supercharged Properties";
  }
  getIcon() {
    return "list-tree";
  }
  async onOpen() {
    this.contentEl.replaceChildren();
    this.contentEl.classList.add("pv-view");
    this.contentEl.addEventListener("keydown", this.onSelectionKeydown);
    this.disposeViewport?.();
    this.disposeViewport = fitVisibleViewport(this.contentEl);
    const toolbar = el2(this.contentEl, "div", "pv-toolbar");
    const header = el2(toolbar, "div", "pv-header");
    this.searchHeader = el2(toolbar, "div", "pv-search-header");
    this.searchHeader.hidden = true;
    const search = el2(this.searchHeader, "div", "pv-search");
    (0, import_obsidian24.setIcon)(el2(search, "span", "pv-icon"), "search");
    this.input = el2(search, "input", "pv-filter");
    this.configureSearchField();
    this.input.setAttribute("aria-label", "Filter properties and values");
    const updateSearch = () => {
      const next = fold(this.input.value);
      if (next !== this.query && usesTouchLayout(this.contentEl)) this.body.scrollTop = 0;
      this.query = next;
      this.scheduleSearchRender();
    };
    this.input.addEventListener("input", updateSearch);
    const clear = this.iconButton(search, "Clear search text", "x", () => {
      this.input.value = "";
      updateSearch();
      this.input.focus();
    });
    clear.classList.add("pv-search-clear");
    clear.addEventListener("mousedown", (event) => event.preventDefault());
    this.searchScopeButton = this.button(this.searchHeader, "", "Search in", () => this.openSearchScopeMenu());
    this.searchScopeButton.className = "pv-search-mode";
    this.searchScopeButton.setAttribute("aria-haspopup", "menu");
    const done = this.button(this.searchHeader, "Done", "Finish typing", () => this.input.blur());
    done.className = "pv-search-done";
    this.setSearchScope(this.plugin.prefs.searchScope);
    this.input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.toggleSearch(false);
      } else if (event.key === "Enter" && this.searchTimer !== void 0) {
        event.preventDefault();
        this.render();
      }
    });
    const profileRow = el2(header, "div", "pv-profile-row");
    this.editButton = this.iconButton(profileRow, "Edit view", "panels-top-left", () => this.openPanel("edit"));
    this.profilePicker = new ViewPicker(profileRow, (value) => {
      const wasInline = this.inlineView;
      this.inlineView = (value === "inline" || value.startsWith("inline:")) && this.plugin.prefs.showInlineProperties;
      if (wasInline !== this.inlineView) {
        this.scopeQuery = "";
        this.scopePanel.hidden = true;
      }
      const prefs = this.viewPrefs;
      if (value === "all" || value === "inline") {
        prefs.scope = null;
        prefs.activeProfile = null;
        prefs.folders = [];
      } else if (value === "custom" || value === "inline:custom") prefs.activeProfile = null;
      else {
        const prefix = this.inlineView ? "inline:profile:" : "profile:";
        const profile = prefs.profiles.find((item) => `${prefix}${item.id}` === value);
        if (profile) {
          prefs.scope = [...profile.keys];
          prefs.folders = normalizeFolders(profile.folders);
          prefs.activeProfile = profile.id;
        }
      }
      this.restoreProfileFilter(true);
      this.query = "";
      this.input.value = "";
      this.expandedValues.clear();
      void this.plugin.save();
      this.plugin.refresh();
      this.render();
    }, () => this.plugin.prefs.showTooltips !== false, (create) => this.openPanel(create ? "create" : "manage"), () => this.toggleScope());
    const actions = el2(header, "div", "pv-actions pv-nav-actions");
    this.sortButton = this.iconButton(actions, "Sort properties", "arrow-up-narrow-wide", () => this.openSortMenu());
    this.sortButton.setAttribute("aria-haspopup", "menu");
    this.expandToggle = this.iconButton(actions, "Expand all properties", "chevrons-up-down", () => {
      if (this.allExpanded) {
        this.expandedValues.clear();
        this.searchValueExpansion.clear();
        this.autoExpandSearchNotes = false;
      }
      if (this.query) {
        this.searchExpanded = !this.allExpanded;
        this.searchPropertyExpansion.clear();
      } else if (this.allExpanded) {
        const visible = new Set(this.visibleKeys);
        this.expandedKeys = this.expandedKeys.filter((key) => !visible.has(key));
      } else {
        this.expandedKeys = [.../* @__PURE__ */ new Set([...this.expandedKeys, ...this.visibleKeys])];
      }
      void this.plugin.save();
      this.render();
    });
    const filterButton = this.iconButton(actions, "Filters", "filter", () => this.filterEditor.togglePanel());
    filterButton.classList.add("pv-filter-button");
    this.searchToggle = this.iconButton(actions, "Toggle search", "search", () => this.toggleSearch(this.searchHeader.hidden));
    this.searchToggle.setAttribute("aria-expanded", "false");
    this.scopePanel = el2(toolbar, "div", "pv-scope-panel");
    this.scopePanel.hidden = true;
    const filterBar = el2(this.contentEl, "div", "pv-filter-bar");
    const controls = el2(filterBar, "div", "pv-filter-controls");
    const actionsBar = el2(filterBar, "div", "pv-filter-actions");
    const add = this.button(actionsBar, "+ Add filter", "Add filter", () => this.filterEditor.addRow());
    const clearFilter = this.button(actionsBar, "Clear", "Clear property filter", () => this.setFilter(null));
    this.filterEditor = new FilterEditor(this.app, filterBar, controls, filterButton, add, actionsBar, {
      source: () => this.sourceIndex(),
      propertyIcon: (key) => this.inlineView ? "text" : this.plugin.typeResolver.iconFor({ id: key }),
      configuredType: (key) => this.inlineView ? "text" : this.plugin.typeResolver.configuredTypeFor?.(key),
      change: (index, next) => this.updateCondition(index, next),
      match: (filter) => this.setFilter(filter),
      hideNotes: () => this.filterNoteList.hide()
    });
    const filterNotes = el2(this.contentEl, "div", "pv-filter-notes");
    this.filterNoteList = new FilterNoteList(this.app, actionsBar, filterNotes, clearFilter, this, VIEW, () => this.plugin.prefs.showTooltips !== false);
    this.selectionBar = el2(this.contentEl, "div", "pv-note-selection");
    this.selectionBar.hidden = true;
    this.orderActions = el2(this.contentEl, "div", "pv-order-actions");
    this.orderActions.hidden = true;
    el2(this.orderActions, "span", "", "Reorder properties");
    this.button(this.orderActions, "Done", "Done reordering properties", () => this.finishOrder(true));
    this.button(this.orderActions, "Cancel", "Cancel property reordering", () => this.finishOrder(false));
    this.body = el2(this.contentEl, "div", "pv-tree");
    this.searchTree = new SearchTreeRenderer(this.body);
    const markFocus = (event) => {
      const target = event.target;
      if (!target.matches(".pv-file,.pv-node,.pv-toggle")) return;
      target.parentElement?.classList.toggle("pv-keyboard-focus", event.type === "focusin" && target.matches(":focus-visible"));
    };
    this.body.addEventListener("focusin", markFocus);
    this.body.addEventListener("focusout", markFocus);
    this.body.addEventListener("keydown", (event) => navigateTree(event, (branch) => this.searchTree?.flush(branch)));
    this.selectionBar.setAttribute("aria-live", "polite");
    this.orderLive = el2(this.contentEl, "div", "pv-sr-only");
    this.orderLive.setAttribute("aria-live", "polite");
    this.orderLive.setAttribute("aria-atomic", "true");
    this.body.setAttribute("role", "group");
    this.body.setAttribute("aria-label", "Properties, values and notes");
    this.body.setAttribute("aria-description", "Use arrow keys to navigate. Enter opens a note. Space selects an editable note.");
    const summary = el2(this.contentEl, "div", "pv-summary");
    summary.setAttribute("aria-live", "polite");
    this.summaryLabel = el2(summary, "span");
    this.filterNoteList.addFooterToggle(summary);
    this.summaryStatus = el2(summary, "span");
    this.render();
  }
  async onClose() {
    this.panel?.destroy();
    this.panel = void 0;
    this.temporaryFilters = /* @__PURE__ */ new WeakMap();
    this.filterOwner = void 0;
    this.savedFilter = void 0;
    this.filter = null;
    this.stopDateRefresh?.();
    this.stopDateRefresh = void 0;
    this.orderSession = void 0;
    this.orderRenderPending = false;
    this.orderDragging = false;
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    this.profilePicker?.close(false);
    this.contentEl.removeEventListener("keydown", this.onSelectionKeydown);
    this.disposeNoteMenus();
    this.selectedNotes = void 0;
    this.noteAnchor = void 0;
    this.disposeViewport?.();
    this.disposeViewport = void 0;
  }
  cancelSearchRender() {
    this.contentEl.ownerDocument.defaultView?.clearTimeout(this.searchTimer);
    this.searchTimer = void 0;
    if (this.body) {
      this.body.inert = false;
      this.body.removeAttribute("aria-busy");
    }
    if (this.selectionBar) this.selectionBar.inert = false;
  }
  scheduleSearchRender() {
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    let assignments = 0;
    if (this.query && (this.searchScope === "any" || this.searchScope === "note")) {
      for (const property of this.sourceIndex().properties.values()) {
        assignments += property.paths.size;
        if (assignments > 500) break;
      }
    }
    if (assignments <= 500) {
      this.render();
      return;
    }
    this.body.inert = true;
    this.body.setAttribute("aria-busy", "true");
    this.selectionBar.inert = true;
    this.searchTimer = this.contentEl.ownerDocument.defaultView.setTimeout(() => this.render(), 80);
  }
  configureSearchField() {
    const native = usesNativeInterface(this.input);
    this.input.type = native ? "text" : "search";
    if (native) {
      this.input.setAttribute("role", "searchbox");
      this.input.enterKeyHint = "search";
      this.input.autocapitalize = "off";
      this.input.setAttribute("autocorrect", "off");
      this.input.spellcheck = false;
      this.input.autocomplete = "off";
    } else {
      for (const attr of ["role", "enterkeyhint", "autocapitalize", "autocorrect", "spellcheck", "autocomplete"]) {
        this.input.removeAttribute(attr);
      }
    }
    this.searchHeader.classList.toggle("pv-local-search", native);
  }
  toggleSearch(show) {
    if (show) this.configureSearchField();
    this.searchHeader.hidden = !show;
    this.searchToggle.setAttribute("aria-expanded", String(show));
    this.searchToggle.setAttribute("aria-pressed", String(show));
    if (show) this.input.focus();
    else {
      this.query = "";
      this.input.value = "";
      this.render();
      this.searchToggle.focus();
    }
  }
  setSearchScope(scope) {
    const [id, label, placeholder] = searchScopes.find(([value]) => value === scope) ?? searchScopes[0];
    this.searchScope = id;
    this.input.placeholder = placeholder;
    this.searchScopeButton.replaceChildren();
    el2(this.searchScopeButton, "span", "", { any: "Everything", key: "Properties", value: "Values", note: "Notes / paths" }[id]);
    (0, import_obsidian24.setIcon)(el2(this.searchScopeButton, "span", "pv-icon"), "chevron-down");
    this.searchScopeButton.title = `Search in: ${label}`;
    this.searchScopeButton.setAttribute("aria-label", `Search in: ${label}`);
    this.searchScopeButton.setAttribute("data-filtered", String(id !== "any"));
  }
  openSearchScopeMenu() {
    const menu = new import_obsidian24.Menu();
    for (const [value, label] of searchScopes) {
      menu.addItem((item) => item.setTitle(label).setChecked(this.searchScope === value).onClick(() => {
        this.setSearchScope(value);
        if (this.plugin.prefs.searchScope !== value) {
          this.plugin.prefs.searchScope = value;
          void this.plugin.save();
        }
        this.render();
        this.input.focus();
      }));
    }
    const rect = this.searchScopeButton.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  }
  button(parent, label, title, run) {
    const button2 = el2(parent, "button", "", label);
    button2.type = "button";
    button2.title = title;
    button2.setAttribute("aria-label", title);
    button2.addEventListener("click", run);
    return button2;
  }
  iconButton(parent, title, icon2, run) {
    const button2 = this.button(parent, "", title, run);
    button2.className = "pv-icon-button";
    (0, import_obsidian24.setIcon)(button2, icon2);
    return button2;
  }
  openSortMenu() {
    const menu = new import_obsidian24.Menu();
    for (const [value, label] of Object.entries(sortOptions)) {
      menu.addItem((item) => item.setTitle(label).setChecked(this.propertySort === value).onClick(() => {
        this.orderSession = void 0;
        if (this.activeView) delete this.activeView.manual;
        if (this.plugin.prefs.sort !== "manual") this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
        this.plugin.prefs.sort = sortOrder(value);
        if (this.plugin.prefs.sort !== "manual") this.plugin.prefs.lastAutomaticSort = this.plugin.prefs.sort;
        void this.plugin.save();
        this.plugin.refresh();
        this.render();
      }));
    }
    if (this.propertySort === "manual") {
      menu.addSeparator();
      if (!this.orderSession) menu.addItem((item) => item.setTitle("Reorder properties\u2026").setIcon("grip-vertical").onClick(() => this.beginOrder()));
      menu.addItem((item) => item.setTitle("Reset manual order").setDisabled(this.layerOrder === void 0).onClick(() => {
        this.writeOrder(void 0);
        void this.plugin.save();
        this.render();
      }));
    }
    const rect = this.sortButton.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom });
  }
  sorted(nodes) {
    return this.propertySort === "manual" ? sortByOrder(nodes, this.effectiveOrder()) : sortNodes(nodes, this.propertySort);
  }
  get inlinePrefs() {
    var _a;
    return (_a = this.plugin.prefs).inlineViews ?? (_a.inlineViews = loadViewState(null));
  }
  get viewPrefs() {
    return this.inlineView ? this.inlinePrefs : this.plugin.prefs;
  }
  get orderLayer() {
    const prefs = this.viewPrefs, profile = prefs.profiles.find((item) => item.id === prefs.activeProfile);
    return profile ? { target: profile, field: "order" } : { target: prefs, field: prefs.scope !== null || normalizeFolders(prefs.folders).length ? "customOrder" : "manualOrder" };
  }
  get layerOrder() {
    const { target, field } = this.orderLayer;
    return target[field];
  }
  effectiveOrder() {
    return this.layerOrder ?? this.viewPrefs.manualOrder ?? [];
  }
  writeOrder(order) {
    const { target, field } = this.orderLayer;
    target[field] = order;
  }
  beginOrder() {
    if (this.orderSession) return;
    const { target, field } = this.orderLayer;
    const automatic = this.plugin.prefs.sort === "manual" ? this.plugin.prefs.lastAutomaticSort ?? "name" : this.plugin.prefs.sort;
    this.plugin.prefs.lastAutomaticSort = automatic === "manual" ? "name" : automatic;
    this.orderSession = { target, field, original: target[field] ? [...target[field]] : void 0, previousSort: this.plugin.prefs.lastAutomaticSort };
    if (!this.activeView?.manual) this.plugin.prefs.sort = "manual";
    if (!this.manualHintShown) {
      new import_obsidian24.Notice("Drag the handle or use the property menu to reorder.");
      this.manualHintShown = true;
    }
    void this.plugin.save();
    this.plugin.refresh();
    this.render();
  }
  restoreOrder() {
    const session = this.orderSession;
    if (!session) return;
    session.target[session.field] = session.original ? [...session.original] : void 0;
    if (!this.activeView?.manual) this.plugin.prefs.sort = session.previousSort;
    this.orderSession = void 0;
  }
  finishOrder(keep) {
    if (!this.orderSession) return;
    if (keep) this.orderSession = void 0;
    else this.restoreOrder();
    void this.plugin.save();
    this.plugin.refresh();
    this.render();
    this.sortButton.focus();
    this.orderLive.textContent = keep ? "Property order saved." : "Reordering cancelled. Previous sort restored.";
  }
  orderGroup(key) {
    const pins = this.effectivePins();
    return this.visibleKeys.filter((item) => pins.has(item) === pins.has(key));
  }
  reorderProperty(key, action) {
    if (this.propertySort !== "manual" || !this.orderSession) return;
    const group = this.orderGroup(key);
    if (!group.includes(key) || group.length < 2) return;
    const source = this.sourceIndex().properties;
    if (!source.has(key)) return;
    const full = materializeOrder(this.effectiveOrder(), this.sorted(source.values()).map((property) => property.id));
    const moved = typeof action === "string" ? moveWithinGroup(full, key, group, action) : placeInGroup(full, key, group, action.before);
    if (moved.every((item, index) => item === full[index])) return;
    this.writeOrder(moved.filter((item) => source.has(item)));
    void this.plugin.save();
    this.render();
    this.orderLive.textContent = `${source.get(key)?.label ?? key} moved to position ${this.orderGroup(key).indexOf(key) + 1} of ${group.length}`;
  }
  disposeOrderControls() {
    const disposers = this.orderDisposers;
    this.orderDisposers = [];
    for (const dispose of disposers) dispose();
  }
  renderOrderControls() {
    if (this.propertySort !== "manual" || !this.orderSession) return;
    const rows2 = Array.from(this.body.querySelectorAll(":scope > .pv-group"));
    for (const row of rows2) {
      const key = row.dataset.pvProperty, property = this.sourceIndex().properties.get(key);
      const group = this.orderGroup(key), position = group.indexOf(key) + 1;
      const header = row.querySelector(".pv-property-row");
      const grip = this.iconButton(header, `Reorder ${property.label}, position ${position} of ${group.length}`, "grip-vertical", () => {
      });
      grip.className = "pv-grip";
      grip.dataset.pvFocus = JSON.stringify(["grip", key]);
      grip.setAttribute("aria-description", "Use the arrow keys to move");
      header.prepend(grip);
      const moveKey = (event, requireAlt) => {
        if (requireAlt && !event.altKey) return;
        const action = event.key === "ArrowUp" ? "up" : event.key === "ArrowDown" ? "down" : !requireAlt && event.key === "Home" ? "top" : !requireAlt && event.key === "End" ? "bottom" : void 0;
        if (action) {
          event.preventDefault();
          event.stopPropagation();
          this.reorderProperty(key, action);
        }
      };
      grip.addEventListener("keydown", (event) => moveKey(event, false));
      header.querySelector(".pv-node").addEventListener("keydown", (event) => moveKey(event, true));
    }
    const pins = this.effectivePins();
    for (const pinned of [true, false]) {
      const groupRows = rows2.filter((row) => pins.has(row.dataset.pvProperty) === pinned);
      if (groupRows.length > 1) this.orderDisposers.push(attachManualOrderDrag({
        rows: groupRows,
        keys: groupRows.map((row) => row.dataset.pvProperty),
        scrollEl: this.body,
        onStart: () => {
          this.orderDragging = true;
          if (this.query) {
            this.searchTree?.reset();
            this.orderRenderPending = true;
          }
        },
        onEnd: () => {
          this.orderDragging = false;
          if (this.orderRenderPending) {
            this.orderRenderPending = false;
            this.render();
          }
        },
        onDrop: (key, before) => {
          this.orderDragging = false;
          this.reorderProperty(key, { before });
        }
      }));
    }
  }
  get pinOverrides() {
    const prefs = this.viewPrefs;
    const profile = prefs.profiles.find((item) => item.id === prefs.activeProfile);
    return profile ? profile.pinOverrides : prefs.scope !== null || normalizeFolders(prefs.folders).length ? prefs.customPinOverrides : void 0;
  }
  effectivePins() {
    const pins = new Set(this.inlineView ? this.inlinePrefs.pinned ?? [] : this.plugin.prefs.pinned);
    for (const [key, pinned] of Object.entries(this.pinOverrides ?? {})) {
      if (pinned) pins.add(key);
      else pins.delete(key);
    }
    return pins;
  }
  togglePin(key) {
    const prefs = this.inlineView ? this.inlinePrefs : this.plugin.prefs;
    const pinned = this.effectivePins().has(key);
    const profile = prefs.profiles.find((item) => item.id === prefs.activeProfile);
    if (profile || prefs.scope !== null || normalizeFolders(prefs.folders).length) {
      const overrides = { ...this.pinOverrides, [key]: !pinned };
      if (profile) profile.pinOverrides = overrides;
      else prefs.customPinOverrides = overrides;
    } else prefs.pinned = pinned ? (prefs.pinned ?? []).filter((item) => item !== key) : [...prefs.pinned ?? [], key];
    void this.plugin.save();
    this.render();
  }
  get expandedKeys() {
    return this.inlineView ? this.inlineExpanded : this.plugin.prefs.expanded;
  }
  set expandedKeys(keys) {
    if (this.inlineView) this.inlineExpanded = keys;
    else this.plugin.prefs.expanded = keys;
  }
  propertyExpanded(key) {
    return this.query ? this.searchPropertyExpansion.get(key) ?? this.searchExpanded : this.expandedKeys.includes(key);
  }
  toggleProperty(key) {
    if (this.query) {
      this.searchPropertyExpansion.set(key, !this.propertyExpanded(key));
      this.render();
      return;
    }
    const keys = new Set(this.expandedKeys);
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    this.expandedKeys = [...keys];
    void this.plugin.save();
    this.render();
  }
  // Keep only completed filters in this pane. A null snapshot records an
  // explicit Clear, distinct from a view that has never been visited.
  restoreProfileFilter(selected = false) {
    const prefs = this.viewPrefs;
    const profile = prefs.profiles.find((item) => item.id === prefs.activeProfile);
    const owner = profile ?? prefs;
    const saved = profile?.filter;
    const switching = owner !== this.filterOwner;
    if (!selected && !switching && saved === this.savedFilter) return;
    if (switching && this.filterOwner) {
      this.temporaryFilters.set(this.filterOwner, { saved: this.savedFilter, current: this.filter });
    }
    const previous = switching ? this.temporaryFilters.get(owner) : void 0;
    this.temporaryFilters.delete(owner);
    this.filter = previous && previous.saved === saved ? previous.current : saved ? copyFilter(saved) : null;
    this.filterOwner = owner;
    this.savedFilter = saved;
    this.saveFilterChoice = void 0;
    this.filterEditor.restore(this.filter, this.savedFilter);
    this.filterNoteList.reset();
    this.selectedNotes = void 0;
    this.noteAnchor = void 0;
  }
  openPanel(mode) {
    if (this.panel) return;
    if (this.orderSession) {
      new import_obsidian24.Notice("Finish reordering properties first.");
      return;
    }
    const close = () => {
      this.panel?.destroy();
      this.panel = void 0;
      this.editButton.focus({ preventScroll: true });
    };
    const save = () => {
      close();
      void this.plugin.save();
      this.plugin.refresh();
      this.render();
    };
    if (mode === "manage") {
      const group = (inline, prefs2, source2) => ({
        name: inline ? "Inline properties" : "YAML properties",
        builtin: inline ? "Inline Properties" : "All properties",
        profiles: () => prefs2.profiles,
        active: inline === this.inlineView ? prefs2.activeProfile : null,
        count: (profile) => this.profileCount(prefs2, source2, profile.keys, profile.folders)
      });
      const groups = [group(false, this.plugin.prefs, this.plugin.index)];
      if (this.plugin.prefs.showInlineProperties) groups.push(group(true, this.inlinePrefs, this.plugin.inline.index));
      this.panel = ViewPanel.manage(this.contentEl, groups, save, close);
      return;
    }
    const prefs = this.viewPrefs, source = this.sourceIndex(), active = this.activeView;
    const excluded = excludedFolders(this.plugin.prefs.excludedFolders ?? "");
    const profileList = prefs.profiles;
    const snapshot = JSON.stringify([active, prefs.scope, prefs.folders]);
    const keys = prefs.scope ?? [...source.properties.keys()];
    const selected = new Set(keys);
    const sequence = this.sorted(source.properties.values()).filter((p) => selected.has(p.id)).map((p) => p.id);
    this.panel = ViewPanel.edit(this.contentEl, {
      app: this.app,
      source,
      profiles: prefs.profiles,
      active: mode === "edit" ? active : void 0,
      keys: [.../* @__PURE__ */ new Set([...sequence, ...keys])],
      folders: this.folders,
      current: this.filter,
      order: this.layerOrder,
      manualOverride: active?.manual,
      manual: this.propertySort === "manual",
      pins: this.effectivePins(),
      hidden: new Set((prefs.hidden ?? "").split("\n").map(fold)),
      excluded,
      available: (path) => !excluded.includes(path) && !isFolderExcluded(path, excluded) && !!this.app.vault.getFolderByPath(path),
      choose: (folders, add) => this.addFolder(folders, add),
      type: (key) => this.inlineView ? "text" : this.plugin.typeResolver.configuredTypeFor?.(key),
      glyph: (key) => this.inlineView ? "text" : this.plugin.typeResolver.iconFor({ id: key }),
      save: (original, draft, changedFilter) => {
        if (this.viewPrefs !== prefs || prefs.profiles !== profileList || active !== this.activeView || snapshot !== JSON.stringify([active, prefs.scope, prefs.folders])) {
          new import_obsidian24.Notice("The view changed in another pane. Reopen the editor to try again.");
          return;
        }
        if (original) {
          if (!changedFilter) draft.filter = original.filter;
          Object.assign(original, draft);
        } else {
          if (this.pinOverrides) draft.pinOverrides = { ...this.pinOverrides };
          prefs.profiles.push(draft);
        }
        prefs.activeProfile = draft.id;
        prefs.scope = [...draft.keys];
        prefs.folders = normalizeFolders(draft.folders);
        if (!original || changedFilter) this.restoreProfileFilter(true);
        this.scopePanel.hidden = true;
        save();
      }
    }, close);
  }
  get activeView() {
    const prefs = this.viewPrefs;
    return prefs.profiles.find((p) => p.id === prefs.activeProfile);
  }
  get propertySort() {
    const manual = this.activeView?.manual;
    if (manual) return "manual";
    if (manual === false && this.plugin.prefs.sort === "manual") return this.plugin.prefs.lastAutomaticSort ?? "name";
    return this.plugin.prefs.sort;
  }
  profileCount(prefs, source, keys, folders) {
    const hidden = new Set((prefs.hidden ?? "").split("\n").map(fold).filter(Boolean));
    const included = normalizeFolders(folders);
    return new Set([...keys].filter((key) => {
      const property = source.properties.get(key);
      if (!property || hidden.has(key)) return false;
      if (!included.length) return true;
      for (const path of property.paths) if (isFolderExcluded(path, included)) return true;
      return false;
    })).size;
  }
  toggleScope() {
    this.scopePanel.hidden = !this.scopePanel.hidden;
    if (this.scopePanel.hidden) this.profilePicker.button.focus({ preventScroll: true });
    else {
      this.renderScope();
      if (!usesTouchLayout(this.contentEl)) this.scopePanel.querySelector("input")?.focus();
    }
  }
  renderScope() {
    this.scopePanel.replaceChildren();
    const actions = el2(this.scopePanel, "div", "pv-actions");
    this.button(actions, "All", "Show all properties", () => {
      this.viewPrefs.scope = null;
      this.viewPrefs.activeProfile = null;
      this.filterOwner = this.viewPrefs;
      this.savedFilter = void 0;
      void this.plugin.save();
      this.render();
    });
    this.button(actions, "None", "Clear property selection", () => {
      this.viewPrefs.scope = [];
      void this.plugin.save();
      this.render();
    });
    this.button(actions, "Done", "Close property selection", () => this.toggleScope());
    this.folderRow = el2(this.scopePanel, "div", "pv-folder-row");
    this.renderFolders();
    const search = el2(this.scopePanel, "div", "pv-search pv-picker-search");
    (0, import_obsidian24.setIcon)(el2(search, "span", "pv-icon"), "search");
    const input = el2(search, "input", "pv-filter");
    input.type = "search";
    input.placeholder = "Find a property\u2026";
    input.value = this.scopeQuery;
    input.setAttribute("aria-label", "Search properties to select");
    input.addEventListener("input", () => {
      this.scopeQuery = input.value;
      this.renderScopeChoices();
    });
    this.scopeChoices = el2(this.scopePanel, "div", "pv-scope-choices");
    this.renderScopeChoices();
    el2(this.scopePanel, "p", "pv-hint", "Search filters this list only. All / None apply to every property.");
    const manager = el2(this.scopePanel, "div", "pv-profile-manager");
    el2(manager, "div", "pv-hint", "Save this selection as a view");
    this.saveFilterRow = el2(manager, "label", "pv-save-filters");
    this.saveFilterToggle = el2(this.saveFilterRow, "input");
    this.saveFilterToggle.type = "checkbox";
    this.saveFilterToggle.addEventListener("change", () => {
      this.saveFilterChoice = this.saveFilterToggle.checked;
    });
    this.saveFilterText = el2(this.saveFilterRow, "span");
    this.profileName = el2(manager, "input", "pv-profile-name");
    this.profileName.type = "text";
    this.profileName.placeholder = "View name, e.g. Writing";
    this.profileName.maxLength = 80;
    this.profileName.setAttribute("aria-label", "Profile name");
    this.profileName.enterKeyHint = "done";
    this.profileName.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        this.manageProfile("new");
      }
    });
    const buttons = el2(manager, "div", "pv-profile-actions");
    this.button(buttons, "Save new", "Save selection as new profile", () => this.manageProfile("new"));
    this.profileUpdate = this.button(buttons, "Update", "Update active profile selection", () => this.manageProfile("update"));
    this.profileRename = this.button(buttons, "Rename", "Rename active profile", () => this.manageProfile("rename"));
    this.profileDelete = this.button(buttons, "Delete", "Delete active profile", () => this.manageProfile("delete"));
    this.syncProfiles();
    applyTooltips(this.scopePanel, this.plugin.prefs.showTooltips !== false);
  }
  syncProfiles() {
    const choices = [];
    const addSource = (inline, prefs2, source) => {
      const active2 = prefs2.profiles.find((profile) => profile.id === prefs2.activeProfile);
      const count = (keys, folders) => this.profileCount(prefs2, source, keys, folders);
      const prefix2 = inline ? "inline:" : "";
      choices.push({ label: `${inline ? "Inline Properties" : "All properties"} (${count(source.properties.keys())})`, value: inline ? "inline" : "all" });
      if ((prefs2.scope !== null || normalizeFolders(prefs2.folders).length) && !active2) choices.push({ label: `${inline ? "Inline: " : ""}Custom selection (${count(prefs2.scope ?? source.properties.keys(), prefs2.folders)})`, value: `${prefix2}custom` });
      for (const profile of prefs2.profiles) {
        const keys = profile === active2 ? prefs2.scope ?? [...source.properties.keys()] : profile.keys;
        const modified = profile === active2 && (!sameKeys(profile.keys, keys) || !sameFolders(profile.folders, prefs2.folders));
        choices.push({ label: `${inline ? "Inline: " : ""}${profile.name}${modified ? " (modified)" : ""} (${count(keys, profile === active2 ? prefs2.folders : profile.folders)})`, value: `${prefix2}profile:${profile.id}` });
      }
    };
    addSource(false, this.plugin.prefs, this.plugin.index);
    if (this.plugin.prefs.showInlineProperties) addSource(true, this.inlinePrefs, this.plugin.inline.index);
    const prefs = this.viewPrefs;
    const active = prefs.profiles.find((profile) => profile.id === prefs.activeProfile);
    const prefix = this.inlineView ? "inline:" : "";
    this.profilePicker.setChoices(choices, active ? `${prefix}profile:${active.id}` : prefs.scope === null && !normalizeFolders(prefs.folders).length ? this.inlineView ? "inline" : "all" : `${prefix}custom`);
    if (this.saveFilterRow) {
      this.saveFilterRow.hidden = !this.filter && !active?.filter;
      this.saveFilterToggle.checked = this.saveFilterChoice ?? !!active?.filter;
      const count = this.filter?.conditions.length ?? 0;
      this.saveFilterText.textContent = count ? "Save filters with view (" + count + ")" : "Keep saved filters";
      this.saveFilterToggle.setAttribute("aria-label", count ? "Save filters with view" : "Keep saved filters");
    }
    if (this.profileUpdate) {
      this.profileUpdate.disabled = !active;
      this.profileRename.disabled = !active;
      this.profileDelete.disabled = !active;
    }
  }
  manageProfile(action) {
    const prefs = this.viewPrefs;
    const active = prefs.profiles.find((profile) => profile.id === prefs.activeProfile);
    const name = this.profileName.value.trim();
    const selectedFilter = this.saveFilterToggle.checked ? this.filter ?? active?.filter : void 0;
    const filter = selectedFilter ? copyFilter(selectedFilter) : void 0;
    const keys = [...prefs.scope ?? this.sourceIndex().properties.keys()];
    const folders = normalizeFolders(prefs.folders);
    if (action === "new" || action === "update") {
      if (!keys.length && !(prefs.scope === null && folders.length)) {
        new import_obsidian24.Notice("Please select at least one property.");
        return;
      }
      if (!filter && !folders.length && (prefs.scope === null || sameKeys(keys, [...this.sourceIndex().properties.keys()]))) {
        new import_obsidian24.Notice(this.inlineView ? "Inline Properties View already exists." : "All properties View already exists.");
        return;
      }
    }
    if (action === "new" || action === "rename") {
      if (!name) {
        new import_obsidian24.Notice("Enter a name for this view.");
        this.profileName.focus();
        return;
      }
      if (fold(name) === "all properties") {
        new import_obsidian24.Notice("All properties View already exists.");
        return;
      }
      if (fold(name) === "inline properties") {
        new import_obsidian24.Notice("Inline Properties is a built-in view. Choose another name.");
        return;
      }
      if (prefs.profiles.some((profile) => fold(profile.name) === fold(name) && (action === "new" || profile !== active))) {
        new import_obsidian24.Notice("A view with that name already exists.");
        return;
      }
    }
    if (action === "new") {
      const id = this.contentEl.ownerDocument.defaultView.crypto.randomUUID();
      prefs.profiles.push({ id, name, keys, ...filter ? { filter } : {}, ...folders.length ? { folders } : {}, ...this.pinOverrides ? { pinOverrides: { ...this.pinOverrides } } : {}, ...this.layerOrder !== void 0 ? { order: [...this.layerOrder] } : {} });
      prefs.activeProfile = id;
      prefs.scope = [...keys];
    } else if (!active) return;
    else if (action === "update") {
      active.keys = keys;
      active.folders = folders;
      prefs.scope = [...keys];
      if (filter) active.filter = filter;
      else delete active.filter;
    } else if (action === "rename") active.name = name;
    else {
      prefs.customOrder = active.order ? [...active.order] : void 0;
      prefs.customPinOverrides = active.pinOverrides ? { ...active.pinOverrides } : void 0;
      prefs.profiles = prefs.profiles.filter((profile) => profile !== active);
      prefs.activeProfile = null;
    }
    if (action !== "rename") {
      this.filterOwner = prefs.profiles.find((item) => item.id === prefs.activeProfile) ?? prefs;
      this.savedFilter = action === "delete" ? void 0 : filter;
      this.saveFilterChoice = void 0;
    }
    this.profileName.value = "";
    if (usesTouchLayout(this.contentEl) && this.contentEl.ownerDocument.activeElement === this.profileName) {
      this.profileName.blur();
      this.profilePicker.button.focus({ preventScroll: true });
    }
    void this.plugin.save();
    this.plugin.refresh();
    this.render();
  }
  renderScopeChoices(index = this.activeIndex()) {
    if (!this.scopeChoices) return;
    const scroll = this.scopeChoices.scrollTop;
    this.scopeChoices.replaceChildren();
    const choices = new Map([...index.properties.values()].map((property) => [property.id, property]));
    for (const key of this.folders.length ? [] : this.viewPrefs.scope ?? []) {
      if (!this.filter?.conditions.some((c) => c.property === key) && !choices.has(key)) choices.set(key, { id: key, label: key, paths: /* @__PURE__ */ new Set(), values: /* @__PURE__ */ new Map() });
    }
    const properties = this.sorted(choices.values()).filter((property) => fold(property.label).includes(fold(this.scopeQuery)));
    for (const property of properties) {
      const label = el2(this.scopeChoices, "label", "pv-scope-choice");
      const checkbox = el2(label, "input");
      checkbox.type = "checkbox";
      checkbox.checked = this.viewPrefs.scope === null || this.viewPrefs.scope.includes(property.id);
      checkbox.dataset.pvFocus = JSON.stringify(["scope", property.id]);
      checkbox.setAttribute("aria-label", `Include ${property.label}`);
      el2(label, "span", "", property.label);
      checkbox.addEventListener("change", () => {
        const scope = new Set(this.viewPrefs.scope ?? this.sourceIndex().properties.keys());
        if (checkbox.checked) scope.add(property.id);
        else scope.delete(property.id);
        this.viewPrefs.scope = [...scope];
        void this.plugin.save();
        this.render();
      });
    }
    if (!properties.length) el2(this.scopeChoices, "p", "pv-hint", "No matching properties.");
    this.scopeChoices.scrollTop = scroll;
  }
  matches(text, scope) {
    if (this.searchScope !== "any" && this.searchScope !== scope) return false;
    const cached = this.renderTextMatches?.get(text);
    if (cached !== void 0) return cached;
    const matched = fold(text).includes(this.query);
    this.renderTextMatches?.set(text, matched);
    return matched;
  }
  /** Match the row's displayed note count, independently of expansion and pagination. */
  searchMatchingPaths(property, node) {
    if (!this.query || this.matches(property.label, "key")) return node.paths;
    if (node !== property && this.matches(node.label, "value")) return node.paths;
    const cached = this.renderPathMatches?.get(node);
    if (cached) return cached;
    const paths = new Set([...node.paths].filter((path) => this.matches(path, "note")));
    if (node === property) for (const value of property.values.values()) {
      if (this.matches(value.label, "value")) for (const path of value.paths) paths.add(path);
    }
    this.renderPathMatches?.set(node, paths);
    return paths;
  }
  updateCondition(i, next) {
    if (next && this.filter?.conditions.some((c, j) => i !== j && c.property === next.property && c.operator === next.operator && (!("value" in c) || "value" in next && c.value === next.value))) {
      new import_obsidian24.Notice("This filter already exists.");
      return;
    }
    this.setFilter(changeCondition(this.filter, i, next));
  }
  syncDateRefresh() {
    if (!hasRelativeDates(this.filter)) {
      this.stopDateRefresh?.();
      this.stopDateRefresh = void 0;
      return;
    }
    if (this.stopDateRefresh) return;
    const doc = this.contentEl.ownerDocument;
    const win = doc.defaultView;
    let timer;
    let day = (/* @__PURE__ */ new Date()).toDateString();
    const schedule = () => {
      win.clearTimeout(timer);
      const now = /* @__PURE__ */ new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = win.setTimeout(schedule, midnight.getTime() - now.getTime());
      if (day !== now.toDateString()) {
        day = now.toDateString();
        this.render();
      }
    };
    schedule();
    doc.addEventListener("visibilitychange", schedule);
    win.addEventListener("focus", schedule);
    this.stopDateRefresh = () => {
      win.clearTimeout(timer);
      doc.removeEventListener("visibilitychange", schedule);
      win.removeEventListener("focus", schedule);
    };
  }
  setFilter(filter) {
    this.filter = filter;
    this.filterNoteList.reset();
    this.selectedNotes = void 0;
    this.noteAnchor = void 0;
    this.render();
    this.profilePicker.button.focus({ preventScroll: true });
  }
  get folders() {
    return normalizeFolders(this.viewPrefs.folders);
  }
  selectedFolderPaths() {
    return this.folders.length ? folderPaths(this.filter ? this.sourceIndex().indexedPaths() : this.sourceIndex().paths(), this.folders, excludedFolders(this.plugin.prefs.excludedFolders ?? "")) : null;
  }
  setFolders(folders) {
    const normalized2 = normalizeFolders(folders);
    if (sameFolders(this.folders, normalized2)) return;
    this.viewPrefs.folders = normalized2;
    this.selectedNotes = void 0;
    this.noteAnchor = void 0;
    this.filterNoteList.reset();
    void this.plugin.save();
    this.render();
  }
  addFolder(folders = this.folders, choose = (path) => this.setFolders([...folders, path])) {
    const items = () => folderChoices(this.app.vault.getAllFolders().map((folder) => folder.path), folders, excludedFolders(this.plugin.prefs.excludedFolders ?? ""));
    class FolderSuggest extends import_obsidian24.FuzzySuggestModal {
      getItems() {
        return items();
      }
      getItemText(path) {
        return path;
      }
      onChooseItem(path) {
        choose(path);
      }
    }
    const modal = new FolderSuggest(this.app);
    modal.setPlaceholder("Find a folder\u2026");
    modal.open();
  }
  renderFolders() {
    if (!this.folderRow) return;
    const focused = this.contentEl.ownerDocument.activeElement;
    const focusParent = focused && this.folderRow.contains(focused) ? this.folderRow : void 0;
    const focusLabel = focusParent ? focused?.getAttribute("aria-label") : null;
    const folders = this.folders, excluded = excludedFolders(this.plugin.prefs.excludedFolders ?? "");
    const chips2 = (parent) => {
      for (const folder of folders) {
        const chip = el2(parent, "span", "pv-folder-chip");
        const unavailable = excluded.includes(folder) || isFolderExcluded(folder, excluded) || !this.app.vault.getFolderByPath(folder);
        chip.classList.toggle("is-unavailable", unavailable);
        const label = el2(chip, "span", "pv-folder-name", folder);
        if (unavailable) {
          label.title = "Folder is missing or excluded. The saved filter is retained.";
          label.setAttribute("aria-label", `${folder}: missing or excluded`);
        }
        const remove = this.button(chip, "\xD7", `Remove folder ${folder}`, () => this.setFolders(folders.filter((path) => path !== folder)));
        remove.dataset.pvFocus = `folder:${folder}`;
      }
    };
    if (this.folderRow) {
      this.folderRow.replaceChildren();
      el2(this.folderRow, "span", "pv-hint", "Folders");
      chips2(this.folderRow);
      this.button(this.folderRow, "+ Add folder", "Add folder filter", () => this.addFolder());
      if (folders.length) this.button(this.folderRow, "Clear", "Clear folder filter", () => this.setFolders([]));
    }
    if (focusParent) {
      const buttons = Array.from(focusParent.querySelectorAll("button"));
      (buttons.find((button2) => button2.getAttribute("aria-label") === focusLabel) ?? buttons[0] ?? this.profilePicker.button).focus({ preventScroll: true });
    }
  }
  filterPaths() {
    const values = this.filter ? matchingNotes(this.sourceIndex(), this.filter) : null;
    return intersectPaths(this.selectedFolderPaths(), values);
  }
  sourceIndex() {
    return this.inlineView ? this.plugin.inline.index : this.plugin.index;
  }
  canEditNotes(property) {
    return !this.inlineView && !!noteEditType(property, this.plugin.typeResolver);
  }
  activeIndex(paths = this.filterPaths()) {
    const source = this.sourceIndex();
    return paths ? source.scoped(paths, this.filter ? new Set(this.filter.conditions.map((c) => c.property)) : void 0) : source;
  }
  render() {
    if (!this.body) return;
    if (this.orderDragging) {
      this.orderRenderPending = true;
      return;
    }
    this.cancelSearchRender();
    this.searchTree?.reset();
    this.orderRenderPending = false;
    this.disposeOrderControls();
    this.renderTextMatches = /* @__PURE__ */ new Map();
    this.renderPathMatches = /* @__PURE__ */ new Map();
    if (this.inlineView && !this.plugin.prefs.showInlineProperties) {
      this.inlineView = false;
      this.plugin.prefs.scope = null;
      this.plugin.prefs.activeProfile = null;
      this.plugin.prefs.folders = [];
      void this.plugin.save();
    }
    this.restoreProfileFilter();
    const layer = this.orderLayer;
    if (this.orderSession && (this.propertySort !== "manual" || layer.target !== this.orderSession.target || layer.field !== this.orderSession.field)) this.orderSession = void 0;
    this.orderActions.hidden = !this.orderSession;
    const expansionContext = JSON.stringify([this.inlineView, this.query, this.searchScope, this.viewPrefs.scope, this.viewPrefs.activeProfile, this.viewPrefs.folders, this.filter]);
    if (expansionContext !== this.expansionContext) {
      this.expansionContext = expansionContext;
      this.searchExpanded = true;
      this.autoExpandSearchNotes = true;
      this.searchPropertyExpansion.clear();
      this.searchValueExpansion.clear();
    }
    const editLabel = this.activeView ? "Edit view" : "New view";
    this.editButton.title = editLabel;
    this.editButton.setAttribute("aria-label", editLabel);
    this.syncDateRefresh();
    const valuePaths = this.filterPaths();
    const index = this.activeIndex(valuePaths);
    this.syncProfiles();
    this.renderFolders();
    this.disposeNoteMenus();
    this.syncNoteSelection(index);
    this.renderedNotes.clear();
    const focusId = this.contentEl.ownerDocument.activeElement?.dataset.pvFocus;
    const scroll = this.body.scrollTop;
    this.body.replaceChildren();
    if (!this.scopePanel.hidden) this.renderScopeChoices(index);
    const hidden = new Set((this.inlineView ? this.inlinePrefs.hidden ?? "" : this.plugin.prefs.hidden).split("\n").map(fold).filter(Boolean));
    const pinned = this.effectivePins();
    const scope = this.viewPrefs.scope;
    const properties = this.sorted(index.properties.values()).filter((p) => !hidden.has(p.id) && (scope === null || scope.includes(p.id))).sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)));
    this.sortButton.title = `Sort: ${sortOptions[this.propertySort]}`;
    const touch = usesTouchLayout(this.contentEl);
    const rowHeight = touch ? 44 : 33;
    let immediateRows = touch && this.query && this.input === this.contentEl.ownerDocument.activeElement ? 16 : 0;
    let visible = 0;
    const searchPaths = /* @__PURE__ */ new Set();
    if (this.filter && this.query && (this.searchScope === "note" || this.searchScope === "any")) {
      for (const path of valuePaths ?? []) if (this.matches(path, "note")) searchPaths.add(path);
    }
    this.visibleKeys = [];
    for (const property of properties) {
      const keyMatches = !this.query || this.matches(property.label, "key");
      const noteMatches = (node) => this.searchMatchingPaths(property, node).size > 0;
      const candidates = [...property.values.values()].filter((v) => keyMatches || this.matches(v.label, "value") || noteMatches(v));
      const values = sortNodes(candidates, this.plugin.prefs.sort, (node) => linkedValueSortKey(node, (target, source) => this.app.metadataCache.getFirstLinkpathDest(target, source)));
      if (!keyMatches && !values.length && !noteMatches(property)) continue;
      visible++;
      const matchingPaths = this.searchMatchingPaths(property, property);
      if ((this.filter || this.folders.length) && this.query) for (const path of matchingPaths) searchPaths.add(path);
      this.visibleKeys.push(property.id);
      const group = el2(this.body, "div", "pv-group");
      group.dataset.pvProperty = property.id;
      const row = el2(group, "div", "pv-row pv-property-row");
      const expanded = this.propertyExpanded(property.id);
      const toggle = this.iconButton(row, `${expanded ? "Collapse" : "Expand"} ${property.label}`, expanded ? "chevron-down" : "chevron-right", () => this.toggleProperty(property.id));
      toggle.className = "pv-toggle";
      toggle.tabIndex = -1;
      toggle.dataset.pvFocus = JSON.stringify(["toggle", property.id]);
      toggle.setAttribute("aria-expanded", String(expanded));
      const button2 = this.nodeButton(row, property, property, () => this.toggleProperty(property.id), matchingPaths.size);
      button2.setAttribute("aria-expanded", String(expanded));
      if (!expanded) continue;
      const children = el2(group, "div", "pv-values");
      children.dataset.pvProperty = property.id;
      children.addEventListener("focusin", () => this.searchTree?.flush(children), { once: true });
      const eagerProperty = this.selectedNotes?.property === property.id || !!focusId && JSON.parse(focusId).includes(property.id);
      const renderChildren = () => {
        const limit = this.limits.get(property.id) ?? 100;
        for (const value of values.slice(0, limit)) {
          const valueGroup = el2(children, "div", "pv-value-group");
          const id = JSON.stringify([property.id, value.id]);
          const automaticNotes = this.expandedValues.has(id) || !!this.query && this.autoExpandSearchNotes && !keyMatches && !this.matches(value.label, "value") && noteMatches(value);
          const showNotes = this.query ? this.searchValueExpansion.get(id) ?? automaticNotes : automaticNotes;
          const renderValue = () => {
            const valueRow = el2(valueGroup, "div", "pv-row");
            const toggleValue = () => {
              if (this.query) this.searchValueExpansion.set(id, !showNotes);
              else if (showNotes) this.expandedValues.delete(id);
              else this.expandedValues.add(id);
              this.render();
            };
            const valueToggle = this.iconButton(valueRow, `${showNotes ? "Collapse" : "Expand"} notes for ${property.label}: ${value.label}`, showNotes ? "chevron-down" : "chevron-right", toggleValue);
            valueToggle.className = "pv-toggle";
            valueToggle.tabIndex = -1;
            valueToggle.dataset.pvFocus = JSON.stringify(["value-toggle", property.id, value.id]);
            valueToggle.setAttribute("aria-expanded", String(showNotes));
            const matchingCount = this.searchMatchingPaths(property, value).size;
            const valueButton = this.nodeButton(valueRow, property, value, toggleValue, matchingCount);
            valueButton.setAttribute("aria-expanded", String(showNotes));
            if (showNotes) this.renderNotes(valueGroup, property, value, id, keyMatches || this.matches(value.label, "value"));
            applyTooltips(valueGroup, this.plugin.prefs.showTooltips !== false);
          };
          const noteCount = showNotes ? Math.min(this.searchMatchingPaths(property, value).size, this.limits.get(`notes:${id}`) ?? 100) : 0;
          if (this.query) {
            const immediate = immediateRows > 0;
            immediateRows -= 1 + noteCount;
            this.searchTree.add(valueGroup, (1 + noteCount) * rowHeight, renderValue, eagerProperty || immediate);
          } else renderValue();
        }
        if (values.length > limit) {
          const more = this.button(children, `Show more (${values.length - limit})`, "Show more values", () => {
            more.dataset.pvFocus = JSON.stringify([property.id, values[limit].id]);
            this.limits.set(property.id, limit + 100);
            this.render();
          });
        }
        const assigned = new Set([...property.values.values()].flatMap((value) => [...value.paths]));
        const otherPaths = new Set([...property.paths].filter((path) => !assigned.has(path)));
        if (otherPaths.size) this.renderNotes(children, property, { ...property, paths: otherPaths }, property.id, keyMatches);
      };
      const shownValues = values.slice(0, this.limits.get(property.id) ?? 100);
      let estimatedHeight = shownValues.length * rowHeight;
      if (this.query) for (const value of shownValues) {
        const id = JSON.stringify([property.id, value.id]);
        const automatic = this.expandedValues.has(id) || this.autoExpandSearchNotes && !keyMatches && !this.matches(value.label, "value");
        if (this.searchValueExpansion.get(id) ?? automatic) estimatedHeight += Math.min(this.searchMatchingPaths(property, value).size, this.limits.get(`notes:${id}`) ?? 100) * rowHeight;
      }
      if (this.query) this.searchTree.add(children, estimatedHeight, renderChildren, eagerProperty || immediateRows > 0);
      else renderChildren();
    }
    this.renderOrderControls();
    this.allExpanded = this.visibleKeys.length > 0 && this.visibleKeys.every((key) => this.propertyExpanded(key));
    const toggleLabel = this.allExpanded ? "Collapse all properties" : "Expand all properties";
    this.expandToggle.title = toggleLabel;
    this.expandToggle.setAttribute("aria-label", toggleLabel);
    this.expandToggle.setAttribute("aria-pressed", String(this.allExpanded));
    this.expandToggle.disabled = this.visibleKeys.length === 0;
    (0, import_obsidian24.setIcon)(this.expandToggle, this.allExpanded ? "chevrons-down-up" : "chevrons-up-down");
    const displayedPaths = (this.filter || this.folders.length) && this.query ? searchPaths : valuePaths;
    this.filterEditor.sync(this.filter, this.savedFilter);
    this.summaryLabel.textContent = `${visible} ${visible === 1 ? "property" : "properties"} \xB7 ${displayedPaths ? "" : scope === null ? "Entire vault" : "Custom selection"}`;
    this.filterNoteList.update(displayedPaths, !!this.query && !!valuePaths?.size);
    this.summaryStatus.textContent = "";
    if (this.inlineView) {
      const pending = this.plugin.inline.pending, failures = this.plugin.inline.failures.size;
      this.summaryStatus.textContent = ` \xB7 Inline properties${pending ? ` \xB7 Indexing ${pending} ${pending === 1 ? "note" : "notes"}\u2026` : ""}${failures ? ` \xB7 ${failures} ${failures === 1 ? "note" : "notes"} could not be read` : ""}`;
    }
    if (!visible) {
      const empty = el2(this.body, "div", "pv-empty");
      const action = (label, run) => this.button(empty, label, label, run);
      const choose = () => {
        if (this.scopePanel.hidden) this.toggleScope();
        else this.scopePanel.querySelector(".pv-picker-search input")?.focus();
      };
      if (this.folders.length && !this.selectedFolderPaths()?.size) {
        el2(empty, "strong", "", "No notes in the selected folders.");
        action("Review folders", () => {
          choose();
          this.folderRow?.querySelector("button")?.focus();
        });
      } else if (this.inlineView && !this.filter && this.plugin.inline.pending) {
        empty.textContent = "Reading inline properties\u2026";
      } else if (this.filter && !valuePaths?.size) {
        el2(empty, "strong", "", "No notes match this filter.");
        action("Clear filters", () => this.setFilter(null));
      } else if (this.query) {
        (0, import_obsidian24.setIcon)(el2(empty, "span", "pv-empty-icon"), "search-x");
        el2(empty, "strong", "", "No matches for \u201C" + (this.input.value.trim() || this.query) + "\u201D");
        if (valuePaths?.size && properties.length) {
          el2(empty, "span", "", "Clear the search to see " + valuePaths.size + (valuePaths.size === 1 ? " note" : " notes") + " in this filtered view.");
        }
        action("Clear search", () => {
          this.query = "";
          this.input.value = "";
          this.render();
          this.input.focus();
        });
      } else if (this.inlineView && !this.filter && !index.properties.size) {
        empty.textContent = "No inline properties found in included notes.";
      } else {
        el2(empty, "strong", "", scope?.length === 0 ? "No properties selected." : "No matching properties.");
        action("Choose properties", choose);
      }
    }
    applyTooltips(this.contentEl, this.plugin.prefs.showTooltips !== false);
    this.body.scrollTop = scroll;
    if (focusId) Array.from(this.contentEl.querySelectorAll("[data-pv-focus]")).find((e) => e.dataset.pvFocus === focusId)?.focus({ preventScroll: true });
    this.renderTextMatches = void 0;
    this.renderPathMatches = void 0;
  }
  nodeButton(row, property, node, run, count = node.paths.size) {
    const isKey = node === property;
    const button2 = this.button(row, "", `${isKey ? "Toggle" : "Show notes with"} ${property.label}${isKey ? "" : ": " + node.label} (${count})`, run);
    button2.className = "pv-node";
    button2.dataset.pvFocus = JSON.stringify([property.id, isKey ? null : node.id]);
    this.noteMenuDisposers.push(attachNoteMenu(button2, (point) => {
      this.showMenu(new MouseEvent("contextmenu", { clientX: point.x, clientY: point.y }), property, node);
    }));
    if (isKey) {
      const type = this.inlineView ? "Inline text" : this.plugin.typeResolver.typeFor(property);
      const icon2 = el2(button2, "span", "pv-icon pv-type-icon");
      icon2.title = `Type: ${type}`;
      icon2.setAttribute("aria-hidden", "true");
      (0, import_obsidian24.setIcon)(icon2, this.inlineView ? "text" : this.plugin.typeResolver.iconFor(property));
    }
    const label = el2(button2, "span", "pv-label", node.label);
    if (this.query && this.matches(node.label, isKey ? "key" : "value")) markMatches(label, this.query);
    if (isKey && this.effectivePins().has(property.id)) (0, import_obsidian24.setIcon)(el2(button2, "span", "pv-pin"), "pin");
    if (!isKey) {
      const kind = JSON.parse(node.id)[0];
      if (kind !== "string") el2(button2, "span", "pv-kind", kind);
    }
    if (this.plugin.prefs.counts) el2(button2, "span", "pv-count", String(count));
    return button2;
  }
  /** File changes should leave scroll, keyboard focus and multi-selection intact. */
  highlightOpenNote(path) {
    this.contentEl.querySelectorAll(".pv-file, .pv-filter-note").forEach((button2) => {
      if (path && (button2.dataset.notePath ?? button2.dataset.path) === path) button2.setAttribute("aria-current", "true");
      else button2.removeAttribute("aria-current");
    });
  }
  renderNotes(parent, property, node, id, ancestorMatches) {
    const notes2 = el2(parent, "div", "pv-notes");
    const activePath = this.app.workspace.getActiveFile?.()?.path;
    const matchedPaths = !this.query || ancestorMatches ? node.paths : new Set([...node.paths].filter((path) => this.matches(path, "note")));
    const paths = noteRows(matchedPaths, this.plugin.prefs.sort === "name-desc").map((note) => note.path);
    const limitKey = `notes:${id}`;
    const limit = this.limits.get(limitKey) ?? 100;
    for (const path of paths.slice(0, limit)) {
      const rowId2 = JSON.stringify(["note", property.id, id, path]);
      const rendered = this.renderedNotes.get(property.id) ?? [];
      rendered.push({ row: rowId2, path });
      this.renderedNotes.set(property.id, rendered);
      const row = el2(notes2, "div", "pv-note-row");
      if (this.selectedNotes?.property === property.id) {
        const hit = el2(row, "label", "pv-checkbox-hit");
        const checkbox = el2(hit, "input", "pv-note-checkbox");
        checkbox.tabIndex = -1;
        checkbox.type = "checkbox";
        checkbox.checked = this.selectedNotes.paths.has(path);
        checkbox.setAttribute("aria-label", `Select ${path} for ${property.label}`);
        checkbox.dataset.pvFocus = JSON.stringify(["note-select", property.id, id, path]);
        checkbox.addEventListener("click", (event) => {
          if (event.shiftKey) {
            event.preventDefault();
            this.selectNoteRange(property, rowId2, path);
          }
        });
        checkbox.addEventListener("change", () => {
          this.noteAnchor = { property: property.id, row: rowId2, context: this.noteSelectionContext() };
          if (!this.selectedNotes) return;
          if (checkbox.checked) this.selectedNotes.paths.add(path);
          else this.selectedNotes.paths.delete(path);
          this.render();
        });
      }
      const button2 = this.button(row, "", path, () => {
      });
      button2.className = "pv-file";
      button2.dataset.pvFocus = rowId2;
      button2.dataset.notePath = path;
      if (path === activePath) button2.setAttribute("aria-current", "true");
      const selected = this.selectedNotes?.property === property.id && this.selectedNotes.paths.has(path);
      row.classList.toggle("pv-note-selected", selected);
      button2.classList.toggle("is-selected", selected);
      if (this.canEditNotes(property)) {
        button2.setAttribute("aria-haspopup", "menu");
        button2.setAttribute("aria-pressed", String(button2.classList.contains("is-selected")));
        button2.setAttribute("aria-keyshortcuts", "Space Shift+ArrowUp Shift+ArrowDown");
        this.noteMenuDisposers.push(attachNoteMenu(button2, (point) => this.showNoteMenu(point, property, path, rowId2)));
        button2.addEventListener("keydown", (event) => {
          if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key === " " && !event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) this.toggleNoteSelection(property, rowId2, path);
            return;
          }
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) openNote(false);
            return;
          }
          if (!event.shiftKey || event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          event.stopPropagation();
          const notes3 = this.orderedRenderedNotes(property);
          const index = notes3.findIndex((note) => note.row === rowId2);
          const next = notes3[index + (event.key === "ArrowDown" ? 1 : -1)];
          if (!next) return;
          const selected2 = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
          selected2.add(path);
          selected2.add(next.path);
          this.selectedNotes = { property: property.id, paths: selected2, context: this.noteSelectionContext() };
          this.render();
          Array.from(this.body.querySelectorAll(".pv-file")).find((note) => note.dataset.pvFocus === next.row)?.focus();
        });
      }
      (0, import_obsidian24.setIcon)(el2(button2, "span", "pv-icon"), "file-text");
      const name = el2(button2, "span", "pv-note-name", path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, ""));
      const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
      const location = folder ? el2(button2, "small", "pv-note-path", folder) : void 0;
      if (this.query && this.matches(path, "note")) {
        markMatches(name, this.query, path, path.lastIndexOf("/") + 1);
        if (location) markMatches(location, this.query, path);
      }
      const openNote = (newTab) => {
        if (this.canEditNotes(property)) this.noteAnchor = { property: property.id, row: rowId2, context: this.noteSelectionContext() };
        else this.noteAnchor = void 0;
        this.selectedNotes = void 0;
        this.render();
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof import_obsidian24.TFile) void this.app.workspace.getLeaf(newTab).openFile(file).catch(() => new import_obsidian24.Notice("Unable to open note."));
      };
      button2.addEventListener("click", (event) => {
        const modifiedOpen = event.ctrlKey || event.metaKey;
        if (this.canEditNotes(property)) {
          if (!modifiedOpen && event.shiftKey) {
            event.preventDefault();
            this.selectNoteRange(property, rowId2, path);
            return;
          }
          if (!modifiedOpen && (event.altKey || usesTouchLayout(this.contentEl) && this.selectedNotes?.property === property.id)) {
            event.preventDefault();
            this.toggleNoteSelection(property, rowId2, path);
            return;
          }
        }
        openNote(modifiedOpen);
      });
    }
    if (paths.length > limit) {
      const more = this.button(notes2, "Show more notes", "Show 100 more notes", () => {
        more.dataset.pvFocus = JSON.stringify(["note", property.id, id, paths[limit]]);
        this.limits.set(limitKey, limit + 100);
        this.render();
      });
    }
  }
  toggleNoteSelection(property, row, path) {
    const paths = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
    const context = this.noteSelectionContext();
    if (paths.has(path)) paths.delete(path);
    else {
      paths.add(path);
      this.noteAnchor = { property: property.id, row, context };
    }
    this.selectedNotes = { property: property.id, paths, context };
    this.render();
  }
  orderedRenderedNotes(property) {
    const branch = Array.from(this.body.querySelectorAll(".pv-values")).find((element) => element.dataset.pvProperty === property.id);
    if (branch) this.searchTree?.flush(branch);
    const rows2 = new Map((this.renderedNotes.get(property.id) ?? []).map((note) => [note.row, note]));
    return Array.from(this.body.querySelectorAll(".pv-file")).flatMap((button2) => {
      const note = rows2.get(button2.dataset.pvFocus ?? "");
      return note ? [note] : [];
    });
  }
  selectNoteRange(property, row, path) {
    const context = this.noteSelectionContext();
    const notes2 = this.orderedRenderedNotes(property);
    const anchor = this.noteAnchor;
    const start = anchor?.property === property.id && anchor.context === context ? notes2.findIndex((note) => note.row === anchor.row) : -1;
    const end = notes2.findIndex((note) => note.row === row);
    const paths = start >= 0 && end >= 0 ? notes2.slice(Math.min(start, end), Math.max(start, end) + 1).map((note) => note.path) : [path];
    if (start < 0) this.noteAnchor = { property: property.id, row, context };
    const selected = new Set(this.selectedNotes?.property === property.id ? this.selectedNotes.paths : []);
    for (const path2 of paths) selected.add(path2);
    this.selectedNotes = { property: property.id, paths: selected, context };
    this.render();
  }
  disposeNoteMenus() {
    for (const dispose of this.noteMenuDisposers) dispose();
    this.noteMenuDisposers = [];
  }
  noteSelectionContext() {
    return JSON.stringify([this.query, this.searchScope, this.plugin.prefs.scope, this.plugin.prefs.hidden, this.plugin.prefs.excludedFolders, this.filter, this.inlineView, this.viewPrefs.folders]);
  }
  syncNoteSelection(index) {
    if (this.noteAnchor?.context !== this.noteSelectionContext()) this.noteAnchor = void 0;
    let selection = this.selectedNotes;
    const property = selection && index.properties.get(selection.property);
    if (selection && (!property || !this.canEditNotes(property) || selection.context !== this.noteSelectionContext())) {
      this.selectedNotes = selection = void 0;
    }
    this.selectionBar.replaceChildren();
    this.selectionBar.hidden = !selection;
    if (!selection || !property) return;
    for (const path of selection.paths) if (!property.paths.has(path)) selection.paths.delete(path);
    el2(this.selectionBar, "span", "pv-selection-count", `${selection.paths.size} selected \xB7 ${property.label}`);
    const change = this.button(this.selectionBar, `Change ${property.label}\u2026`, `Change ${property.label} for selected notes`, () => {
      this.plugin.changeNoteValue(property, [...selection.paths], () => {
        this.selectedNotes = void 0;
        this.noteAnchor = void 0;
        this.render();
      });
    });
    change.disabled = selection.paths.size === 0;
    this.button(this.selectionBar, "Cancel", "Cancel note selection", () => {
      this.selectedNotes = void 0;
      this.noteAnchor = void 0;
      this.render();
    });
  }
  showNoteMenu(point, property, path, row) {
    const menu = new import_obsidian24.Menu();
    const selection = this.selectedNotes;
    const paths = selection?.property === property.id && selection.paths.has(path) ? [...selection.paths] : [path];
    menu.addItem((item) => item.setTitle(`Change ${property.label}\u2026`).setIcon("pencil").onClick(() => {
      this.plugin.changeNoteValue(property, paths, () => {
        this.selectedNotes = void 0;
        this.noteAnchor = void 0;
        this.render();
      });
    }));
    menu.addItem((item) => item.setTitle("Select notes\u2026").setIcon("list-checks").onClick(() => {
      this.noteAnchor = { property: property.id, row, context: this.noteSelectionContext() };
      this.selectedNotes = { property: property.id, paths: /* @__PURE__ */ new Set([path]), context: this.noteSelectionContext() };
      this.render();
    }));
    menu.showAtPosition(point);
  }
  queryFor(property, node) {
    if (this.inlineView) return inlineQuery(property.label, property === node ? void 0 : JSON.parse(node.id)[0] === "empty" ? "" : node.label);
    if (property === node) return propertyQuery(property.label);
    const [kind] = JSON.parse(node.id);
    return propertyQuery(property.label, node.label, kind === "empty");
  }
  async copy(text) {
    try {
      await this.contentEl.ownerDocument.defaultView.navigator.clipboard.writeText(text);
      new import_obsidian24.Notice("Copied to clipboard.");
    } catch {
      new import_obsidian24.Notice("Clipboard unavailable.");
    }
  }
  async search(property, node) {
    const query = this.queryFor(property, node);
    let created = null;
    try {
      let leaf = this.app.workspace.getLeavesOfType("search")[0];
      if (!leaf) {
        const newLeaf = this.app.workspace.getLeftLeaf(true) ?? this.app.workspace.getLeaf(true);
        created = newLeaf;
        leaf = newLeaf;
        await newLeaf.setViewState({ type: "search", active: true });
      }
      await this.app.workspace.revealLeaf(leaf);
      const view = leaf.view;
      if (typeof view.setQuery !== "function") {
        created?.detach();
        created = null;
        new import_obsidian24.Notice("Enable the Search core plugin to use Open in Search.");
        return;
      }
      view.setQuery(query);
      created = null;
      if (this.inlineView) new import_obsidian24.Notice("Inline Search matches text on the same line and can include code examples or other fields.");
      if (!this.inlineView && node !== property && JSON.parse(node.id)[0] === "empty") {
        new import_obsidian24.Notice("Search matches null properties; the local empty row also includes blank strings and empty lists.");
      }
    } catch {
      if (created) {
        created.detach();
        created = null;
        new import_obsidian24.Notice("Enable the Search core plugin to use Open in Search.");
        return;
      }
      new import_obsidian24.Notice("Could not open Search. Your notes remain available in the property tree.");
    }
  }
  showMenu(event, property, node) {
    const menu = new import_obsidian24.Menu();
    const matches3 = this.searchMatchingPaths(property, node);
    const kind = node === property ? void 0 : JSON.parse(node.id)[0];
    const label = node === property ? property.label : `${property.label} = ${node.label}`;
    const count = (n) => `${n} ${n === 1 ? "note" : "notes"}`;
    const search = this.input.value.trim() || this.query;
    const included = [this.folders.join(", "), this.filter ? "Filtered notes" : ""].filter(Boolean).join(" \xB7 ") || "All included folders";
    const review = { label: included, search, visible: matches3 };
    const narrowed = { label: search ? "Search results \xB7 " + search : included, search, visible: matches3 };
    const scope = matches3.size === node.paths.size ? count(matches3.size) : `${matches3.size} shown of ${count(node.paths.size)}`;
    menu.addItem((item) => item.setTitle(`${label} \xB7 ${scope}`).setIsLabel(true));
    menu.addSeparator();
    if (node !== property) {
      for (const exclude of [false, true]) {
        menu.addItem((item) => item.setTitle(exclude ? "Exclude this value" : "Filter by value").setIcon(exclude ? "filter-x" : "filter").onClick(() => this.updateCondition(this.filter?.conditions.length ?? 0, fromValue(property, node, exclude))));
      }
      menu.addSeparator();
    }
    menu.addItem((item) => item.setTitle("Open in Search").setIcon("search").onClick(() => {
      void this.search(property, node);
    }));
    menu.addItem((item) => item.setTitle("Copy search query").setIcon("copy").onClick(() => {
      void this.copy(this.queryFor(property, node));
    }));
    menu.addItem((item) => item.setTitle("Copy matching note links").setIcon("link").onClick(() => {
      void this.copy([...node.paths].sort(natural).map((path) => `[[${path.replace(/\.md$/, "")}]]`).join("\n"));
    }));
    menu.addSeparator();
    if (node === property) {
      if (this.propertySort === "manual" && this.orderSession) {
        const group = this.orderGroup(property.id), index = group.indexOf(property.id);
        for (const [action, title, icon2] of [["up", "Move up", "arrow-up"], ["down", "Move down", "arrow-down"], ["top", "Move to top", "arrow-up-to-line"], ["bottom", "Move to bottom", "arrow-down-to-line"]]) {
          const disabled = index < 0 || (action === "up" || action === "top" ? index === 0 : index === group.length - 1);
          menu.addItem((item) => item.setTitle(title).setIcon(icon2).setDisabled(disabled).onClick(() => this.reorderProperty(property.id, action)));
        }
      }
      menu.addItem((item) => item.setTitle("Rename property\u2026").setIcon("pencil").onClick(() => this.inlineView ? this.plugin.editInline(property, "rename-property", void 0, review) : this.plugin.renameProperty(property, review)));
      const pinned = this.effectivePins().has(property.id);
      menu.addItem((item) => item.setTitle(pinned ? "Unpin property" : "Pin property").setIcon("pin").onClick(() => {
        this.togglePin(property.id);
      }));
      menu.addItem((item) => item.setTitle("Hide property").setIcon("eye-off").onClick(() => {
        if (this.inlineView) this.inlinePrefs.hidden = `${this.inlinePrefs.hidden ?? ""}
${property.label}`;
        else this.plugin.prefs.hidden += `
${property.label}`;
        void this.plugin.save();
        this.render();
        new import_obsidian24.Notice("Property hidden. Restore it in Supercharged Properties settings.");
      }));
    }
    if (this.inlineView) menu.addItem((item) => item.setTitle("Convert to YAML property\u2026").setIcon("arrow-right-left").onClick(() => {
      const paths = [...node.paths];
      this.plugin.convertInline(property, paths.sort(natural), review);
    }));
    if (this.inlineView) menu.addItem((item) => item.setTitle(node === property ? "Replace selected values\u2026" : "Rename value\u2026").setIcon("pencil").onClick(() => this.plugin.editInline(property, "replace-values", node === property ? void 0 : node, { ...review, visible: this.searchMatchingPaths(property, property) })));
    if (node !== property) {
      const addEdit = (title, mode, icon2 = "pencil") => menu.addItem((item) => item.setTitle(title).setIcon(icon2).onClick(() => this.plugin.editValue(property, node, mode, review)));
      if (!this.inlineView && kind !== "empty") {
        addEdit("Rename value\u2026", "rename");
        if ([...property.values.values()].some((value) => value !== node && JSON.parse(value.id)[0] === kind)) addEdit("Merge value\u2026", "merge", "merge");
        if (kind === "string" && !isWikilink(node.label)) {
          addEdit("Convert to wikilink\u2026", "wikilink");
          if (supportsTextSplit(property, this.plugin.typeResolver)) addEdit("Split into list\u2026", "split");
        }
      }
    }
    if (!this.inlineView) {
      if (kind !== "empty") menu.addSeparator();
      for (const mode of ["add", "remove"]) {
        const title = mode === "add" ? "Add properties to" : "Remove properties from";
        menu.addItem((item) => item.setTitle(`${title} ${count(matches3.size)}\u2026`).setIcon(mode === "add" ? "list-plus" : "list-minus").onClick(() => {
          const paths = [...matches3];
          this.plugin.openBulkProperties(mode, () => resolveTreeScope(
            this.app.vault,
            paths,
            label + " \xB7 " + narrowed.label,
            (path) => this.plugin.includesPath(path),
            node === property
          ));
        }));
      }
    }
    if (node === property) {
      menu.addSeparator();
      menu.addItem((item) => item.setTitle("Delete property\u2026").setIcon("trash-2").setWarning(true).onClick(() => this.inlineView ? this.plugin.editInline(property, "delete-property", void 0, review) : this.plugin.deleteProperty({ ...property, paths: matches3 }, narrowed)));
    } else if (!this.inlineView && kind !== "empty") {
      menu.addSeparator();
      menu.addItem((item) => item.setTitle("Delete value\u2026").setIcon("trash-2").setWarning(true).onClick(() => this.plugin.editValue(property, node, "delete", review)));
    }
    menu.showAtMouseEvent(event);
  }
};
