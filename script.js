const CONFIG = {
    name: "Ka",
    specialDay: { month: 1, day: 27 },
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
    { id: "pop",   label: "Pop",   dot: "linear-gradient(135deg,#ff5c8a,#2f6fdb)", s: 1.5, c: 1.15 }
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

$("booth-name").textContent = CONFIG.name;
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
        if (source && source !== "video") drawFrame();
    });
    filtersEl.append(b);
});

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

function drawFrame() { paint(pctx, preview.width, preview.height, current); }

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
    if (source === "video") {
        for (const n of [3, 2, 1]) {
            $("count").innerHTML = "";
            const s = document.createElement("span"); s.textContent = n;
            $("count").append(s);
            await sleep(1000);
        }
        $("count").innerHTML = "";
    }
    const fl = $("flash"); fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go");
    await makePrint();
    busy = false; $("shutter").disabled = false;
    if (isSpecialDay()) {
        show("developing");
        await sleep(reduced ? 600 : 1800);
        go("surprise");
    } else {
        go("photo");
    }
});

function formatDate(d) {
    return d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

async function makePrint() {
    const PW = 960, PH = 1200;
    const photo = document.createElement("canvas"); photo.width = PW; photo.height = PH;
    paint(photo.getContext("2d", CTX_OPTS), PW, PH, current);

    // Polaroid frame
    try { await document.fonts.ready; } catch (e) {}
    const M = 60, CAP = 250, W = PW + M*2, H = PH + M + CAP;
    const out = document.createElement("canvas"); out.width = W; out.height = H;
    const o = out.getContext("2d");
    o.fillStyle = "#FFFFFF"; o.fillRect(0, 0, W, H);
    o.drawImage(photo, M, M);
    o.fillStyle = "#2F6FDB"; o.fillRect(M, M + PH + 40, 46, 6);   // small blue accent line
    o.fillStyle = "#0E2A4D";
    o.font = '600 84px Caveat, "Bradley Hand", cursive';
    o.textBaseline = "alphabetic";
    const special = isSpecialDay();
    o.fillText(special ? "Happy Birthday, " + CONFIG.name + "!" : CONFIG.name + " ♡", M, M + PH + 140);
    o.fillStyle = "#5A7394";
    o.font = '500 30px Outfit, system-ui, sans-serif';
    o.fillText(formatDate(new Date()).toUpperCase(), M, M + PH + 200);

    photoBlob = await new Promise(r => out.toBlob(r, "image/jpeg", 0.92));
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = URL.createObjectURL(photoBlob);
    $("print-photo").src = photoURL;
    $("print-surprise").src = photoURL;
    try { localStorage.setItem("booth-photo", out.toDataURL("image/jpeg", 0.85)); } catch (e) {}
}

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
const views = ["booth", "photo", "developing", "surprise"];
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
    else if (h === "photo" && restoreSaved()) show("photo");
    else show("booth");
}
addEventListener("hashchange", route);
route();
startCamera();
