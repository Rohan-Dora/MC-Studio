//AI Skin Builder: JSON -> 64x64 Minecraft skin (Java + Bedrock). See AI_SKIN_BUILDER.md
import {readClipboardText} from './ai_builder';
import {codec as skin_codec, format as skin_format} from '../formats/minecraft/skin';

// name: [width, inner uv, outer uv]; height/depth are fixed per part
const PARTS = {
	head: [8, 8, 8, [0, 0], [32, 0]],
	body: [8, 12, 4, [16, 16], [16, 32]],
	right_arm: [4, 12, 4, [40, 16], [40, 32]],
	left_arm: [4, 12, 4, [32, 48], [48, 48]],
	right_leg: [4, 12, 4, [0, 16], [0, 32]],
	left_leg: [4, 12, 4, [16, 48], [0, 48]],
};
const FACES = ['top', 'bottom', 'right', 'front', 'left', 'back'];

function faceRect(face, w, h, d, [u, v]) {
	return {
		top: [u+d, v, w, d], bottom: [u+d+w, v, w, d],
		right: [u, v+d, d, h], front: [u+d, v+d, w, h],
		left: [u+d+w, v+d, d, h], back: [u+2*d+w, v+d, w, h],
	}[face];
}

export function compileSkin(text) {
	let errors = [], warnings = [], spec;
	try {
		spec = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
	} catch (err) {
		return {errors: ['Invalid JSON: ' + err.message], warnings};
	}
	const slim = spec.model == 'slim';
	if (!['slim', 'wide', undefined].includes(spec.model)) errors.push('model must be "wide" or "slim"');
	const palette = spec.palette || {};
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 64;
	const ctx = canvas.getContext('2d');

	function color(value, where) {
		if (value === '.' || value === null || value === undefined) return null;
		let hex = palette[value] || value;
		if (/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex)) return hex;
		errors.push(`${where}: unknown color "${value}"`);
		return null;
	}
	function pixel(x, y, value) {
		ctx.clearRect(x, y, 1, 1);
		if (value) {
			ctx.fillStyle = value;
			ctx.fillRect(x, y, 1, 1);
		}
	}
	for (let key in spec.parts || {}) {
		if (!PARTS[key]) errors.push(`Unknown part "${key}"`);
		for (let layer in spec.parts[key]) {
			if (layer != 'inner' && layer != 'outer') errors.push(`${key}: use "inner" or "outer", not "${layer}"`);
		}
	}
	for (let part in PARTS) {
		let [w, h, d, inner, outer] = PARTS[part];
		if (slim && part.endsWith('arm')) w = 3;
		for (let layer of ['inner', 'outer']) {
			let data = spec.parts?.[part]?.[layer] || {};
			for (let key in data) {
				if (key != 'all' && !FACES.includes(key)) errors.push(`${part}.${layer}: unknown face "${key}"`);
			}
			let missing = 0;
			for (let face of FACES) {
				let [x, y, fw, fh] = faceRect(face, w, h, d, layer == 'inner' ? inner : outer);
				let value = data[face] ?? data.all;
				let where = `${part}.${layer}.${face}`;
				if (Array.isArray(value) && (value.length != fh || value.some(row => typeof row != 'string' || row.length != fw))) {
					errors.push(`${where}: needs ${fh} rows of ${fw} characters`);
					continue;
				}
				let solid = typeof value == 'string' ? color(value, where) : null;
				for (let py = 0; py < fh; py++) {
					for (let px = 0; px < fw; px++) {
						let c = Array.isArray(value) ? color(value[py][px], where) : solid;
						// the game draws empty inner pixels black, so fill them
						if (!c && layer == 'inner') { c = '#808080'; missing++; }
						pixel(x+px, y+py, c);
					}
				}
			}
			if (missing) warnings.push(`${part}.inner: ${missing} empty pixels filled grey`);
		}
	}
	// single pixel overrides in texture coordinates
	for (let [x, y, value] of spec.pixels || []) {
		if (x >= 0 && x < 64 && y >= 0 && y < 64) pixel(x, y, color(value, `pixel ${x},${y}`));
		else errors.push(`pixel ${x},${y} is outside 64x64`);
	}
	const name = String(spec.name || 'ai_skin').replace(/[^\w-]+/g, '_');
	return {errors: [...new Set(errors)].slice(0, 10), warnings, canvas, slim, name};
}

export const SKIN_PROMPT = `Make a Minecraft skin as ONE JSON object, no other text.
{"name":"knight","model":"wide","palette":{"s":"#c68642","h":"#3b2a1a"},
"parts":{"head":{"inner":{"all":"s","top":"h","front":["hhhhhhhh","hhhhhhhh","hssssssh","ssssssss","swwsswws","ssssssss","sshhhhss","ssssssss"]},"outer":{"top":"h"}}},
"pixels":[[9,12,"#ffffff"]]}
(add every key used, such as "w", to the palette)
model: "wide" (Steve) or "slim" (Alex).
parts: head, body, right_arm, left_arm, right_leg, left_leg. Each has "inner" (skin) and "outer" (hat, jacket, sleeves, pants).
faces: top, bottom, right, front, left, back, or "all" as the default.
A face is one color, or an array of rows with one palette character per pixel. "." is transparent (outer only).
Face sizes width x height: head all 8x8. body front/back 8x12, sides 4x12, top/bottom 8x4. legs and wide arms 4x12 sides, 4x4 top/bottom. slim arms front/back 3x12, sides 4x12, top/bottom 3x4.
Paint every inner face, using detailed rows with shading.
MY SKIN: `;

function openInEditor(skin) {
	const url = skin.canvas.toDataURL();
	if (!newProject(skin_format)) return;
	Project.name = skin.name;
	skin_codec.rebuild(skin.slim ? 'alex.java' : 'steve', 'none');
	Cube.all.forEach(cube => cube.visibility = true);
	new Texture({name: skin.name + '.png'}).fromDataURL(url).add(false);
	Canvas.updateVisibility();
	Canvas.updateAll();
}

function exportPNG(skin) {
	Blockbench.export({type: 'PNG Skin', extensions: ['png'], name: skin.name, savetype: 'image', content: skin.canvas.toDataURL()});
}

async function exportPack(skin) {
	const zip = new JSZip();
	const id = skin.name.toLowerCase();
	zip.file('manifest.json', JSON.stringify({
		format_version: 2,
		header: {name: skin.name, uuid: guid(), version: [1, 0, 0]},
		modules: [{type: 'skin_pack', uuid: guid(), version: [1, 0, 0]}],
	}, null, '\t'));
	zip.file('skins.json', JSON.stringify({
		serialize_name: id, localization_name: id,
		skins: [{localization_name: id, geometry: skin.slim ? 'geometry.humanoid.customSlim' : 'geometry.humanoid.custom', texture: 'skin.png', type: 'free'}],
	}, null, '\t'));
	zip.file('texts/en_US.lang', `skinpack.${id}=${skin.name}\nskin.${id}.${id}=${skin.name}\n`);
	zip.file('skin.png', skin.canvas.toDataURL().split(',')[1], {base64: true});
	Blockbench.export({type: 'Bedrock Skin Pack', extensions: ['mcpack'], name: skin.name, savetype: 'zip', content: await zip.generateAsync({type: 'blob'})});
}

let last_text = '';

function openDialog() {
	const status = document.createElement('div');
	status.style.whiteSpace = 'pre-wrap';
	let dialog;
	const run = (action) => {
		last_text = String(dialog.getFormResult().spec || '');
		const skin = compileSkin(last_text);
		status.textContent = skin.errors.length ? skin.errors.join('\n') : ['Ready', ...skin.warnings].join('\n');
		if (skin.errors.length || !action) return;
		if (action == openInEditor) dialog.hide();
		action(skin);
	};
	const load = (text) => {
		dialog.setFormValues({spec: text}, false);
		run();
	};
	dialog = new Dialog({
		id: 'ai_skin_builder',
		title: 'AI Skin Builder',
		width: Math.min(720, window.innerWidth - 8),
		cancel_on_click_outside: false,
		lines: [status],
		form: {
			input: {type: 'buttons', buttons: ['Copy AI Prompt', 'Paste', 'Upload JSON'], click(i) {
				if (i == 0) {
					Clipbench.setText(SKIN_PROMPT);
					Blockbench.showQuickMessage('Prompt copied', 2000);
				} else if (i == 1) {
					readClipboardText().then(text => text ? load(text) : Blockbench.showQuickMessage('Long-press the box to paste', 2500));
				} else {
					Blockbench.import({extensions: ['json', 'txt'], type: 'JSON skin spec', readtype: 'text'}, files => load(files[0].content));
				}
			}},
			spec: {type: 'textarea', label: 'Skin JSON', full_width: true, height: 220, value: last_text},
			output: {type: 'buttons', buttons: ['Check', 'Open in Editor', 'Export PNG (Java + PE)', 'Export .mcpack'], click(i) {
				run([null, openInEditor, exportPNG, exportPack][i]);
			}},
		},
		buttons: ['dialog.close'],
	});
	dialog.show();
}

BARS.defineActions(function() {
	new Action('ai_skin_builder', {
		name: 'AI Skin Builder',
		description: 'Build a Java/Bedrock Minecraft skin from AI-written JSON',
		icon: 'face',
		category: 'file',
		click: openDialog,
	});
});
