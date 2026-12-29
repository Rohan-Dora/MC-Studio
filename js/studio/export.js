// Offline, frame-exact export: MP4 (H.264) -> WebM (VP9) -> PNG sequence zip
import {Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, Quality, canEncodeVideo, getFirstEncodableAudioCodec} from './vendor/mediabunny';
import {assets} from './assets';

async function decodeAudio(start, duration) {
	if (!assets.audio) return null;
	const bytes = Uint8Array.from(atob(assets.audio.url.split(',')[1]), c => c.charCodeAt(0));
	const ctx = new AudioContext({sampleRate: 48000});
	try {
		const full = await ctx.decodeAudioData(bytes.buffer);
		// cut to the video length
		const from = Math.round(start * full.sampleRate);
		if (from >= full.length) return null;
		const length = Math.max(1, Math.min(full.length - from, Math.round(duration * full.sampleRate)));
		const channels = Math.min(2, full.numberOfChannels);
		const cut = ctx.createBuffer(channels, length, full.sampleRate);
		for (let c = 0; c < channels; c++) cut.copyToChannel(full.getChannelData(c).subarray(from, from + length), c);
		return cut;
	} finally {
		ctx.close();
	}
}

export async function chooseFormat(width, height) {
	if (typeof VideoEncoder !== 'undefined') {
		if (await canEncodeVideo('avc', {width, height})) return {codec: 'avc', ext: 'mp4', Format: Mp4OutputFormat, audio: ['aac', 'opus']};
		if (await canEncodeVideo('vp9', {width, height})) return {codec: 'vp9', ext: 'webm', Format: WebMOutputFormat, audio: ['opus']};
	}
	return {codec: null, ext: 'zip'};
}

export async function exportVideo({renderer, runtime, meta, factor = 1, range, onProgress, signal}) {
	renderer.setSize(meta, factor);
	const [start, end] = range || [0, meta.duration];
	const total = Math.max(1, Math.round((end - start) * meta.fps));
	try {
		const format = await chooseFormat(renderer.width, renderer.height);
		const check = () => {
			if (signal && signal.aborted) throw new Error('Export cancelled');
		};
		if (!format.codec) {
			const zip = new window.JSZip();
			for (let i = 0; i < total; i++) {
				check();
				await renderer.renderFrame(runtime, start + i / meta.fps);
				zip.file(`frame_${String(i).padStart(5, '0')}.png`, renderer.canvas.toDataURL('image/png').split(',')[1], {base64: true});
				onProgress && onProgress((i + 1) / total);
			}
			return {blob: await zip.generateAsync({type: 'blob'}), ext: 'zip', frames: total};
		}
		const output = new Output({format: new format.Format(), target: new BufferTarget()});
		const video = new CanvasSource(renderer.canvas, {codec: format.codec, bitrate: new Quality('high')});
		output.addVideoTrack(video, {frameRate: meta.fps});
		let audioSource = null, audioBuffer = null, note = '';
		if (assets.audio) audioBuffer = await decodeAudio(start, total / meta.fps);
		if (audioBuffer) {
			const codec = await getFirstEncodableAudioCodec(format.audio, {numberOfChannels: audioBuffer.numberOfChannels, sampleRate: audioBuffer.sampleRate});
			if (codec) {
				audioSource = new AudioBufferSource({codec, bitrate: new Quality('high')});
				output.addAudioTrack(audioSource);
			} else {
				note = 'This device cannot encode audio, so the video has no sound.';
			}
		}
		await output.start();
		try {
			// do not await yet: the muxer holds audio back until video arrives, so waiting here can deadlock
			const audioDone = audioSource ? audioSource.add(audioBuffer).then(() => audioSource.close()) : null;
			if (audioDone) audioDone.catch(() => {});
			for (let i = 0; i < total; i++) {
				check();
				await renderer.renderFrame(runtime, start + i / meta.fps);
				await video.add(i / meta.fps, 1 / meta.fps);
				onProgress && onProgress((i + 1) / total);
			}
			await audioDone;
			await output.finalize();
		} catch (err) {
			await output.cancel();
			throw err;
		}
		return {blob: new Blob([output.target.buffer], {type: format.ext === 'mp4' ? 'video/mp4' : 'video/webm'}), ext: format.ext, frames: total, note};
	} finally {
		renderer.setSize(meta, 1);
	}
}

export async function reviewSheet({renderer, runtime, meta, count = 12}) {
	const cols = 3, rows = Math.ceil(count / cols);
	const cw = meta.width >= meta.height ? 480 : 270, ch = Math.round(cw * meta.height / meta.width);
	const sheet = document.createElement('canvas');
	sheet.width = cols * cw;
	sheet.height = rows * ch;
	const ctx = sheet.getContext('2d');
	for (let i = 0; i < count; i++) {
		const t = meta.duration * (i + 0.5) / count;
		await renderer.renderFrame(runtime, t);
		const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
		ctx.drawImage(renderer.canvas, x, y, cw, ch);
		ctx.fillStyle = '#0a0a0d';
		ctx.fillRect(x, y, 112, 26);
		ctx.fillStyle = '#ffffff';
		ctx.font = '700 15px Montserrat, sans-serif';
		ctx.fillText(`${i + 1}  t=${t.toFixed(2)}s`, x + 8, y + 18);
		ctx.strokeStyle = '#ff2541';
		ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
	}
	return new Promise(resolve => sheet.toBlob(resolve, 'image/png'));
}
