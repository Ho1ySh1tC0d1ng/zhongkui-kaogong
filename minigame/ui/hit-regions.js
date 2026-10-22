function hit(regions,x,y){return regions.slice().reverse().find(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h);}
module.exports={hit};
