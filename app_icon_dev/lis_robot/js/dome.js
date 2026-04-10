// Dome shape editor: base shapes, Catmull-Rom → cubic bezier, mask rasterization, draggable editor

const BASE_SHAPES = {
    circle: () => {
        const pts = [];
        for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
            pts.push({ x: 0.5 + Math.cos(a) * 0.42, y: 0.5 + Math.sin(a) * 0.42 });
        }
        return pts;
    },
    oval: () => {
        const pts = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
            pts.push({ x: 0.5 + Math.cos(a) * 0.38, y: 0.5 + Math.sin(a) * 0.45 });
        }
        return pts;
    },
    teardrop: () => {
        const pts = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
            const rBase = 0.4;
            // Narrower at top, wider at bottom
            const rMod = 1 + Math.sin(a) * 0.15;
            const xMod = Math.cos(a) > 0 ? 1 - Math.sin(a) * 0.2 : 1 - Math.sin(a) * 0.2;
            pts.push({
                x: 0.5 + Math.cos(a) * rBase * xMod,
                y: 0.48 + Math.sin(a) * rBase * rMod
            });
        }
        return pts;
    },
    egg: () => {
        const pts = [];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
            const rx = 0.36 - Math.sin(a) * 0.06; // narrower at top
            const ry = 0.44;
            pts.push({ x: 0.5 + Math.cos(a) * rx, y: 0.5 + Math.sin(a) * ry });
        }
        return pts;
    },
    roundedRect: () => {
        const w = 0.35, h = 0.42, r = 0.1;
        return [
            { x: 0.5 - w + r, y: 0.5 - h },
            { x: 0.5 + w - r, y: 0.5 - h },
            { x: 0.5 + w, y: 0.5 - h + r },
            { x: 0.5 + w, y: 0.5 + h - r },
            { x: 0.5 + w - r, y: 0.5 + h },
            { x: 0.5 - w + r, y: 0.5 + h },
            { x: 0.5 - w, y: 0.5 + h - r },
            { x: 0.5 - w, y: 0.5 - h + r }
        ];
    }
};

// Catmull-Rom → cubic bezier conversion for a closed curve
function catmullToBezier(points) {
    const n = points.length;
    const segments = [];
    for (let i = 0; i < n; i++) {
        const p0 = points[(i - 1 + n) % n];
        const p1 = points[i];
        const p2 = points[(i + 1) % n];
        const p3 = points[(i + 2) % n];
        segments.push({
            start: p1,
            cp1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
            cp2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
            end: p2
        });
    }
    return segments;
}

export class DomeEditor {
    constructor(overlayCanvas) {
        this.overlayCanvas = overlayCanvas;
        this.ctx = overlayCanvas.getContext('2d');
        this.maskCanvas = document.createElement('canvas');
        this.maskCtx = this.maskCanvas.getContext('2d');
        this.editMode = false;
        this.points = BASE_SHAPES.circle();
        this.scale = 1.0;
        this.dragging = -1;
        this.dirty = true;
        this.handleRadius = 7;

        this._onMouseDown = this._onMouseDown.bind(this);
        this._onMouseMove = this._onMouseMove.bind(this);
        this._onMouseUp = this._onMouseUp.bind(this);
        this._onTouchStart = this._onTouchStart.bind(this);
        this._onTouchMove = this._onTouchMove.bind(this);
        this._onTouchEnd = this._onTouchEnd.bind(this);

        overlayCanvas.addEventListener('mousedown', this._onMouseDown);
        window.addEventListener('mousemove', this._onMouseMove);
        window.addEventListener('mouseup', this._onMouseUp);
        overlayCanvas.addEventListener('touchstart', this._onTouchStart, { passive: false });
        window.addEventListener('touchmove', this._onTouchMove, { passive: false });
        window.addEventListener('touchend', this._onTouchEnd);
    }

    setShape(shapeName) {
        if (BASE_SHAPES[shapeName]) {
            this.points = BASE_SHAPES[shapeName]();
            this.dirty = true;
        }
    }

    setEditMode(enabled) {
        this.editMode = enabled;
        this.overlayCanvas.style.pointerEvents = enabled ? 'auto' : 'none';
        if (!enabled) {
            this.dragging = -1;
            this._clearOverlay();
        }
        this.dirty = true;
    }

    setScale(s) {
        this.scale = s;
        this.dirty = true;
    }

    // Returns the mask canvas if dirty, or null
    getMaskIfDirty() {
        if (!this.dirty) return null;
        this.dirty = false;
        this._renderMask();
        if (this.editMode) this._renderOverlay();
        return this.maskCanvas;
    }

    // Force re-render
    forceUpdate() {
        this.dirty = true;
    }

    getDomeCenter() {
        let cx = 0, cy = 0;
        for (const p of this.points) { cx += p.x; cy += p.y; }
        return { x: cx / this.points.length, y: cy / this.points.length };
    }

    getDomeRadius() {
        const c = this.getDomeCenter();
        let maxR = 0;
        for (const p of this.points) {
            const dx = p.x - c.x, dy = p.y - c.y;
            maxR = Math.max(maxR, Math.sqrt(dx * dx + dy * dy));
        }
        return maxR * this.scale;
    }

    // Test if a normalized (0–1) coordinate is inside the dome shape (any shape)
    isInside(nx, ny) {
        if (!this._domePath || !this._maskW) return true;
        return this.maskCtx.isPointInPath(this._domePath, nx * this._maskW, ny * this._maskH);
    }

    _getScaledPoints() {
        const center = this.getDomeCenter();
        return this.points.map(p => ({
            x: center.x + (p.x - center.x) * this.scale,
            y: center.y + (p.y - center.y) * this.scale
        }));
    }

    _renderMask() {
        const w = this.overlayCanvas.width || 512;
        const h = this.overlayCanvas.height || 512;
        this.maskCanvas.width = w;
        this.maskCanvas.height = h;
        const ctx = this.maskCtx;
        ctx.clearRect(0, 0, w, h);

        const pts = this._getScaledPoints();
        const segments = catmullToBezier(pts);

        // Cache Path2D for dome containment hit-testing (works for any shape)
        this._domePath = new Path2D();
        this._domePath.moveTo(segments[0].start.x * w, segments[0].start.y * h);
        for (const seg of segments) {
            this._domePath.bezierCurveTo(
                seg.cp1.x * w, seg.cp1.y * h,
                seg.cp2.x * w, seg.cp2.y * h,
                seg.end.x * w, seg.end.y * h
            );
        }
        this._domePath.closePath();
        this._maskW = w;
        this._maskH = h;

        ctx.beginPath();
        ctx.moveTo(segments[0].start.x * w, segments[0].start.y * h);
        for (const seg of segments) {
            ctx.bezierCurveTo(
                seg.cp1.x * w, seg.cp1.y * h,
                seg.cp2.x * w, seg.cp2.y * h,
                seg.end.x * w, seg.end.y * h
            );
        }
        ctx.closePath();

        // Soft edge: draw filled with radial gradient for smooth falloff
        ctx.fillStyle = '#fff';
        ctx.fill();

        // Apply soft edge blur
        ctx.globalCompositeOperation = 'destination-in';
        const cx = w / 2, cy = h / 2;
        const maxR = Math.max(w, h) * 0.6;
        const grad = ctx.createRadialGradient(cx, cy, maxR * 0.7, cx, cy, maxR);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0.3)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
    }

    _renderOverlay() {
        const ctx = this.ctx;
        const w = this.overlayCanvas.width;
        const h = this.overlayCanvas.height;
        ctx.clearRect(0, 0, w, h);

        const pts = this._getScaledPoints();
        const segments = catmullToBezier(pts);

        // Draw curve
        ctx.beginPath();
        ctx.moveTo(segments[0].start.x * w, segments[0].start.y * h);
        for (const seg of segments) {
            ctx.bezierCurveTo(
                seg.cp1.x * w, seg.cp1.y * h,
                seg.cp2.x * w, seg.cp2.y * h,
                seg.end.x * w, seg.end.y * h
            );
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(100, 200, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw handles
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, this.handleRadius, 0, Math.PI * 2);
            ctx.fillStyle = this.dragging === i ? '#ff0' : 'rgba(100, 200, 255, 0.9)';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }

    _clearOverlay() {
        this.ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }

    _canvasCoords(e) {
        const rect = this.overlayCanvas.getBoundingClientRect();
        return {
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height
        };
    }

    _findHandle(mx, my) {
        const pts = this._getScaledPoints();
        const w = this.overlayCanvas.width;
        const h = this.overlayCanvas.height;
        const r = this.handleRadius + 4;
        for (let i = 0; i < pts.length; i++) {
            const dx = mx * w - pts[i].x * w;
            const dy = my * h - pts[i].y * h;
            if (dx * dx + dy * dy < r * r) return i;
        }
        return -1;
    }

    _onMouseDown(e) {
        if (!this.editMode) return;
        const { x, y } = this._canvasCoords(e);
        this.dragging = this._findHandle(x, y);
    }

    _onMouseMove(e) {
        if (!this.editMode || this.dragging < 0) return;
        const { x, y } = this._canvasCoords(e);
        const center = this.getDomeCenter();
        // Convert back from scaled to unscaled
        this.points[this.dragging].x = center.x + (x - center.x) / this.scale;
        this.points[this.dragging].y = center.y + (y - center.y) / this.scale;
        this.dirty = true;
    }

    _onMouseUp() {
        this.dragging = -1;
    }

    _onTouchStart(e) {
        if (!this.editMode || !e.touches.length) return;
        e.preventDefault();
        const t = e.touches[0];
        const { x, y } = this._canvasCoords(t);
        this.dragging = this._findHandle(x, y);
    }

    _onTouchMove(e) {
        if (!this.editMode || this.dragging < 0 || !e.touches.length) return;
        e.preventDefault();
        const t = e.touches[0];
        const { x, y } = this._canvasCoords(t);
        const center = this.getDomeCenter();
        this.points[this.dragging].x = center.x + (x - center.x) / this.scale;
        this.points[this.dragging].y = center.y + (y - center.y) / this.scale;
        this.dirty = true;
    }

    _onTouchEnd() {
        this.dragging = -1;
    }
}
