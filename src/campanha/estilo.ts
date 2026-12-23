// Estilo visual do modo campanha: as cores e as fontes de Ártia (roxo escuro, turquesa,
// Oxanium nos títulos e Alegreya no texto).
// Injetado uma vez por index.ts junto ao ESTILO base.
export const ESTILO_CAMPANHA = `
<style id="camp-style-x">
.cAMP h1,.cAMP h2,.cAMP h3,.cAMP-sheet h2,.cAMP-poiLabel,.cAMP-eyebrow,.cAMP-stepNum,.cAMP-panelTitle,.cAMP-mark,.cAMP-choice b,
.cAMP-companion b,.cAMP-loci b,.cAMP-nodeBody b,.cAMP-dlgHead b,.cAMP-cardCell b,.cAMP-heroChip b,.cAMP-die{font-family:Oxanium,system-ui,sans-serif}
.cAMP-capa{display:block;width:100%;max-height:230px;object-fit:cover;object-position:50% 30%;border-radius:10px;
  border:1px solid rgba(95,217,197,.35);box-shadow:0 14px 40px rgba(0,0,0,.55);margin:6px 0 10px}
@media(max-height:520px){.cAMP-capa{max-height:110px}}
/* ---------- Mapa grande com deslize ---------- */
.cAMP-mapScreen{position:absolute;inset:0;overflow:hidden;background:#0b0914;touch-action:none;user-select:none;-webkit-user-select:none}
.cAMP-world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;cursor:grab}
.cAMP-world.arrastando{cursor:grabbing}
.cAMP-worldBg{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;pointer-events:none;
  box-shadow:inset 0 0 120px rgba(0,0,0,.55)}
.cAMP-roads{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.cAMP-roads path{fill:none;stroke:rgba(157,247,230,.5);stroke-width:7;stroke-linecap:round;stroke-dasharray:2 16;
  filter:drop-shadow(0 1px 2px rgba(0,0,0,.8))}
.cAMP-regionBox{fill:rgba(11,9,20,.14);stroke:rgba(157,247,230,.55);stroke-width:3;stroke-dasharray:18 12;rx:26}
.cAMP-regionName{fill:#d6fff6;font:700 44px Oxanium,sans-serif;letter-spacing:6px;text-transform:uppercase;
  paint-order:stroke;stroke:rgba(9,7,18,.9);stroke-width:8px;stroke-linejoin:round}
.cAMP-regionSub{fill:#5fd9c5;font:600 26px Oxanium,sans-serif;letter-spacing:3px;
  paint-order:stroke;stroke:rgba(9,7,18,.9);stroke-width:7px;stroke-linejoin:round}
.cAMP-poiCp{position:absolute;top:-8px;right:-12px;font-size:15px;filter:drop-shadow(0 2px 4px #000)}
.cAMP-poi.cpImportante .cAMP-poiDot{border-width:3px;box-shadow:0 0 0 4px rgba(185,153,255,.28),0 4px 14px rgba(0,0,0,.65)}
.cAMP-poi.done .cAMP-poiCp{color:#8fd39a}
.cAMP-fogLayer{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 40% 60%,transparent 30%,rgba(7,5,14,.62) 78%)}
/* POIs */
.cAMP-poi{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6px;
  background:none;border:0;padding:0;cursor:pointer;font-family:Alegreya,Georgia,serif;color:#ece8fb;transition:filter .18s}
.cAMP-poiDot{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:20px;
  background:radial-gradient(circle at 35% 30%,#2c2150,#130f26);border:2px solid #5fd9c5;
  box-shadow:0 4px 14px rgba(0,0,0,.65),0 0 0 rgba(95,217,197,0);transition:transform .18s,box-shadow .18s}
.cAMP-poiLabel{font-size:13px;letter-spacing:.06em;text-transform:uppercase;text-shadow:0 2px 6px #000,0 0 12px #000;
  white-space:nowrap;background:rgba(11,9,20,.72);padding:3px 10px;border:1px solid rgba(255,255,255,.16);border-radius:3px}
.cAMP-poi.perto .cAMP-poiDot{transform:scale(1.22);box-shadow:0 6px 20px rgba(0,0,0,.7),0 0 26px rgba(95,217,197,.55)}
.cAMP-poi.perto .cAMP-poiLabel{border-color:#5fd9c5;color:#d6fff6}
.cAMP-poi.done .cAMP-poiDot{border-color:#8fd39a}
.cAMP-poi.done .cAMP-poiLabel{border-color:rgba(143,211,154,.5)}
.cAMP-poi.locked{filter:grayscale(.85) brightness(.7)}
.cAMP-poi.tipo-principal .cAMP-poiDot{border-color:#b999ff}
.cAMP-poi.tipo-secundaria .cAMP-poiDot{border-color:#5fd9c5}
.cAMP-poi.tipo-loja .cAMP-poiDot{border-color:#7fc4e8}
.cAMP-poi.tipo-guilda .cAMP-poiDot{border-color:#c99ae8}
.cAMP-poi.tipo-ferreiro .cAMP-poiDot{border-color:#f0954a}
.cAMP-poi.tipo-exploracao .cAMP-poiDot{border-color:#8fd39a}
.cAMP-poi.tipo-perigo .cAMP-poiDot{border-color:#ff7a6a;animation:cAMPpulse 1.6s infinite}
@keyframes cAMPpulse{0%,100%{box-shadow:0 0 0 rgba(255,90,70,0)}50%{box-shadow:0 0 22px rgba(255,90,70,.6)}}
.cAMP-poiFog{position:absolute;transform:translate(-50%,-50%);width:54px;height:54px;border-radius:50%;
  background:rgba(9,7,18,.8);border:1px dashed rgba(255,255,255,.28);display:grid;place-items:center;
  color:#85819f;font-size:18px;pointer-events:none}
/* HUD do mapa */
.cAMP-mapHud{position:absolute;left:0;right:0;top:0;z-index:5;display:flex;gap:10px;align-items:center;justify-content:space-between;
  padding:10px clamp(10px,2vw,22px);background:linear-gradient(180deg,rgba(9,7,18,.92),rgba(9,7,18,.55) 70%,transparent);
  pointer-events:none;flex-wrap:wrap}
.cAMP-mapHud>*{pointer-events:auto}
.cAMP-cal{display:flex;gap:10px;align-items:center;background:rgba(0,0,0,.5);border:1px solid rgba(95,217,197,.4);
  padding:7px 12px;border-radius:4px;font-size:13px;color:#bff5ea;letter-spacing:.05em}
.cAMP-res{display:flex;gap:8px;flex-wrap:wrap}
.cAMP-res span{background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.16);padding:6px 11px;border-radius:4px;
  font-size:12px;color:#c6c3dc}
.cAMP-res b{color:#f4f1ff}
/* Legenda */
.cAMP-legend{position:absolute;left:12px;bottom:12px;z-index:5;background:rgba(9,7,18,.85);border:1px solid rgba(255,255,255,.14);
  border-radius:6px;padding:10px 12px;font-size:11px;color:#aca9c6;display:flex;gap:12px;flex-wrap:wrap;max-width:min(72vw,560px)}
.cAMP-legend i{display:inline-block;width:10px;height:10px;border-radius:50%;border:2px solid #5fd9c5;margin-right:5px;vertical-align:-1px}
/* Ficha do ponto (bottom sheet) */
.cAMP-sheet{position:absolute;left:0;right:0;bottom:0;z-index:6;transform:translateY(110%);transition:transform .28s cubic-bezier(.2,.9,.3,1);
  background:linear-gradient(180deg,rgba(17,13,30,.97),rgba(11,9,20,.99));border-top:2px solid #5fd9c5;
  box-shadow:0 -18px 50px rgba(0,0,0,.6);padding:16px clamp(14px,3vw,30px) 20px;max-height:64%;overflow:auto}
.cAMP-sheet.on{transform:translateY(0)}
.cAMP-sheetHead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}
.cAMP-sheet h2{margin:2px 0 4px;font-size:clamp(18px,3vw,26px);color:#f4f1ff}
.cAMP-chipEstado{font-size:11px;letter-spacing:.16em;text-transform:uppercase;padding:5px 10px;border-radius:3px;border:1px solid}
.cAMP-chipEstado.ativo{color:#8fd39a;border-color:#8fd39a}
.cAMP-chipEstado.done{color:#5fd9c5;border-color:#5fd9c5}
.cAMP-chipEstado.locked{color:#9591b0;border-color:rgba(255,255,255,.3)}
.cAMP-sheetMeta{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.cAMP-sheetMeta span{font-size:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);
  padding:5px 10px;border-radius:3px;color:#c6c3dc}
.cAMP-viajar{margin-top:6px}
/* ---------- Pausa / salvar ---------- */
.cAMP-pauseRow{display:grid;gap:10px;max-width:420px;margin:18px auto}
.cAMP-saveNote{font-size:12px;color:#8fd39a;margin-top:8px}
/* ---------- Tela de continuar ---------- */
.cAMP-continueCard{max-width:520px;margin:22px auto;text-align:left;background:rgba(0,0,0,.4);
  border:1px solid rgba(95,217,197,.45);border-radius:8px;padding:18px 20px}
.cAMP-continueRow{display:flex;justify-content:space-between;padding:6px 0;font-size:14px;color:#c6c3dc;
  border-bottom:1px dashed rgba(255,255,255,.1)}
.cAMP-continueRow b{color:#f4f1ff}
/* ---------- Livro ---------- */
.cAMP-book{max-width:760px;margin:0 auto;animation:campIn .3s ease}
.cAMP-bookPage{background:linear-gradient(180deg,rgba(26,20,46,.96),rgba(14,11,26,.98));
  border:1px solid rgba(95,217,197,.5);border-radius:10px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.6);
  animation:pageIn .34s ease}
@keyframes pageIn{from{opacity:0;transform:translateX(26px) rotate(.6deg)}to{opacity:1;transform:none}}
.cAMP-bookPage img{width:100%;max-height:300px;object-fit:cover;display:block;border-bottom:1px solid rgba(95,217,197,.35)}
.cAMP-bookBody{padding:18px 22px 22px}
.cAMP-bookBody .texto{font-size:16px;line-height:1.65;color:#dfdbf2;font-style:italic}
.cAMP-bookDots{display:flex;gap:6px;justify-content:center;margin-top:12px}
.cAMP-bookDots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.22)}
.cAMP-bookDots i.on{background:#5fd9c5}
/* ---------- Diálogo ---------- */
.cAMP-dlg{max-width:680px;margin:0 auto;background:linear-gradient(180deg,rgba(17,13,30,.96),rgba(11,9,20,.98));
  border:1px solid rgba(185,153,255,.55);border-radius:10px;box-shadow:0 24px 70px rgba(0,0,0,.65);overflow:hidden;
  animation:campIn .28s ease}
.cAMP-dlgHead{display:flex;gap:14px;align-items:center;padding:16px 20px 8px}
.cAMP-dlgHead img{width:64px;height:88px;object-fit:cover;object-position:top;border:1px solid rgba(95,217,197,.5);border-radius:4px}
.cAMP-dlgHead b{display:block;color:#f4f1ff;font-size:17px}
.cAMP-dlgHead small{display:block;color:#5fd9c5;letter-spacing:.14em;text-transform:uppercase;font-size:10px;margin-top:3px}
.cAMP-dlgFala{padding:10px 22px 6px;font-size:16px;line-height:1.6;color:#dfdbf2}
.cAMP-dlgOps{display:grid;gap:8px;padding:12px 16px 18px}
.cAMP-dlgOp{text-align:left;cursor:pointer;background:rgba(185,153,255,.1);border:1px solid rgba(185,153,255,.45);
  color:#ece8fb;padding:12px 14px;border-radius:6px;font-family:Alegreya,Georgia,serif;font-size:14px;transition:background .15s}
.cAMP-dlgOp:hover{background:rgba(185,153,255,.22);border-color:#b999ff}
/* ---------- Deck da campanha ---------- */
.cAMP-deckSec{margin-top:16px}
.cAMP-deckSec h3{font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#5fd9c5;margin-bottom:8px}
.cAMP-cardGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.cAMP-cardCell{background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:10px;
  display:flex;flex-direction:column;gap:8px;transition:border-color .15s}
.cAMP-cardCell:hover{border-color:#5fd9c5}
.cAMP-cardCell img{width:100%;border-radius:5px;display:block;box-shadow:0 8px 22px rgba(0,0,0,.5)}
.cAMP-cardCell b{font-size:13px;color:#f4f1ff}
.cAMP-cardCell small{font-size:11px;color:#8b88a8}
.cAMP-cardCell .fonte{font-size:10px;color:#5fd9c5;letter-spacing:.06em;text-transform:uppercase}
.cAMP-cardCell button{margin-top:auto}
.cAMP-deckCount{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0 2px}
/* ---------- Loja / Ferreiro ---------- */
.cAMP-shopRow{display:flex;gap:12px;align-items:center;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);
  border-radius:8px;padding:10px 14px;margin-bottom:10px;flex-wrap:wrap}
.cAMP-shopRow img{width:64px;border-radius:4px}
.cAMP-shopRow .info{flex:1;min-width:200px}
.cAMP-shopRow .info b{display:block;color:#f4f1ff}
.cAMP.shopTitle{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
/* ---------- Side quests ---------- */
.cAMP-sqItem{display:flex;gap:12px;align-items:flex-start;background:rgba(0,0,0,.35);
  border:1px solid rgba(95,217,197,.35);border-radius:8px;padding:12px 14px;margin-bottom:10px;flex-wrap:wrap}
.cAMP-sqItem.done{border-color:rgba(143,211,154,.45);opacity:.75}
.cAMP-sqTag{font-size:10px;letter-spacing:.16em;text-transform:uppercase;padding:4px 9px;border-radius:3px;
  border:1px solid rgba(255,255,255,.3);color:#c6c3dc}
.cAMP-sqTag.carta{border-color:#5fd9c5;color:#bff5ea}
.cAMP-sqTag.recurso{border-color:#7fc4e8;color:#a8dcf3}
.cAMP-sqTag.historia{border-color:#c99ae8;color:#dcc4f3}
/* ---------- Conclusão / resumo ---------- */
.cAMP-resumo{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:14px 0}
.cAMP-resumo div{background:rgba(0,0,0,.4);border:1px solid rgba(95,217,197,.4);border-radius:6px;padding:10px 16px;text-align:center}
.cAMP-resumo b{display:block;font-size:22px;color:#f4f1ff}
.cAMP-resumo small{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#5fd9c5}
.cAMP-mark{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#85819f;margin-top:14px}
/* ---------- Transições ---------- */
.cAMP-fade{animation:campFade .3s ease}
@keyframes campFade{from{opacity:0}to{opacity:1}}
@media (max-width:700px){
  .cAMP-legend{display:none}
  .cAMP-poiLabel{font-size:11px}
}
/* Celular deitado (tela baixa): o botão de seguir tem de aparecer sem rolar. */
@media (max-height:520px){
  .cAMP:has(> .cAMP-drawCard){display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:26px;align-content:center}
  .cAMP:has(> .cAMP-drawCard) > *{grid-column:2}
  .cAMP.cAMP > .cAMP-drawCard{grid-column:1;grid-row:1 / span 12;align-self:center;width:auto;height:min(400px,calc(100vh - 40px));margin:0}
  [data-camp-entrada]:has(.cAMP-continueCard) .cAMP-capa{display:none}
  .cAMP-continueCard{margin:8px auto}
  .cAMP-continueRow{padding:3px 0}
  .cAMP-pauseRow{display:flex;justify-content:center;align-items:center;margin:10px auto;max-width:none}
  .cAMP-bookPage{display:grid;grid-template-columns:38% minmax(0,1fr)}
  .cAMP-bookPage:not(:has(> img)){display:block}
  .cAMP-bookPage img{height:100%;max-height:none;min-height:0;border-bottom:0;border-right:1px solid rgba(95,217,197,.35)}
  .cAMP-bookBody{padding:12px 16px}
  .cAMP-bookBody .texto{font-size:14px;line-height:1.5}
  .cAMP-choices{gap:8px;margin-top:10px}
  .cAMP-choice{padding:9px 14px}
}
/* A campanha funciona em retrato (tablet/celular): suprime o aviso de giro. */
body:has(.cAMP-root) #rotate, body.cAMP-on #rotate{display:none !important}
</style>`;
