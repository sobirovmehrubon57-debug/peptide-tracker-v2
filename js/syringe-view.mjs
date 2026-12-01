const X0=145,X1=790,TOP=82,BOTTOM=174,W=940,H=238;
const r1=v=>Math.round(v*10)/10,r3=v=>Math.round(v*1000)/1000;
export function renderSyringe(m,fill){
 const valid=Number.isFinite(fill),over=valid&&fill>m.capacityUnits+1e-9,shown=valid?Math.max(0,Math.min(fill,m.capacityUnits)):0,px=(X1-X0)/m.capacityUnits,xp=X0+shown*px,color=over?"var(--bad)":"var(--accent)";
 let ticks="";
 for(let u=0;u<=m.capacityUnits+1e-9;u+=m.minorStepUnits){const x=X0+u*px,major=u%m.majorEveryUnits===0;ticks+=`<line x1="${x}" y1="${TOP}" x2="${x}" y2="${TOP+(major?28:14)}" class="sv-tick ${major?"major":""}"/>`;if(major)ticks+=`<text x="${x}" y="57" text-anchor="middle" class="sv-tick-label">${u}</text>`}
 const liquid=valid&&shown>0?`<rect x="${X0}" y="${TOP+4}" width="${Math.max(0,xp-X0)}" height="${BOTTOM-TOP-8}" class="sv-liquid" style="fill:${color}"/>`:"";
 const marker=valid?`<line x1="${xp}" y1="${TOP-13}" x2="${xp}" y2="${BOTTOM+14}" class="sv-marker" style="stroke:${color}"/><path d="M ${xp-7} ${TOP-13} L ${xp+7} ${TOP-13} L ${xp} ${TOP-3} Z" style="fill:${color}"/><text x="${Math.min(W-58,Math.max(58,xp))}" y="24" text-anchor="middle" class="sv-marker-label" style="fill:${color}">${r1(fill)} U</text>`:"";
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Схематичная модель ${m.label}"><title>Схематичная модель шприца ${m.label}</title><line x1="30" y1="128" x2="105" y2="128" class="sv-needle"/><path d="M105 128 L132 116 L145 116 L145 140 L132 140 Z" class="sv-tip"/><rect x="130" y="${TOP}" width="710" height="${BOTTOM-TOP}" rx="9" class="sv-barrel"/>${liquid}${ticks}<rect x="${xp}" y="${TOP+1}" width="12" height="${BOTTOM-TOP-2}" rx="2" class="sv-piston"/><rect x="${xp+12}" y="119" width="${Math.max(0,850-xp-12)}" height="18" rx="3" class="sv-rod"/><rect x="842" y="${TOP-8}" width="28" height="${BOTTOM-TOP+16}" rx="6" class="sv-flange"/>${marker}${over?`<text x="470" y="220" text-anchor="middle" class="sv-overflow">Объём превышает вместимость шприца</text>`:""}<text x="470" y="207" text-anchor="middle" class="sv-scale-caption">${m.scaleType} · ${m.capacityMl} мл</text></svg>`;
}
export function renderZoom(m,fill){
 if(!Number.isFinite(fill))return'<div class="sv-zoom-empty">Введите значения для отображения шкалы</div>';
 if(fill>m.capacityUnits+1e-9)return'<div class="sv-zoom-empty sv-zoom-warning">Значение выходит за пределы шкалы</div>';
 const W=360,H=124,span=m.capacityUnits>50?10:5,lo=Math.max(0,fill-span),hi=Math.min(m.capacityUnits,fill+span),x=u=>22+(u-lo)/(hi-lo||1)*(W-44);let ticks="";
 for(let u=Math.ceil((lo-1e-9)/m.minorStepUnits)*m.minorStepUnits;u<=hi+1e-9;u+=m.minorStepUnits){const major=u%m.majorEveryUnits===0;ticks+=`<line x1="${x(u)}" y1="42" x2="${x(u)}" y2="${major?88:68}" class="sv-tick ${major?"major":""}"/>`;if(major)ticks+=`<text x="${x(u)}" y="30" text-anchor="middle" class="sv-tick-label">${u}</text>`}
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Увеличенный фрагмент шкалы">${ticks}<line x1="${x(fill)}" y1="34" x2="${x(fill)}" y2="98" class="sv-marker"/><text x="${W/2}" y="116" text-anchor="middle" class="sv-zoom-value">${r1(fill)} U · ${r3(fill/m.unitsPerMl)} мл</text></svg>`;
}