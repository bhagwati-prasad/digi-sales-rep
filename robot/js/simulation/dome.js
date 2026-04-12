import { clamp } from "../core/math.js";

function clonePoints(points) {
    return points.map((point) => ({ x: point.x, y: point.y }));
}

const CIRCLE_RADIUS = 0.86;
const CIRCLE_DIAGONAL = CIRCLE_RADIUS * Math.SQRT1_2;

const BASE_SHAPES = {
    circle: [
        { x: 0, y: -CIRCLE_RADIUS },
        { x: CIRCLE_DIAGONAL, y: -CIRCLE_DIAGONAL },
        { x: CIRCLE_RADIUS, y: 0 },
        { x: CIRCLE_DIAGONAL, y: CIRCLE_DIAGONAL },
        { x: 0, y: CIRCLE_RADIUS },
        { x: -CIRCLE_DIAGONAL, y: CIRCLE_DIAGONAL },
        { x: -CIRCLE_RADIUS, y: 0 },
        { x: -CIRCLE_DIAGONAL, y: -CIRCLE_DIAGONAL },
    ],
    oval: [
        { x: 0, y: -0.76 },
        { x: 0.72, y: -0.52 },
        { x: 0.96, y: 0 },
        { x: 0.72, y: 0.52 },
        { x: 0, y: 0.84 },
        { x: -0.72, y: 0.52 },
        { x: -0.96, y: 0 },
        { x: -0.72, y: -0.52 },
    ],
    teardrop: [
        { x: 0, y: -0.94 },
        { x: 0.48, y: -0.62 },
        { x: 0.82, y: -0.06 },
        { x: 0.68, y: 0.54 },
        { x: 0, y: 0.92 },
        { x: -0.68, y: 0.54 },
        { x: -0.82, y: -0.06 },
        { x: -0.48, y: -0.62 },
    ],
    egg: [
        { x: 0, y: -0.9 },
        { x: 0.55, y: -0.68 },
        { x: 0.8, y: -0.08 },
        { x: 0.7, y: 0.58 },
        { x: 0, y: 0.9 },
        { x: -0.7, y: 0.58 },
        { x: -0.8, y: -0.08 },
        { x: -0.55, y: -0.68 },
    ],
    roundedRect: [
        { x: 0, y: -0.8 },
        { x: 0.72, y: -0.72 },
        { x: 0.9, y: -0.08 },
        { x: 0.82, y: 0.7 },
        { x: 0, y: 0.84 },
        { x: -0.82, y: 0.7 },
        { x: -0.9, y: -0.08 },
        { x: -0.72, y: -0.72 },
    ],
};

function catmullRomToBezier(points) {
    const segments = [];
    const count = points.length;

    for (let index = 0; index < count; index += 1) {
        const p0 = points[(index - 1 + count) % count];
        const p1 = points[index];
        const p2 = points[(index + 1) % count];
        const p3 = points[(index + 2) % count];

        segments.push({
            start: p1,
            c1: {
                x: p1.x + (p2.x - p0.x) / 6,
                y: p1.y + (p2.y - p0.y) / 6,
            },
            c2: {
                x: p2.x - (p3.x - p1.x) / 6,
                y: p2.y - (p3.y - p1.y) / 6,
            },
            end: p2,
        });
    }

    return segments;
}

export class DomeModel {
    constructor() {
        this.shapeId = "circle";
        this.scale = 1;
        this.width = 1;
        this.height = 1;
        this.points = clonePoints(BASE_SHAPES.circle);
        this.editMode = false;
        this.editorCanvas = null;
        this.editorContext = null;
        this.maskCanvas = document.createElement("canvas");
        this.maskContext = this.maskCanvas.getContext("2d");
        this.maskPixels = null;
        this.path2d = null;
        this.pathSegments = [];
        this.dirtyMask = true;
        this.dragIndex = -1;
        this.handleRadius = 12;

        this.handlePointerDown = this.handlePointerDown.bind(this);
        this.handlePointerMove = this.handlePointerMove.bind(this);
        this.handlePointerUp = this.handlePointerUp.bind(this);
    }

    attachEditorCanvas(canvas) {
        if (this.editorCanvas) {
            this.editorCanvas.removeEventListener("pointerdown", this.handlePointerDown);
            window.removeEventListener("pointermove", this.handlePointerMove);
            window.removeEventListener("pointerup", this.handlePointerUp);
        }

        this.editorCanvas = canvas;
        this.editorContext = canvas.getContext("2d");
        canvas.addEventListener("pointerdown", this.handlePointerDown);
        window.addEventListener("pointermove", this.handlePointerMove);
        window.addEventListener("pointerup", this.handlePointerUp);
        this.renderEditor();
    }

    destroy() {
        if (!this.editorCanvas) {
            return;
        }

        this.editorCanvas.removeEventListener("pointerdown", this.handlePointerDown);
        window.removeEventListener("pointermove", this.handlePointerMove);
        window.removeEventListener("pointerup", this.handlePointerUp);
    }

    setShape(shapeId) {
        if (!BASE_SHAPES[shapeId]) {
            return;
        }
        this.shapeId = shapeId;
        this.points = clonePoints(BASE_SHAPES[shapeId]);
        this.markDirty();
    }

    setScale(scale) {
        this.scale = clamp(scale, 0.5, 1.5);
        this.markDirty();
    }

    setEditMode(enabled) {
        this.editMode = enabled;
        if (this.editorCanvas) {
            this.editorCanvas.classList.toggle("is-editing", enabled);
        }
        this.renderEditor();
    }

    resize(width, height) {
        const nextWidth = Math.max(1, Math.floor(width));
        const nextHeight = Math.max(1, Math.floor(height));
        if (nextWidth === this.width && nextHeight === this.height) {
            return;
        }

        this.width = nextWidth;
        this.height = nextHeight;
        this.maskCanvas.width = this.width;
        this.maskCanvas.height = this.height;

        if (this.editorCanvas) {
            this.editorCanvas.width = this.width;
            this.editorCanvas.height = this.height;
        }

        this.markDirty();
    }

    markDirty() {
        this.dirtyMask = true;
        this.rebuildPath();
        this.renderEditor();
    }

    getShapeOptions() {
        return Object.keys(BASE_SHAPES);
    }

    getControlPoints() {
        return clonePoints(this.points);
    }

    isAnalyticCircle() {
        return this.shapeId === "circle";
    }

    getCompositeInfo() {
        const useAnalyticCircle = this.isAnalyticCircle();
        return {
            center: [0.5, 0.5],
            radius: useAnalyticCircle ? 0.5 * CIRCLE_RADIUS * this.scale : 0.5 * this.scale,
            scale: this.scale,
            useAnalyticCircle,
        };
    }

    getMaskIfDirty() {
        if (!this.dirtyMask) {
            return null;
        }
        this.rasterizeMask();
        this.dirtyMask = false;
        return this.maskCanvas;
    }

    containsLocal(x, y) {
        if (this.isAnalyticCircle()) {
            const radius = CIRCLE_RADIUS * this.scale;
            return x * x + y * y <= radius * radius;
        }

        if (!this.path2d) {
            this.rebuildPath();
        }
        const position = this.localToCanvas(x, y);
        if (this.maskPixels) {
            const sampleX = clamp(Math.floor(position.x), 0, this.width - 1);
            const sampleY = clamp(Math.floor(position.y), 0, this.height - 1);
            const alpha = this.maskPixels[(sampleY * this.width + sampleX) * 4 + 3];
            return alpha > 16;
        }
        return this.maskContext.isPointInPath(this.path2d, position.x, position.y);
    }

    localToCanvas(x, y) {
        const scaledX = x * this.scale;
        const scaledY = y * this.scale;
        return {
            x: (scaledX * 0.5 + 0.5) * this.width,
            y: (scaledY * 0.5 + 0.5) * this.height,
        };
    }

    canvasToLocal(x, y) {
        return {
            x: ((x / this.width) * 2 - 1) / this.scale,
            y: ((y / this.height) * 2 - 1) / this.scale,
        };
    }

    rebuildPath() {
        this.path2d = new Path2D();

        if (this.isAnalyticCircle()) {
            this.pathSegments = [];
            const center = this.localToCanvas(0, 0);
            const edge = this.localToCanvas(CIRCLE_RADIUS, 0);
            const radius = Math.abs(edge.x - center.x);
            this.path2d.arc(center.x, center.y, radius, 0, Math.PI * 2);
            this.path2d.closePath();
            return;
        }

        this.pathSegments = catmullRomToBezier(this.points);

        const start = this.localToCanvas(this.points[0].x, this.points[0].y);
        this.path2d.moveTo(start.x, start.y);
        for (const segment of this.pathSegments) {
            const c1 = this.localToCanvas(segment.c1.x, segment.c1.y);
            const c2 = this.localToCanvas(segment.c2.x, segment.c2.y);
            const end = this.localToCanvas(segment.end.x, segment.end.y);
            this.path2d.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y);
        }
        this.path2d.closePath();
    }

    rasterizeMask() {
        const context = this.maskContext;
        context.clearRect(0, 0, this.width, this.height);
        context.fillStyle = "black";
        context.fillRect(0, 0, this.width, this.height);
        context.save();
        context.fillStyle = "white";
        context.fill(this.path2d);
        context.globalCompositeOperation = "destination-in";
        const gradient = context.createRadialGradient(
            this.width * 0.5,
            this.height * 0.48,
            this.width * 0.08,
            this.width * 0.5,
            this.height * 0.5,
            Math.min(this.width, this.height) * 0.54,
        );
        gradient.addColorStop(0, "rgba(255,255,255,1)");
        gradient.addColorStop(0.82, "rgba(255,255,255,0.96)");
        gradient.addColorStop(1, "rgba(255,255,255,0.78)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, this.width, this.height);
        context.restore();
        this.maskPixels = context.getImageData(0, 0, this.width, this.height).data;
    }

    renderEditor() {
        if (!this.editorContext) {
            return;
        }

        if (!this.path2d) {
            this.rebuildPath();
        }

        const context = this.editorContext;
        context.clearRect(0, 0, this.width, this.height);
        if (!this.editMode) {
            return;
        }

        context.save();
        context.strokeStyle = "rgba(125, 210, 255, 0.85)";
        context.lineWidth = 2;
        context.setLineDash([10, 8]);
        context.stroke(this.path2d);
        context.setLineDash([]);

        if (this.isAnalyticCircle()) {
            context.restore();
            return;
        }

        for (let index = 0; index < this.points.length; index += 1) {
            const point = this.localToCanvas(this.points[index].x, this.points[index].y);
            context.beginPath();
            context.fillStyle = index === this.dragIndex ? "rgba(244, 180, 95, 0.95)" : "rgba(125, 210, 255, 0.95)";
            context.strokeStyle = "rgba(8, 16, 24, 0.9)";
            context.lineWidth = 2;
            context.arc(point.x, point.y, 7, 0, Math.PI * 2);
            context.fill();
            context.stroke();
        }
        context.restore();
    }

    handlePointerDown(event) {
        if (!this.editMode || !this.editorCanvas || this.isAnalyticCircle()) {
            return;
        }
        const bounds = this.editorCanvas.getBoundingClientRect();
        const x = ((event.clientX - bounds.left) / bounds.width) * this.width;
        const y = ((event.clientY - bounds.top) / bounds.height) * this.height;

        let bestIndex = -1;
        let bestDistance = this.handleRadius * this.handleRadius;

        for (let index = 0; index < this.points.length; index += 1) {
            const point = this.localToCanvas(this.points[index].x, this.points[index].y);
            const dx = point.x - x;
            const dy = point.y - y;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared <= bestDistance) {
                bestDistance = distanceSquared;
                bestIndex = index;
            }
        }

        if (bestIndex !== -1) {
            this.dragIndex = bestIndex;
            this.renderEditor();
        }
    }

    handlePointerMove(event) {
        if (this.dragIndex === -1 || !this.editorCanvas || this.isAnalyticCircle()) {
            return;
        }

        const bounds = this.editorCanvas.getBoundingClientRect();
        const x = ((event.clientX - bounds.left) / bounds.width) * this.width;
        const y = ((event.clientY - bounds.top) / bounds.height) * this.height;
        const local = this.canvasToLocal(x, y);

        this.points[this.dragIndex].x = clamp(local.x, -1.1, 1.1);
        this.points[this.dragIndex].y = clamp(local.y, -1.1, 1.1);
        this.markDirty();
    }

    handlePointerUp() {
        if (this.dragIndex === -1) {
            return;
        }
        this.dragIndex = -1;
        this.renderEditor();
    }
}