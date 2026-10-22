function createPomodoro(now=()=>Date.now(),duration=25*60*1000){
 let elapsed=0,last=null,visible=true,learning=false,ready=false;
 const tick=()=>{const t=now();if(last!==null&&visible&&learning&&!ready)elapsed+=Math.max(0,t-last);last=t;if(elapsed>=duration)ready=true;return {elapsed,ready,minutes:Math.max(0,Math.ceil((duration-elapsed)/60000))};};
 return {tick,visibility(value){tick();visible=value;last=now();},learning(value){tick();learning=value;},restart(){elapsed=0;ready=false;last=now();}};
}
module.exports={createPomodoro};
