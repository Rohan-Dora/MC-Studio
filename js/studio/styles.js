// Mobile first; the two-column layout starts at 900px. Flat colours only.
export const STYLES = `
#mcs { --bg:#0a0a0d; --s1:#121217; --s2:#1a1a21; --s3:#25252f; --line:#2a2a35; --text:#f4f4f7; --muted:#9a9aa8;
	--red:#ff2541; --red-hover:#ff4d63; --red-press:#d9102b; --red-soft:#2b0d13; --red-100:#ffd9de;
	position:fixed; inset:0; z-index:100000; background:var(--bg); color:var(--text); display:grid; overflow:hidden;
	grid-template-columns:100%; grid-template-rows:auto auto auto 1fr auto; grid-template-areas:"top" "stage" "transport" "panel" "tabs";
	font:14px/1.4 Assistant, system-ui, sans-serif; padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
#mcs[hidden], #mcs [hidden] { display:none !important; }
#mcs * { box-sizing:border-box; margin:0; }
#mcs button, #mcs select, #mcs input, #mcs textarea { color:inherit; }
#mcs button, #mcs select, #mcs input[type] { font-family:Assistant, system-ui, sans-serif; font-size:14px; }
#mcs button { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:44px; min-width:44px; padding:0 14px; border:0; border-radius:10px; background:var(--s2); cursor:pointer; font-weight:700; white-space:nowrap; line-height:1; }
#mcs button:hover { background:var(--s3); color:var(--text); text-decoration:none; }
#mcs button:focus-visible, #mcs select:focus-visible, #mcs textarea:focus-visible, #mcs input:focus-visible { outline:2px solid var(--red); outline-offset:1px; }
#mcs button.primary { background:var(--red); color:#fff; }
#mcs button.primary:hover { background:var(--red-hover); }
#mcs button.primary:active { background:var(--red-press); }
#mcs button:disabled { opacity:.45; cursor:default; }
#mcs i.ph { font-size:20px; }
#mcs .top { grid-area:top; display:flex; align-items:center; gap:8px; padding:8px 10px; background:var(--s1); border-bottom:1px solid var(--line); min-width:0; }
#mcs .logo { width:32px; height:32px; border-radius:8px; }
#mcs .brand { font:900 17px Montserrat, sans-serif; margin-right:auto; white-space:nowrap; }
#mcs .brand b { color:var(--red); }
#mcs .stage { grid-area:stage; position:relative; background:#000; display:flex; align-items:center; justify-content:center; height:34vh; min-height:180px; min-width:0; overflow:hidden; }
#mcs .stage canvas { max-width:100%; max-height:100%; width:auto; height:auto; display:block; }
#mcs .badge { position:absolute; left:8px; bottom:8px; right:8px; padding:8px 10px; border-radius:8px; background:var(--red-soft); color:var(--red-100); font-size:13px; max-height:80%; overflow:auto; white-space:pre-wrap; }
#mcs .badge button { margin-top:8px; }
#mcs .progress { position:absolute; inset:0; background:var(--bg); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:20px; text-align:center; }
#mcs .bar { width:min(320px,80%); height:8px; border-radius:4px; background:var(--s3); overflow:hidden; }
#mcs .bar span { display:block; height:100%; width:0; background:var(--red); }
#mcs .transport { grid-area:transport; display:flex; align-items:center; gap:8px; padding:6px 10px; background:var(--s1); border-bottom:1px solid var(--line); min-width:0; }
#mcs .transport input[type=range] { flex:1; min-width:0; height:32px; padding:0; background:transparent; appearance:none; -webkit-appearance:none; }
#mcs input[type=range]::-webkit-slider-runnable-track { height:6px; border-radius:3px; background:var(--s3); }
#mcs input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:20px; height:20px; margin-top:-7px; border:0; border-radius:10px; background:var(--red); }
#mcs input[type=range]::-moz-range-track { height:6px; border-radius:3px; background:var(--s3); }
#mcs input[type=range]::-moz-range-thumb { width:20px; height:20px; border:0; border-radius:10px; background:var(--red); }
#mcs .time { font-variant-numeric:tabular-nums; color:var(--muted); font-size:12px; min-width:76px; text-align:right; }
#mcs .panel { background:var(--bg); grid-area:panel; min-height:0; overflow:auto; padding:10px; display:flex; flex-direction:column; gap:10px; }
#mcs .pane { background:transparent; display:flex; flex-direction:column; gap:10px; }
#mcs .pane.code { flex:1; min-height:220px; }
#mcs textarea { width:100%; flex:1; min-height:140px; resize:none; background:var(--s1); border:1px solid var(--line); border-radius:10px; padding:10px; font:13px/1.55 ui-monospace, Menlo, Consolas, monospace; white-space:pre; tab-size:2; }
#mcs .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
#mcs .row > .grow { flex:1; }
#mcs select, #mcs input[type=number], #mcs input[type=text] { min-height:44px; border-radius:10px; border:1px solid var(--line); background:var(--s2); padding:0 10px; max-width:100%; }
#mcs input[type=number] { width:90px; }
#mcs .card { background:var(--s1); border:1px solid var(--line); border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:10px; }
#mcs h3 { font:900 13px Montserrat, sans-serif; text-transform:none; }
#mcs p { color:var(--muted); font-size:13px; }
#mcs .chip { display:inline-flex; align-items:center; gap:8px; background:var(--s2); border-radius:10px; padding:4px 4px 4px 10px; }
#mcs .chip canvas { width:24px; height:24px; image-rendering:pixelated; border-radius:4px; }
#mcs pre { background:var(--bg); border-radius:8px; padding:10px; font-size:12px; white-space:pre-wrap; max-height:320px; overflow:auto; user-select:text; }
#mcs .tabs { grid-area:tabs; display:grid; grid-template-columns:repeat(4,1fr); background:var(--s1); border-top:1px solid var(--line); }
#mcs .tabs button { flex-direction:column; gap:3px; min-height:56px; border-radius:0; background:transparent; font-size:11px; color:var(--muted); }
#mcs .tabs button.on { color:var(--red); box-shadow:inset 0 2px 0 var(--red); }
#mcs .toast { position:absolute; left:50%; transform:translateX(-50%); bottom:70px; background:var(--text); color:var(--bg); padding:10px 14px; border-radius:10px; font-weight:700; max-width:90%; z-index:2; pointer-events:none; }
@media (max-width:420px) { #mcs .wide { display:none; } #mcs button { padding:0 11px; } }
@media (max-width:899px) and (orientation:landscape) and (max-height:520px) {
	#mcs { grid-template-columns:1fr 1fr; grid-template-rows:auto 1fr auto auto; grid-template-areas:"top top" "stage panel" "transport panel" "tabs tabs"; }
	#mcs .stage { height:auto; min-height:0; }
	#mcs .tabs button { flex-direction:row; min-height:44px; }
}
@media (min-width:900px) {
	#mcs { grid-template-columns:clamp(360px,34vw,520px) 1fr; grid-template-rows:auto auto 1fr auto; grid-template-areas:"top top" "tabs stage" "panel stage" "panel transport"; }
	#mcs .stage { height:auto; min-height:0; padding:16px; border-left:1px solid var(--line); }
	#mcs .tabs { border-top:0; border-right:0; border-bottom:1px solid var(--line); }
	#mcs .tabs button { flex-direction:row; gap:6px; min-height:44px; font-size:13px; }
	#mcs .tabs button.on { box-shadow:inset 0 -2px 0 var(--red); }
	#mcs .transport { border-left:1px solid var(--line); border-top:1px solid var(--line); border-bottom:0; padding:10px 16px; }
	#mcs .toast { bottom:90px; }
}
#mcs_fab { flex:none; align-self:center; display:inline-flex; align-items:center; justify-content:center; gap:6px; height:30px; margin:0 8px; padding:0 14px; border:0; border-radius:15px; background:#ff2541; color:#fff; font:900 13px Montserrat, sans-serif; line-height:1; cursor:pointer; text-decoration:none; -webkit-app-region:no-drag; }
#mcs_fab:hover { background:#ff4d63; color:#fff; }
#mcs_fab i { font-size:18px; }
`;
