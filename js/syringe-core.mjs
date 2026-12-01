export const SYRINGES=Object.freeze([
{id:"u100-1ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:100,capacityMl:1,minorStepUnits:2,majorEveryUnits:10,label:"1,0 мл · 100U"},
{id:"u100-05ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:50,capacityMl:.5,minorStepUnits:1,majorEveryUnits:5,label:"0,5 мл · 50U"},
{id:"u100-03ml",scaleType:"U-100",unitsPerMl:100,capacityUnits:30,capacityMl:.3,minorStepUnits:1,majorEveryUnits:5,label:"0,3 мл · 30U"},
{id:"u40-1ml",scaleType:"U-40",unitsPerMl:40,capacityUnits:40,capacityMl:1,minorStepUnits:1,majorEveryUnits:5,label:"1,0 мл · 40U"}
]);
const EPS=1e-9,MAX=1e6;
export function parseNum(v){const s=String(v??"").replace(/[\s\u00a0]/g,"").replace(",",".");if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return NaN;const n=Number(s);return Number.isFinite(n)?n:NaN}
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