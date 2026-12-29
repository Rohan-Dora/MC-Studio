// MC Studio: full screen, AI-driven animation studio that lives beside the Blockbench editor
import {Runtime} from './runtime';
import {StudioRenderer} from './renderer';
import {assets, addSkin, fileToDataURL, loadFonts, cleanName, generatedSkin} from './assets';
import {exportVideo, reviewSheet} from './export';
import {bakePlayer} from './bake';
import {AI_PROMPT, API_REFERENCE, EXAMPLES, DEFAULT_CODE} from './prompt';
import {STYLES} from './styles';
import {readClipboardText} from '../io/ai_builder';

const icon = name => `<i class="ph ph-${name}" aria-hidden="true"></i>`;
const fa = name => `<i class="fa fa-${name}" aria-hidden="true"></i>`;

let studio = null;

/* ---------- autosave ---------- */
function db() {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open('mc_studio', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('kv');
		open.onsuccess = () => resolve(open.result);
		open.onerror = () => reject(open.error);
	});
}
async function store(mode, run) {
	const base = await db();
	return new Promise((resolve, reject) => {
		const tx = base.transaction('kv', mode);
		const request = run(tx.objectStore('kv'));
		tx.oncomplete = () => resolve(request.result);
		tx.onerror = () => reject(tx.error);
	});
}

class Studio {
	constructor() {
		this.runtime = new Runtime();
		this.meta = null;
		this.defs = [];
		this.time = 0;
		this.playing = false;
		this.busy = false;
		this.speed = 1;
		this.lastError = '';
		this.chain = Promise.resolve();
		this.build();
		this.renderer = new StudioRenderer(this.q('canvas.view'));
		this.restore().then(() => this.run());
	}

	q(selector) {
		return this.root.querySelector(selector);
	}

	build() {
		const style = document.createElement('style');
		style.textContent = STYLES;
		document.head.appendChild(style);
		const root = this.root = document.createElement('div');
		root.id = 'mcs';
		root.setAttribute('role', 'dialog');
		root.setAttribute('aria-label', 'MC Studio');
		const examples = Object.keys(EXAMPLES).map(k => `<option>${k}</option>`).join('');
		root.innerHTML = `
		<header class="top">
			<img class="logo" src="favicon.png" width="32" height="32" alt="">
			<div class="brand">MC <b>Studio</b></div>
			<button data-act="close" aria-label="Back to model editor">${icon('cube')}<span class="wide">Editor</span></button>
			<button data-act="save" aria-label="Save project">${icon('floppy-disk')}</button>
			<button data-act="open" aria-label="Open project">${icon('folder-open')}</button>
			<button class="primary" data-act="export">${icon('export')}Export</button>
		</header>
		<div class="stage">
			<canvas class="view"></canvas>
			<div class="badge" hidden role="alert"><div class="msg"></div><button data-act="copyError">${icon('copy')}Copy error for AI</button></div>
			<div class="progress" hidden><div class="label"></div><div class="bar"><span></span></div><button data-act="cancel">${icon('x')}Cancel</button></div>
		</div>
		<div class="transport">
			<button class="primary" data-act="play" aria-label="Play or pause">${fa('play')}</button>
			<button data-act="back" aria-label="Previous frame">${fa('backward-step')}</button>
			<input type="range" class="scrub" min="0" max="4" step="0.001" value="0" aria-label="Timeline">
			<button data-act="forward" aria-label="Next frame">${fa('forward-step')}</button>
			<span class="time">0.00 / 0.00</span>
		</div>
		<main class="panel">
			<section class="pane code" data-pane="code">
				<div class="row">
					<button class="primary" data-act="run">${icon('play')}Run</button>
					<button data-act="paste">${icon('clipboard-text')}Paste</button>
					<button data-act="copyCode" aria-label="Copy code">${icon('copy')}</button>
					<select class="examples grow" aria-label="Load an example"><option value="">Examples…</option>${examples}</select>
				</div>
				<textarea class="source" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Scene code"></textarea>
			</section>
			<section class="pane" data-pane="ai" hidden>
				<div class="card">
					<h3>1. Ask any AI chat</h3>
					<p>Copy the prompt, add your idea at the end, then paste the reply into the Code tab and tap Run.</p>
					<input type="text" class="idea" placeholder="Your idea, e.g. mace drop from the sky">
					<button class="primary" data-act="copyPrompt">${icon('sparkle')}Copy AI prompt</button>
				</div>
				<div class="card">
					<h3>2. Let the AI see it</h3>
					<p>Makes one picture with 12 frames. Upload it to your AI and ask it to fix problems.</p>
					<button data-act="review">${icon('images')}Make review sheet</button>
				</div>
				<div class="card"><h3>API reference</h3><pre></pre></div>
			</section>
			<section class="pane" data-pane="assets" hidden>
				<div class="card">
					<h3>Skins</h3>
					<p>64×64 PNG. The file name is the skin name, so vex.png is used by skin: 'vex'.</p>
					<div class="row skins"></div>
					<button data-act="addSkin">${icon('user-plus')}Add skins</button>
				</div>
				<div class="card">
					<h3>Audio track</h3>
					<p class="audioName"></p>
					<div class="row"><button data-act="addAudio">${icon('music-notes')}Choose audio</button><button data-act="removeAudio">${icon('trash')}Remove</button></div>
				</div>
			</section>
			<section class="pane" data-pane="settings" hidden>
				<div class="card">
					<h3>Export</h3>
					<div class="row"><select class="quality grow" aria-label="Export size"><option value="1">Size from code (meta)</option><option value="1.5">1.5× (720p becomes 1080p)</option><option value="0.5">Half size, fast draft</option></select></div>
					<div class="row">From <input type="number" class="from" min="0" step="0.1" placeholder="0" aria-label="Export start in seconds"> to <input type="number" class="to" min="0" step="0.1" placeholder="end" aria-label="Export end in seconds"> s</div>
				</div>
				<div class="card">
					<h3>Preview</h3>
					<div class="row">Speed <select class="speed"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></div>
				</div>
				<div class="card">
					<h3>Bake to Blockbench</h3>
					<p>Turns one player's motion into a normal Blockbench model with keyframes. Items, camera and effects are not included.</p>
					<div class="row"><select class="player grow" aria-label="Player to bake"></select><button data-act="bake">${icon('bone')}Bake</button></div>
				</div>
				<p>MC Studio is built on Blockbench by JannisX11 and contributors (GPL-3.0-or-later). Export uses Mediabunny (MPL-2.0).</p>
			</section>
		</main>
		<nav class="tabs">
			<button data-tab="code" class="on">${icon('code')}Code</button>
			<button data-tab="ai">${icon('sparkle')}AI</button>
			<button data-tab="assets">${icon('image')}Assets</button>
			<button data-tab="settings">${icon('sliders-horizontal')}Settings</button>
		</nav>
		<div class="toast" hidden role="status"></div>`;
		document.body.appendChild(root);
		this.q('pre').textContent = API_REFERENCE;

		// keep editor shortcuts and paste handlers away from the studio
		for (const type of ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut', 'contextmenu', 'wheel']) {
			root.addEventListener(type, e => e.stopPropagation());
		}
		this.onKey = e => {
			if (this.root.hidden || /^(TEXTAREA|INPUT|SELECT|BUTTON)$/.test(e.target.tagName)) return;
			e.stopPropagation();
			if (e.code === 'Space') { e.preventDefault(); this.toggle(); }
			if (e.code === 'ArrowLeft') this.step(-1);
			if (e.code === 'ArrowRight') this.step(1);
			if (e.code === 'Escape') this.close();
		};
		window.addEventListener('keydown', this.onKey, true);

		root.addEventListener('click', e => {
			const button = e.target.closest('button');
			if (!button) return;
			if (button.dataset.tab) return this.tab(button.dataset.tab);
			const act = button.dataset.act;
			if (act === 'removeSkin') { delete assets.skins[button.dataset.name]; this.refreshAssets(); this.run(); return; }
			if (act && this['do_' + act]) Promise.resolve(this['do_' + act]()).catch(err => this.fail(err));
		});
		const source = this.q('.source');
		source.addEventListener('input', () => this.autosave());
		source.addEventListener('keydown', e => {
			if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); this.run(); }
		});
		this.q('.scrub').addEventListener('input', e => { this.pause(); this.seek(+e.target.value); });
		this.q('.speed').addEventListener('change', e => this.speed = +e.target.value);
		this.q('.examples').addEventListener('change', e => {
			const code = EXAMPLES[e.target.value];
			e.target.value = '';
			if (!code) return;
			source.value = code;
			this.autosave();
			this.run();
		});
	}

	tab(name) {
		this.root.querySelectorAll('.pane').forEach(p => p.hidden = p.dataset.pane !== name);
		this.root.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
	}

	toast(message, time = 2600) {
		const el = this.q('.toast');
		el.textContent = message;
		el.hidden = false;
		clearTimeout(this.toastTimer);
		this.toastTimer = setTimeout(() => el.hidden = true, time);
	}

	fail(err) {
		console.error(err);
		this.pause();
		const where = err && err.line ? `Line ${err.line}: ` : '';
		this.lastError = where + (err && err.message || String(err));
		this.q('.badge .msg').textContent = this.lastError;
		this.q('.badge').hidden = false;
	}

	/* ---------- playback ---------- */
	lock(fn) {
		const next = this.chain.then(fn);
		this.chain = next.catch(() => {});
		return next;
	}

	async run() {
		if (this.busy) return;
		this.pause();
		this.q('.badge').hidden = true;
		this.meta = null;
		try {
			await this.lock(async () => {
				await loadFonts();
				const loaded = await this.runtime.load(this.q('.source').value);
				await this.renderer.load(loaded.meta, loaded.defs);
				this.meta = loaded.meta;
				this.defs = loaded.defs;
			});
			this.q('.scrub').max = this.meta.duration;
			const players = this.defs.filter(d => d.kind === 'player');
			this.q('.player').replaceChildren(...players.map(d => new Option(d.id, d.id)));
			this.time = Math.min(this.time, this.meta.duration);
			await this.draw();
			if (this.renderer.warnings.length) this.toast(this.renderer.warnings.slice(0, 2).join('. '), 3500);
		} catch (err) {
			this.meta = null;
			this.fail(err);
		}
	}

	draw() {
		return this.lock(async () => {
			if (!this.meta || this.busy) return;
			const stage = this.q('.stage');
			const fit = Math.min(stage.clientWidth / this.meta.width, stage.clientHeight / this.meta.height) * Math.min(2, devicePixelRatio || 1);
			const factor = Math.min(1, Math.max(0.25, fit || 1));
			if (Math.abs(this.renderer.width - this.meta.width * factor) > 2) this.renderer.setSize(this.meta, factor);
			await this.renderer.renderFrame(this.runtime, this.time, 1);
			this.q('.scrub').value = this.time;
			this.q('.time').textContent = `${this.time.toFixed(2)} / ${this.meta.duration.toFixed(2)}`;
		});
	}

	seek(t) {
		if (!this.meta) return;
		this.time = Math.max(0, Math.min(this.meta.duration, t));
		// only the newest scrub position is drawn
		if (this.seeking) return;
		this.seeking = true;
		requestAnimationFrame(() => {
			this.seeking = false;
			this.draw().catch(err => this.fail(err));
		});
	}

	step(direction) {
		if (!this.meta) return;
		this.pause();
		this.seek((Math.round(this.time * this.meta.fps) + direction) / this.meta.fps);
	}

	async do_play() { this.toggle(); }
	do_back() { this.step(-1); }
	do_forward() { this.step(1); }
	do_run() { return this.run(); }

	toggle() {
		if (this.playing) return this.pause();
		if (!this.meta || this.busy) return;
		this.playing = true;
		this.q('[data-act=play]').innerHTML = fa('pause');
		if (this.time >= this.meta.duration - 0.001) this.time = 0;
		let audio = null;
		if (assets.audio) {
			audio = this.audio = new Audio(assets.audio.url);
			audio.currentTime = this.time;
			audio.playbackRate = this.speed;
			audio.play().catch(() => {});
		}
		let previous = performance.now();
		const loop = async now => {
			if (!this.playing || !this.meta) return;
			this.time += Math.max(0, now - previous) / 1000 * this.speed;
			previous = now;
			if (this.time >= this.meta.duration) {
				this.time %= this.meta.duration;
				if (audio) audio.currentTime = this.time;
			}
			try {
				await this.draw();
			} catch (err) {
				return this.fail(err);
			}
			if (this.playing) this.raf = requestAnimationFrame(loop);
		};
		this.raf = requestAnimationFrame(loop);
	}

	pause() {
		this.playing = false;
		cancelAnimationFrame(this.raf);
		if (this.audio) this.audio.pause();
		this.audio = null;
		const button = this.q('[data-act=play]');
		if (button) button.innerHTML = fa('play');
	}

	/* ---------- AI helpers ---------- */
	async copy(text, message) {
		try {
			await navigator.clipboard.writeText(text);
		} catch (err) {
			const area = document.createElement('textarea');
			area.value = text;
			this.root.appendChild(area);
			area.select();
			const ok = document.execCommand('copy');
			area.remove();
			if (!ok) return this.toast('Copy was blocked by the browser');
		}
		this.toast(message);
	}
	do_copyPrompt() { return this.copy(AI_PROMPT + this.q('.idea').value, 'AI prompt copied'); }
	do_copyCode() { return this.copy(this.q('.source').value, 'Code copied'); }
	do_copyError() {
		return this.copy(`My MC Studio scene failed with this error:\n${this.lastError}\n\nFix it and reply with the complete code only.\n\n\`\`\`js\n${this.q('.source').value}\n\`\`\``, 'Error and code copied');
	}
	async do_paste() {
		let text = '';
		try { text = await readClipboardText(); } catch (err) {}
		if (!text) return this.toast('Could not read the clipboard. Long-press the box and paste.');
		const fenced = [...text.matchAll(/```[a-z]*\n([\s\S]*?)```/gi)].map(m => m[1]).sort((a, b) => b.length - a.length)[0];
		this.q('.source').value = (fenced || text).trim();
		this.autosave();
		return this.run();
	}

	/* ---------- files ---------- */
	pick(accept, multiple) {
		return new Promise(resolve => {
			const input = document.createElement('input');
			input.type = 'file';
			input.accept = accept;
			input.multiple = !!multiple;
			input.onchange = () => resolve([...input.files]);
			input.click();
		});
	}
	download(blob, name) {
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = name;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 60000);
	}
	refreshAssets() {
		const list = this.q('.skins');
		list.replaceChildren(...Object.entries(assets.skins).map(([name, skin]) => {
			const chip = document.createElement('span');
			chip.className = 'chip';
			const face = document.createElement('canvas');
			face.width = face.height = 8;
			face.getContext('2d').drawImage(skin.canvas, 8, 8, 8, 8, 0, 0, 8, 8);
			const label = document.createElement('span');
			label.textContent = name;
			const remove = document.createElement('button');
			remove.dataset.act = 'removeSkin';
			remove.dataset.name = name;
			remove.setAttribute('aria-label', 'Remove ' + name);
			remove.innerHTML = icon('x');
			chip.append(face, label, remove);
			return chip;
		}));
		this.q('.audioName').textContent = assets.audio ? assets.audio.name : 'No audio. A chosen file is mixed into the export.';
		this.autosave();
	}
	async do_addSkin() {
		const files = await this.pick('image/png', true);
		for (const file of files) {
			try {
				await addSkin(file.name, await fileToDataURL(file));
			} catch (err) {
				this.toast(`${file.name}: ${err.message}`, 4000);
			}
		}
		this.refreshAssets();
		return this.run();
	}
	async do_addAudio() {
		const [file] = await this.pick('audio/*');
		if (!file) return;
		if (file.size > 30e6) return this.toast('Audio must be under 30 MB');
		assets.audio = {name: file.name, url: await fileToDataURL(file)};
		this.refreshAssets();
	}
	do_removeAudio() {
		assets.audio = null;
		this.refreshAssets();
	}

	/* ---------- project ---------- */
	serialize() {
		return {
			format: 'mcstudio', version: 1,
			code: this.q('.source').value,
			skins: Object.fromEntries(Object.entries(assets.skins).map(([name, s]) => [name, s.url])),
			audio: assets.audio,
			settings: {quality: this.q('.quality').value, from: this.q('.from').value, to: this.q('.to').value},
		};
	}
	async apply(project) {
		if (!project || project.format !== 'mcstudio' || typeof project.code !== 'string') throw new Error('This is not an MC Studio project');
		const skins = assets.skins;
		assets.skins = {};
		try {
			for (const [name, url] of Object.entries(project.skins || {})) {
				if (!/^data:image\/png;base64,/.test(url)) throw new Error('Project contains an invalid skin');
				await addSkin(name, url);
			}
		} catch (err) {
			assets.skins = skins;
			throw err;
		}
		const audio = project.audio;
		assets.audio = audio && /^data:/.test(audio.url) ? {name: String(audio.name), url: audio.url} : null;
		this.q('.source').value = project.code;
		for (const key of ['quality', 'from', 'to']) {
			if (project.settings && project.settings[key] !== undefined) this.q('.' + key).value = project.settings[key];
		}
		this.refreshAssets();
	}
	autosave() {
		if (!this.ready) return;
		clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => store('readwrite', s => s.put(this.serialize(), 'project')).catch(() => {}), 500);
	}
	async restore() {
		this.q('.source').value = DEFAULT_CODE;
		try {
			const saved = await store('readonly', s => s.get('project'));
			if (saved) await this.apply(saved);
		} catch (err) {
			console.warn('MC Studio autosave could not be read', err);
		}
		this.ready = true;
		this.refreshAssets();
	}
	do_save() {
		this.download(new Blob([JSON.stringify(this.serialize())], {type: 'application/json'}), 'project.mcstudio');
		this.toast('Project saved');
	}
	async do_open() {
		const [file] = await this.pick('');
		if (!file) return;
		await this.apply(JSON.parse(await file.text()));
		return this.run();
	}

	/* ---------- output ---------- */
	async job(label, fn) {
		if (this.busy) return;
		if (!this.meta) return this.toast('Run the scene without errors first');
		this.pause();
		const overlay = this.q('.progress'), bar = this.q('.bar span');
		const controller = this.controller = new AbortController();
		this.busy = true;
		overlay.hidden = false;
		bar.style.width = '0';
		this.q('.progress .label').textContent = label;
		const progress = p => {
			bar.style.width = (p * 100).toFixed(1) + '%';
			this.q('.progress .label').textContent = `${label} ${Math.round(p * 100)}%`;
		};
		try {
			await this.lock(() => fn(progress, controller.signal));
		} catch (err) {
			if (controller.signal.aborted) this.toast('Cancelled');
			else this.fail(err);
		} finally {
			this.busy = false;
			overlay.hidden = true;
			// a cancelled or failed job can leave the preview at export size
			this.renderer.setSize(this.meta || this.renderer.meta, 1);
			this.draw().catch(err => this.fail(err));
		}
	}
	do_cancel() { if (this.controller) this.controller.abort(); }
	do_export() {
		return this.job('Exporting', async (onProgress, signal) => {
			const {duration} = this.meta;
			const from = Math.max(0, Math.min(duration, +this.q('.from').value || 0));
			const to = Math.max(0, Math.min(duration, +this.q('.to').value || duration));
			if (to <= from) throw new Error('Export range is empty: check From and To in Settings');
			const result = await exportVideo({renderer: this.renderer, runtime: this.runtime, meta: this.meta, factor: +this.q('.quality').value, range: [from, to], onProgress, signal});
			this.lastExport = result;
			this.download(result.blob, 'mc_studio.' + result.ext);
			this.toast(result.note || `Saved mc_studio.${result.ext} (${result.frames} frames)`, 4000);
		});
	}
	do_review() {
		return this.job('Making review sheet', async () => {
			this.renderer.setSize(this.meta, 1);
			const blob = await reviewSheet({renderer: this.renderer, runtime: this.runtime, meta: this.meta});
			this.download(blob, 'review_sheet.png');
			this.toast('Review sheet saved. Upload it to your AI.', 3500);
		});
	}
	async do_bake() {
		const def = this.defs.find(d => d.id === this.q('.player').value);
		if (!def) return this.toast('This scene has no player to bake');
		let model;
		await this.job('Baking', async onProgress => {
			model = await bakePlayer({runtime: this.runtime, meta: this.meta, def, onProgress});
		});
		if (!model) return;
		this.close();
		Codecs.project.load(model, {path: model.name + '.bbmodel', no_file: true});
		if (Modes.options.animate) Modes.options.animate.select();
		if (Animation.all[0]) Animation.all[0].select();
	}

	open() {
		this.root.hidden = false;
		this.draw().catch(err => this.fail(err));
	}
	close() {
		this.pause();
		this.root.hidden = true;
	}
	do_close() { this.close(); }
}

export function openMCStudio() {
	if (!studio) studio = new Studio();
	else studio.open();
	window.MCStudioInstance = studio;
	return studio;
}
window.openMCStudio = openMCStudio;

function addLauncher() {
	const style = document.createElement('style');
	style.textContent = STYLES.slice(STYLES.indexOf('#mcs_fab'));
	document.head.appendChild(style);
	const button = document.createElement('button');
	button.id = 'mcs_fab';
	button.type = 'button';
	button.innerHTML = `${icon('film-slate')}<span>Studio</span>`;
	button.setAttribute('aria-label', 'Open MC Studio');
	button.onclick = openMCStudio;
	// lives in the title bar so it never covers editor controls or dialogs
	const free = document.getElementById('header_free_bar');
	if (free) free.after(button);
	else document.querySelector('header').appendChild(button);
	if (new URLSearchParams(location.search).has('studio')) openMCStudio();
}

BARS.defineActions(function() {
	new Action('mc_studio', {
		name: 'MC Studio',
		description: 'AI animation studio for Minecraft videos',
		icon: 'movie',
		category: 'file',
		click() {
			openMCStudio();
		},
	});
	setTimeout(addLauncher, 0);
});
