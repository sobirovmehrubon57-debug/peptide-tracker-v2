export const SYRINGES=Object.freeze([
{id:"u100-1ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:100,capacityMl:1,minorStepUnits:2,majorEveryUnits:10,label:"1,0 мл · 100U"},
{id:"u100-05ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:50,capacityMl:.5,minorStepUnits:1,majorEveryUnits:10,label:"0,5 мл · 50U"},
{id:"u100-03ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:30,capacityMl:.3,minorStepUnits:1,majorEveryUnits:10,label:"0,3 мл · 30U"},
{id:"u40-1ml",scaleType:"U-40",unitsPerMl:40,capacityUnits:40,capacityMl:1,minorStepUnits:1,majorEveryUnits:5,label:"1,0 мл · 40U"}
]);
const EPS=1e-9,MAX=1e6;
export function parseNumResult(v){const raw=String(v??"").trim();if(!raw)return{value:NaN,error:"Введите значение."};const s=raw.replace(/[\s\u00a0]/g,"");const separators=(s.match(/[.,]/g)||[]).length;if(separators>1)return{value:NaN,error:"Используйте только один десятичный разделитель — запятую или точку."};if(!/^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s))return{value:NaN,error:"Некорректный формат. Введите число с одной запятой или точкой."};const n=Number(s.replace(",","."));if(!Number.isFinite(n))return{value:NaN,error:"Не удалось распознать число."};if(n>MAX)return{value:NaN,error:"Слишком большое значение. Максимум — 1 000 000."};if(n<=0)return{value:NaN,error:"Значение должно быть больше нуля."};return{value:n,error:null}}
export function parseNum(v){return parseNumResult(v).value}
export function requiresScaleConfirmation(current,next){return next?.scaleType==="U-40"&&current?.scaleType!=="U-40"}
export function selectSyringeModel(current,next,confirm,onSelect){if(!next||next.id===current?.id)return false;if(requiresScaleConfirmation(current,next)){confirm(()=>onSelect(next));return "confirmation-required"}onSelect(next);return "selected"}
export function toMg(v,u){return !Number.isFinite(v)?NaN:u==="mg"?v:u==="mcg"?v/1000:NaN}
function fail(model,error,badField){return{concentrationMgMl:NaN,volumeMl:NaN,scaleUnits:NaN,nearestTick:NaN,unitMl:model?.unitsPerMl>0?1/model.unitsPerMl:NaN,fits:false,alignedToGraduation:false,error,badField}}
export function calculate(model,vialMg,finalVolumeMl,targetMg){
 if(!model||![model.unitsPerMl,model.capacityUnits,model.capacityMl,model.minorStepUnits].every(n=>Number.isFinite(n)&&n>0))return fail(model,"Не удалось проверить характеристики выбранного шприца.","model");
 for(const [field,v] of [["vial",vialMg],["volume",finalVolumeMl],["target",targetMg]]){if(!Number.isFinite(v)||v<=0)return fail(model,"Введите положительное число. Можно использовать запятую или точку.",field);if(v>MAX)return fail(model,"Слишком большое значение.",field)}
 if(targetMg>vialMg+EPS)return fail(model,"Количество для расчёта превышает содержимое флакона. Проверьте единицы измерения.","target");
 const concentrationMgMl=vialMg/finalVolumeMl,volumeMl=targetMg/concentrationMgMl,scaleUnits=volumeMl*model.unitsPerMl;
 const nearestTick=Math.round(scaleUnits/model.minorStepUnits)*model.minorStepUnits;
 const alignedToGraduation=Math.abs(scaleUnits-nearestTick)<=Math.max(EPS,Math.abs(scaleUnits)*1e-8);
 return{concentrationMgMl,volumeMl,scaleUnits,nearestTick,unitMl:1/model.unitsPerMl,fits:volumeMl<=model.capacityMl+EPS&&scaleUnits<=model.capacityUnits+EPS,alignedToGraduation,nearestTickVolumeMl:nearestTick/model.unitsPerMl,differenceUnits:nearestTick-scaleUnits,error:null,badField:null};
}