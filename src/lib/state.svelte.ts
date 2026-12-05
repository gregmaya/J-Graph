import { analyse, emptyProject, jLayout, summaries, visibility, type GLink, type LinkKind, type Project } from './graph';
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
  private undoStack = $state<Project[]>([]);
  private redoStack = $state<Project[]>([]);
  private nextId = 1;

  analysis = $derived(analyse(this.project));
  visibility = $derived(visibility(this.project));
  summaries = $derived(summaries(this.project, this.analysis, this.visibility));
  layout = $derived(
    jLayout(this.analysis.adj, new Map([...this.analysis.nodes].map(([id, m]) => [id, m.depth]))),
  );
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
      p.nodes.push({ id, label, x, y, group: null });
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

  // --- autosave -----------------------------------------------------------
  async restore(): Promise<boolean> {
    try {
      const saved = await idbGet<Project>(AUTOSAVE_KEY);
      if (saved && saved.format === 1) {
        this.project = saved;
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

export function sameLink(x: GLink, y: GLink) {
  return linkKey(x.a, x.b, x.kind) === linkKey(y.a, y.b, y.kind);
}

export const store = new Store();
