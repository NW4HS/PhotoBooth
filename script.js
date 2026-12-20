const CONFIG = {
    name: "Halo",
    text: "ka naman",
    text2: "Aba",
    specialDay: { month: 1, day: 27 },   // January 27
    from: "Me",
    message: ["Ginawa ko to kasi may time ako"]
};

/* Filters
   Each filter is written once. In modern browsers the canvas filter API
   (ctx.filter, same syntax as CSS `filter`) applies it on the GPU, and the
   colour tint is a soft-light overlay. Older browsers fall back to the
   per-pixel loop in applyFilter(). */
const FILTERS = [
    { id: "original", label: "Original", dot: "linear-gradient(135deg,#f3d1b8,#9bb7d4)" },
    { id: "sky",   label: "Sky",   dot: "#8EC1FF", s: 1.1, c: 1.05, br: 1.05, tint: [90,150,255], ta: .2 },
    { id: "ocean", label: "Ocean", dot: "#2C5DB8", s: .9, c: 1.1, tint: [40,90,200], ta: .35 },
    { id: "moon",  label: "Moonlight", dot: "#A9BFEA", gray: .7, c: 1.05, tint: [120,160,255], ta: .35 },
    { id: "mono",  label: "Mono",  dot: "#777", gray: 1, c: 1.12 },
    { id: "soft",  label: "Soft glow", dot: "#F6D9E4", br: 1.12, c: .9, s: .9, tint: [255,220,235], ta: .12 },
    { id: "vintage", label: "Vintage", dot: "#C9A27A", sepia: .5, c: .95, br: 1.05, s: .9 },
    { id: "pop",   label: "Pop",   dot: "linear-gradient(135deg,#ff5c8a,#2f6fdb)", s: 1.5, c: 1.15 },
    { id: "cool",  label: "Cool",  dot: "#7DB4FF", s: 1.1, c: 1.05, tint: [120,180,255], ta: .25 },
    { id: "frost", label: "Frost", dot: "#C4E2FF", gray: .3, br: 1.1, c: 1.05, tint: [180,220,255], ta: .3 },
    { id: "midnight", label: "Midnight", dot: "#1B2F66", br: .8, c: 1.2, s: .9, tint: [20,40,120], ta: .4 },
    { id: "dream", label: "Dreamy", dot: "#CDB8FF", br: 1.1, c: .9, s: 1.2, tint: [200,180,255], ta: .18 },
    { id: "noir",  label: "Noir",  dot: "#222", gray: 1, c: 1.4, br: .9 },
    { id: "fade",  label: "Fade",  dot: "#D9DEE6", c: .85, br: 1.1, s: .8 },
    { id: "warm",  label: "Warm",  dot: "#F2B880", sepia: .25, s: 1.3, br: 1.03, tint: [255,190,120], ta: .15 },
    { id: "sunset", label: "Sunset", dot: "linear-gradient(135deg,#ff9a5a,#ff5c8a)", s: 1.4, c: 1.1, tint: [255,140,90], ta: .25 },
    { id: "film",  label: "Old film", dot: "#A88B6A", sepia: .8, c: 1.15, br: .95, s: .7 },
    { id: "drama", label: "Drama", dot: "#3A4A63", c: 1.35, s: 1.2, br: .95 }
];

// Turn each filter into a CSS filter string, in the same order the pixel loop uses
FILTERS.forEach(f => {
    const parts = [];
    if (f.gray) parts.push(`grayscale(${f.gray})`);
    if (f.sepia) parts.push(`sepia(${f.sepia})`);
    if (f.s && f.s !== 1) parts.push(`saturate(${f.s})`);
    if (f.c && f.c !== 1) parts.push(`contrast(${f.c})`);
    if (f.br && f.br !== 1) parts.push(`brightness(${f.br})`);
    f.css = parts.join(" ") || "none";
});

// Feature test: does this browser really apply ctx.filter? (Older Safari ignores it.)
const HAS_CTX_FILTER = (() => {
    try {
        const c = document.createElement("canvas"); c.width = c.height = 1;
        const x = c.getContext("2d");
        if (!("filter" in x)) return false;
        x.filter = "grayscale(1)";
        x.fillStyle = "#f00"; x.fillRect(0, 0, 1, 1);
        const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
        return Math.abs(r - g) < 10 && Math.abs(r - b) < 10;
    } catch (e) { return false; }
})();

let current = FILTERS[0];

/* Layouts: how many photos are taken and how they are arranged.
   cw = width of one photo cell, aspect = cell width / height, gap = space between cells */
const LAYOUTS = [
    { id: "single", label: "1 Photo",  n: 1, cols: 1, rows: 1, cw: 960, aspect: 0.8,  gap: 0 },
    { id: "duo",    label: "2 Photos", n: 2, cols: 2, rows: 1, cw: 440, aspect: 0.8,  gap: 16 },
    { id: "strip3", label: "3 Strip",  n: 3, cols: 1, rows: 3, cw: 560, aspect: 1.25, gap: 16 },
    { id: "strip4", label: "4 Strip",  n: 4, cols: 1, rows: 4, cw: 520, aspect: 1.25, gap: 16 },
    { id: "grid4",  label: "4 Grid",   n: 4, cols: 2, rows: 2, cw: 440, aspect: 0.8,  gap: 16 },
    { id: "grid6",  label: "6 Grid",   n: 6, cols: 2, rows: 3, cw: 400, aspect: 0.8,  gap: 16 },
    { id: "grid9",  label: "9 Grid",   n: 9, cols: 3, rows: 3, cw: 300, aspect: 0.8,  gap: 12 }
];
LAYOUTS.forEach(L => {
    L.ch = Math.round(L.cw / L.aspect);
    L.bw = L.cols * L.cw + (L.cols - 1) * L.gap;
    L.bh = L.rows * L.ch + (L.rows - 1) * L.gap;
});
let layout = LAYOUTS[0];

// Fallback: manual per-pixel version of the same filters
function applyFilter(d, f) {
    if (f.id === "original") return;
    const br = f.br ?? 1, c = f.c ?? 1, s = f.s ?? 1, gray = f.gray ?? 0, sepia = f.sepia ?? 0;
    const ta = f.ta ?? 0, t = f.tint || [128, 128, 128];
    const tr = (t[0]-128)*ta, tg = (t[1]-128)*ta, tb = (t[2]-128)*ta;

    for (let i = 0; i < d.length; i += 4) {
        let r = d[i], g = d[i+1], b = d[i+2], l;
        if (gray) { l = .299*r + .587*g + .114*b; r += (l-r)*gray; g += (l-g)*gray; b += (l-b)*gray; }
        if (sepia) {
            const sr = .393*r + .769*g + .189*b, sg = .349*r + .686*g + .168*b, sb = .272*r + .534*g + .131*b;
            r += (sr-r)*sepia; g += (sg-g)*sepia; b += (sb-b)*sepia;
        }
        if (s !== 1) { l = .2126*r + .7152*g + .0722*b; r = l + (r-l)*s; g = l + (g-l)*s; b = l + (b-l)*s; }
        if (c !== 1) { r = (r-128)*c + 128; g = (g-128)*c + 128; b = (b-128)*c + 128; }
        if (br !== 1) { r *= br; g *= br; b *= br; }
        d[i] = r + tr; d[i+1] = g + tg; d[i+2] = b + tb;
    }
}

/* Elements */
const $ = id => document.getElementById(id);
const CTX_OPTS = HAS_CTX_FILTER ? {} : { willReadFrequently: true };
const preview = $("preview"), pctx = preview.getContext("2d", CTX_OPTS);
const video = document.createElement("video");
video.playsInline = true; video.muted = true;
video.setAttribute("playsinline", "");
let source = null;          // "video" or an <img>
let fileURL = null;
let photoBlob = null, photoURL = null;
let busy = false;

$("booth-text").textContent = CONFIG.text;
$("surprise-name").textContent = CONFIG.name;

/* Filter chips */
const filtersEl = $("filters");
FILTERS.forEach(f => {
    const b = document.createElement("button");
    b.className = "chip"; b.type = "button"; b.id = "filter-" + f.id;
    b.setAttribute("aria-pressed", f === current ? "true" : "false");
    const dot = document.createElement("i"); dot.style.background = f.dot;
    b.append(dot, document.createTextNode(f.label));
    b.addEventListener("click", () => {
        current = f;
        filtersEl.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        b.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest", inline: "center" });
        if (source && source !== "video") drawFrame();
    });
    filtersEl.append(b);
});

// Let a normal mouse wheel scroll the filter row sideways
filtersEl.addEventListener("wheel", e => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = filtersEl.scrollWidth - filtersEl.clientWidth;
    if (max <= 0) return;
    e.preventDefault();
    filtersEl.scrollLeft += e.deltaY;
}, { passive: false });

/* Drawing */
function drawCover(ctx, src, sw, sh, w, h, mirror) {
    const target = w / h, ratio = sw / sh;
    let cw = sw, ch = sh, cx = 0, cy = 0;
    if (ratio > target) { cw = sh * target; cx = (sw - cw) / 2; }
    else { ch = sw / target; cy = (sh - ch) / 2; }
    ctx.save();
    if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(src, cx, cy, cw, ch, 0, 0, w, h);
    ctx.restore();
}

// Draw the source with the chosen filter into ctx
function paint(ctx, w, h, f) {
    let src, sw, sh, mirror;
    if (source === "video") {
        if (video.readyState < 2) return false;
        src = video; sw = video.videoWidth; sh = video.videoHeight; mirror = true;
    } else if (source) {
        src = source; sw = source.naturalWidth; sh = source.naturalHeight; mirror = false;
    } else return false;

    if (HAS_CTX_FILTER) {
        ctx.filter = f.css;
        drawCover(ctx, src, sw, sh, w, h, mirror);
        ctx.filter = "none";
        if (f.tint && f.ta) {
            ctx.save();
            ctx.globalCompositeOperation = "soft-light";
            ctx.globalAlpha = Math.min(1, f.ta * 2);
            ctx.fillStyle = `rgb(${f.tint.join(",")})`;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }
    } else {
        drawCover(ctx, src, sw, sh, w, h, mirror);
        if (f.id !== "original") {
            const img = ctx.getImageData(0, 0, w, h);
            applyFilter(img.data, f);
            ctx.putImageData(img, 0, 0);
        }
    }
    return true;
}

function drawFrame() {
    if (!paint(pctx, preview.width, preview.height, current)) return;
    // Dim the parts that will be cropped out of wide layouts (strips)
    if (layout.aspect > 0.8) {
        const vh = preview.width / layout.aspect, band = (preview.height - vh) / 2;
        pctx.fillStyle = "rgba(14, 42, 77, .55)";
        pctx.fillRect(0, 0, preview.width, band);
        pctx.fillRect(0, preview.height - band, preview.width, band);
    }
}

function loop() {
    if (source === "video") drawFrame();
    requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* Camera */
async function startCamera() {
    try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera api");
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1600 } }, audio: false
        });
        video.srcObject = stream;
        await video.play();
        source = "video";
        $("stage-msg").hidden = true;
        $("shutter").disabled = false;
        $("shutter").setAttribute("aria-label", "Take photo");
    } catch (e) {
        $("stage-text").textContent = "The live camera isn't available. Tap below to snap a selfie or pick one from your photos.";
        $("pick-btn").hidden = false;
    }
}

function loadFile(file) {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
        source = img;
        if (video.srcObject) { video.srcObject.getTracks().forEach(t => t.stop()); video.srcObject = null; }
        $("stage-msg").hidden = true;
        $("shutter").disabled = false;
        $("shutter").setAttribute("aria-label", "Use this photo");
        drawFrame();
    };
    img.onerror = () => {
        $("stage-msg").hidden = false;
        $("stage-text").textContent = "Couldn't open that photo. Try another one.";
    };
    if (fileURL) URL.revokeObjectURL(fileURL);
    fileURL = URL.createObjectURL(file);
    img.src = fileURL;
}
function onPick(e) {
    loadFile(e.target.files[0]);
    e.target.value = "";   // lets the same photo be picked again
}
$("file-cam").addEventListener("change", onPick);
$("file-pick").addEventListener("change", onPick);
$("upload-label").addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file-pick").click(); }
});

/* Capture */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

$("shutter").addEventListener("click", async () => {
    if (busy || !source) return;
    busy = true; $("shutter").disabled = true;
    const L = layout, label = $("shot-label");
    shots = [];
    const flash = () => { const fl = $("flash"); fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go"); };
    try {
        if (source === "video") {
            for (let i = 0; i < L.n; i++) {
                label.textContent = L.n > 1 ? `Photo ${i + 1} of ${L.n}` : "";
                for (let n = i === 0 ? 3 : 2; n >= 1; n--) {
                    $("count").innerHTML = "";
                    const s = document.createElement("span"); s.textContent = n;
                    $("count").append(s);
                    await sleep(1000);
                }
                $("count").innerHTML = "";
                flash();
                shots.push(snap());
                if (i < L.n - 1) await sleep(600);
            }
        } else {
            // A chosen photo fills every spot in the layout
            flash();
            const s = snap();
            for (let i = 0; i < L.n; i++) shots.push(s);
        }
    } finally {
        label.textContent = "";
    }
    composeBase(L);
    busy = false; $("shutter").disabled = false;
    go("edit");
});

function formatDate(d) {
    return d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

async function makePrint() {
    const photo = document.createElement("canvas"); photo.width = BW; photo.height = BH;
    const pc = photo.getContext("2d");
    pc.drawImage(base, 0, 0);
    drawItems(pc, BW, BH, false);

    // Polaroid frame
    try { await document.fonts.ready; } catch (e) {}
    const M = 60, CAP = 250, W = BW + M*2, H = BH + M + CAP;
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    const o = out.getContext("2d");
    o.fillStyle = frame.bg; o.fillRect(0, 0, W, H);
    o.drawImage(photo, M, M);
    o.fillStyle = frame.accent; o.fillRect(M, M + BH + 40, 46, 6);   // small accent line
    o.fillStyle = frame.ink;
    o.textBaseline = "alphabetic";
    const special = isSpecialDay();
    const caption = special ? "Happy Birthday, " + CONFIG.name + "!" : CONFIG.text2 + " ♡";
    let fs = 84;   // shrink the caption to fit narrow layouts like strips
    o.font = `600 ${fs}px Caveat, "Bradley Hand", cursive`;
    while (o.measureText(caption).width > BW && fs > 28) { fs -= 2; o.font = `600 ${fs}px Caveat, "Bradley Hand", cursive`; }
    o.fillText(caption, M, M + BH + 140);
    o.fillStyle = frame.sub;
    o.font = '500 30px Outfit, system-ui, sans-serif';
    o.fillText(formatDate(new Date()).toUpperCase(), M, M + BH + 200);

    photoBlob = await new Promise(r => out.toBlob(r, "image/jpeg", 0.92));
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = URL.createObjectURL(photoBlob);
    $("print-photo").src = photoURL;
    $("print-surprise").src = photoURL;
    try { localStorage.setItem("booth-photo", out.toDataURL("image/jpeg", 0.85)); } catch (e) {}
}

/* Editor: stickers, text and frame colour after the photo is taken */
const SW = 960, SH = 1200;                 // size of each single shot
let BW = 960, BH = 1200;                   // size of the finished layout (set by the chosen layout)
const base = document.createElement("canvas"); base.width = BW; base.height = BH;
let hasBase = false;
let shots = [];

const FRAMES = [
    { id: "white", label: "White", bg: "#FFFFFF", accent: "#2F6FDB", ink: "#0E2A4D", sub: "#5A7394" },
    { id: "sky",   label: "Sky",   bg: "#CFE3FF", accent: "#2F6FDB", ink: "#0E2A4D", sub: "#3E5C86" },
    { id: "navy",  label: "Navy",  bg: "#0E2A4D", accent: "#8EC1FF", ink: "#FFFFFF", sub: "#8EC1FF" },
    { id: "sun",   label: "Sunshine", bg: "#F6D77A", accent: "#0E2A4D", ink: "#0E2A4D", sub: "#6B5A1E" }
];
const STICKERS = ["💙","✨","🎂","🎉","🎈","🎁","🥳","🌟","🦋","☁️","🌊","🐬","🫧","🎀","👑","😎","🕶️","🌸","🍰","🎶"];
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

let frame = FRAMES[0];
let items = [];          // { type: "emoji" | "text", v, x, y (0-1), size (fraction of width), rot (radians) }
let selected = null;
let drag = null;

const editCanvas = $("edit-canvas"), ec = editCanvas.getContext("2d");
let EW = 720, EH = 900;

// Take one filtered shot from the camera (or the chosen photo)
function snap() {
    const c = document.createElement("canvas"); c.width = SW; c.height = SH;
    paint(c.getContext("2d", CTX_OPTS), SW, SH, current);
    return c;
}

// Arrange the shots into the chosen layout
function composeBase(L) {
    BW = L.bw; BH = L.bh;
    base.width = BW; base.height = BH;
    const bc = base.getContext("2d");
    shots.forEach((s, k) => {
        const x = (k % L.cols) * (L.cw + L.gap), y = Math.floor(k / L.cols) * (L.ch + L.gap);
        bc.save(); bc.translate(x, y);
        drawCover(bc, s, SW, SH, L.cw, L.ch, false);
        bc.restore();
    });
    hasBase = true;
    items = []; selected = null;
    $("item-tools").hidden = true;
    EW = 720; EH = Math.round(EW * BH / BW);
    editCanvas.width = EW; editCanvas.height = EH;
    // keep tall layouts (strips) from becoming a huge page
    $("edit-stage").style.maxWidth = Math.round(Math.max(240, Math.min(460, 600 * BW / BH / 0.9))) + "px";
    setFrame(FRAMES[0]);
}

// Layout picker on the booth screen
const layoutsEl = $("layouts");
LAYOUTS.forEach(L => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "lay"; b.id = "layout-" + L.id;
    b.setAttribute("aria-pressed", L === layout ? "true" : "false");
    const mini = document.createElement("span"); mini.className = "mini";
    const asp = L.bw / L.bh, S = 52;
    mini.style.width = Math.max(18, asp >= 1 ? S : S * asp) + "px";
    mini.style.height = (asp >= 1 ? S / asp : S) + "px";
    mini.style.gridTemplateColumns = `repeat(${L.cols}, 1fr)`;
    mini.style.gridTemplateRows = `repeat(${L.rows}, 1fr)`;
    for (let i = 0; i < L.n; i++) mini.append(document.createElement("i"));
    const t = document.createElement("span"); t.textContent = L.label;
    b.append(mini, t);
    b.addEventListener("click", () => {
        if (busy) return;
        layout = L;
        layoutsEl.querySelectorAll(".lay").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
        b.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest", inline: "center" });
        if (source && source !== "video") drawFrame();
    });
    layoutsEl.append(b);
});

function itemFont(it, W) {
    const px = it.size * W;
    return it.type === "text" ? `600 ${px}px Caveat, "Bradley Hand", cursive` : `${px}px ${EMOJI_FONT}`;
}

function drawItems(ctx, W, H, showSel) {
    for (const it of items) {
        const px = it.size * W;
        ctx.save();
        ctx.translate(it.x * W, it.y * H);
        ctx.rotate(it.rot);
        ctx.font = itemFont(it, W);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        if (it.type === "text") {
            ctx.lineJoin = "round"; ctx.lineWidth = px * 0.14; ctx.strokeStyle = "#0E2A4D";
            ctx.strokeText(it.v, 0, 0);
            ctx.fillStyle = "#FFFFFF";
        }
        ctx.fillText(it.v, 0, 0);
        if (showSel && it === selected) {
            const w = ctx.measureText(it.v).width, h = px * 1.2;
            ctx.setLineDash([10, 7]); ctx.lineWidth = 3; ctx.strokeStyle = "#2F6FDB";
            ctx.strokeRect(-w / 2 - 10, -h / 2 - 6, w + 20, h + 12);
        }
        ctx.restore();
    }
}

function renderEdit() {
    ec.clearRect(0, 0, EW, EH);
    if (hasBase) ec.drawImage(base, 0, 0, EW, EH);
    drawItems(ec, EW, EH, true);
}

function select(it) {
    selected = it;
    $("item-tools").hidden = !it;
    renderEdit();
}

function hitTest(fx, fy) {
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const dx = (fx - it.x) * EW, dy = (fy - it.y) * EH;
        const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
        const lx = dx * c - dy * s, ly = dx * s + dy * c;
        ec.save(); ec.font = itemFont(it, EW);
        const w = ec.measureText(it.v).width; ec.restore();
        const h = it.size * EW * 1.2;
        if (Math.abs(lx) <= w / 2 + 12 && Math.abs(ly) <= h / 2 + 12) return it;
    }
    return null;
}

function pointer(e) {
    const r = editCanvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
}
editCanvas.addEventListener("pointerdown", e => {
    const p = pointer(e), it = hitTest(p.x, p.y);
    select(it);
    if (it) { drag = { dx: it.x - p.x, dy: it.y - p.y }; editCanvas.setPointerCapture(e.pointerId); }
});
editCanvas.addEventListener("pointermove", e => {
    if (!drag || !selected) return;
    const p = pointer(e);
    selected.x = Math.min(1, Math.max(0, p.x + drag.dx));
    selected.y = Math.min(1, Math.max(0, p.y + drag.dy));
    renderEdit();
});
const endDrag = () => { drag = null; };
editCanvas.addEventListener("pointerup", endDrag);
editCanvas.addEventListener("pointercancel", endDrag);

function addItem(type, v, size) {
    const it = { type, v, x: 0.35 + Math.random() * 0.3, y: 0.35 + Math.random() * 0.3, size, rot: 0 };
    items.push(it);
    select(it);
}

// Stickers
const stickerPanel = $("panel-stickers");
STICKERS.forEach(s => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "sticker"; b.textContent = s; b.setAttribute("aria-label", "Add " + s);
    b.addEventListener("click", () => addItem("emoji", s, 0.18));
    stickerPanel.append(b);
});

// Text
function addText() {
    const input = $("text-input"), v = input.value.trim();
    if (!v) return;
    addItem("text", v, 0.09);
    input.value = "";
}
$("text-add").addEventListener("click", addText);
$("text-input").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addText(); } });

// Frame colours
const framePanel = $("panel-frame");
function setFrame(f) {
    frame = f;
    framePanel.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x.dataset.id === f.id ? "true" : "false"));
    const st = $("edit-stage"); st.style.background = f.bg;
}
FRAMES.forEach(f => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.dataset.id = f.id;
    const dot = document.createElement("i"); dot.style.background = f.bg;
    b.append(dot, document.createTextNode(f.label));
    b.addEventListener("click", () => setFrame(f));
    framePanel.append(b);
});
setFrame(FRAMES[0]);

// Tabs
document.querySelectorAll("[data-tab]").forEach(t => t.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach(x => {
        const on = x === t;
        x.setAttribute("aria-selected", on ? "true" : "false");
        $("panel-" + x.dataset.tab).hidden = !on;
    });
}));

// Selected item tools
const clampSize = v => Math.min(0.6, Math.max(0.04, v));
$("tool-bigger").addEventListener("click", () => { if (selected) { selected.size = clampSize(selected.size * 1.15); renderEdit(); } });
$("tool-smaller").addEventListener("click", () => { if (selected) { selected.size = clampSize(selected.size / 1.15); renderEdit(); } });
$("tool-rotate").addEventListener("click", () => { if (selected) { selected.rot += Math.PI / 12; renderEdit(); } });
$("tool-delete").addEventListener("click", () => {
    if (!selected) return;
    items = items.filter(i => i !== selected);
    select(null);
});

// Finish
$("edit-done").addEventListener("click", async () => {
    const btn = $("edit-done"); btn.disabled = true;
    await makePrint();
    btn.disabled = false;
    if (isSpecialDay()) {
        show("developing");
        await sleep(reduced ? 600 : 1800);
        go("surprise");
    } else {
        go("photo");
    }
});
$("edit-retake").addEventListener("click", () => go(""));
if (document.fonts?.load) document.fonts.load('600 40px Caveat').then(renderEdit).catch(() => {});

/* Special day */
if (location.hash === "#preview-surprise") window.__preview = true;
function isSpecialDay() {
    if (window.__preview) return true;
    const n = new Date();
    return n.getMonth() + 1 === CONFIG.specialDay.month && n.getDate() === CONFIG.specialDay.day;
}

const letter = $("letter");
CONFIG.message.forEach(t => { const p = document.createElement("p"); p.textContent = t; letter.append(p); });
const sign = document.createElement("p"); sign.className = "sign"; sign.textContent = "with love, " + CONFIG.from;
letter.append(sign);
$("surprise-date").textContent = formatDate(new Date());

/* Downloads */
let dlPromise = null;
function getDownloads() {
    if (!dlPromise) dlPromise = window.claude?.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
    return dlPromise;
}
async function download(statusID) {
    if (!photoBlob) return;
    const status = $(statusID);
    const name = "photo-booth-" + new Date().toISOString().slice(0, 10) + ".jpg";
    const dl = await getDownloads();
    if (dl) {
        try { await dl.save({ filename: name, data: photoBlob }); status.textContent = "Saved to your device."; }
        catch (e) {
            status.textContent = e?.code === "declined" ? "" :
                "This view can't save files. Press and hold the photo to save it instead.";
        }
        return;
    }
    if (window.claude) { status.textContent = "Press and hold the photo to save it."; return; }
    const a = document.createElement("a");
    a.href = photoURL; a.download = name; document.body.append(a); a.click(); a.remove();
    status.textContent = "Downloaded.";
}
$("dl-photo").addEventListener("click", () => download("status-photo"));
$("dl-surprise").addEventListener("click", () => download("status-surprise"));

function again() {
    $("status-photo").textContent = ""; $("status-surprise").textContent = "";
    go("");
}
$("again-photo").addEventListener("click", again);
$("again-surprise").addEventListener("click", again);

/* Confetti */
function confetti() {
    if (reduced) return;
    const cv = $("confetti"); cv.hidden = false;
    const c = cv.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ["#2F6FDB", "#8EC1FF", "#FFFFFF", "#C8DDFB", "#F3C969", "#0E2A4D"];
    const bits = Array.from({ length: 160 }, () => ({
        x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * .6,
        w: 6 + Math.random() * 6, h: 8 + Math.random() * 10,
        vy: 2 + Math.random() * 3, vx: -1 + Math.random() * 2,
        r: Math.random() * Math.PI, vr: -.1 + Math.random() * .2,
        col: colors[(Math.random() * colors.length) | 0]
    }));
    const end = performance.now() + 5500;
    (function tick(t) {
        c.clearRect(0, 0, innerWidth, innerHeight);
        bits.forEach(b => {
            b.x += b.vx; b.y += b.vy; b.r += b.vr;
            c.save(); c.translate(b.x, b.y); c.rotate(b.r);
            c.fillStyle = b.col; c.strokeStyle = "rgba(14, 42, 77, .15)";
            c.fillRect(-b.w/2, -b.h/2, b.w, b.h); c.strokeRect(-b.w/2, -b.h/2, b.w, b.h);
            c.restore();
        });
        if (t < end) requestAnimationFrame(tick);
        else { c.clearRect(0, 0, innerWidth, innerHeight); cv.hidden = true; }
    })(performance.now());
}

/* Views */
const views = ["booth", "edit", "photo", "developing", "surprise"];
function show(name) {
    views.forEach(v => $("view-" + v).hidden = v !== name);
    window.scrollTo(0, 0);
}
// Navigate even when the hash is already the target (hashchange wouldn't fire)
function go(h) {
    if (location.hash.replace("#", "") === h) route();
    else location.hash = h;
}
function restoreSaved() {
    if (photoURL) return true;
    try {
        const d = localStorage.getItem("booth-photo");
        if (!d) return false;
        $("print-photo").src = d; $("print-surprise").src = d;
        fetch(d).then(r => r.blob()).then(b => { photoBlob = b; photoURL = URL.createObjectURL(b); });
        return true;
    } catch (e) { return false; }
}
function route() {
    const h = location.hash.replace("#", "");
    if (h === "surprise" && isSpecialDay() && restoreSaved()) { show("surprise"); confetti(); }
    else if (h === "edit" && hasBase) { show("edit"); renderEdit(); }
    else if (h === "photo" && restoreSaved()) show("photo");
    else show("booth");
}
addEventListener("hashchange", route);
route();
startCamera();
