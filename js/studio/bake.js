// Bake a Studio player (skin + animation) into a regular Blockbench project with keyframes
import {buildModelFromSpec} from '../io/ai_builder';
import {assets, generatedSkin, cleanName} from './assets';

const cube = (name, from, to, uv, inflate = 0) => ({name, from, to, uv, inflate});

function bones(slim) {
	const aw = slim ? 3 : 4;
	const pair = (name, from, to, inner, outer, inflate = 0.25) => [cube(name, from, to, inner), cube(name + '_layer', from, to, outer, inflate)];
	const arm = (name, lower, side, inner, outer) => {
		const x0 = side > 0 ? 4 : -4 - aw, x1 = x0 + aw, px = side * (4 + aw / 2);
		return {name, pivot: [px, 22, 0], cubes: pair(name, [x0, 18, -2], [x1, 24, 2], inner, outer),
			children: [{name: lower, pivot: [px, 18, 0], cubes: pair(lower, [x0, 12, -2], [x1, 18, 2], [inner[0], inner[1] + 6], [outer[0], outer[1] + 6])}]};
	};
	const leg = (name, lower, side, inner, outer) => {
		const x0 = side > 0 ? 0 : -4;
		return {name, pivot: [side * 2, 12, 0], cubes: pair(name, [x0, 6, -2], [x0 + 4, 12, 2], inner, outer),
			children: [{name: lower, pivot: [side * 2, 6, 0], cubes: pair(lower, [x0, 0, -2], [x0 + 4, 6, 2], [inner[0], inner[1] + 6], [outer[0], outer[1] + 6])}]};
	};
	return [{name: 'root', pivot: [0, 0, 0], children: [
		{name: 'body', pivot: [0, 12, 0], cubes: pair('body', [-4, 12, -2], [4, 24, 2], [16, 16], [16, 32]), children: [
			{name: 'head', pivot: [0, 24, 0], cubes: pair('head', [-4, 24, -4], [4, 32, 4], [0, 0], [32, 0], 0.5)},
			arm('rightArm', 'rightForearm', 1, [40, 16], [40, 32]),
			arm('leftArm', 'leftForearm', -1, [32, 48], [48, 48]),
		]},
		leg('rightLeg', 'rightShin', 1, [0, 16], [0, 32]),
		leg('leftLeg', 'leftShin', -1, [16, 48], [0, 48]),
	]}];
}

const round = v => v.map(n => Math.round(n * 1000) / 1000);

export async function bakePlayer({runtime, meta, def, onProgress}) {
	const name = cleanName(def.opts.skin || def.id);
	const skin = assets.skins[name] || generatedSkin(name);
	const tracks = {};
	const add = (bone, channel, time, value) => {
		const track = tracks[bone] || (tracks[bone] = {});
		(track[channel] || (track[channel] = [])).push({time: Math.round(time * 10000) / 10000, value: round(value)});
	};
	const total = Math.round(meta.duration * meta.fps);
	for (let i = 0; i <= total; i++) {
		const t = Math.min(i / meta.fps, meta.duration);
		const state = (await runtime.frame(t)).objects.find(o => o.id === def.id);
		add('root', 'position', t, state.pos);
		add('root', 'rotation', t, state.rot);
		add('root', 'scale', t, state.visible ? state.scale : [0, 0, 0]);
		for (const bone of ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg']) {
			const b = state.bones[bone];
			add(bone, 'rotation', t, b ? b.rot : [0, 0, 0]);
			add(bone, 'position', t, b ? b.pos : [0, 0, 0]);
		}
		for (const [limb, lower, sign] of [['rightArm', 'rightForearm', 1], ['leftArm', 'leftForearm', 1], ['rightLeg', 'rightShin', -1], ['leftLeg', 'leftShin', -1]]) {
			add(lower, 'rotation', t, [sign * (state.bend[limb] || 0), 0, 0]);
		}
		onProgress && onProgress(i / total);
	}
	const spec = {
		name: def.id,
		texture_size: [64, 64],
		bones: bones(skin.slim),
		animations: [{name: 'studio_' + def.id, length: meta.duration, loop: 'hold', snapping: Math.min(500, meta.fps), bones: tracks}],
	};
	const {model} = buildModelFromSpec(spec);
	model.textures[0].source = skin.canvas.toDataURL('image/png');
	return model;
}
