// A small colophon on warm paper. Keep the photograph edge to edge, even
// when the camera is held vertically or the place name is unusually long.
function imprint(ctx, width, height, {number,title,coordinates}, spring) {
    const red='#a43631', ink='#292522';
    const serif='"Noto Serif SC",serif', sans='"Noto Sans SC",sans-serif';
    const scale=height/104;
    ctx.scale(scale,scale);
    const right=width/scale-44;
    ctx.fillStyle='#f8f5ee';
    ctx.fillRect(0,0,width/scale,104);
    ctx.textBaseline='middle';
    ctx.fillStyle=red;
    ctx.font='600 25px '+serif;
    ctx.fillText(number,44,52);
    ctx.fillStyle='#cfc5b6';
    ctx.fillRect(101,34,1,36);
    ctx.fillStyle=ink;
    ctx.font='600 32px '+serif;
    ctx.fillText(title,128,52,right-128-440);

    ctx.textAlign='right';
    ctx.font='600 19px '+serif;
    ctx.letterSpacing='3px';
    ctx.fillText('THE RED OF JAPAN',right-133,36);
    ctx.letterSpacing='1px';
    ctx.fillStyle='#71685f';
    ctx.font='400 17px '+sans;
    ctx.fillText(coordinates,right-134,69);

    ctx.textAlign='center';
    ctx.lineWidth=2;
    ctx.strokeStyle=ctx.fillStyle=red;
    ctx.strokeRect(right-103,27,102,50);
    ctx.font='600 25px '+serif;
    ctx.letterSpacing='2px';
    ctx.fillText(spring ? '春·桜' : '秋·楓',right-51,52);
}

export async function savePostcard(world, details) {
    const paper=document.createElement('canvas');
    let encoding;
    try {
        world.capture(frame=>{
            const {width,height}=frame;
            const margin=Math.round(104*Math.min(width/900,Math.max(.86,width/1920)));
            paper.width=width;
            paper.height=height+margin;
            const ctx=paper.getContext('2d',{alpha:false});
            // Copy in the same task, before presentation discards the buffer.
            ctx.drawImage(frame,0,0);
            ctx.translate(0,height);
            imprint(ctx,width,margin,details,world.spring);
        });
        // toBlob snapshots synchronously and encodes off the render path.
        encoding=new Promise(resolve=>paper.toBlob(resolve,'image/png'));
    } finally {
        paper.width=paper.height=0;
    }
    const blob=await encoding;
    if (!blob) throw new Error('PNG encoding failed');
    const link=document.createElement('a');
    link.download='sakura-momiji-'+details.name+'.png';
    link.href=URL.createObjectURL(blob);
    try {
        link.click();
    } finally {
        setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    }
}
