"use strict";

// Koveh Desk Board: an infinite whiteboard (stickies, text, shapes, arrows, pen) in SVG.
// One board = one file, ~/Documents/Koveh Desk/Boards/<name>.json, written ~200 ms after
// every change through window.desk.wsWrite. The element is created once and kept across
// Desk's re-renders, so drawing state, selection and undo survive them.
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const STICKY = ["#FFF9B1", "#D5F692", "#A6CCF5", "#FFC5E0", "#FFCE85", "#D7C4F2", "#E6E6E6"];
  const INK = ["var(--text)", "#E5484D", "#F76B15", "#30A46C", "#0090FF", "#8E4EC6"];
  const TOOLS = [
    ["select", "V", "Select", "M5 3l12 8-6 1.5L8 19z"],
    ["hand", "H", "Hand: drag to pan", "M8 11V5.5a1.5 1.5 0 0 1 3 0V10M11 9.5V4a1.5 1.5 0 0 1 3 0v6M14 10V6a1.5 1.5 0 0 1 3 0v8c0 3.5-2.5 6.5-6 6.5-2.3 0-3.8-1-5-2.8L3.6 14a1.5 1.5 0 0 1 2.4-1.8L8 14"],
    ["sticky", "N", "Sticky note", "M5 4h14v10l-5 6H5zM14 20v-6h5"],
    ["text", "T", "Text", "M5 5h14M12 5v15M9 20h6"],
    ["rect", "R", "Rectangle", "M4 6h16v12H4z"],
    ["ellipse", "O", "Ellipse", "M12 5c4.4 0 8 3.1 8 7s-3.6 7-8 7-8-3.1-8-7 3.6-7 8-7z"],
    ["arrow", "A", "Arrow: drag between shapes", "M4 20 19 5M10 5h9v9"],
    ["pen", "P", "Pen", "M4 20c3-1 4-3 6-6l7-7a2 2 0 0 0-3-3l-7 7c-3 2-5 3-6 6zM13 6l3 3"],
  ];
  const BOX = new Set(["sticky", "text", "rect", "ellipse"]);

  function svg(tag, attrs, kids) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, String(v));
    (kids || []).forEach((k) => k && n.appendChild(k));
    return n;
  }
  function h(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    (kids || []).forEach((k) => k != null && n.appendChild(typeof k === "string" ? document.createTextNode(k) : k));
    return n;
  }
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  class Board {
    constructor(api) {
      this.api = api;
      this.name = null;
      this.data = { version: 1, items: [], view: { x: 0, y: 0, zoom: 1 } };
      this.tool = "select";
      this.color = STICKY[0];
      this.ink = INK[0];
      this.sel = new Set();
      this.undo = [];
      this.redo = [];
      this.drag = null;
      this.editing = null;
      this.space = false;
      this.saveState = "Saved";
      this.saveTimer = null;
      this.boards = [];
      this.build();
    }

    // ---------- DOM ----------
    build() {
      this.world = svg("g");
      this.overlay = svg("g");
      this.svg = svg("svg", { class: "bd-svg" }, [
        svg("defs", {}, [
          svg("pattern", { id: "bd-dots", width: 24, height: 24, patternUnits: "userSpaceOnUse" }, [svg("circle", { cx: 1, cy: 1, r: 1, class: "bd-dot" })]),
          svg("marker", { id: "bd-head", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, [svg("path", { d: "M0 0 10 5 0 10z", fill: "context-stroke" })]),
        ]),
        (this.grid = svg("rect", { x: -1e6, y: -1e6, width: 2e6, height: 2e6, fill: "url(#bd-dots)" })),
        this.world,
        this.overlay,
      ]);
      this.toolbar = h("div", { class: "bd-tools" });
      this.palette = h("div", { class: "bd-palette" });
      this.status = h("span", { class: "bd-saved" }, ["Saved"]);
      this.zoomLabel = h("button", { class: "bd-zoomlabel", type: "button", title: "Fit to content", onClick: () => this.fit() }, ["100%"]);
      this.nameInput = h("input", {
        class: "bd-name",
        "aria-label": "Board name",
        onKeydown: (e) => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") { e.target.value = this.name; e.target.blur(); } },
        onBlur: (e) => this.renameTo(e.target.value),
      });
      this.picker = h("select", { class: "select bd-picker", "aria-label": "Boards", onChange: (e) => this.open(e.target.value) });
      this.top = h("div", { class: "bd-top" }, [
        this.nameInput,
        this.picker,
        h("button", { class: "btn btn-sm", type: "button", onClick: () => this.newBoard() }, ["New board"]),
        h("span", { class: "spacer" }),
        this.status,
        h("div", { class: "bd-zoom" }, [
          h("button", { class: "btn btn-sm", type: "button", title: "Zoom out", onClick: () => this.zoomBy(1 / 1.2) }, ["−"]),
          this.zoomLabel,
          h("button", { class: "btn btn-sm", type: "button", title: "Zoom in", onClick: () => this.zoomBy(1.2) }, ["+"]),
        ]),
        h("button", { class: "btn btn-sm", type: "button", title: "Show the file in Finder", onClick: () => this.api.wsReveal("boards", this.name) }, ["Show file"]),
        (this.trashBtn = h("button", { class: "btn btn-sm btn-ghost", type: "button", title: "Move this whole board to the Trash", onClick: () => this.trash() }, ["Delete board"])),
      ]);
      this.stage = h("div", { class: "bd-stage", tabindex: "0", "data-focus": "board-stage" }, [this.svg, this.toolbar, this.palette]);
      this.el = h("div", { class: "board" }, [this.top, this.stage]);
      this.renderTools();
      this.bind();
    }

    renderTools() {
      this.toolbar.replaceChildren(
        ...TOOLS.map(([id, key, label, d]) => {
          const b = h("button", { type: "button", class: `bd-tool${this.tool === id ? " bd-on" : ""}`, title: `${label} (${key})`, "aria-label": label, onClick: () => { this.setTool(id); this.stage.focus({ preventScroll: true }); } });
          b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
          return b;
        })
      );
      const target = this.selectedItems();
      const stickyish = this.tool === "sticky" || target.some((i) => i.type === "sticky");
      const colors = stickyish ? STICKY : INK;
      const current = stickyish ? this.color : this.ink;
      this.palette.replaceChildren(
        ...colors.map((c) =>
          h("button", {
            type: "button",
            class: `bd-swatch${c === current ? " bd-on" : ""}`,
            style: `background:${c}`,
            "aria-label": "Color",
            onClick: () => { this.pickColor(c, stickyish); this.stage.focus({ preventScroll: true }); },
          })
        ),
        target.length
          ? h("button", { type: "button", class: "bd-del", title: "Delete selected (⌫)", onClick: () => { this.deleteSelected(); this.stage.focus({ preventScroll: true }); } }, ["Delete"])
          : ""
      );
    }

    setTool(id) {
      this.tool = id;
      if (id !== "select") this.sel.clear();
      this.stage.dataset.tool = id;
      this.renderTools();
      this.draw();
    }

    pickColor(c, sticky) {
      if (sticky) this.color = c;
      else this.ink = c;
      const items = this.selectedItems();
      if (items.length) {
        this.snapshot();
        for (const it of items) {
          if (it.type === "sticky" && sticky) it.color = c;
          else if (it.type !== "sticky" && !sticky) it.color = c;
        }
        this.changed();
      }
      this.renderTools();
    }

    // ---------- files ----------
    async show() {
      this.boards = (await this.api.wsList("boards")) || [];
      if (!Array.isArray(this.boards)) this.boards = [];
      if (!this.name) {
        if (!this.boards.length) {
          const name = await this.api.wsCreate("boards", "Board");
          this.boards = [{ name }];
        }
        await this.open(this.boards[0].name);
      } else {
        this.refreshPicker();
        this.draw();
      }
      this.stage.focus({ preventScroll: true });
    }

    refreshPicker() {
      this.picker.replaceChildren(
        ...this.boards.map((b) => {
          const o = h("option", { value: b.name }, [b.name]);
          if (b.name === this.name) o.selected = true;
          return o;
        })
      );
      this.nameInput.value = this.name || "";
    }

    async open(name) {
      await this.flush();
      const text = await this.api.wsRead("boards", name);
      let data = null;
      try { data = JSON.parse(text || ""); } catch (_e) { data = null; }
      this.name = name;
      this.data = data && Array.isArray(data.items) ? data : { version: 1, items: [], view: { x: 0, y: 0, zoom: 1 } };
      this.data.view = this.data.view || { x: 0, y: 0, zoom: 1 };
      this.sel.clear();
      this.undo = [];
      this.redo = [];
      this.saveState = "Saved";
      this.refreshPicker();
      if (!this.data.items.length && !data) this.center();
      this.draw();
    }

    async newBoard() {
      await this.flush();
      const name = await this.api.wsCreate("boards", "Board");
      this.boards = (await this.api.wsList("boards")) || [];
      await this.open(name);
      this.center();
    }

    async renameTo(value) {
      const next = String(value || "").trim();
      if (!next || next === this.name) { this.nameInput.value = this.name; return; }
      await this.flush();
      const res = await this.api.wsRename("boards", this.name, next);
      if (res && res.ok) this.name = res.name;
      this.boards = (await this.api.wsList("boards")) || [];
      this.refreshPicker();
    }

    async trash() {
      if (!this.name) return;
      const disarm = () => {
        this.trashArmed = null;
        this.trashBtn.textContent = "Delete board";
        this.trashBtn.classList.remove("bd-armed");
      };
      if (this.trashArmed !== this.name) {
        this.trashArmed = this.name;
        this.trashBtn.textContent = `Move “${this.name}” to Trash?`;
        this.trashBtn.classList.add("bd-armed");
        clearTimeout(this.trashTimer);
        this.trashTimer = setTimeout(() => { if (this.trashArmed) disarm(); }, 4000);
        return;
      }
      disarm();
      clearTimeout(this.saveTimer);
      const gone = this.name;
      const res = await this.api.wsRemove("boards", gone);
      if (!res || res.ok === false) { this.setStatus(`Not deleted: ${(res && res.error) || "error"}`); return; }
      this.name = null;
      await this.show();
      this.setStatus(`“${gone}” is in the Trash`);
    }

    changed() {
      this.draw();
      this.saveState = "Saving…";
      this.setStatus(this.saveState);
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.flush(), 200);
    }

    async flush() {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      if (!this.name || this.saveState === "Saved") return;
      const res = await this.api.wsWrite("boards", this.name, JSON.stringify(this.data));
      this.saveState = res && res.ok ? "Saved" : `Not saved: ${(res && res.error) || "error"}`;
      this.setStatus(this.saveState);
    }

    setStatus(text) {
      this.status.textContent = text;
      this.status.classList.toggle("bd-dirty", text !== "Saved");
    }

    snapshot() {
      this.undo.push(JSON.stringify(this.data.items));
      if (this.undo.length > 200) this.undo.shift();
      this.redo = [];
    }

    undoStep(back) {
      const from = back ? this.undo : this.redo;
      const to = back ? this.redo : this.undo;
      if (!from.length) return;
      to.push(JSON.stringify(this.data.items));
      this.data.items = JSON.parse(from.pop());
      this.sel = new Set([...this.sel].filter((id) => this.byId(id)));
      this.changed();
    }

    // ---------- geometry ----------
    get view() { return this.data.view; }
    toWorld(e) {
      const r = this.svg.getBoundingClientRect();
      return { x: (e.clientX - r.left - this.view.x) / this.view.zoom, y: (e.clientY - r.top - this.view.y) / this.view.zoom };
    }
    byId(id) { return this.data.items.find((i) => i.id === id); }
    selectedItems() { return this.data.items.filter((i) => this.sel.has(i.id)); }

    bounds(it) {
      if (BOX.has(it.type)) return { x: it.x, y: it.y, w: it.w, h: it.h };
      const pts = it.type === "pen" ? it.points : this.arrowEnds(it);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }

    // Arrow ends: a bound end sits on the edge of its shape, facing the other end.
    arrowEnds(a) {
      const raw = (end, fallback) => {
        const t = end.id && this.byId(end.id);
        return t ? [t.x + t.w / 2, t.y + t.h / 2, t] : [end.x != null ? end.x : fallback[0], end.y != null ? end.y : fallback[1], null];
      };
      const s = raw(a.start, [0, 0]);
      const e = raw(a.end, [0, 0]);
      const clip = (p, q) => {
        const t = p[2];
        if (!t) return [p[0], p[1]];
        const dx = q[0] - p[0], dy = q[1] - p[1];
        if (!dx && !dy) return [p[0], p[1]];
        const sx = dx ? (t.w / 2) / Math.abs(dx) : Infinity;
        const sy = dy ? (t.h / 2) / Math.abs(dy) : Infinity;
        const k = Math.min(sx, sy, 1) + 4 / Math.hypot(dx, dy);
        return [p[0] + dx * Math.min(k, 1), p[1] + dy * Math.min(k, 1)];
      };
      return [clip(s, e), clip(e, s)];
    }

    hitItem(e) {
      const g = e.target.closest && e.target.closest("[data-id]");
      return g ? this.byId(g.getAttribute("data-id")) : null;
    }

    // Topmost box shape under a world point (for binding arrows).
    boxAt(p, except) {
      for (let i = this.data.items.length - 1; i >= 0; i -= 1) {
        const it = this.data.items[i];
        if (it.id !== except && BOX.has(it.type) && p.x >= it.x && p.x <= it.x + it.w && p.y >= it.y && p.y <= it.y + it.h) return it;
      }
      return null;
    }

    // ---------- drawing ----------
    draw() {
      const v = this.view;
      this.world.setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.zoom})`);
      this.grid.setAttribute("transform", `translate(${v.x % (24 * v.zoom)} ${v.y % (24 * v.zoom)}) scale(${v.zoom})`);
      this.zoomLabel.textContent = `${Math.round(v.zoom * 100)}%`;
      this.world.replaceChildren(...this.data.items.map((it) => this.itemNode(it)));
      this.drawOverlay();
    }

    itemNode(it) {
      const g = svg("g", { "data-id": it.id, class: `bd-item bd-${it.type}` });
      if (it.type === "sticky") {
        g.appendChild(svg("rect", { x: it.x + 2, y: it.y + 4, width: it.w, height: it.h, class: "bd-shadow" }));
        g.appendChild(svg("rect", { x: it.x, y: it.y, width: it.w, height: it.h, fill: it.color, class: "bd-sticky-bg" }));
      } else if (it.type === "rect") {
        g.appendChild(svg("rect", { x: it.x, y: it.y, width: it.w, height: it.h, rx: 6, class: "bd-shape", stroke: it.color }));
      } else if (it.type === "ellipse") {
        g.appendChild(svg("ellipse", { cx: it.x + it.w / 2, cy: it.y + it.h / 2, rx: it.w / 2, ry: it.h / 2, class: "bd-shape", stroke: it.color }));
      } else if (it.type === "text") {
        g.appendChild(svg("rect", { x: it.x, y: it.y, width: it.w, height: it.h, class: "bd-hit" }));
      } else if (it.type === "arrow") {
        const [a, b] = this.arrowEnds(it);
        g.appendChild(svg("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "bd-hitline" }));
        g.appendChild(svg("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "bd-arrow", stroke: it.color, "marker-end": "url(#bd-head)" }));
      } else if (it.type === "pen") {
        const d = it.points.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
        g.appendChild(svg("path", { d, class: "bd-hitline" }));
        g.appendChild(svg("path", { d, class: "bd-pen", stroke: it.color }));
      }
      if (BOX.has(it.type) && it.text && this.editing !== it.id) {
        const fo = svg("foreignObject", { x: it.x, y: it.y, width: it.w, height: it.h });
        const div = document.createElement("div");
        div.className = `bd-label bd-label-${it.type}`;
        div.textContent = it.text;
        if (it.type === "text") div.style.color = it.color;
        fo.appendChild(div);
        g.appendChild(fo);
      }
      return g;
    }

    drawOverlay() {
      const z = this.view.zoom;
      const kids = [];
      const items = this.selectedItems();
      for (const it of items) {
        const b = this.bounds(it);
        kids.push(svg("rect", { x: b.x - 4 / z, y: b.y - 4 / z, width: b.w + 8 / z, height: b.h + 8 / z, class: "bd-selbox", "stroke-width": 1.5 / z }));
      }
      if (items.length === 1 && BOX.has(items[0].type)) {
        const b = this.bounds(items[0]);
        kids.push(svg("rect", { x: b.x + b.w - 5 / z, y: b.y + b.h - 5 / z, width: 10 / z, height: 10 / z, class: "bd-handle", "stroke-width": 1.5 / z, "data-handle": "se" }));
      }
      if (this.drag && this.drag.kind === "marquee") {
        const m = this.drag;
        kids.push(svg("rect", { x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1), width: Math.abs(m.x1 - m.x0), height: Math.abs(m.y1 - m.y0), class: "bd-marquee", "stroke-width": 1 / z }));
      }
      const v = this.view;
      this.overlay.setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.zoom})`);
      this.overlay.replaceChildren(...kids);
    }

    // ---------- view ----------
    zoomAt(factor, sx, sy) {
      const v = this.view;
      const z = Math.max(0.1, Math.min(4, v.zoom * factor));
      const k = z / v.zoom;
      v.x = sx - (sx - v.x) * k;
      v.y = sy - (sy - v.y) * k;
      v.zoom = z;
      this.draw();
      this.saveView();
    }
    zoomBy(f) {
      const r = this.svg.getBoundingClientRect();
      this.zoomAt(f, r.width / 2, r.height / 2);
    }
    center() {
      const r = this.svg.getBoundingClientRect();
      this.data.view = { x: r.width / 2, y: r.height / 2, zoom: 1 };
      this.draw();
    }
    fit() {
      if (!this.data.items.length) return this.center();
      const bs = this.data.items.map((i) => this.bounds(i));
      const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
      const x1 = Math.max(...bs.map((b) => b.x + b.w)), y1 = Math.max(...bs.map((b) => b.y + b.h));
      const r = this.svg.getBoundingClientRect();
      const z = Math.max(0.1, Math.min(2, Math.min((r.width - 120) / Math.max(1, x1 - x0), (r.height - 120) / Math.max(1, y1 - y0))));
      this.data.view = { zoom: z, x: r.width / 2 - ((x0 + x1) / 2) * z, y: r.height / 2 - ((y0 + y1) / 2) * z };
      this.draw();
      this.saveView();
    }
    // The view is saved too (where you left off), but not as an undo step.
    saveView() {
      clearTimeout(this.viewTimer);
      this.viewTimer = setTimeout(() => {
        if (this.saveState === "Saved") { this.saveState = "view"; this.flush(); }
      }, 800);
    }

    // ---------- create ----------
    add(item) {
      this.snapshot();
      const it = { id: uid(), ...item };
      this.data.items.push(it);
      this.sel = new Set([it.id]);
      this.changed();
      return it;
    }

    // ---------- text editing ----------
    edit(it) {
      if (!BOX.has(it.type)) return;
      this.endEdit();
      this.editing = it.id;
      this.draw();
      const r = this.svg.getBoundingClientRect();
      const sr = this.stage.getBoundingClientRect();
      const z = this.view.zoom;
      const ta = h("textarea", { class: `bd-editor bd-label-${it.type}`, spellcheck: "true" });
      ta.value = it.text || "";
      Object.assign(ta.style, {
        left: `${r.left - sr.left + this.view.x + it.x * z}px`,
        top: `${r.top - sr.top + this.view.y + it.y * z}px`,
        width: `${it.w * z}px`,
        height: `${it.h * z}px`,
        fontSize: `${14 * z}px`,
        background: it.type === "sticky" ? it.color : "transparent",
        color: it.type === "sticky" ? "#1a1a1a" : it.type === "text" ? it.color : "var(--text)",
      });
      const before = it.text || "";
      ta.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ta.blur(); }
      });
      ta.addEventListener("input", () => {
        if (it.type === "text") {
          ta.style.height = "auto";
          ta.style.height = `${Math.max(it.h * z, ta.scrollHeight)}px`;
        }
      });
      ta.addEventListener("blur", () => {
        const text = ta.value;
        if (text !== before) {
          this.snapshot();
          it.text = text;
          if (it.type === "text") it.h = Math.max(28, Math.ceil(ta.scrollHeight / z));
        }
        this.editor = null;
        ta.remove();
        this.editing = null;
        if (it.type === "text" && !text.trim()) {
          this.data.items = this.data.items.filter((x) => x !== it);
          this.sel.delete(it.id);
        }
        this.changed();
        this.stage.focus({ preventScroll: true });
      });
      this.editor = ta;
      this.stage.appendChild(ta);
      ta.focus();
      ta.select();
    }
    endEdit() {
      if (this.editor) this.editor.blur();
    }

    // ---------- input ----------
    bind() {
      const st = this.stage;
      st.addEventListener("wheel", (e) => {
        e.preventDefault();
        const r = this.svg.getBoundingClientRect();
        if (e.ctrlKey || e.metaKey) this.zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
        else {
          this.view.x -= e.deltaX;
          this.view.y -= e.deltaY;
          this.draw();
          this.saveView();
        }
      }, { passive: false });

      st.addEventListener("pointerdown", (e) => this.down(e));
      window.addEventListener("pointermove", (e) => this.move(e));
      window.addEventListener("pointerup", (e) => this.up(e));
      st.addEventListener("dblclick", (e) => {
        if (e.target.closest(".bd-tools, .bd-palette")) return;
        const it = this.hitItem(e);
        if (it) return this.edit(it);
        const p = this.toWorld(e);
        this.edit(this.add({ type: "sticky", x: p.x - 90, y: p.y - 90, w: 180, h: 180, color: this.color, text: "" }));
      });
      st.addEventListener("paste", (e) => {
        if (this.editing) return;
        const text = e.clipboardData && e.clipboardData.getData("text/plain");
        if (text && text.trim()) {
          e.preventDefault();
          const r = this.svg.getBoundingClientRect();
          const p = this.toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
          this.add({ type: "sticky", x: p.x - 90, y: p.y - 90, w: 180, h: 180, color: this.color, text: text.slice(0, 4000) });
        }
      });
      st.addEventListener("keydown", (e) => this.key(e));
      st.addEventListener("keyup", (e) => { if (e.code === "Space") { this.space = false; st.classList.remove("bd-panning"); } });
      // Save before the window goes.
      window.addEventListener("beforeunload", () => this.flush());
    }

    key(e) {
      if (this.editing || !this.stage.contains(e.target) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.code === "Space") { this.space = true; this.stage.classList.add("bd-panning"); e.preventDefault(); return; }
      if (mod && window.DeskPages.key(e) === "z") { e.preventDefault(); this.undoStep(!e.shiftKey); return; }
      if (mod && window.DeskPages.key(e) === "y") { e.preventDefault(); this.undoStep(false); return; }
      if (mod && window.DeskPages.key(e) === "a") { e.preventDefault(); this.sel = new Set(this.data.items.map((i) => i.id)); this.draw(); return; }
      if (mod && window.DeskPages.key(e) === "d") {
        e.preventDefault();
        const items = this.selectedItems();
        if (!items.length) return;
        this.snapshot();
        const copies = items.map((it) => {
          const c = clone(it);
          c.id = uid();
          if (BOX.has(c.type)) { c.x += 24; c.y += 24; }
          else if (c.type === "pen") c.points = c.points.map((p) => [p[0] + 24, p[1] + 24]);
          else {
            // A copied arrow is free-standing, at the same place as the original plus the offset.
            const [a, b] = this.arrowEnds(it);
            c.start = { x: a[0] + 24, y: a[1] + 24 };
            c.end = { x: b[0] + 24, y: b[1] + 24 };
          }
          return c;
        });
        this.data.items.push(...copies);
        this.sel = new Set(copies.map((c) => c.id));
        this.changed();
        return;
      }
      if (mod && (window.DeskPages.key(e) === "=" || window.DeskPages.key(e) === "+")) { e.preventDefault(); this.zoomBy(1.2); return; }
      if (mod && window.DeskPages.key(e) === "-") { e.preventDefault(); this.zoomBy(1 / 1.2); return; }
      if (mod && window.DeskPages.key(e) === "0") { e.preventDefault(); this.fit(); return; }
      if ((e.key === "Backspace" || e.key === "Delete") && this.sel.size) {
        e.preventDefault();
        this.deleteSelected();
        return;
      }
      if (e.key === "Enter" && this.sel.size === 1) { e.preventDefault(); this.edit(this.selectedItems()[0]); return; }
      if (e.key === "Escape") { this.sel.clear(); this.setTool("select"); return; }
      if (e.key.startsWith("Arrow") && this.sel.size) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        this.snapshot();
        this.moveItems(this.selectedItems(), dx, dy);
        this.changed();
        return;
      }
      if (!mod && !e.altKey) {
        const t = TOOLS.find((x) => x[1].toLowerCase() === window.DeskPages.key(e));
        if (t) { this.setTool(t[0]); e.preventDefault(); }
      }
    }

    deleteSelected() {
      if (!this.sel.size) return;
      this.snapshot();
      const gone = new Set(this.sel);
      // Arrows bound to a deleted shape stay where they were, free-standing.
      for (const a of this.data.items.filter((i) => i.type === "arrow" && !gone.has(i.id))) {
        const ends = this.arrowEnds(a);
        ["start", "end"].forEach((end, k) => {
          if (a[end].id && gone.has(a[end].id)) a[end] = { x: ends[k][0], y: ends[k][1] };
        });
      }
      this.data.items = this.data.items.filter((i) => !gone.has(i.id));
      this.sel.clear();
      this.renderTools();
      this.changed();
    }

    moveItems(items, dx, dy) {
      for (const it of items) {
        if (BOX.has(it.type)) { it.x += dx; it.y += dy; }
        else if (it.type === "pen") it.points = it.points.map((p) => [p[0] + dx, p[1] + dy]);
        else if (it.type === "arrow") {
          for (const end of ["start", "end"]) if (!it[end].id) { it[end].x += dx; it[end].y += dy; }
        }
      }
    }

    down(e) {
      if (e.target.closest(".bd-tools, .bd-palette, .bd-editor")) return;
      if (e.button === 2) return;
      this.endEdit();
      this.stage.focus({ preventScroll: true });
      const p = this.toWorld(e);
      const base = { sx: e.clientX, sy: e.clientY, vx: this.view.x, vy: this.view.y, moved: false };
      if (e.button === 1 || this.space || this.tool === "hand") {
        this.drag = { ...base, kind: "pan" };
        this.stage.classList.add("bd-panning");
        return;
      }
      if (this.tool === "select") {
        if (e.target.getAttribute && e.target.getAttribute("data-handle")) {
          const it = this.selectedItems()[0];
          this.snapshot();
          this.drag = { ...base, kind: "resize", it, w0: it.w, h0: it.h, p0: p };
          return;
        }
        const it = this.hitItem(e);
        if (it) {
          if (e.shiftKey) {
            if (this.sel.has(it.id)) this.sel.delete(it.id);
            else this.sel.add(it.id);
          } else if (!this.sel.has(it.id)) this.sel = new Set([it.id]);
          this.snapshot();
          this.drag = { ...base, kind: "move", last: p, snap: true };
          this.renderTools();
          this.draw();
          return;
        }
        if (!e.shiftKey) this.sel.clear();
        this.drag = { ...base, kind: "marquee", x0: p.x, y0: p.y, x1: p.x, y1: p.y, keep: new Set(this.sel) };
        this.renderTools();
        this.draw();
        return;
      }
      if (this.tool === "sticky" || this.tool === "text") {
        const it = this.tool === "sticky"
          ? this.add({ type: "sticky", x: p.x - 90, y: p.y - 90, w: 180, h: 180, color: this.color, text: "" })
          : this.add({ type: "text", x: p.x, y: p.y - 14, w: 240, h: 28, color: this.ink, text: "" });
        this.setTool("select");
        this.sel = new Set([it.id]);
        this.edit(it);
        return;
      }
      if (this.tool === "rect" || this.tool === "ellipse") {
        const it = this.add({ type: this.tool, x: p.x, y: p.y, w: 1, h: 1, color: this.ink, text: "" });
        this.drag = { ...base, kind: "shape", it, x0: p.x, y0: p.y };
        return;
      }
      if (this.tool === "arrow") {
        const from = this.boxAt(p);
        const it = this.add({ type: "arrow", start: from ? { id: from.id } : { x: p.x, y: p.y }, end: { x: p.x, y: p.y }, color: this.ink });
        this.drag = { ...base, kind: "arrow", it };
        return;
      }
      if (this.tool === "pen") {
        const it = this.add({ type: "pen", points: [[p.x, p.y]], color: this.ink });
        this.drag = { ...base, kind: "pen", it };
      }
    }

    move(e) {
      const d = this.drag;
      if (!d) return;
      if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 2) d.moved = true;
      const p = this.toWorld(e);
      if (d.kind === "pan") {
        this.view.x = d.vx + (e.clientX - d.sx);
        this.view.y = d.vy + (e.clientY - d.sy);
        this.draw();
      } else if (d.kind === "move") {
        this.moveItems(this.selectedItems(), p.x - d.last.x, p.y - d.last.y);
        d.last = p;
        this.draw();
      } else if (d.kind === "resize") {
        d.it.w = Math.max(24, d.w0 + (p.x - d.p0.x));
        d.it.h = Math.max(20, d.h0 + (p.y - d.p0.y));
        if (e.shiftKey && d.it.type !== "text") d.it.h = d.it.w;
        this.draw();
      } else if (d.kind === "marquee") {
        d.x1 = p.x;
        d.y1 = p.y;
        const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        this.sel = new Set(d.keep);
        for (const it of this.data.items) {
          const b = this.bounds(it);
          if (b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1) this.sel.add(it.id);
        }
        this.drawOverlay();
      } else if (d.kind === "shape") {
        const it = d.it;
        it.x = Math.min(d.x0, p.x);
        it.y = Math.min(d.y0, p.y);
        it.w = Math.max(1, Math.abs(p.x - d.x0));
        it.h = Math.max(1, Math.abs(p.y - d.y0));
        if (e.shiftKey) it.h = it.w;
        this.draw();
      } else if (d.kind === "arrow") {
        const to = this.boxAt(p, d.it.start.id);
        d.it.end = to ? { id: to.id } : { x: p.x, y: p.y };
        this.draw();
      } else if (d.kind === "pen") {
        const pts = d.it.points;
        const last = pts[pts.length - 1];
        if (Math.hypot(p.x - last[0], p.y - last[1]) * this.view.zoom > 1.5) pts.push([p.x, p.y]);
        this.draw();
      }
    }

    up() {
      const d = this.drag;
      if (!d) return;
      // A click redraws the item under the mouse, and the browser then drops focus to the page:
      // put it back on the board, or ⌫ / arrows / shortcuts go nowhere.
      requestAnimationFrame(() => { if (!this.editing && this.stage.isConnected) this.stage.focus({ preventScroll: true }); });
      this.drag = null;
      this.stage.classList.toggle("bd-panning", this.space);
      if (d.kind === "pan") { this.saveView(); return; }
      if (d.kind === "move" && !d.moved) { this.undo.pop(); this.draw(); return; }
      if (d.kind === "marquee") { this.draw(); this.renderTools(); return; }
      if (d.kind === "shape" && !d.moved) {
        d.it.x -= 80; d.it.y -= 50; d.it.w = 160; d.it.h = 100;
      }
      if (d.kind === "arrow" && !d.moved) {
        this.data.items = this.data.items.filter((i) => i !== d.it);
        this.undo.pop();
        this.sel.clear();
        this.draw();
        return;
      }
      if (d.kind === "shape" || d.kind === "arrow" || d.kind === "pen") this.setTool("select");
      this.changed();
    }
  }

  window.DeskBoard = Board;
  window.DeskPages.register({
    id: "board",
    section: "Create",
    title: "Board",
    subtitle: "Stickies, shapes, arrows and a pen on an endless canvas. Saved as you draw.",
    icon: { color: "linear-gradient(180deg,#bf8cff,#8e5cf7)", path: "M4 4h9v7H4zM15 4h5v4h-5zM15 10h5v10h-5zM4 13h9v7H4z" },
    full: true,
    create: (api) => {
      const board = new Board(api);
      board.leave = () => board.flush();
      return board;
    },
  });
})();
