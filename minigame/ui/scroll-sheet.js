const colors={paper:'#F5ECD6',ink:'#354C45',light:'#E4D9BC',red:'#A34E3C',muted:'#77735F',green:'#4B7658',white:'#FFFAED'};
function lines(ctx,text,width){
 const result=[];for(const paragraph of String(text??'').split('\n')){let row='';for(const c of paragraph){if(row&&ctx.measureText(row+c).width>width){result.push(row);row=c;}else row+=c;}result.push(row);}return result;
}
function rounded(ctx,x,y,w,h,r=10){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function leafColor(percent){if(percent===null)return '#AFAC94';const amount=Math.max(0,Math.min(100,percent))/100,a=[168,133,80],b=[75,118,88];return '#'+a.map((v,i)=>Math.round(v+(b[i]-v)*amount).toString(16).padStart(2,'0')).join('');}
module.exports={colors,lines,rounded,leafColor};
