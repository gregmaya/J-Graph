import {
  allScenarios,
  analyse,
  BASE_ID,
  compare,
  emptyProject,
  jLayout,
  scenarioProject,
  summaries,
  visibility,
  type GLink,
  type LinkKind,
  type Project,
  type Scenario,
  type Crop,
  clampCrop,
  floorOf,
  parseProject,
} from './graph';
import { GROUP_PALETTE } from './colour';
import { idbGet, idbSet } from './idb';
import { t } from './strings';

export type Mode = 'select' | 'add' | 'link' | 'visual';

const HISTORY_LIMIT = 200;
const AUTOSAVE_KEY = 'project';

const linkKey = (a: string, b: string, kind: LinkKind) => `${kind}:${a < b ? a + '|' + b : b + '|' + a}`;

class Store {
  project = $state<Project>(emptyProject());
  mode = $state<Mode>('select');
  pickOrigins = $state(false);
  selected = $state<string[]>([]);
  selectedLink = $state<GLink | null>(null);
  hovered = $state<string | null>(null);
  readonly = $state(false);
  /** Embedded (#/embed): view-only and never autosaved. */
  embed = $state(false);
  /** While exporting, plans draw spaces at a fixed size relative to the drawing (as if ~this many px wide). */
  exportPx = $state<number | null>(null);
  /** A link being made by clicking two spaces (possibly on different floors). */
  linkStart = $state<{ id: string; kind: LinkKind } | null>(null);

  /** Click-to-link: the first click starts, the second (on any floor) finishes. */
  clickLink(id: string, kind: LinkKind) {
    if (!this.linkStart || this.linkStart.kind !== kind) {
      this.linkStart = { id, kind };
      return;
    }
    if (this.linkStart.id === id) {
      this.linkStart = null;
      return;
    }
    const from = this.linkStart.id;
    this.linkStart = null;
    if (this.hasLink(from, id, kind)) this.removeLink({ a: from, b: id, kind });
    else this.addLink(from, id, kind);
  }

  /** Show the floor a space is on and select it. */
  goTo(id: string) {
    const n = this.project.nodes.find((x) => x.id === id);
    if (!n) return;
    this.activeFloor = floorOf(this.project, n);
    this.select(id);
  }

  /** Floor shown in the plan view (not saved; the first floor on load). */
  activeFloor = $state('f1');
  /** Floor whose crop is being edited, if any. */
  cropping = $state<string | null>(null);
  cropDraft = $state<Crop | null>(null);

  startCrop() {
    const f = this.project.floors.find((x) => x.id === this.currentFloor());
    const img = f && this.project.images.find((i) => i.id === f.imageId);
    if (!f || !img) return;
    this.cropDraft = f.crop ? { ...f.crop } : { x: 0, y: 0, w: img.width, h: img.height };
    this.cropping = f.id;
    this.mode = 'select';
  }

  finishCrop(apply: boolean) {
    if (apply && this.cropping && this.cropDraft) this.setCrop(this.cropping, this.cropDraft);
    this.cropping = null;
    this.cropDraft = null;
  }
  /** Bottom panels (measures table; plan and changes in the comparison). Collapsed by default, remembered. */
  bottomOpen = $state(readFlag('jgraph.bottomOpen'));
  compareBottomOpen = $state(readFlag('jgraph.compareBottomOpen'));

  toggleBottom(which: 'edit' | 'compare') {
    if (which === 'edit') writeFlag('jgraph.bottomOpen', (this.bottomOpen = !this.bottomOpen));
    else writeFlag('jgraph.compareBottomOpen', (this.compareBottomOpen = !this.compareBottomOpen));
  }
  private undoStack = $state<Project[]>([]);
  private redoStack = $state<Project[]>([]);
  private nextId = 1;

  analysis = $derived(analyse(this.project));
  visibility = $derived(visibility(this.project));
  summaries = $derived(summaries(this.project, this.analysis, this.visibility));
  layout = $derived(
    jLayout(this.analysis.adj, new Map([...this.analysis.nodes].map(([id, m]) => [id, m.depth]))),
  );
  // --- scenarios and comparison ----------------------------------------------
  view = $state<'edit' | 'compare'>('edit');
  /** Colouring in the comparison; null = follow the project's own Colour by. */
  compareColour = $state<'change' | 'group' | 'integration' | 'depth' | 'none' | null>(null);
  compareA = $state<string>(BASE_ID);
  compareB = $state<string>(BASE_ID);
  scenarios = $derived(allScenarios(this.project));
  activeScenarioId = $derived(this.project.activeScenario ?? BASE_ID);
  comparePair = $derived.by(() => {
    const find = (id: string) => this.scenarios.find((s) => s.id === id) ?? this.scenarios[0];
    const a = scenarioProject(this.project, find(this.compareA));
    const b = scenarioProject(this.project, find(this.compareB));
    return { a, b, comparison: compare(a, b) };
  });

  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);

  /** Record the current state for undo, then apply an edit. */
  edit(fn: (p: Project) => void) {
    this.checkpoint();
    fn(this.project);
  }

  /** Push the current state on the undo stack (used before a drag). */
  checkpoint() {
    this.undoStack.push($state.snapshot(this.project) as Project);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Drop the last checkpoint if nothing changed (e.g. a click without a drag). */
  discardCheckpoint() {
    this.undoStack.pop();
  }

  undo() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push($state.snapshot(this.project) as Project);
    this.project = prev;
    this.pruneSelection();
  }

  redo() {
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push($state.snapshot(this.project) as Project);
    this.project = next;
    this.pruneSelection();
  }

  /** Replace the whole project (open, new, example). Undoable. */
  load(p: Project) {
    this.checkpoint();
    this.project = p;
    this.activeFloor = p.floors[0]?.id ?? 'f1';
    this.cropping = null;
    this.view = 'edit';
    this.compareA = this.compareB = p.activeScenario ?? BASE_ID;
    this.selected = [];
    this.selectedLink = null;
    this.syncNextId();
  }

  private syncNextId() {
    let max = 0;
    for (const n of this.project.nodes) {
      const m = /^n(\d+)$/.exec(n.id);
      if (m) max = Math.max(max, +m[1]);
    }
    this.nextId = max + 1;
  }

  private pruneSelection() {
    const ids = new Set(this.project.nodes.map((n) => n.id));
    this.selected = this.selected.filter((s) => ids.has(s));
    if (this.selectedLink && !this.project.links.some((l) => sameLink(l, this.selectedLink!))) this.selectedLink = null;
    this.syncNextId();
  }

  nextLabel(): string {
    const used = new Set(this.project.nodes.map((n) => n.label));
    let i = 1;
    while (used.has(`A${i}`)) i++;
    return `A${i}`;
  }

  addNode(x: number, y: number) {
    let id = `n${this.nextId++}`;
    while (this.project.nodes.some((n) => n.id === id)) id = `n${this.nextId++}`;
    const label = this.nextLabel();
    this.edit((p) => {
      p.nodes.push({ id, label, x, y, group: null, floor: this.currentFloor() });
    });
    this.selected = [id];
    this.selectedLink = null;
    return id;
  }

  hasLink(a: string, b: string, kind: LinkKind) {
    const k = linkKey(a, b, kind);
    return this.project.links.some((l) => linkKey(l.a, l.b, l.kind) === k);
  }

  addLink(a: string, b: string, kind: LinkKind) {
    if (a === b || this.hasLink(a, b, kind)) return false;
    this.edit((p) => {
      p.links.push({ a, b, kind });
    });
    return true;
  }

  /** Link exactly two selected spaces, or unlink them if already linked. */
  toggleLinkSelected(kind: LinkKind) {
    if (this.selected.length !== 2) return;
    const [a, b] = this.selected;
    if (this.hasLink(a, b, kind)) this.removeLink({ a, b, kind });
    else this.addLink(a, b, kind);
  }

  removeLink(link: GLink) {
    this.edit((p) => {
      p.links = p.links.filter((l) => !sameLink(l, link));
    });
    if (this.selectedLink && sameLink(this.selectedLink, link)) this.selectedLink = null;
  }

  deleteSelection() {
    if (this.selectedLink) {
      this.removeLink(this.selectedLink);
      return;
    }
    if (!this.selected.length) return;
    const gone = new Set(this.selected);
    this.edit((p) => {
      p.nodes = p.nodes.filter((n) => !gone.has(n.id));
      p.links = p.links.filter((l) => !gone.has(l.a) && !gone.has(l.b));
      p.origins = p.origins.filter((o) => !gone.has(o));
    });
    this.selected = [];
  }

  setExterior(id: string, on: boolean) {
    this.edit((p) => {
      for (const n of p.nodes) {
        if (n.id === id) {
          if (on) n.exterior = true;
          else delete n.exterior;
        } else if (on) delete n.exterior;
      }
    });
  }

  /** Toggle a space as an origin. The first explicit origin replaces the default (exterior). */
  toggleOrigin(id: string) {
    this.edit((p) => {
      const cur = this.analysis.usedDefaultOrigin ? [] : p.origins;
      p.origins = cur.includes(id) ? cur.filter((o) => o !== id) : [...cur, id];
    });
  }

  isOrigin(id: string) {
    return this.analysis.origins.includes(id);
  }

  addGroup() {
    const n = this.project.groups.length;
    let gid = `g${n + 1}`;
    while (this.project.groups.some((g) => g.id === gid)) gid += '_';
    this.edit((p) => {
      p.groups.push({ id: gid, name: t.newGroupName(n + 1), color: GROUP_PALETTE[n % GROUP_PALETTE.length] });
    });
    return gid;
  }

  removeGroup(gid: string) {
    this.edit((p) => {
      p.groups = p.groups.filter((g) => g.id !== gid);
      for (const n of p.nodes) if (n.group === gid) n.group = null;
    });
  }

  select(id: string, additive = false) {
    this.selectedLink = null;
    if (additive) {
      this.selected = this.selected.includes(id) ? this.selected.filter((s) => s !== id) : [...this.selected, id];
    } else this.selected = [id];
  }

  label(id: string) {
    return this.project.nodes.find((n) => n.id === id)?.label ?? id;
  }

  /** Write the top-level graph back into the active scenario's entry. */
  private syncActive(p: Project) {
    if (!p.scenarios?.length) {
      p.scenarios = [{ id: BASE_ID, name: 'Base', nodes: p.nodes, links: p.links, origins: p.origins }];
      p.activeScenario = BASE_ID;
      return;
    }
    const s = p.scenarios.find((x) => x.id === p.activeScenario);
    if (s) {
      s.nodes = p.nodes;
      s.links = p.links;
      s.origins = p.origins;
    }
  }

  switchScenario(id: string) {
    if (id === this.activeScenarioId) return;
    this.edit((p) => {
      this.syncActive(p);
      const s = p.scenarios!.find((x) => x.id === id);
      if (!s) return;
      p.activeScenario = id;
      p.nodes = $state.snapshot(s.nodes) as Scenario['nodes'];
      p.links = $state.snapshot(s.links) as Scenario['links'];
      p.origins = [...s.origins];
    });
    this.pruneSelection();
  }

  /** Copy the active scenario into a new one and switch to it. */
  duplicateScenario(name: string) {
    let id = '';
    this.edit((p) => {
      this.syncActive(p);
      let i = p.scenarios!.length + 1;
      id = `s${i}`;
      while (p.scenarios!.some((x) => x.id === id)) id = `s${++i}`;
      const snap = $state.snapshot({ nodes: p.nodes, links: p.links, origins: p.origins }) as Pick<Scenario, 'nodes' | 'links' | 'origins'>;
      const prev = p.activeScenario!;
      p.scenarios!.push({ id, name, ...snap });
      p.activeScenario = id;
      // keep the new one's own copies on top; the previous entry keeps its graph
      const old = p.scenarios!.find((x) => x.id === prev)!;
      old.nodes = $state.snapshot(old.nodes) as Scenario['nodes'];
      old.links = $state.snapshot(old.links) as Scenario['links'];
      old.origins = [...old.origins];
      this.compareA = prev;
      this.compareB = id;
    });
    return id;
  }

  renameScenario(id: string, name: string) {
    if (!name.trim()) return;
    this.edit((p) => {
      this.syncActive(p);
      const s = p.scenarios!.find((x) => x.id === id);
      if (s) s.name = name.trim();
    });
  }

  deleteScenario(id: string) {
    if (this.scenarios.length < 2) return;
    const other = this.scenarios.find((s) => s.id !== id)!.id;
    if (id === this.activeScenarioId) this.switchScenario(other);
    this.edit((p) => {
      p.scenarios = p.scenarios!.filter((x) => x.id !== id);
    });
    if (this.compareA === id) this.compareA = this.activeScenarioId;
    if (this.compareB === id) this.compareB = this.activeScenarioId;
    if (this.scenarios.length < 2) this.view = 'edit';
  }

  // --- floors -------------------------------------------------------------------
  currentFloor() {
    const fl = this.project.floors;
    return fl.some((f) => f.id === this.activeFloor) ? this.activeFloor : (fl[0]?.id ?? 'f1');
  }

  addFloor(name: string) {
    let i = this.project.floors.length + 1;
    let id = `f${i}`;
    while (this.project.floors.some((f) => f.id === id)) id = `f${++i}`;
    // a new floor starts on the same image as the current one (re-crop it), or none
    const cur = this.project.floors.find((f) => f.id === this.currentFloor());
    this.edit((p) => {
      p.floors.push({ id, name, imageId: cur?.imageId ?? null, crop: null });
    });
    this.activeFloor = id;
    return id;
  }

  renameFloor(id: string, name: string) {
    if (!name.trim()) return;
    this.edit((p) => {
      const f = p.floors.find((x) => x.id === id);
      if (f) f.name = name.trim();
    });
  }

  /** Spaces on a floor, in every scenario. */
  spacesOnFloor(id: string) {
    let n = 0;
    for (const s of this.scenarios) n += s.nodes.filter((x) => floorOf(this.project, x) === id).length;
    return n;
  }

  /** Delete a floor and, in every scenario, its spaces and their links. */
  deleteFloor(id: string) {
    if (this.project.floors.length < 2) return;
    this.edit((p) => {
      const strip = (g: { nodes: typeof p.nodes; links: typeof p.links; origins: string[] }) => {
        const gone = new Set(g.nodes.filter((n) => floorOf(p, n) === id).map((n) => n.id));
        g.nodes = g.nodes.filter((n) => !gone.has(n.id));
        g.links = g.links.filter((l) => !gone.has(l.a) && !gone.has(l.b));
        g.origins = g.origins.filter((o) => !gone.has(o));
      };
      strip(p);
      for (const sc of p.scenarios ?? []) if (sc.id !== p.activeScenario) strip(sc);
      p.floors = p.floors.filter((f) => f.id !== id);
      this.dropUnusedImages(p);
    });
    if (this.activeFloor === id) this.activeFloor = this.project.floors[0].id;
    this.pruneSelection();
  }

  /** Move a floor up (towards the top of the building) or down. */
  moveFloor(id: string, dir: 1 | -1) {
    const i = this.project.floors.findIndex((f) => f.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= this.project.floors.length) return;
    this.edit((p) => {
      const [f] = p.floors.splice(i, 1);
      p.floors.splice(j, 0, f);
    });
  }

  /** Give a floor a newly loaded image (its crop is reset). */
  setFloorImage(floorId: string, image: string, width: number, height: number) {
    this.edit((p) => {
      let iid = 'img1';
      for (let i = 1; p.images.some((x) => x.id === iid); i++) iid = `img${i + 1}`;
      p.images.push({ id: iid, image, width, height });
      const f = p.floors.find((x) => x.id === floorId);
      if (f) {
        f.imageId = iid;
        f.crop = null;
      }
      p.settings.planVisible = true;
      this.dropUnusedImages(p);
    });
  }

  /** Point a floor at an image already in the project (e.g. another drawing on the same sheet). */
  useImage(floorId: string, imageId: string | null) {
    this.edit((p) => {
      const f = p.floors.find((x) => x.id === floorId);
      if (f) {
        f.imageId = imageId;
        f.crop = null;
      }
      this.dropUnusedImages(p);
    });
  }

  setCrop(floorId: string, crop: Crop | null) {
    const f = this.project.floors.find((x) => x.id === floorId);
    const img = f && this.project.images.find((i) => i.id === f.imageId);
    if (!f || !img) return;
    const c = crop && clampCrop(crop, img);
    this.edit((p) => {
      const ff = p.floors.find((x) => x.id === floorId)!;
      ff.crop = c && c.x === 0 && c.y === 0 && c.w === img.width && c.h === img.height ? null : c;
    });
  }

  private dropUnusedImages(p: Project) {
    const used = new Set(p.floors.map((f) => f.imageId).filter(Boolean));
    p.images = p.images.filter((i) => used.has(i.id));
  }

  moveToFloor(ids: string[], floorId: string) {
    const set = new Set(ids);
    this.edit((p) => {
      for (const n of p.nodes) if (set.has(n.id)) n.floor = floorId;
    });
  }

  // --- groups and selection ---------------------------------------------------
  assignGroup(ids: string[], gid: string | null) {
    if (!ids.length) return;
    const set = new Set(ids);
    this.edit((p) => {
      for (const n of p.nodes) if (set.has(n.id)) n.group = gid;
    });
  }

  selectAll() {
    this.selectedLink = null;
    this.selected = this.project.nodes.map((n) => n.id);
  }

  selectGroup(gid: string) {
    this.selectedLink = null;
    this.selected = this.project.nodes.filter((n) => n.group === gid).map((n) => n.id);
  }

  /** Box selection: replace, or add to the selection with additive. */
  selectMany(ids: string[], additive: boolean) {
    this.selectedLink = null;
    this.selected = additive ? [...new Set([...this.selected, ...ids])] : ids;
  }

  // --- autosave -----------------------------------------------------------
  async restore(): Promise<boolean> {
    try {
      const saved = await idbGet<Project>(AUTOSAVE_KEY);
      if (saved && saved.format === 1) {
        // older autosaves predate floors: run them through the parser to convert
        this.project = saved.floors ? saved : parseProject(JSON.stringify(saved));
        this.activeFloor = this.project.floors[0]?.id ?? 'f1';
        this.syncNextId();
        return true;
      }
    } catch {
      /* private mode or blocked storage: start empty */
    }
    return false;
  }

  save() {
    return idbSet(AUTOSAVE_KEY, $state.snapshot(this.project)).catch(() => {});
  }
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function writeFlag(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? '1' : '0');
  } catch {
    /* storage blocked: keep the in-memory state */
  }
}

export function sameLink(x: GLink, y: GLink) {
  return linkKey(x.a, x.b, x.kind) === linkKey(y.a, y.b, y.kind);
}

export const store = new Store();
