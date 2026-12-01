import{SYRINGES,parseNumResult,toMg,calculate,selectSyringeModel}from"./syringe-core.mjs?v=20261201-syringe-v3";
import{renderSyringe,renderZoom}from"./syringe-view.mjs?v=20261201-syringe-v3";
const $=id=>document.getElementById(id),fmt=(v,d=3)=>Number.isFinite(v)?v.toLocaleString("ru-RU",{maximumFractionDigits:d}):"—",units={mg:"мг",mcg:"мкг"};
const SVG_TAGS=new Set(["svg","title","line","path","rect","text"]);
const SVG_ATTRS=new Set(["xmlns","viewBox","preserveAspectRatio","role","aria-label","x","y","x1","y1","x2","y2","width","height","rx","class","d","text-anchor"]);
function mountSvg(target,markup){const parsed=new DOMParser().parseFromString(markup,"image/svg+xml"),root=parsed.documentElement;if(root.localName!=="svg"||root.namespaceURI!=="http://www.w3.org/2000/svg"||parsed.querySelector("parsererror"))throw new Error("Invalid syringe SVG");for(const node of [root,...root.querySelectorAll("*")]){if(!SVG_TAGS.has(node.localName))throw new Error("Unexpected SVG element");for(const attr of [...node.attributes]){if(!SVG_ATTRS.has(attr.name))node.removeAttribute(attr.name);else if(["x","y","x1","y1","x2","y2","width","height","rx","viewBox"].includes(attr.name)&&!/^[0-9. ,+-]+$/.test(attr.value))node.removeAttribute(attr.name);else if(attr.name==="class"&&!/^[a-z0-9 -]+$/.test(attr.value))node.removeAttribute(attr.name);else if(attr.name==="d"&&!/^[ML0-9., +\\-]+$/.test(attr.value))node.removeAttribute(attr.name);else if(attr.name==="preserveAspectRatio"&&attr.value!=="xMidYMid meet")node.removeAttribute(attr.name);else if(attr.name==="xmlns"&&attr.value!=="http://www.w3.org/2000/svg")node.removeAttribute(attr.name);}}target.replaceChildren(document.importNode(root,true));}
let model=SYRINGES[0];
function build(){const host=$("sv-model-seg");host.replaceChildren();for(const s of SYRINGES){const b=document.createElement("button");b.type="button";b.dataset.id=s.id;b.setAttribute("aria-pressed","false");const name=document.createElement("span"),scale=document.createElement("small");name.textContent=s.label;scale.textContent=s.scaleType;b.append(name,scale);host.append(b)}mark()}
function mark(){$("sv-model-seg").querySelectorAll("button").forEach(b=>{const on=b.dataset.id===model.id;b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on))})}
function confirmU40(fn){const tg=window.Telegram?.WebApp;if(tg?.showPopup)tg.showPopup({title:"Выбран шприц U-40",message:"Шкала U-40 отличается от U-100. Проверьте маркировку именно вашего шприца; шаг делений зависит от конкретного изделия.",buttons:[{id:"cancel",type:"cancel",text:"Отмена"},{id:"ok",type:"default",text:"Продолжить"}]},id=>{if(id==="ok")fn()});else if(window.confirm("Выбран U-40. Проверьте маркировку шприца. Продолжить?"))fn()}
function update(){
 const raw={vial:$("sv-vial").value,volume:$("sv-final-volume").value,target:$("sv-target").value},filled=Object.values(raw).every(v=>v.trim()!==""),vu=$("sv-vial-unit").value,tu=$("sv-target-unit").value;
 const parsed={vial:parseNumResult(raw.vial),volume:parseNumResult(raw.volume),target:parseNumResult(raw.target)},parseIssue=Object.keys(parsed).find(k=>raw[k].trim()!==""&&parsed[k].error);
 const r=calculate(model,toMg(parsed.vial.value,vu),parsed.volume.value,toMg(parsed.target.value,tu));
 [["vial","sv-vial"],["volume","sv-final-volume"],["target","sv-target"]].forEach(([f,id])=>$(id).setAttribute("aria-invalid",String(Boolean(parseIssue===f||(filled&&r.badField===f)))));
 const fill=r.error?NaN:r.scaleUnits;mountSvg($("sv-syringe"),renderSyringe(model,fill));mountSvg($("sv-zoom"),renderZoom(model,fill));
 $("sv-scale-caption").textContent=`${model.scaleType} · вместимость ${fmt(model.capacityMl,2)} мл · ${model.capacityUnits} U`;
 if(parseIssue){$("sv-error").textContent=parsed[parseIssue].error;$("sv-error").hidden=false;$("sv-result").hidden=true;return}
 if(!filled){$("sv-error").hidden=true;$("sv-result").hidden=true;return}
 if(r.error){$("sv-error").textContent=r.error;$("sv-error").hidden=false;$("sv-result").hidden=true;return}
 $("sv-error").hidden=true;$("sv-result").hidden=false;
 $("sv-echo").textContent=`Флакон: ${raw.vial} ${units[vu]}; конечный объём: ${raw.volume} мл; количество для расчёта: ${raw.target} ${units[tu]}.`;
 $("sv-concentration").textContent=fmt(r.concentrationMgMl,4)+" мг/мл";$("sv-volume").textContent=fmt(r.volumeMl,4)+" мл";$("sv-precise").textContent=fmt(r.scaleUnits,3)+" U";
 $("sv-nearest-row").hidden=r.alignedToGraduation||!r.fits;if(!$("sv-nearest-row").hidden)$("sv-nearest").textContent=`${fmt(r.nearestTick,2)} U · ${fmt(r.nearestTickVolumeMl,4)} мл — справочно, не рекомендация к округлению`;
 let note=`Шкала ${model.scaleType}: 1 U = ${fmt(r.unitMl,4)} мл. `;
 if(!r.fits)note+="Расчётный объём превышает вместимость шприца.";
 else if(!r.alignedToGraduation)note+="Значение находится между делениями. Не округляйте его автоматически; точность зависит от конкретного шприца.";
 else note+="Значение математически совпадает с заданным шагом шкалы. Сверьте фактическую разметку изделия.";
 $("sv-unit-note").textContent=note;
}
const ids=["sv-model-seg","sv-vial","sv-final-volume","sv-target","sv-vial-unit","sv-target-unit","sv-syringe","sv-zoom","sv-scale-caption","sv-error","sv-result","sv-echo","sv-concentration","sv-volume","sv-precise","sv-nearest-row","sv-nearest","sv-unit-note"];
if(ids.every(id=>$(id))){build();$("sv-model-seg").addEventListener("click",e=>{const b=e.target.closest("button[data-id]");if(!b)return;const next=SYRINGES.find(s=>s.id===b.dataset.id);if(!next||next.id===model.id)return;selectSyringeModel(model,next,confirmU40,chosen=>{model=chosen;mark();update()})});["sv-vial","sv-final-volume","sv-target"].forEach(id=>$(id).addEventListener("input",update));["sv-vial-unit","sv-target-unit"].forEach(id=>$(id).addEventListener("change",update));update()}