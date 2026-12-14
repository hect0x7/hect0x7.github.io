import { createSoundscape } from './world/soundscape.js?v=87';
import { savePostcard } from './world/postcard.js?v=87';

// The photo stays in the story. All walks share one WebGL context.
const places = {
    osakaMint: { badge:'02　OSAKA' },
    philosophy: { badge:'03　KYOTO' },
    fushimi: { badge:'04　KYOTO' },
    funakawa: { badge:'05　TOYAMA' },
    sumaura: { badge:'06　KOBE' },
    yoshino: { badge:'07　NARA' },
    kawaguchi: {
        badge:'09　YAMANASHI',
        times:{
            zh:['晴朗晨光','夕阳金辉','暮蓝微光'],
            ja:['朝の光','黄金の夕暮れ','薄暮'],
            en:['Clear morning','Golden hour','Blue hour']
        }
    },
    kiyomizu: { badge:'10　KYOTO' },
    rurikoin: { badge:'11　KYOTO' },
    arashiyama: { badge:'12　KYOTO' },
    toji: {
        badge:'13　KYOTO',
        times:{
            zh:['暮蓝夜灯','晴昼','夕照'],
            ja:['宵のライトアップ','昼晴れ','夕映え'],
            en:['Illumination','Daylight','Golden hour']
        }
    },
    miyajima: {
        badge:'14　HIROSHIMA',
        times:{
            zh:['晚霞','晴昼','暮蓝'],
            ja:['夕焼け','昼晴れ','薄暮'],
            en:['Sunset','Daylight','Blue hour']
        }
    }
};
const copy = {
    zh: {
        sound:'开启环境声',mute:'关闭环境声',postcard:'保存明信片',saved:'已保存明信片',failed:'明信片保存失败，请重试',
        prev:'上一景',next:'下一景',tour:'巡游',stop:'停止巡游',single:'单景',series:'12 景连展',
        osakaMint:['大阪造币局','原图樱花通道','花穹深处','红砖古馆','樱海俯瞰'],
        philosophy:['京都哲学之道','原图疏水花道','石桥观花筏','町家樱檐','疏水全景'],
        fushimi:['京都伏见十石舟','原图水道行舟','拱桥俯舟','酒藏柳岸','伏见樱水全景'],
        funakawa:['富山舟川','原图四重奏','郁金香花径','舟川樱堤','高空瞰雪山花海'],
        sumaura:['神户须磨浦','原图樱坡观海','临海展望台','樱花山径','高空瞰须磨海湾'],
        yoshino:['吉野山','原图机位','樱花石阶','古寺飞檐','云海全景'],
        kawaguchi:['富士河口湖','湖畔原景','临水栈道','红叶回廊','高空瞰富士'],
        kiyomizu:['京都清水舞台','奥之院原景','舞台凭栏','仰望悬造','东山秋色'],
        rurikoin:['琉璃光院','二楼漆桌','书院廊檐','红叶苔庭','书院庭园全景'],
        arashiyama:['岚山保津川','峡谷原景','游船码头','溪畔枫径','高空瞰保津川'],
        toji:['京都东寺','池畔倒影','瓢箪池石桥','仰望五重塔','东寺秋庭全景'],
        miyajima:['宫岛','红叶鸟居','严岛朱廊临海','潮畔石灯步道','俯瞰濑户内海'],
        times:['晨光','正午','暮金'], modes:['步行','飞行'],
        photo:'原图对照', back:'返回漫游', hide:'隐藏界面', exit:'退出', full:'切换全屏', loading:'正在铺展山林',
        hint:'拖动环顾　WASD 移动　Shift 加速　F 飞行　滚轮变焦　R 归位　H 隐藏',
        touring:'按住 Shift 加速　拖动或 WASD 接管　P 停止巡游　H 隐藏',
        flight:'拖动环顾　WASD 移动　Space / Q 升降　Shift 加速　F 着陆　R 归位　H 隐藏',
        touch:'拖动环顾 · 左下摇杆移动 · 双击显示界面', up:'上升',down:'下降',stick:'移动'
    },
    ja: {
        sound:'環境音をオンにする',mute:'環境音をオフにする',postcard:'ポストカードを保存',saved:'ポストカードを保存しました',failed:'保存できませんでした。もう一度お試しください',
        prev:'前の風景',next:'次の風景',tour:'周遊',stop:'周遊を終了',single:'一景',series:'全12景を巡る',
        osakaMint:['大阪造幣局','桜の通り抜け','八重桜の天井','赤煉瓦の洋館','空からの桜並木'],
        philosophy:['京都・哲学の道','疏水の桜並木','石橋と花筏','町家の軒先','疏水を一望'],
        fushimi:['京都・伏見十石舟','濠川の舟旅','太鼓橋から','酒蔵と柳','空からの伏見'],
        funakawa:['富山・舟川','春の四重奏','チューリップの小径','舟川の桜堤','雪山と花畑を一望'],
        sumaura:['神戸・須磨浦','桜越しの海','海辺の展望台','桜の山道','上空からの須磨浦'],
        yoshino:['吉野山','原景','桜の石段','古寺の軒','雲海'],
        kawaguchi:['富士河口湖','湖畔の原景','桟橋','もみじ回廊','空からの富士'],
        kiyomizu:['京都・清水の舞台','奥の院','舞台の欄干','懸造りを仰ぐ','東山の紅葉'],
        rurikoin:['瑠璃光院','漆の机','縁側','苔の庭','書院と庭園の全景'],
        arashiyama:['嵐山・保津川','渓谷の原景','舟着き場','川辺の紅葉道','上空からの保津川'],
        toji:['京都・東寺','池に映る塔','瓢箪池の石橋','五重塔を仰ぐ','東寺の秋庭'],
        miyajima:['宮島','紅葉と大鳥居','厳島神社の回廊','海辺の石灯籠','瀬戸内海を一望'],
        times:['朝日','正午','夕日'], modes:['徒歩','飛行'],
        photo:'原画と比較',back:'散策に戻る',hide:'表示を隠す',exit:'戻る',full:'全画面表示',loading:'風景を読み込み中',
        hint:'ドラッグで視点移動　WASD 移動　Shift 加速　F 飛行　ホイールでズーム　R 原景　H 表示',
        touring:'Shift長押しで加速　ドラッグ / WASD で手動操作　P 周遊を終了　H 表示切替',
        flight:'WASD 移動　Space / Q 昇降　Shift 加速　F 着地　R 原景　H 表示',
        touch:'ドラッグで見回す · スティックで移動 · ダブルタップで表示', up:'上昇',down:'下降',stick:'移動'
    },
    en: {
        sound:'Turn on ambient sound',mute:'Mute ambient sound',postcard:'Save postcard',saved:'Postcard saved',failed:'Could not save postcard. Try again.',
        prev:'Previous scene',next:'Next scene',tour:'Tour',stop:'Stop tour',single:'One scene',series:'All 12 scenes',
        osakaMint:['Osaka Mint','Cherry walk','Double blossoms','Brick halls','Canopy from above'],
        philosophy:["Philosopher’s Path",'Canal walk','Petal rafts','Machiya eaves','Above the canal'],
        fushimi:['Fushimi Jikkokubune','On the Hori','Arch bridge','Sake breweries','Fushimi from above'],
        funakawa:['Funakawa, Toyama','Spring quartet','Tulip trail','Cherry levee','Alpine panorama'],
        sumaura:['Sumaura, Kobe','Sea of blossom','Coastal lookout','Cherry trail','Suma Bay from above'],
        yoshino:['Mount Yoshino','Overlook','Cherry steps','Temple eaves','Cloud sea'],
        kawaguchi:['Lake Kawaguchi','Lakeshore','Pier','Maple corridor','Fuji from above'],
        kiyomizu:['Kiyomizu Stage','Okuno-in','Stage railing','Under the stage','Higashiyama'],
        rurikoin:['Ruriko-in','Lacquer table','Veranda','Moss garden','Garden panorama'],
        arashiyama:['Hozu River, Arashiyama','Gorge overlook','Boat landing','Maple trail','Hozu from above'],
        toji:['Tō-ji, Kyoto','Pond reflection','Hyōtan Bridge','Under the pagoda','Autumn garden'],
        miyajima:['Miyajima','Maples and torii','Shrine corridor','Lantern walk','Seto Inland Sea'],
        times:['Dawn','Noon','Dusk'], modes:['Walk','Fly'],
        photo:'Compare',back:'Back to 3D',hide:'Hide controls',exit:'Exit',full:'Fullscreen',loading:'Growing the forest',
        hint:'Drag to look　WASD move　Shift sprint　F fly　Scroll to zoom　R reset　H hide',
        touring:'Hold Shift to speed up　Drag or use WASD to take over　P stop tour　H hide',
        flight:'Drag to look　WASD move　Space / Q rise & fall　Shift sprint　F land　R reset　H hide',
        touch:'Drag to look · Stick to move · Double tap for controls',up:'Ascend',down:'Descend',stick:'Move'
    }
};
const figures = [...document.querySelectorAll('[data-landscape]')];
const canvas = document.createElement('canvas');
const dialog = document.createElement('dialog');
dialog.className='world';
canvas.tabIndex=0;
const stage = document.createElement('div');
stage.className='world-stage';
const portal = document.createElement('div');
portal.className='world-portal';
const lens = document.createElement('div');
const still = new Image();
still.alt='';
still.draggable=false;
lens.append(still);
portal.append(lens);
const waiting = document.createElement('div');
waiting.className='world-loading';
const ui = document.createElement('div');
ui.className='world-ui';
const toast = document.createElement('div');
toast.className='world-toast';
toast.setAttribute('role','status');
const flash = document.createElement('div');
flash.className='world-flash';
const photo = new Image();
photo.className='world-photo';
photo.hidden = true;
photo.draggable=false;
stage.append(canvas,photo);
dialog.append(stage,portal,ui,waiting,flash,toast);
document.body.append(dialog);
const icons = {
    prev:'M15 5l-7 7 7 7',
    next:'M9 5l7 7-7 7',
    tour:'M6 4.8q0-2 1.7-1l12 7.2q1.7 1 0 2l-12 7.2q-1.7 1-1.7-1z',
    stop:'M6 6h12v12H6z',
    series:'M3 8l4-4 4 4M7 4v12a3 3 0 0 0 3 3h2m9-3-4 4-4-4m4 4V8a3 3 0 0 0-3-3h-2',
    time:'M16.8 12a4.8 4.8 0 1 1-9.6 0 4.8 4.8 0 1 1 9.6 0M12 1.8V4m0 16v2.2M1.8 12H4m16 0h2.2M5 5l1.6 1.6M17.4 17.4 19 19M5 19l1.6-1.6M17.4 6.6 19 5',
    compare:'M3 4h18v16H3zM12 2v20M3 17l5-6 4 4m1 0 3-4 5 6',
    sound:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
    audible:'M3 9h4l5-4v14l-5-4H3zM15.5 9a4.5 4.5 0 0 1 0 6M18.5 6a8.5 8.5 0 0 1 0 12',
    postcard:'M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    hide:'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    exit:'M5 5l14 14M19 5 5 19',
    full:'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    mode:'M3 12 21 3l-9 18-1.5-7.5z'
};
const icon = id=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="'+icons[id]+'"/></svg>';
let session, runtime, strings, frame, last, preset, drag, gl, trigger;
const find = selector=>ui.querySelector(selector);
const soundscape=createSoundscape(syncSound);
const keys = new Set();
const stick = {x:0,y:0};
const input = {
    keys, stick, moved, changed:syncMode, get reduced(){return reduced.matches;},
    dissolve() { holdFrame(); revealFrame(520); },
    get series(){ return session.series; },
    act(index) {
        const button=find('[data-view="'+index+'"]');
        if (button.hasAttribute('aria-current')) return;
        moved();
        button.setAttribute('aria-current','true');
    },
    tourEnd() { if (!session.closing) session.advance=true; }
};
function clear() {
    keys.clear();
    runtime?.control.resetSpeed();
    drag=null;
    stick.x=stick.y=0;
    const knob=find('.world-stick i');
    if (knob) knob.style.transform='';
}
function moved() {
    find('[aria-current="true"]')?.removeAttribute('aria-current');
}
function setPhoto(active) {
    clear();
    if (active) runtime.control.interrupt();
    photo.hidden=!active;
    dialog.classList.toggle('comparing',active);
    find('[data-action="compare"] span').textContent = active ? strings.back : strings.photo;
    label('compare',active ? strings.back : strings.photo,'C');
    find('[data-action="compare"]').setAttribute('aria-pressed',String(active));
    last=performance.now();
}
function label(action, text, key) {
    const button=find('[data-action="'+action+'"]');
    button.title=text+(key ? ' · '+key : '');
    button.setAttribute('aria-label',button.title);
}
function syncSound(active) {
    const button=find('[data-action="sound"]');
    const text=active ? strings.mute : strings.sound;
    button.innerHTML=icon(active ? 'audible' : 'sound')+'<span>'+text+'</span>';
    button.setAttribute('aria-pressed',String(active));
    label('sound',text,'M');
}
async function postcard() {
    const visit=session;
    const {signal}=visit.controller;
    if (visit.saving || document.hidden) return;
    visit.saving=true;
    const figure=figures[visit.index];
    const name=figure.dataset.landscape;
    let message=strings.saved;
    try {
        const saving=savePostcard(runtime,{
            name, number:places[name].badge.slice(0,2), title:strings[name][0],
            coordinates:figure.closest('.panel').querySelector('.place-meta').textContent
        });
        if (!reduced.matches) flash.animate({opacity:[.22,0]},{duration:350,easing:'ease-out'});
        await saving;
    } catch {
        message=strings.failed;
    } finally {
        visit.saving=false;
    }
    if (signal.aborted || visit.closing) return;
    toast.getAnimations().forEach(animation=>animation.cancel());
    toast.textContent=message;
    toast.animate({opacity:[0,1,1,0],offset:[0,.12,.78,1]},1800);
}
function syncMode() {
    // Keep the controls in tour mode while the next scene is being built,
    // even when several page changes supersede one another.
    const playing=runtime ? runtime.control.tour!==null : session.playing;
    const flying=runtime ? runtime.control.fly : playing;
    if (session.playing && !playing) clear();
    session.playing=playing;
    const tour=find('[data-action="tour"]'), series=find('[data-action="series"]');
    const text=playing ? strings.stop : strings.tour;
    tour.innerHTML=icon(playing ? 'stop' : 'tour')+'<span>'+text+'</span>';
    tour.setAttribute('aria-pressed',String(playing));
    label('tour',text,'P');
    dialog.classList.toggle('touring',playing);
    series.hidden=!playing;
    series.setAttribute('aria-pressed',String(session.series));
    series.querySelector('span').textContent=session.series ? strings.series : strings.single;
    series.title=session.series ? strings.single : strings.series;
    series.setAttribute('aria-label',strings.series);
    dialog.classList.toggle('flying',flying);
    find('[data-action="mode"] span').textContent = strings.modes[+flying];
    label('mode',strings.modes[+flying],'F');
    find('[data-action="mode"]').setAttribute('aria-pressed',String(flying));
    find('.world-guide').textContent=playing ? strings.touring : flying ? strings.flight : strings.hint;
}
function go(index) {
    if (!runtime) return;
    if (!photo.hidden) setPhoto(false);
    clear();
    runtime.control.goto(index);
    input.act(index);
    syncMode();
}
function action(id) {
    if (id==='exit') return close();
    if (id==='prev' || id==='next') return changeScene(id==='next' ? 1 : -1);
    if (id==='sound' && !document.hidden) return soundscape.toggle(figures[session.index].dataset.landscape);
    if (!runtime) return;
    if (id==='postcard') return postcard();
    if (id==='tour') {
        if (runtime.control.tour!==null) return runtime.control.interrupt();
        if (!photo.hidden) setPhoto(false);
        clear();
        canvas.focus({preventScroll:true});
        runtime.control.play();
    }
    if (id==='series') {
        session.series=!session.series;
        syncMode();
    }
    if (runtime.control.motion==='entry') runtime.control.interrupt();
    if (id==='hide') {
        ui.hidden=!ui.hidden;
        canvas.focus({preventScroll:true});
    }
    if (id==='compare') setPhoto(photo.hidden);
    if (id==='full' && document.fullscreenEnabled) {
        // Modal dialogs belong to the top layer. Fullscreen its parent instead.
        const change=document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        change.catch(()=>{ const button=find('[data-action="full"]'); if (button) button.hidden=true; });
    }
    if (id==='mode') {
        if (!photo.hidden) setPhoto(false);
        runtime.control.toggle();
        syncMode();
    }
    if (id==='time') {
        if (!photo.hidden) setPhoto(false);
        preset=(preset+1)%3;
        find('[data-action="time"] span').textContent = strings.times[preset];
        label('time',strings.times[preset],'T');
    }
}
function mount(name) {
    const labels=strings[name];
    function button(id,text,shortcut='') {
        const title = text + (shortcut ? ' · '+shortcut : '');
        return '<button data-action="'+id+'" title="'+title+'" aria-label="'+title+'">'+icon(id)+'<span>'+text+'</span></button>';
    }
    dialog.setAttribute('aria-label',labels[0]);
    ui.innerHTML = `
        <div class="world-top">
            <div class="world-location">
                <div class="world-bar world-paging">${button('prev',strings.prev,'[')}${button('next',strings.next,']')}</div>
                <div class="world-place" aria-live="polite"><small>${places[name].badge}</small><strong>${labels[0]}</strong></div>
            </div>
            <div class="world-bar world-tools">
                ${button('tour',strings.tour,'P')}
                ${button('series',strings.single)}
                ${button('mode',strings.modes[0],'F')}
                ${button('time',strings.times[0],'T')}
                ${button('compare',strings.photo,'C')}
                ${button('sound',strings.sound,'M')}
                ${button('postcard',strings.postcard,'K')}
                ${button('hide',strings.hide,'H')}
                ${document.fullscreenEnabled ? button('full',strings.full,'V') : ''}
                ${button('exit',strings.exit,'Esc')}
            </div>
        </div>
        <div class="world-base">
            <div class="world-bar world-views">${labels.slice(1).map((label,i)=>
                '<button data-view="'+i+'"><small>0'+(i+1)+'</small>'+label+'</button>').join('')}</div>
            <div class="world-guide"></div><div class="world-touch-guide">${strings.touch}</div>
        </div>
        <div class="world-stick" aria-label="${strings.stick}"><i></i></div>
        <div class="world-rise"><button data-key="KeyE" aria-label="${strings.up}">↑</button><button data-key="KeyQ" aria-label="${strings.down}">↓</button></div>`;
    waiting.innerHTML = `<span role="status">${strings.loading}</span>
        <button aria-label="${strings.exit}" title="${strings.exit} · Esc">${icon('exit')}</button>`;
    waiting.querySelector('button').onclick=()=>close();
    find('[data-action="series"]').hidden=true;
    syncSound(soundscape.enabled);
    const pad=find('.world-stick');
    let active;
    function pan(event) {
        if (active!==event.pointerId) return;
        const box=pad.getBoundingClientRect();
        const x=(event.clientX-box.left-box.width/2)/34;
        const y=(event.clientY-box.top-box.height/2)/34;
        const norm=Math.max(1,Math.hypot(x,y));
        stick.x=x/norm; stick.y=y/norm;
        pad.firstChild.style.transform='translate('+stick.x*31+'px,'+stick.y*31+'px)';
    }
    pad.onpointerdown=e=>{
        runtime?.control.interrupt();
        active=e.pointerId;
        pad.setPointerCapture(active);
        pan(e);
    };
    pad.onpointermove=pan;
    pad.onlostpointercapture=()=>{active=null;stick.x=stick.y=0;pad.firstChild.style.transform='';};
    for (const button of ui.querySelectorAll('[data-key]')) {
        button.onpointerdown=e=>{
            runtime?.control.interrupt();
            button.setPointerCapture(e.pointerId);
            keys.add(button.dataset.key);
        };
        button.onlostpointercapture=()=>keys.delete(button.dataset.key);
    }
}
function loop(now) {
    if (!runtime || document.hidden) return;
    if (photo.hidden) runtime.render(Math.max(.001,(now-last)/1000),preset);
    if (session.advance) {
        session.advance=false;
        return changeScene(1);
    }
    last=now;
    frame=requestAnimationFrame(loop);
}
function syncStory(open) {
    const panel=trigger.closest('.panel');
    document.dispatchEvent(new CustomEvent('world-visibility',{detail:{open,panel}}));
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const engine=()=>import('./world/engine.js?v=87');
const prefetch=()=>engine().catch(()=>{});
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const finished=animations=>Promise.allSettled(animations.map(a=>a.finished));

function framing(image) {
    if (reduced.matches) return null;
    const box=image.getBoundingClientRect();
    const figure=image.closest('figure');
    const clip=figure.getBoundingClientRect();
    if (!box.width || !box.height || clip.right<=0 || clip.bottom<=0 ||
        clip.left>=innerWidth || clip.top>=innerHeight) return null;
    const radius=getComputedStyle(image).borderRadius;
    const ratio=image.naturalWidth/image.naturalHeight || 1;
    return { box, clip, ratio, radius:radius==='0px' ? getComputedStyle(figure).borderRadius : radius };
}
function aperture(card) {
    if (!card) return [[dialog,{opacity:[0,1]}]];
    const {box,clip,ratio,radius}=card;
    const width=dialog.clientWidth, height=dialog.clientHeight;
    const dx=clip.left+(clip.width-width)/2, dy=clip.top+(clip.height-height)/2;
    const sx=clip.width/width, sy=clip.height/height;
    const cover=Math.max(box.width/ratio,box.height)/Math.max(width/ratio,height);
    // A moving aperture and an uncropped image. Counter-scale the image so
    // even a tall card opening into a wide viewport keeps its natural aspect.
    // Both animations run on the compositor during synchronous scene builds.
    const zoom=Array.from({length:25},(_,i)=>{
        const t=i/24;
        const mix=value=>value*(1-t)+t;
        return {transform:`scale(${mix(cover)/mix(sx)},${mix(cover)/mix(sy)})`};
    });
    const layers=[
        [portal,{transform:[`translate(${dx}px,${dy}px) scale(${sx},${sy})`,'translate(0,0) scale(1,1)']}],
        [still,zoom],
        [stage,{opacity:[0,1]}]
    ];
    if (radius!=='0px') layers.push([portal,{borderRadius:[radius,'0px']}]);
    return layers;
}
function travel(card, returning=false) {
    const timing={
        duration:!card ? 220 : returning ? 465 : 580,
        direction:returning ? 'reverse' : 'normal', fill:'both',
        easing:!card ? 'ease-in-out' : returning ? 'cubic-bezier(.55,0,.23,1)' : 'cubic-bezier(.22,1,.36,1)'
    };
    return aperture(card).map(([layer,frames])=>layer.animate(frames,timing));
}
function resize() {
    runtime?.resize();
    const flight=session?.flight;
    if (!flight || flight.length<2 || flight[0].playState!=='running') return;
    const card=framing(session.image);
    if (card) aperture(card).forEach(([,frames],i)=>flight[i]?.effect.setKeyframes(frames));
}
// Start the delayed fade on the compositor alongside the photo. A delayed
// visibility toggle can arrive a frame before the GPU completes a cold start.
function hideHint(visit) {
    if (!visit.hint) return;
    const opacity=Number(getComputedStyle(waiting).opacity);
    visit.hint.cancel();
    visit.hint=null;
    waiting.inert=true;
    if (opacity) waiting.animate({opacity:[opacity,0]},{duration:280,easing:'ease-in-out'});
}
async function prepare(name,signal) {
    // Submit the FLIP layers before building any geometry on the main thread.
    const [{create}]=await Promise.all([engine(),nextFrame().then(nextFrame)]);
    if (signal.aborted) return;
    const world=await create(name,canvas,gl,input,signal);
    if (signal.aborted) return;
    world.render(.016,preset); // Compiles the scene, visible mirrors and film pass.
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if (fence) {
        gl.flush();
        try {
            do { await nextFrame(); }
            while (!signal.aborted && gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED);
        } finally { gl.deleteSync(fence); }
    }
    return world;
}
// Only one world lives on the GPU. Copy the current color buffer before
// disposal, then dissolve this still over the next fully rendered frame.
const cover=document.createElement('canvas');
cover.className='world-cover';
cover.setAttribute('aria-hidden','true');
let fade;
function releaseFrame() {
    fade?.cancel();
    fade=null;
    cover.remove();
    cover.width=cover.height=0;
}
function holdFrame() {
    const opacity=cover.isConnected ? Number(getComputedStyle(cover).opacity) : 0;
    fade?.cancel();
    if (!opacity) {
        cover.width=canvas.width;
        cover.height=canvas.height;
    }
    const ctx=cover.getContext('2d',{alpha:false});
    ctx.globalAlpha=1-opacity;
    // WebGL's default drawing buffer is discarded after presentation.
    runtime.redraw();
    ctx.drawImage(canvas,0,0,cover.width,cover.height);
    if (!photo.hidden) {
        const scale=Math.min(cover.width/photo.naturalWidth,cover.height/photo.naturalHeight);
        const w=photo.naturalWidth*scale,h=photo.naturalHeight*scale;
        ctx.fillStyle='#090808';
        ctx.fillRect(0,0,cover.width,cover.height);
        ctx.drawImage(photo,(cover.width-w)/2,(cover.height-h)/2,w,h);
    }
    stage.append(cover);
}
function revealFrame(duration) {
    fade=cover.animate({opacity:[1,0]},{
        duration:reduced.matches ? 180 : duration,easing:'ease-in-out',fill:'both'
    });
    fade.onfinish=e=>{ if (fade===e.target) releaseFrame(); };
}
function select(figure) {
    toast.getAnimations().forEach(animation=>animation.cancel());
    toast.textContent='';
    const name=figure.dataset.landscape;
    const lang=document.documentElement.lang.split('-')[0];
    const base=copy[lang] || copy.zh;
    strings={...base,times:places[name].times?.[lang] || base.times};
    const image=session.image=figure.querySelector('img');
    session.index=figures.indexOf(figure);
    trigger=figure.querySelector('button');
    preset=0;
    photo.hidden=true;
    still.src=photo.src=image.currentSrc || image.src;
    still.style.setProperty('--ratio',image.naturalWidth/image.naturalHeight || 1);
    photo.alt=image.alt;
    mount(name);
    return name;
}
function begin(world) {
    runtime=world;
    runtime.resize();
    if (session.playing) runtime.control.play();
    else {
        find('[data-view="0"]').setAttribute('aria-current','true');
        runtime.control.settle();
        syncMode();
    }
    runtime.render(.016,preset);
    last=performance.now();
    frame=requestAnimationFrame(loop);
}
async function changeScene(step) {
    const visit=session;
    if (!visit || visit.closing || (!runtime && !visit.switching)) return;
    if (runtime) {
        cancelAnimationFrame(frame);
        holdFrame();
        if (!visit.playing) clear();
        runtime=null;
    }
    // A second bracket press supersedes even a build still waiting for maps.
    visit.controller.abort();
    visit.controller=new AbortController();
    const {signal}=visit.controller;
    visit.switching=true;
    const name=select(figures[(visit.index+step+figures.length)%figures.length]);
    dialog.className='world rendering switching '+name;
    syncMode();
    dialog.setAttribute('aria-busy','true');
    canvas.focus({preventScroll:true});
    document.dispatchEvent(new CustomEvent('world-select',{detail:{panel:trigger.closest('.panel')}}));
    try {
        const world=await prepare(name,signal);
        if (signal.aborted || visit.closing) return;
        visit.switching=false;
        dialog.classList.remove('switching');
        dialog.removeAttribute('aria-busy');
        begin(world);
        soundscape.change(name);
        revealFrame(760);
    } catch (error) {
        if (signal.aborted) return;
        console.warn('Landscape unavailable',error);
        close();
    }
}
async function open(figure) {
    if (session || !gl) return;
    const visit=session={controller:new AbortController(),series:false,playing:false};
    const {signal}=visit.controller;
    const name=select(figure);
    const card=framing(visit.image);
    portal.hidden=false;
    dialog.className='world loading '+name;
    ui.inert=true;
    ui.hidden=false;
    syncStory(true);
    dialog.showModal();
    document.documentElement.classList.add('roaming');
    canvas.focus({preventScroll:true});
    try {
        visit.flight=travel(card);
        waiting.inert=false;
        visit.hint=waiting.animate({opacity:[0,1]},{
            delay:690,duration:360,easing:'ease-in-out',fill:'both'
        });
        if (card) visit.breath=lens.animate({transform:['scale(1)','scale(1.016)']},{
            delay:580,duration:5400,easing:'ease-in-out',iterations:Infinity,direction:'alternate'
        });
        const [world]=await Promise.all([prepare(name,signal),finished(visit.flight)]);
        if (signal.aborted) return;
        for (const animation of visit.flight) animation.cancel();
        dialog.classList.add('rendering');
        begin(world);
        await nextFrame();
        if (visit.closing || signal.aborted) return;
        hideHint(visit);
        visit.reveal=portal.animate({opacity:[1,0]},{duration:480,easing:'ease-in-out',fill:'forwards'});
        await finished([visit.reveal]);
        if (visit.closing || signal.aborted) return;
        portal.hidden=true;
        visit.reveal.cancel();
        visit.breath?.cancel();
        dialog.classList.remove('loading');
        ui.inert=false;
    } catch (error) {
        if (signal.aborted) return;
        console.warn('Landscape unavailable',error);
        trigger.hidden=true;
        close();
    }
}
function finish() {
    if (!session) return;
    soundscape.stop();
    cancelAnimationFrame(frame);
    clear();
    session.controller.abort();
    releaseFrame();
    dialog.removeAttribute('aria-busy');
    for (const animation of dialog.getAnimations({subtree:true})) animation.cancel();
    session=runtime=null;
    dialog.close();
    dialog.className='world';
    portal.hidden=true;
    if (document.fullscreenElement===document.documentElement) document.exitFullscreen().catch(()=>{});
    photo.hidden=true;
    document.documentElement.classList.remove('roaming');
    trigger?.focus({preventScroll:true});
    syncStory(false);
}
async function close() {
    const visit=session;
    if (!visit || visit.closing) return;
    visit.closing=true;
    soundscape.stop();
    hideHint(visit);
    ui.inert=true;
    clear();
    dialog.classList.add('closing');
    if (!runtime) visit.controller.abort();
    const flying=()=>visit.flight?.[0].playState==='running';
    if (document.hidden || (flying() && !visit.flight[0].currentTime)) return finish();
    if (flying()) {
        // The compositor can finish while a long CPU task queues Escape.
        await nextFrame();
        if (session!==visit) return;
    }
    if (flying()) {
        // Escape during expansion runs the same layers back from this exact frame.
        for (const animation of visit.flight) animation.reverse();
        await finished(visit.flight);
    } else {
        if (runtime || visit.switching) {
            const opacity=portal.hidden ? 0 : Number(getComputedStyle(portal).opacity);
            visit.reveal?.cancel();
            portal.hidden=false;
            await finished([portal.animate({opacity:[opacity,1]},{duration:225,easing:'ease-out',fill:'both'})]);
            if (session!==visit) return;
            dialog.classList.remove('rendering');
            photo.hidden=true;
            cancelAnimationFrame(frame);
            runtime=null;
            visit.controller.abort();
        }
        const transform=getComputedStyle(lens).transform;
        visit.breath?.cancel();
        if (transform!=='none') lens.animate({transform:[transform,'none']},{duration:360,easing:'ease-out'});
        for (const animation of visit.flight || []) animation.cancel();
        visit.flight=travel(framing(visit.image),true);
        await finished(visit.flight);
    }
    if (session===visit) finish();
}
ui.onclick = e=>{
    const button=e.target.closest('button');
    if (!button) return;
    const {view,action:id}=button.dataset;
    if (view!==undefined) go(Number(view));
    if (id) action(id);
};
dialog.oncancel = e=>{e.preventDefault();close();};
dialog.onclose=()=>{if (!dialog.open) finish();};
canvas.onpointerdown = e=>{
    if (!runtime || session.closing || e.button!==0 || drag) return;
    runtime.control.interrupt();
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = e=>{
    if (drag?.id!==e.pointerId || !runtime) return;
    runtime.control.turn(e.clientX-drag.x,e.clientY-drag.y,Math.min(canvas.clientWidth*.68,canvas.clientHeight*.87));
    drag.x=e.clientX;drag.y=e.clientY;
};
canvas.onlostpointercapture=()=>{drag=null;};
canvas.onwheel=e=>{
    e.preventDefault();
    if (!session?.closing) runtime?.control.zoom(e.deltaY*(e.deltaMode===1?16:1));
};
dialog.ondblclick=e=>{if (!ui.inert && (ui.hidden || e.target===canvas)) action('hide');};
photo.onclick=()=>{if (!ui.inert) setPhoto(false);};
const hotkeys={KeyF:'mode',KeyC:'compare',KeyH:'hide',KeyT:'time',KeyV:'full',KeyP:'tour',
    KeyM:'sound',KeyK:'postcard',BracketLeft:'prev',BracketRight:'next'};
dialog.onkeydown=e=>{
    if (e.code==='Escape') { e.preventDefault(); close(); return; }
    if (session?.closing || e.altKey || e.metaKey || (e.ctrlKey && ['KeyM','KeyK'].includes(e.code))) return;
    if (ui.inert && (!runtime || e.code.startsWith('Bracket'))) return;
    if (e.key==='Tab' || e.code==='Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (hotkeys[e.code]) action(hotkeys[e.code]);
    else if (e.code==='KeyR') go(0);
    else if (/^Digit[1-4]$/.test(e.code)) go(Number(e.code.at(-1))-1);
    else if (session.playing && (e.code==='ShiftLeft' || e.code==='ShiftRight')) keys.add(e.code);
    else if (runtime && photo.hidden) {
        if (/^(Key[WASDEQ]|Arrow(Up|Down|Left|Right)|Space|Control(Left|Right))$/.test(e.code))
            runtime.control.interrupt();
        keys.add(e.code);
    }
};
dialog.onkeyup=e=>keys.delete(e.code);
window.addEventListener('blur',clear);
window.addEventListener('resize',resize);
window.addEventListener('pagehide',finish);
document.addEventListener('visibilitychange',()=>{
    if (document.hidden) soundscape.stop();
    if (document.hidden && session?.closing) return finish();
    clear();
    cancelAnimationFrame(frame);
    if (!document.hidden && runtime) {
        last=performance.now();
        frame=requestAnimationFrame(loop);
    }
});
const invitation=document.querySelector('.world-invitation');
canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    invitation.hidden=true;
    finish();
    for (const f of figures) f.querySelector('button').hidden=true;
});
canvas.addEventListener('webglcontextrestored',()=>{
    invitation.hidden=false;
    for (const f of figures) f.querySelector('button').hidden=false;
});
const observer = new IntersectionObserver(entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    prefetch();
},{rootMargin:'80%'});
gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
if (gl) {
    invitation.hidden=false;
    for (const f of figures) {
        const button=f.querySelector('button');
        button.hidden=false;
        button.onpointerenter=button.onfocus=prefetch;
        button.onclick=()=>open(f);
        observer.observe(f);
    }
}
