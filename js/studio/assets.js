// Skins, audio and fonts used by a Studio project. Everything is kept as data URLs so it can be saved.

export const assets = {
	skins: {},  // name -> {url, canvas, slim}
	audio: null, // {name, url}
};

export function cleanName(name) {
	return String(name || '').replace(/\.[a-z0-9]+$/i, '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'skin';
}

function loadImage(url) {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => reject(new Error('Not a readable image'));
		img.src = url;
	});
}
export function fileToDataURL(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
}

function newCanvas() {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 64;
	return canvas;
}

// Arm column 54 is empty on slim skins and painted on wide ones
function detectSlim(canvas) {
	return canvas.getContext('2d').getImageData(54, 20, 1, 1).data[3] === 0;
}

export async function addSkin(name, url) {
	const img = await loadImage(url);
	if (img.width !== 64 || (img.height !== 64 && img.height !== 32)) {
		throw new Error(`Skin must be 64x64 or 64x32 (got ${img.width}x${img.height})`);
	}
	const canvas = newCanvas();
	const ctx = canvas.getContext('2d');
	ctx.drawImage(img, 0, 0);
	if (img.height === 32) {
		// legacy layout: left limbs reuse the right ones
		ctx.drawImage(img, 0, 16, 16, 16, 16, 48, 16, 16);
		ctx.drawImage(img, 40, 16, 16, 16, 32, 48, 16, 16);
	}
	assets.skins[cleanName(name)] = {url, canvas, slim: img.height === 64 && detectSlim(canvas)};
}

// Original placeholder skin generated from a name, used when a skin was not uploaded
export function generatedSkin(name) {
	let h = 2166136261;
	for (const c of String(name)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	const pick = (list, shift) => list[(h >>> shift) % list.length];
	const skin = pick(['#f1c7a0', '#d9a375', '#a96f4a', '#7a4b32', '#ffd9b8'], 2);
	const hair = pick(['#2b1b12', '#6b4020', '#d8b04a', '#15151a', '#b5472a', '#e8e8ee'], 5);
	const shirt = pick(['#ff2541', '#2f6bff', '#19b36b', '#8a4dff', '#ff9d1f', '#22252e', '#00b8c4'], 8);
	const pants = pick(['#2c3557', '#22252e', '#4a3728', '#394a5e'], 12);
	const canvas = newCanvas();
	const ctx = canvas.getContext('2d');
	const fill = (color, x, y, w, hh) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, hh); };
	fill(skin, 0, 0, 32, 16);
	fill(hair, 8, 0, 8, 8); fill(hair, 0, 8, 32, 2); fill(hair, 24, 8, 8, 6); fill(hair, 0, 10, 2, 2); fill(hair, 22, 10, 2, 2);
	fill('#ffffff', 9, 12, 2, 1); fill('#ffffff', 13, 12, 2, 1);
	fill('#2a2a55', 10, 12, 1, 1); fill('#2a2a55', 13, 12, 1, 1);
	fill('#7d4436', 11, 14, 2, 1);
	for (const [x, y] of [[16, 16]]) fill(shirt, x, y, 24, 16);
	for (const [x, y] of [[40, 16], [32, 48]]) { fill(shirt, x, y, 16, 16); fill(skin, x, y + 10, 16, 6); }
	for (const [x, y] of [[0, 16], [16, 48]]) { fill(pants, x, y, 16, 16); fill('#1a1a20', x, y + 13, 16, 3); }
	return {canvas, slim: false, generated: true};
}

export async function loadFonts() {
	try {
		await Promise.all([
			document.fonts.load('900 64px Montserrat'),
			document.fonts.load('600 64px Montserrat'),
		]);
	} catch (err) {}
}
