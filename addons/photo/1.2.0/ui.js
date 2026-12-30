/* The windows of the photo editor: how they look, and the icons that the app does not have. The colours are those of the app, by their names. */
const PATHS={
  look:'M19 10v9H5V5h9V3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2v-9h-2zm-2 0l1-2 2-1-2-1-1-2-1 2-2 1 2 1 1 2zm-4 1l-1-3-1 3-3 1 3 1 1 3 1-3 3-1-3-1z',
  crop:'M17 15h2V7a2 2 0 0 0-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z',
  words:'M5 4v3h5.5v12h3V7H19V4H5z',
  frame:'M3 3v18h18V3H3zm16 16H5V5h14v14zM8 8v8h8V8H8zm6 6h-4v-4h4v4z',
  cut:'M6 2a4 4 0 1 0 1.7 7.6L10 12l-2.3 2.4a4 4 0 1 0 1.9 1.9L12 14l7 7h3v-1L9.6 7.7A4 4 0 0 0 6 2zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm0 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 3l-6 6 2 2 7-7V3z',
  tune:'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  undo:'M12.5 8a10.5 10.5 0 0 0-6.9 2.6L2 7v9h9l-3.6-3.6a8 8 0 0 1 12.7 3.6l2.4-.8A10.5 10.5 0 0 0 12.5 8z',
  turn:'M12 5V1l5 5-5 5V7a5 5 0 1 0 5 5h2a7 7 0 1 1-7-7z',
  flip:'M11 2h2v20h-2V2zM9 6v12H2L9 6zm6 0l7 12h-7V6z',
  pick:'M3 9V3h6v2H5v4H3zm12-6h6v6h-2V5h-4V3zM3 15h2v4h4v2H3v-6zm16 0h2v6h-6v-2h4v-4zm-7-6a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  add:'M7 14a3 3 0 0 0-3 3c0 1.3-1.2 2-2 2 1 1.2 2.5 2 4 2a4 4 0 0 0 4-4 3 3 0 0 0-3-3zM20.7 4.6l-1.3-1.3a1 1 0 0 0-1.4 0l-9 9L11.8 15l8.9-9a1 1 0 0 0 0-1.4z',
  del:'M16.2 3.6l5 5a2 2 0 0 1 0 2.8L12 20.5a4 4 0 0 1-5.7 0L2.8 17a2 2 0 0 1 0-2.8L13.4 3.6a2 2 0 0 1 2.8 0zm-12 12l3.6 3.5a2 2 0 0 0 2.8 0l3.5-3.5-5-5-4.9 5z',
  grab:'M22 8.5h-2V5.4L5.4 20h3.1v2H2v-6.5h2v3.1L18.6 4h-3.1V2H22v6.5z'
};
export const icon=(n,cls)=>PATHS[n]?ic('',cls).replace('d=""',`d="${PATHS[n]}"`):ic(n,cls);

const CSS=`
.modal-backdrop.axp{padding:0;background:var(--bg);align-items:stretch;height:var(--app-h,100%)}
.axp [hidden]{display:none!important}
.axp-p{display:flex;flex-direction:column;width:100%;max-width:1100px;min-width:0;padding-top:env(safe-area-inset-top)}
.axp-h{display:flex;align-items:center;gap:2px;padding:6px 8px}
.axp-h h3{flex:1;margin:0;font-size:calc(19px*var(--fs));line-height:1.3}
.axp .m-icon-btn:disabled{opacity:.35}.axp-re svg{transform:scaleX(-1)}
.axp :focus-visible{outline-offset:-2px}
.axp-g{flex:1;min-height:0;display:grid;grid-template:repeat(3,minmax(0,1fr))/repeat(2,minmax(0,1fr));gap:12px;padding:6px 16px}
.axp-t{position:relative;border:0;padding:0;border-radius:18px;background:var(--surface-2);color:var(--ink);overflow:hidden}
.axp-t canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%}
.axp-t.top canvas{object-position:50% 0}
.axp-t.all{background:var(--accent-soft)}.axp-t.all canvas{object-fit:contain;object-position:50% 50%}
.axp-t.stk canvas{padding:8px}
.axp-t[aria-pressed=true]{box-shadow:0 0 0 3px var(--bg),0 0 0 6px var(--accent)}
.axp-n,.axp-t i{position:absolute;bottom:8px;border-radius:99px}
.axp-n{inset-inline-start:8px;max-width:calc(100% - 52px);padding:3px 11px;background:var(--surface);font-weight:600;font-size:calc(13px*var(--fs));line-height:1.4;text-align:start}
.axp-t i{display:none;inset-inline-end:8px;padding:5px;background:var(--accent);color:var(--accent-ink)}
.axp-t[aria-pressed=true] i{display:block}
.axp-t .btn-spin,.axp-wait{position:absolute;inset:0;margin:auto;color:var(--sub)}
.axp-w,.axp-e{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px;color:var(--accent);background:var(--accent-soft);font-size:calc(15px*var(--fs));font-weight:700;line-height:1.35}
.axp-e{background:none}
.axp-w small{font-size:calc(12.5px*var(--fs));font-weight:400;color:var(--ink)}
.axp-go{display:flex;gap:10px;padding:14px 16px calc(16px + env(safe-area-inset-bottom))}.axp-go .m-btn:first-child{flex:1}
.axp-s{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.axp-s>canvas:first-child{position:absolute;inset:0;width:100%;height:100%}
.axp-f{position:relative}.axp-f.trim{overflow:hidden}.axp-f canvas{display:block;width:100%;height:100%}
.axp-f.clear{background:repeating-conic-gradient(rgba(127,127,127,.3) 0 25%,rgba(127,127,127,.14) 0 50%) 0 0/24px 24px}
.axp-send{position:absolute;bottom:14px;inset-inline-end:14px;box-shadow:var(--shadow-2)}
.axp-s.held .axp-send,.axp-s.held .axp-q{opacity:.15}
.axp-wait{width:44px;height:44px;color:#fff;filter:drop-shadow(0 0 4px #000)}
.axp-k{position:absolute;outline:2px solid #fff;box-shadow:0 0 0 9999px rgba(8,13,20,.62);--w:linear-gradient(rgba(255,255,255,.5),rgba(255,255,255,.5));background:var(--w) 33.3% 0/1px 100%,var(--w) 66.6% 0/1px 100%,var(--w) 0 33.3%/100% 1px,var(--w) 0 66.6%/100% 1px;background-repeat:no-repeat}
.axp-k b{position:absolute;width:26px;height:26px;border:0 solid #fff}
.axp-k b:nth-child(-n+2){top:0;border-top-width:5px}.axp-k b:nth-child(n+3){bottom:0;border-bottom-width:5px}.axp-k b:nth-child(odd){left:0;border-left-width:5px}.axp-k b:nth-child(even){right:0;border-right-width:5px}
.axp-q{position:absolute;margin:-16px;padding:7px;border:0;border-radius:50%;background:var(--surface);color:var(--ink);box-shadow:var(--shadow-2);touch-action:none}.axp-q::after{content:'';position:absolute;inset:-7px}
.axp-o{display:flex;flex-direction:column;justify-content:center;min-height:calc(116px + 51px*var(--fs));padding:8px 0 6px}
.axp-r{display:flex;align-items:flex-start;gap:8px;overflow-x:auto;padding:4px 14px;scrollbar-width:none}.axp-r::-webkit-scrollbar{display:none}
.axp-r>*{flex:none}.axp-r .m-btn.sm{min-height:44px;padding-inline:12px}.axp-l .m-btn{min-height:44px}
.axp-l{display:flex;align-items:center;gap:10px;padding:0 16px}
.axp-l label{margin:0;font-size:calc(14px*var(--fs));color:var(--sub)}
.axp-l input{flex:1;min-width:0;margin:0;padding:10px 14px}
.axp-l [type=range]{height:44px;padding:0;border:0;background:none;box-shadow:none;accent-color:var(--accent)}
.axp-l output{min-width:2.6em;text-align:end;font-size:calc(14px*var(--fs));color:var(--sub)}
.axp .m-btn[aria-pressed=true]{background:var(--accent-soft);color:var(--accent)}
.axp-auto{box-shadow:inset 0 0 0 1.5px var(--line)}.axp-auto[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px var(--accent)}
.axp-m{border:0;background:none;padding:0;width:calc(56px + 10px*var(--fs));font-size:calc(12.5px*var(--fs));line-height:1.3;color:var(--sub)}
.axp-m>:first-child{display:flex;align-items:center;justify-content:center;width:56px;height:56px;margin:0 auto 4px;border-radius:15px;object-fit:cover;background:var(--surface-2)}
.axp-m[aria-pressed=true]>:first-child{box-shadow:0 0 0 2px var(--bg),0 0 0 5px var(--accent)}
.axp-i{padding:4px;border:0;border-radius:50%;background:none}
.axp-i::before{content:'';display:block;width:36px;height:36px;border-radius:50%;background:var(--c);border:2px solid rgba(127,127,127,.55)}
.axp-i[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--accent)}
.axp-y{width:52px;height:52px;border:0;padding:4px;background:none;font-size:32px;line-height:1.3}
.axp .seg{margin:4px 14px}.axp .seg button{flex:1;min-height:44px}.axp .seg [aria-pressed=true]{background:var(--surface);color:var(--accent);box-shadow:var(--shadow-1)}
.axp-b{display:flex;overflow-x:auto;scrollbar-width:none;padding:6px 4px calc(8px + env(safe-area-inset-bottom));background:var(--surface);border-top:1px solid var(--line)}
.axp-b button{flex:1 0 auto;min-width:50px;min-height:54px;padding:2px 3px;border:0;background:none;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:calc(12.5px*var(--fs));line-height:1.3;color:var(--sub)}
.axp-b span{padding:4px 9px;border-radius:99px}
.axp [aria-pressed=true]{color:var(--accent)}.axp-b [aria-pressed=true]{font-weight:700}.axp-b [aria-pressed=true] span{background:var(--accent-soft)}
.axp-x{padding:0 16px;text-align:center}.axp-x .m-btn{width:100%}.axp-x .field-hint{margin:6px 0}
.axp-bar{height:10px;border-radius:9px;background:var(--surface-2);overflow:hidden}.axp-bar i{display:block;height:100%;background:var(--accent)}
.axp-tip{margin:0;padding:8px 16px 0;min-height:calc(48px*var(--fs));text-align:center;font-size:calc(14px*var(--fs));line-height:1.45}
.axp-lens{position:absolute;top:8px;width:112px;border-radius:18px;border:3px solid #fff;background:#0b2247;box-shadow:var(--shadow-2);pointer-events:none}
.axp-all{position:absolute;bottom:10px;inset-inline-start:14px}
.axp.typing .axp-h,.axp.typing .axp-b,.axp.typing .axp-send{display:none}
@media(min-aspect-ratio:1/1){.axp-g{grid-template:repeat(2,minmax(0,1fr))/repeat(3,minmax(0,1fr))}.axp-g,.axp-go{width:100%;max-width:900px;margin:auto}}
@media(max-height:560px){.axp-o,.axp-tip{min-height:0;padding-block:4px}}
`;

/* One window over the whole screen, and over the others that are open, a call with its board too (top). The back button of the phone closes it, like any window of the app. DO: what the buttons do, by the name in data-do, and
   after a colon, which one */
export function win(ctx,id,html,onClose,DO){
  if(!ctx.state.css){const s=ctx.state.css=document.createElement('style');s.textContent=CSS;document.head.append(s);ctx.onEnd(()=>s.remove())}
  const m=document.createElement('div');m.id=id;m.className='modal-backdrop axp';
  m.innerHTML=`<div class="axp-p" role="dialog" aria-modal="true" aria-labelledby="${id}T">${html}</div>`;document.body.append(m);modalHooks[id]=onClose;
  m.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(b){const [n,v]=b.dataset.do.split(':');DO[n](v,b)}});ctx.onEnd(()=>{hideModal(id);m.remove();delete modalHooks[id]});
  return {m,q:s=>m.querySelector(s),all:s=>[...m.querySelectorAll(s)],show(){m.classList.toggle('top',wbIsActive());document.body.append(m);showModal(id)},hide:()=>hideModal(id),on:()=>m.classList.contains('on')};
}
export const button=(what,pic,name,cls)=>`<button type="button" class="m-icon-btn plain ${cls||''}" data-do="${what}" aria-label="${name}">${icon(pic)}</button>`;
export const press=(l,f)=>l.forEach(b=>b.setAttribute('aria-pressed',!!f(b)));
