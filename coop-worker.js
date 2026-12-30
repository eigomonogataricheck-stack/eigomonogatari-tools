/* 協力のデッキ提案の計算(Worker)。判定は coop-plan.js */
importScripts('coop-plan.js?v=20261230-last1');
let engine=null;
self.onmessage=({data:m})=>{
 try{
  if(m.type==='init')engine=coopPlanEngine(m.problem);
  else postMessage({type:'done',...coopPlanRun(engine,m.jobs)});
 }catch(error){postMessage({type:'error',message:String(error&&error.stack||error)})}
};
