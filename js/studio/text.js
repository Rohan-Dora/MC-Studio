// Kinetic text and flat UI cards, drawn on canvases

const FONT = 'Montserrat, "Assistant", sans-serif';
const cache = new Map();

function trim() {
	while (cache.size > 240) {
		const [key, value] = cache.entries().next().value;
		cache.delete(key);
		value.tex.dispose();
	}
}
function finish(key, canvas, w, h) {
	const tex = new THREE.CanvasTexture(canvas);
	tex.minFilter = THREE.LinearFilter;
	tex.generateMipmaps = false;
	const entry = {tex, w, h};
	cache.set(key, entry);
	trim();
	return entry;
}

export function textTexture(text, o = {}) {
	const size = Math.max(4, Math.min(600, o.size || 120));
	const color = o.color || '#ffffff', weight = o.weight || 900;
	const stroke = o.strokeWidth !== undefined ? o.strokeWidth : (o.stroke ? size * 0.08 : 0);
	const key = JSON.stringify(['t', text, size, color, weight, stroke, o.stroke, o.shadow, o.align, o.spacing]);
	if (cache.has(key)) return cache.get(key);
	const lines = String(text).split('\n').slice(0, 30);
	const canvas = document.createElement('canvas');
	let ctx = canvas.getContext('2d');
	const font = `${weight} ${size}px ${FONT}`;
	ctx.font = font;
	const width = Math.max(1, ...lines.map(l => ctx.measureText(l).width));
	const lineHeight = size * 1.08, pad = stroke + size * 0.2;
	const w = Math.min(4096, Math.ceil(width + pad * 2)), h = Math.min(4096, Math.ceil(lineHeight * lines.length + pad * 2));
	canvas.width = w;
	canvas.height = h;
	ctx = canvas.getContext('2d');
	ctx.font = font;
	ctx.textBaseline = 'middle';
	ctx.textAlign = o.align || 'center';
	ctx.lineJoin = 'round';
	const x = o.align === 'left' ? pad : o.align === 'right' ? w - pad : w / 2;
	lines.forEach((line, i) => {
		const y = pad + lineHeight * (i + 0.5);
		if (o.shadow) {
			ctx.fillStyle = o.shadow === true ? 'rgba(0,0,0,0.35)' : o.shadow;
			ctx.fillText(line, x + size * 0.06, y + size * 0.08);
		}
		if (stroke) {
			ctx.strokeStyle = o.stroke || '#000000';
			ctx.lineWidth = stroke * 2;
			ctx.strokeText(line, x, y);
		}
		ctx.fillStyle = color;
		ctx.fillText(line, x, y);
	});
	return finish(key, canvas, w, h);
}

export function rectTexture(o = {}, size, color) {
	const w = Math.max(1, Math.min(4096, size[0])), h = Math.max(1, Math.min(4096, size[1]));
	const radius = Math.min(o.radius || 0, w / 2, h / 2);
	const key = JSON.stringify(['r', w, h, radius, color, o.border, o.borderColor]);
	if (cache.has(key)) return cache.get(key);
	const canvas = document.createElement('canvas');
	canvas.width = Math.ceil(w);
	canvas.height = Math.ceil(h);
	const ctx = canvas.getContext('2d');
	const b = o.border || 0;
	ctx.beginPath();
	ctx.moveTo(radius + b / 2, b / 2);
	ctx.arcTo(w - b / 2, b / 2, w - b / 2, h - b / 2, radius);
	ctx.arcTo(w - b / 2, h - b / 2, b / 2, h - b / 2, radius);
	ctx.arcTo(b / 2, h - b / 2, b / 2, b / 2, radius);
	ctx.arcTo(b / 2, b / 2, w - b / 2, b / 2, radius);
	ctx.closePath();
	ctx.fillStyle = color;
	ctx.fill();
	if (b) {
		ctx.lineWidth = b;
		ctx.strokeStyle = o.borderColor || '#ffffff';
		ctx.stroke();
	}
	return finish(key, canvas, w, h);
}
