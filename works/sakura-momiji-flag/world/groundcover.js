import * as T from 'three';

export function fern(w) {
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=394;
    const ctx=sheet.getContext('2d');
    ctx.translate(197,388);
    ctx.strokeStyle='#778354';
    ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-374); ctx.lineWidth=4; ctx.stroke();
    for(let i=0;i<18;i++) {
        const f=i/18, width=16+155*(1-f)*(.9+w.rng()*.21);
        for(const side of [-1,1]) {
            ctx.save(); ctx.translate(0,-44-f*313); ctx.scale(side,1);
            const lift=12+32*w.rng(), tip=width*(.82+.18*w.rng());
            ctx.fillStyle=['#a0ad68','#79884e','#788559','#8e9e64'][Math.floor(w.rng()*4)];
            ctx.beginPath();
            ctx.moveTo(0,0);
            ctx.bezierCurveTo(.31*width,-20,.58*width,-17-lift,tip,-lift);
            ctx.quadraticCurveTo(.6*width,8-lift,0,3);
            ctx.fill();
            ctx.strokeStyle='#bdc28e'; ctx.lineWidth=1;
            ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(.54*width,-lift,tip,-lift);ctx.stroke();
            ctx.restore();
        }
    }
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.34});
    const geo=new T.PlaneGeometry(1,1,4,7);
    const {position}=geo.attributes;
    for(let i=0;i<position.count;i++) {
        const t=position.getY(i)+.5;
        position.setXYZ(i,position.getX(i)*.47,t*(1.44-.83*t)+.15*Math.abs(position.getX(i))*t,.78*t*t+.19*t);
    }
    geo.computeVertexNormals();
    return {geo,material};
}
