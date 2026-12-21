import { foreground, loadModule } from './world/loading.js?v=110';
import { createSoundscape } from './world/soundscape.js?v=110';
import { savePostcard } from './world/postcard.js?v=110';

// The photo stays in the story. All walks share one WebGL context.
const places = {
    fushimi: {
        badge:'02　KYOTO', moods:['dusk','dawn','night'],
        times:{
            zh:['暮金','晨光','夜灯'],
            ja:['夕映え','朝の光','宵灯り'],
            en:['Golden hour','Morning','Night lanterns']
        }
    },
    funakawa: {
        badge:'03　TOYAMA', moods:['dawn','dusk','blue'],
        times:{
            zh:['晨光','夕照','暮蓝'],
            ja:['朝の光','夕映え','薄暮'],
            en:['Morning','Sunset','Blue hour']
        }
    },
    sumaura: {
        badge:'04　KOBE', moods:['dusk','dawn','blue'],
        times:{
            zh:['夕照','晨光','暮蓝'],
            ja:['夕映え','朝の光','薄暮'],
            en:['Sunset','Morning','Blue hour']
        }
    },
    yoshino: {
        badge:'05　NARA', moods:['dawn','dusk','blue'],
        times:{
            zh:['晨光','夕照','暮蓝'],
            ja:['朝の光','夕映え','薄暮'],
            en:['Morning','Sunset','Blue hour']
        }
    },
    chidorigafuchi: {
        badge:'06　TOKYO', moods:['night','dusk','dawn'],
        times:{
            zh:['夜樱','暮金','晨光'],
            ja:['夜桜','夕映え','朝の光'],
            en:['Night sakura','Golden hour','Morning']
        }
    },
    daigoji: {
        badge:'07　KYOTO', moods:['night','dawn','dusk'],
        times:{
            zh:['夜樱','晨光','暮紫'],
            ja:['夜桜','朝の光','夕映え'],
            en:['Night sakura','Morning','Violet dusk']
        }
    },
    kawaguchi: {
        badge:'09　YAMANASHI', moods:['dawn','dusk','blue'],
        times:{
            zh:['晴朗晨光','夕阳金辉','暮蓝微光'],
            ja:['朝の光','黄金の夕暮れ','薄暮'],
            en:['Clear morning','Golden hour','Blue hour']
        }
    },
    kiyomizu: {
        badge:'10　KYOTO', moods:['dusk','noon','night'],
        times:{
            zh:['黄昏','白昼','夜灯'],
            ja:['黄昏','昼晴れ','夜灯り'],
            en:['Sunset','Daylight','Night illumination']
        }
    },
    rurikoin: {
        badge:'11　KYOTO', moods:['noon','dusk','night'],
        times:{
            zh:['晴昼','暮金','夜灯'],
            ja:['昼晴れ','夕映え','宵灯り'],
            en:['Daylight','Golden hour','Night illumination']
        }
    },
    arashiyama: {
        badge:'12　KYOTO', moods:['dusk','noon','night'],
        times:{
            zh:['夕照','晴昼','夜灯'],
            ja:['夕映え','昼晴れ','宵灯り'],
            en:['Sunset','Daylight','Night']
        }
    },
    toji: {
        badge:'13　KYOTO', moods:['blue','dawn','dusk'],
        times:{
            zh:['暮蓝夜灯','晨光','夕照'],
            ja:['宵のライトアップ','朝の光','夕映え'],
            en:['Illumination','Morning light','Golden hour']
        }
    },
    miyajima: {
        badge:'14　HIROSHIMA', moods:['dusk','noon','blue'],
        times:{
            zh:['晚霞','晴昼','暮蓝夜灯'],
            ja:['夕焼け','昼晴れ','薄暮の灯り'],
            en:['Sunset','Daylight','Blue hour']
        }
    }
};
const copy = {
    zh: {
        original:'原图',live:'3D 实景',split:'3D 实景与原图对照，3D 实景占比',
        atlas:'十二景',director:'摄影',weather:'天气',timeOfDay:'时分',seasons:['春 · 樱','秋 · 枫'],
        skies:['晴朗','花吹雪','细雨','萤火·雪舞'],maples:'红叶雨',weatherFailed:'天气加载失败，请重试',
        grades:['原色','胶片暖调','反转浓彩','浮世绘雅调','银盐黑白'],stock:'胶片色调',focal:'焦距',
        scope:'电影宽银幕',fold:'收起',snap:'拍明信片',auto:'自动',
        link:'复制直链',copied:'已复制直链',copyFailed:'复制失败，请复制地址栏链接',
        recovering:'显卡连接中断，正在等待恢复…',paused:'图形渲染已暂停。请重试或返回故事页。',
        unavailable:'加载失败，请检查网络后重试。',timeout:'加载超时，请检查网络后重试。',retry:'重新加载',skip:'3 秒后继续连展',
        sound:'开启环境声',mute:'关闭环境声',postcard:'保存明信片',saved:'已保存明信片',failed:'明信片保存失败，请重试',
        prev:'上一景',next:'下一景',tour:'巡游',stop:'停止巡游',single:'单景',series:'12 景连展',
        chidorigafuchi:['东京千鸟之渊','夜樱护城河原景','石垣夜舟','千鸟渊绿道','俯瞰千鸟之渊'],
        daigoji:['京都醍醐寺','弁天堂夜樱原景','朱桥凭栏','枝垂樱庭','醍醐山俯瞰'],
        fushimi:['京都伏见十石舟','原图水道行舟','拱桥俯舟','酒藏柳岸','伏见樱水全景'],
        funakawa:['富山舟川','原图四重奏','郁金香花径','舟川樱堤','高空瞰雪山花海'],
        sumaura:['神户须磨浦','原图樱坡观海','临海展望台','樱花山径','高空瞰须磨海湾'],
        yoshino:['吉野山','原图机位','樱花石阶','古寺飞檐','云海全景'],
        kawaguchi:['富士河口湖','湖畔原景','临水栈道','红叶回廊','高空瞰富士'],
        kiyomizu:['京都清水舞台','奥之院原景','舞台凭栏','仰望悬造','东山秋色'],
        rurikoin:['琉璃光院','二楼漆桌','书院廊檐','红叶苔庭','书院庭园全景'],
        arashiyama:['岚山保津川','峡谷原景','游船码头','溪畔枫径','高空瞰保津川'],
        toji:['京都东寺','池畔倒影','书院石灯','飞檐与斗拱','秋庭望塔'],
        miyajima:['宫岛','红叶鸟居','严岛朱廊临海','潮畔石灯步道','俯瞰濑户内海'],
        modes:['步行','飞行'],
        photo:'原图对照', back:'返回漫游', hide:'隐藏界面', exit:'退出', full:'切换全屏', loading:'正在下载场景…', parsing:'正在解析 3D 模型…', rendering:'正在准备画面…',
        hint:'拖动环顾　WASD 移动　Shift 加速　F 飞行　滚轮变焦　R 归位　H 隐藏',
        touring:'按住 Shift 加速　拖动或 WASD 接管　P 停止巡游　H 隐藏',
        flight:'拖动环顾　WASD 移动　Space / Q 升降　Shift 加速　F 着陆　R 归位　H 隐藏',
        touch:'拖动环顾 · 左下摇杆移动 · 双击显示界面', up:'上升',down:'下降',stick:'移动'
    },
    ja: {
        original:'原画',live:'3D 実景',split:'3D 実景と原画の比較、3D 実景の表示割合',
        atlas:'十二景',director:'撮影',weather:'天気',timeOfDay:'時間帯',seasons:['春・桜','秋・紅葉'],
        skies:['晴れ','花吹雪','小雨','蛍と初雪'],maples:'紅葉吹雪',weatherFailed:'天気を読み込めません。もう一度お試しください',
        grades:['原色','ポートラ','ベルビア','浮世絵','銀塩白黒'],stock:'フィルム',focal:'焦点距離',
        scope:'シネマスコープ',fold:'閉じる',snap:'撮影して保存',auto:'自動',
        link:'リンクをコピー',copied:'リンクをコピーしました',copyFailed:'アドレスバーからリンクをコピーしてください',
        recovering:'グラフィックスの復旧を待っています…',paused:'描画を一時停止しました。再試行するか、物語に戻ってください。',
        unavailable:'読み込めませんでした。通信状態をご確認ください。',timeout:'読み込みがタイムアウトしました。',retry:'もう一度読み込む',skip:'3 秒後に次の風景へ進みます',
        sound:'環境音をオンにする',mute:'環境音をオフにする',postcard:'ポストカードを保存',saved:'ポストカードを保存しました',failed:'保存できませんでした。もう一度お試しください',
        prev:'前の風景',next:'次の風景',tour:'周遊',stop:'周遊を終了',single:'一景',series:'全12景を巡る',
        chidorigafuchi:['東京・千鳥ヶ淵','夜桜とお濠の舟','石垣と夜舟','千鳥ヶ淵緑道','お濠と夜景を一望'],
        daigoji:['京都・醍醐寺','弁天堂と夜桜','朱塗りの太鼓橋','しだれ桜の庭','醍醐山を一望'],
        fushimi:['京都・伏見十石舟','濠川の舟旅','太鼓橋から','酒蔵と柳','空からの伏見'],
        funakawa:['富山・舟川','春の四重奏','チューリップの小径','舟川の桜堤','雪山と花畑を一望'],
        sumaura:['神戸・須磨浦','桜越しの海','海辺の展望台','桜の山道','上空からの須磨浦'],
        yoshino:['吉野山','原景','桜の石段','古寺の軒','雲海'],
        kawaguchi:['富士河口湖','湖畔の原景','桟橋','もみじ回廊','空からの富士'],
        kiyomizu:['京都・清水の舞台','奥の院','舞台の欄干','懸造りを仰ぐ','東山の紅葉'],
        rurikoin:['瑠璃光院','漆の机','縁側','苔の庭','書院と庭園の全景'],
        arashiyama:['嵐山・保津川','渓谷の原景','舟着き場','川辺の紅葉道','上空からの保津川'],
        toji:['京都・東寺','池に映る塔','書院と石灯籠','軒下の組物','東寺の秋庭'],
        miyajima:['宮島','紅葉と大鳥居','厳島神社の回廊','海辺の石灯籠','瀬戸内海を一望'],
        modes:['徒歩','飛行'],
        photo:'原画と比較',back:'散策に戻る',hide:'表示を隠す',exit:'戻る',full:'全画面表示',loading:'風景をダウンロード中…', parsing:'3D モデルを解析中…', rendering:'描画を準備中…',
        hint:'ドラッグで視点移動　WASD 移動　Shift 加速　F 飛行　ホイールでズーム　R 原景　H 表示',
        touring:'Shift長押しで加速　ドラッグ / WASD で手動操作　P 周遊を終了　H 表示切替',
        flight:'WASD 移動　Space / Q 昇降　Shift 加速　F 着地　R 原景　H 表示',
        touch:'ドラッグで見回す · スティックで移動 · ダブルタップで表示', up:'上昇',down:'下降',stick:'移動'
    },
    en: {
        original:'Photo',live:'Live 3D',split:'Live 3D and photo comparison, live 3D percentage',
        atlas:'12 scenes',director:'Studio',weather:'Weather',timeOfDay:'Time of day',seasons:['Spring · Sakura','Autumn · Maple'],
        skies:['Clear','Petal flurry','Kyoto Rain','Fireflies & Snow'],maples:'Maple flurry',weatherFailed:'Could not load weather. Try again.',
        grades:['Natural','Kodak Portra','Fuji Velvia','Ukiyo-e Ink','Silver B&W'],stock:'Film stock',focal:'Focal length',
        scope:'Cinema frame',fold:'Collapse',snap:'Save postcard',auto:'Auto',
        link:'Copy link',copied:'Link copied',copyFailed:'Copy the link from the address bar',
        recovering:'Waiting for graphics to recover…',paused:'Rendering paused. Try again or return to the story.',
        unavailable:'Could not load this scene. Check your connection and try again.',timeout:'Loading timed out. Check your connection and try again.',retry:'Retry',skip:'Continuing to the next scene in 3 seconds',
        sound:'Turn on ambient sound',mute:'Mute ambient sound',postcard:'Save postcard',saved:'Postcard saved',failed:'Could not save postcard. Try again.',
        prev:'Previous scene',next:'Next scene',tour:'Tour',stop:'Stop tour',single:'One scene',series:'All 12 scenes',
        chidorigafuchi:['Chidorigafuchi, Tokyo','Night moat yozakura','Edo stone bastion','Greenway canopy','Moat night panorama'],
        daigoji:['Daigo-ji, Kyoto','Benten-dō yozakura','Crimson bridge','Weeping cherry garden','Mount Daigo panorama'],
        fushimi:['Fushimi Jikkokubune','On the Hori','Arch bridge','Sake breweries','Fushimi from above'],
        funakawa:['Funakawa, Toyama','Spring quartet','Tulip trail','Cherry levee','Alpine panorama'],
        sumaura:['Sumaura, Kobe','Sea of blossom','Coastal lookout','Cherry trail','Suma Bay from above'],
        yoshino:['Mount Yoshino','Overlook','Cherry steps','Temple eaves','Cloud sea'],
        kawaguchi:['Lake Kawaguchi','Lakeshore','Pier','Maple corridor','Fuji from above'],
        kiyomizu:['Kiyomizu Stage','Okuno-in','Stage railing','Under the stage','Higashiyama'],
        rurikoin:['Ruriko-in','Lacquer table','Veranda','Moss garden','Garden panorama'],
        arashiyama:['Hozu River, Arashiyama','Gorge overlook','Boat landing','Maple trail','Hozu from above'],
        toji:['Tō-ji, Kyoto','Pond reflection','Lantern and shoin','Under the eaves','Autumn garden'],
        miyajima:['Miyajima','Maples and torii','Shrine corridor','Lantern walk','Seto Inland Sea'],
        modes:['Walk','Fly'],
        photo:'Compare',back:'Back to 3D',hide:'Hide controls',exit:'Exit',full:'Fullscreen',loading:'Downloading scene…', parsing:'Decoding 3D model…', rendering:'Preparing the view…',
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
const failure = document.createElement('div');
failure.className='world-error';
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
const compare=document.createElement('div');
compare.className='world-compare';
compare.tabIndex=0;
compare.setAttribute('role','slider');
compare.setAttribute('aria-valuemin','0');
compare.setAttribute('aria-valuemax','100');
compare.innerHTML=`
    <span class="compare-badge original" aria-hidden="true"></span>
    <span class="compare-badge live" aria-hidden="true"></span>
    <div class="compare-divider" aria-hidden="true">
        <div class="compare-handle">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
                <path d="M8 8l-4 4 4 4m8-8 4 4-4 4"/>
            </svg>
        </div>
    </div>`;
const originalBadge=compare.querySelector('.original');
const liveBadge=compare.querySelector('.live');
compare.prepend(photo);
stage.append(canvas,compare);
dialog.append(stage,portal,ui,waiting,failure,flash,toast);
document.body.append(dialog);
const icons = {
    atlas:'M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15M16 6v15',
    director:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    scope:'M2 6h20v12H2zM6 10V9h2m8 6h2v-1',
    clear:'M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0M12 3v2M4.2 6.2l1.6 1.6m12.4 0 1.6-1.6M2 13h2m16 0h2',
    flurry:'M3 9h10a3 3 0 1 0-3-3M2 13h17a2.5 2.5 0 1 0-2.5-2.5M5 17h8a2.5 2.5 0 1 1-2.5 2.5',
    rain:'M5 14a4 4 0 0 1 1-8 6.1 6.1 0 0 1 11.4 1.5A3.5 3.5 0 0 1 19 14M9 13l-2 5m7-5-3 8m7-5-1.6 4',
    magic:'M9 4q0 8 7 9-7 1-7 9 0-8-7-9 7-1 7-9zM18 2v7m-3.5-3.5h7M19 16v5m-2.5-2.5h5',
    link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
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
let session, runtime, strings, frame, last, drag, gl, trigger;
const find = selector=>ui.querySelector(selector);
const soundscape=createSoundscape(syncSound);
const skyIcons=['clear','flurry','rain','magic'];
const keys = new Set();
const stick = {x:0,y:0};
const input = {
    keys, stick, moved, changed:syncMode, get reduced(){return reduced.matches;},
    dissolve() { holdFrame(); revealFrame(520); },
    get series(){ return session.series; },
    get scope(){ return session.scope; },
    act(index) {
        const button=find('[data-view="'+index+'"]');
        if (button.hasAttribute('aria-current')) return;
        find('[aria-current="true"]')?.removeAttribute('aria-current');
        button.setAttribute('aria-current','true');
        session.view=index;
        syncLink();
    },
    tourEnd() { if (!session.closing) session.advance=true; }
};
function clear() {
    keys.clear();
    runtime?.control.resetSpeed();
    drag=null;
    if (scrubId!=null && compare.hasPointerCapture(scrubId)) compare.releasePointerCapture(scrubId);
    scrubId=null;
    stick.x=stick.y=0;
    const knob=find('.world-stick i');
    if (knob) knob.style.transform='';
}
function moved() {
    if (session.view) {
        session.view=0;
        syncLink();
    }
    find('[aria-current="true"]')?.removeAttribute('aria-current');
}
let split=50, glide, scrubId, compareBox;
function measureCompare() {
    const {left,width}=compare.getBoundingClientRect();
    compareBox={left,width,live:liveBadge.getBoundingClientRect().right,
        original:originalBadge.getBoundingClientRect().left};
    drawSplit(split);
}
function drawSplit(value) {
    split=Math.round(value*1000)/1000;
    compare.style.setProperty('--compare-split',split+'%');
    compare.setAttribute('aria-valuenow',Math.round(split));
    // Fade by distance so even a fast sweep never puts text across the seam.
    const x=compareBox.left+compareBox.width*split/100;
    const opacity=gap=>Math.max(0,Math.min(1,(gap-12)/32));
    liveBadge.style.opacity=opacity(x-compareBox.live);
    originalBadge.style.opacity=opacity(compareBox.original-x);
}
function slideTo(value,duration) {
    const to=Math.max(0,Math.min(100,value));
    if (duration && !reduced.matches && to!==split) {
        glide={from:split,to,start:performance.now(),duration};
    } else {
        glide=null;
        drawSplit(to);
    }
}
function scrub(event,duration) {
    slideTo(100*(event.clientX-compareBox.left)/compareBox.width,duration);
}
compare.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary || scrubId!=null || session.closing) return;
    e.preventDefault();
    compare.focus({preventScroll:true});
    scrubId=e.pointerId;
    compare.setPointerCapture(scrubId);
    scrub(e,180);
};
compare.onpointermove=e=>{
    if (scrubId===e.pointerId) scrub(e);
};
compare.onlostpointercapture=e=>{
    if (scrubId===e.pointerId) scrubId=null;
};
function setPhoto(active) {
    clear();
    if (active) {
        runtime.control.interrupt();
        // A previous viewpoint can still be dissolving over the current frame.
        if (cover.isConnected) releaseFrame();
    }
    glide=null;
    canvas.inert=active;
    photo.hidden=!active;
    dialog.classList.toggle('comparing',active);
    if (active) {
        compare.setAttribute('aria-label',strings.split);
        originalBadge.textContent=strings.original;
        liveBadge.textContent=strings.live;
        split=reduced.matches ? 50 : 62;
        measureCompare();
        slideTo(50,380);
        compare.focus({preventScroll:true});
    } else if (document.activeElement===compare) canvas.focus({preventScroll:true});
    find('[data-action="compare"] span').textContent = active ? strings.back : strings.photo;
    label('compare',active ? strings.back : strings.photo,'B');
    find('[data-action="compare"]').setAttribute('aria-pressed',String(active));
}
function label(action, text, key) {
    const button=find('[data-action="'+action+'"]');
    button.title=text+(key ? ' · '+key : '');
    button.setAttribute('aria-label',button.title);
}
function syncTime() {
    const button=find('[data-action="time"]');
    const text=strings.times[session.time];
    button.querySelector('span').textContent=text;
    label('time',text,'T');
    // Older scene callbacks check this marker before translating generic labels.
    button.dataset.phase=button.title;
    highlight('time',session.time);
}
function syncSound(active) {
    const button=find('[data-action="sound"]');
    const text=active ? strings.mute : strings.sound;
    button.innerHTML=icon(active ? 'audible' : 'sound')+'<span>'+text+'</span>';
    button.setAttribute('aria-pressed',String(active));
    label('sound',text,'N');
}
function highlight(group,index) {
    for (const button of ui.querySelectorAll('[data-'+group+']'))
        button.setAttribute('aria-pressed',String(Number(button.dataset[group])===index));
}
function syncWeather() {
    const index=session.weather;
    const text=strings.skies[index];
    const button=find('[data-action="weather"]');
    button.innerHTML=icon(skyIcons[index])+'<span>'+text+'</span><kbd>G</kbd>';
    label('weather',strings.weather+' · '+text,'G');
    highlight('weather',index);
    soundscape.setWeather(index);
}
async function chooseWeather(index) {
    if (!photo.hidden) setPhoto(false);
    const world=runtime;
    session.weather=index;
    syncWeather();
    if (!ui.hidden && ui.dataset.panel!=='atlas') notify(strings.skies[index]);
    try {
        await world.setWeather(index);
    } catch {
        if (runtime!==world || session.weather!==index) return;
        session.weather=0;
        world.setWeather(0);
        syncWeather();
        notify(strings.weatherFailed);
    }
}
function chooseTime(index) {
    if (!photo.hidden) setPhoto(false);
    session.time=index;
    syncTime();
    syncLink();
}
function syncLens() {
    const mm=Math.round(runtime.focalLength());
    if (session.mm===mm) return;
    session.mm=mm;
    const slider=find('#world-focal');
    // Preserve wide authored shots until the first manual adjustment.
    // Label presets outside the physical slider travel as automatic.
    slider.value=mm;
    const value=(mm<24 || mm>120 ? strings.auto+' · ' : '')+mm+' mm';
    slider.setAttribute('aria-valuetext',value);
    find('.director-lens output').textContent=value;
}
function syncScope() {
    stage.classList.toggle('cinemascope',session.scope);
    find('[data-action="scope"]').setAttribute('aria-pressed',String(session.scope));
}
function showPanel(next='') {
    const previous=ui.dataset.panel;
    if (next) {
        if (!photo.hidden) setPhoto(false);
        ui.hidden=false;
        clear();
        if (next==='director') syncLens();
    }
    ui.dataset.panel=next;
    for (const key of ['atlas','director']) {
        find('#world-'+key).hidden=next!==key;
        find('[data-action="'+key+'"]').setAttribute('aria-expanded',String(next===key));
    }
    const focus=next==='atlas' ? find('[data-world][aria-pressed="true"]')
        : next==='director' ? find('[data-grade][aria-pressed="true"]')
        : previous && find('[data-action="'+previous+'"]');
    if (focus) focus.focus({preventScroll:true});
}
function mountPanels() {
    ui.dataset.panel='';
    session.mm=null;
    ui.append(document.getElementById('world-panels').content.cloneNode(true));
    for (const el of ui.querySelectorAll('[data-label]')) el.textContent=strings[el.dataset.label];
    for (const el of ui.querySelectorAll('[data-group]')) el.setAttribute('aria-label',strings[el.dataset.group]);
    for (const key of ['atlas','director']) {
        const toggle=find('[data-action="'+key+'"]');
        toggle.setAttribute('aria-controls','world-'+key);
        toggle.setAttribute('aria-expanded','false');
        const fold=find('#world-'+key+' [data-action="fold"]');
        fold.innerHTML=icon('exit');
        fold.title=strings.fold+' · Esc';
        fold.setAttribute('aria-label',fold.title);
    }
    find('#world-director').setAttribute('aria-label',strings.director);
    find('.atlas-seasons').innerHTML=strings.seasons.map((title,season)=>{
        const entries=figures.slice(season*6,season*6+6).map(figure=>{
            const name=figure.dataset.landscape;
            const current=figure===figures[session.index];
            return `<button data-world="${name}" aria-pressed="${current}">
                <img src="${figure.querySelector('img').src}" alt=""><span>${strings[name][0]}</span>
                <small>${places[name].badge.slice(0,2)}</small></button>`;
        });
        return '<div><h3>'+title+'</h3>'+entries.join('')+'</div>';
    }).join('');
    find('.atlas-moods').innerHTML=strings.times.map((time,i)=>
        `<button data-time="${i}">${time}</button>`).join('');
    find('.atlas-weather').innerHTML=strings.skies.map((text,i)=>
        `<button data-weather="${i}">${icon(skyIcons[i])}${text}</button>`).join('');
    find('.director-stocks').innerHTML=strings.grades.map((text,i)=>{
        const stock=copy.en.grades[i];
        const title=(i===1 || i===2) && stock!==text ? text+' · '+stock : text;
        return `<button data-grade="${i}" title="${title}"><img src="${session.image.src}" alt="">${text}</button>`;
    }).join('');
    find('[data-action="scope"]').innerHTML=icon('scope')+'2.39:1';
    label('scope',strings.scope+' 2.39:1');
    find('[data-action="snap"]').innerHTML=icon('postcard')+strings.snap;
    label('snap',strings.postcard,'K');
    const focal=find('#world-focal');
    function applyLens() {
        if (!runtime) return;
        runtime.setLens(focal.valueAsNumber);
        syncLens();
    }
    focal.oninput=applyLens;
    // A pointer press on the nearest stop can leave the thumb unchanged.
    focal.onclick=()=>{
        if (session.mm!==focal.valueAsNumber) applyLens();
    };
    focal.onkeydown=e=>{
        if ((e.code==='Home' && session.mm<24) || (e.code==='End' && session.mm>120)) applyLens();
    };
    highlight('grade',session.grade);
    syncWeather();
    syncScope();
}
function destination() {
    const query=new URLSearchParams(location.search);
    const value=query.get('world') ?? (query.has('3d') ? '' : null);
    if (value===null) return;
    const figure=value==='' ? figures[0] : /^[1-9]\d*$/.test(value) ? figures[Number(value)-1]
        : figures.find(f=>f.dataset.landscape.toLowerCase()===value.toLowerCase());
    if (!figure) return;
    const view=query.get('view'), time=query.get('time');
    return {figure,view:/^[1-4]$/.test(view) ? Number(view)-1 : 0,
        time:/^[0-2]$/.test(time) ? Number(time) : 0,playing:query.get('tour')==='1'};
}
function syncLink() {
    const url=new URL(location.href);
    for (const key of ['world','3d','view','tour','time']) url.searchParams.delete(key);
    if (session) {
        url.searchParams.set('world',figures[session.index].dataset.landscape);
        if (session.view) url.searchParams.set('view',session.view+1);
        if (session.playing) url.searchParams.set('tour','1');
        if (session.time) url.searchParams.set('time',session.time);
    }
    if (url.href!==location.href) history.replaceState(history.state,'',url);
}
async function copyLink() {
    const {signal}=session.controller;
    const url=location.href;
    let success=false;
    try {
        await navigator.clipboard.writeText(url);
        success=true;
    } catch {
        if (signal.aborted) return;
        const field=document.createElement('textarea');
        field.style.cssText='position:fixed;opacity:0;top:0;left:0';
        field.value=url;
        dialog.append(field);
        try {
            field.select();
            success=document.execCommand('copy');
        } catch { /* The address bar remains available. */ }
        finally {
            field.remove();
            canvas.focus({preventScroll:true});
        }
    }
    if (!signal.aborted) notify(success ? strings.copied : strings.copyFailed);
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
    notify(message);
}
function notify(message) {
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
    syncLink();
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
    runtime.goto(index);
    input.act(index);
    syncMode();
}
function action(id) {
    if (id==='exit') return close();
    if (id==='prev' || id==='next') return changeScene(id==='next' ? 1 : -1);
    if (id==='sound' && !document.hidden) return soundscape.toggle(figures[session.index].dataset.landscape);
    if (!runtime) return;
    if (id==='atlas' || id==='director') {
        // H preserves the current tool. Its shortcut should reveal it on the first press.
        return showPanel(!ui.hidden && ui.dataset.panel===id ? '' : id);
    }
    if (id==='fold') return showPanel();
    if (id==='weather') return chooseWeather((session.weather+1)%skyIcons.length);
    if (id==='scope') {
        session.scope=!session.scope;
        return syncScope();
    }
    if (id==='link') return copyLink();
    if (id==='postcard' || id==='snap') return postcard();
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
        if (ui.hidden) toast.getAnimations().forEach(animation=>animation.cancel());
        (photo.hidden ? canvas : compare).focus({preventScroll:true});
    }
    if (id==='compare') {
        if (ui.dataset.panel) showPanel();
        setPhoto(photo.hidden);
    }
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
    if (id==='time') chooseTime((session.time+1)%strings.times.length);
}
function mount(name) {
    const labels=strings[name];
    function button(id,text,shortcut='') {
        const title = text + (shortcut ? ' · '+shortcut : '');
        const key=id==='atlas' || id==='director' ? '<kbd>'+shortcut+'</kbd>' : '';
        return '<button data-action="'+id+'" title="'+title+'" aria-label="'+title+'">'+icon(id)+'<span>'+text+'</span>'+key+'</button>';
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
                ${button('time',strings.times[session.time],'T')}
                ${button('compare',strings.photo,'B')}
                ${button('sound',strings.sound,'N')}
                ${button('postcard',strings.postcard,'K')}
                ${button('link',strings.link)}
                ${button('hide',strings.hide,'H')}
                ${document.fullscreenEnabled ? button('full',strings.full,'V') : ''}
                ${button('exit',strings.exit,'Esc')}
            </div>
        </div>
        <div class="world-base">
            <div class="world-rail">
                <div class="world-bar world-views">${labels.slice(1).map((label,i)=>
                    '<button data-view="'+i+'"><small>0'+(i+1)+'</small>'+label+'</button>').join('')}</div>
                <div class="world-bar world-palette">
                    ${button('atlas',strings.atlas,'M')}
                    <button data-action="weather"></button>
                    ${button('director',strings.director,'C')}
                </div>
            </div>
            <div class="world-guide"></div><div class="world-touch-guide">${strings.touch}</div>
        </div>
        <div class="world-stick" aria-label="${strings.stick}"><i></i></div>
        <div class="world-rise"><button data-key="KeyE" aria-label="${strings.up}">↑</button><button data-key="KeyQ" aria-label="${strings.down}">↓</button></div>`;
    waiting.innerHTML = `<div class="world-meter">
            <div class="world-readout"><span role="status">${strings.loading}</span>
                <span class="world-bytes"></span><strong>0%</strong></div>
            <div role="progressbar" aria-label="${strings.loading}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
        </div>
        <button aria-label="${strings.exit}" title="${strings.exit} · Esc">${icon('exit')}</button>`;
    waiting.querySelector('button').onclick=()=>close();
    failure.innerHTML=`<section><strong>${labels[0]}</strong><p role="alert"></p>
        <div><button data-action="retry">${strings.retry}</button>
        <button data-action="next">${strings.next}</button><button data-action="exit">${strings.exit}</button></div></section>`;
    find('[data-action="series"]').hidden=true;
    find('[data-action="compare"]').setAttribute('aria-pressed','false');
    mountPanels();
    syncTime();
    syncSound(soundscape.enabled);
    const pad=find('.world-stick');
    let active;
    function pan(event) {
        if (!photo.hidden || active!==event.pointerId) return;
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
    try {
        // Keep the curtain responsive even while the GPU finishes a frame.
        if (glide) {
            const t=Math.min(1,Math.max(0,(now-glide.start)/glide.duration));
            drawSplit(glide.to+(glide.from-glide.to)*(1-t)**3);
            if (t===1) glide=null;
        }
        if (runtime.ready()) {
            runtime.render(Math.max(.001,(now-last)/1000),session.time);
            if (ui.dataset.panel==='director') syncLens();
            last=now;
        }
    } catch {
        return unavailable(session,session.controller.signal,strings.paused);
    }
    if (session.advance) {
        session.advance=false;
        return changeScene(1);
    }
    frame=requestAnimationFrame(loop);
}
function alignStory() {
    document.dispatchEvent(new CustomEvent('world-select',{detail:{panel:trigger.closest('.panel')}}));
}
function syncStory(open) {
    const panel=trigger.closest('.panel');
    document.dispatchEvent(new CustomEvent('world-visibility',{detail:{open,panel}}));
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const engine=()=>loadModule('./engine.js?v=111');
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
    if (!photo.hidden) measureCompare();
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
// The first frame and teardown both cross an asynchronous GPU boundary.
// Never spin on the main thread or hold an old sync across a context reset.
async function drain(signal) {
    signal.throwIfAborted();
    if (gl.isContextLost()) throw new Error('Graphics unavailable');
    const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
    try {
        do {
            await nextFrame();
            signal.throwIfAborted();
            if (gl.isContextLost()) throw new Error('Graphics unavailable');
            if (!fence) return;
            const status=gl.clientWaitSync(fence,0,0);
            if (status===gl.WAIT_FAILED) throw new Error('GPU sync failed');
            if (status!==gl.TIMEOUT_EXPIRED) return;
        } while (true);
    } finally {
        if (fence && !gl.isContextLost()) gl.deleteSync(fence);
    }
}

// An aborted compileAsync still owns its programs until its polls settle.
// Queue only construction, leaving navigation and the exit button responsive.
let construction=Promise.resolve();
async function prepare(name,signal,report) {
    await foreground(signal);
    const {create,scenes}=await engine();
    // Imports are not abortable. A stalled download must not block the next scene.
    const module=await scenes[name].load();
    signal.throwIfAborted();
    const build=construction.then(async ()=>{
        await drain(signal);
        report(0);
        // Resolve the opening light before the sky probe and shaders are compiled.
        return create(name,canvas,gl,input,signal,report,{
            build(w,name) {
                const spec=module.build(w,name);
                spec.moods=places[name].moods;
                spec.initialPreset=session.time;
                return spec;
            }
        });
    });
    construction=build.then(()=>{},()=>{});
    const world=await build;
    signal.throwIfAborted();
    report(96);
    await nextFrame();
    signal.throwIfAborted();
    if (gl.isContextLost()) throw new Error('Graphics unavailable');
    if (session.view) world.control.snap(session.view);
    if (session.grade) world.setGrade(session.grade);
    if (session.weather) {
        await world.setWeather(session.weather,true);
        signal.throwIfAborted();
    }
    world.render(.016,session.time);
    report(98);
    await drain(signal);
    return world;
}

let resumedAt=-Infinity;

// Count only visible idle time. A hidden tab can suspend both fetch and rAF.
function watchActivity(controller) {
    const limit=30000;
    let remaining=limit, started, timer;
    function arm() {
        clearTimeout(timer);
        if (document.hidden) return;
        started=performance.now();
        timer=setTimeout(()=>{
            if (!document.hidden) controller.abort(new DOMException('Landscape timeout','TimeoutError'));
        },remaining);
    }
    function visibility() {
        if (document.hidden) {
            clearTimeout(timer);
            if (started!=null) remaining=Math.max(0,remaining-(performance.now()-started));
            started=null;
        } else arm();
    }
    document.addEventListener('visibilitychange',visibility);
    arm();
    return {
        pulse() { remaining=limit; arm(); },
        stop() {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange',visibility);
        }
    };
}

function progressDisplay() {
    const bar=waiting.querySelector('[role=progressbar]');
    const label=waiting.querySelector('[role=status]');
    const value=waiting.querySelector('strong');
    const bytes=waiting.querySelector('.world-bytes');
    let percent=0, received=0;
    return (next, loaded, total)=>{
        // A small first chunk can round both byte counts to 0.0 MB.
        if (total<50_000) loaded=null;
        if (loaded!=null && total>0 && loaded>=received) {
            received=loaded;
            const mb=n=>(n/1e6).toFixed(1);
            const text=mb(loaded)+' / '+mb(total)+' MB';
            if (bytes.textContent!==text) bytes.textContent=text;
        }
        if (!Number.isFinite(next) || next<=percent) return;
        percent=next;
        const phase=percent<84 ? strings.loading : percent<94 ? strings.parsing : strings.rendering;
        if (label.textContent!==phase) {
            label.textContent=phase;
            bar.setAttribute('aria-label',phase);
        }
        value.textContent=percent+'%';
        bar.setAttribute('aria-valuenow',percent);
        bar.style.setProperty('--progress',percent/100);
    };
}

async function loadWorld(name,controller) {
    const {signal}=controller;
    const watch=watchActivity(controller);
    const display=progressDisplay();
    let cancelled;
    const stopped=new Promise((_,reject)=>{
        cancelled=()=>reject(signal.reason);
        signal.addEventListener('abort',cancelled,{once:true});
    });
    try {
        for (let attempt=0; ; attempt++) {
            const build=new AbortController();
            const active=AbortSignal.any([signal,build.signal]);
            function report(...args) {
                if (active.aborted) return;
                watch.pulse();
                display(...args);
            }
            try {
                const world=await Promise.race([stopped,prepare(name,active,report)]);
                signal.throwIfAborted();
                display(100);
                return world;
            } catch (error) {
                build.abort();
                if (signal.aborted || error?.assetFailure || attempt ||
                    (!document.hidden && performance.now()-resumedAt>2000)) throw error;
                await foreground(signal);
                watch.pulse();
            }
        }
    } finally {
        watch.stop();
        signal.removeEventListener('abort',cancelled);
    }
}

function unavailable(visit,signal,reason) {
    if (visit!==session || visit.closing || visit.controller.signal!==signal) return;
    if (visit.waitingForGraphics && !reason) return;
    if (!photo.hidden) setPhoto(false);
    clearTimeout(visit.skipTimer);
    cancelAnimationFrame(frame);
    clear();
    runtime=null;
    const timedOut=signal.reason?.name==='TimeoutError';
    visit.controller.abort();
    visit.hint?.cancel();
    visit.hint=null;
    visit.breath?.cancel();
    visit.reveal?.cancel();
    for (const animation of visit.flight || []) animation.cancel();
    releaseFrame();
    portal.hidden=false;
    ui.inert=true;
    ui.hidden=false;
    visit.switching=true;
    dialog.className='world unavailable '+figures[visit.index].dataset.landscape;
    dialog.removeAttribute('aria-busy');
    let message=reason || (timedOut ? strings.timeout : strings.unavailable);
    const lost=gl.isContextLost();
    failure.querySelector('[data-action="retry"]').disabled=lost;
    failure.querySelector('[data-action="next"]').hidden=lost;
    // A disconnected device must not loop forever through a broken series.
    if (!reason && !lost && visit.playing && visit.series && ++visit.failures<figures.length) {
        message+=' '+strings.skip;
        visit.skipTimer=setTimeout(()=>changeScene(1),3000);
    }
    failure.querySelector('p').textContent=message;
    failure.querySelector(lost ? '[data-action="exit"]' : '[data-action="retry"]').focus({preventScroll:true});
}
failure.onclick=e=>{
    if (!dialog.classList.contains('unavailable')) return;
    const id=e.target.dataset.action;
    if (id==='retry') changeScene(0);
    else if (id==='next' || id==='exit') action(id);
};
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
    strings={...base,skies:[...base.skies],times:places[name].times[lang] || places[name].times.zh};
    const image=session.image=figure.querySelector('img');
    session.index=figures.indexOf(figure);
    if (session.index>=6 && base.maples) strings.skies[1]=base.maples;
    trigger=figure.querySelector('button');
    still.src=photo.src=image.currentSrc || image.src;
    still.style.setProperty('--ratio',image.naturalWidth/image.naturalHeight || 1);
    photo.alt=image.alt;
    mount(name);
    syncLink();
    return name;
}
function begin(world) {
    runtime=world;
    session.failures=0;
    runtime.resize();
    if (session.playing) runtime.control.play();
    else {
        find('[data-view="'+session.view+'"]').setAttribute('aria-current','true');
        if (!session.direct && !session.view) runtime.control.settle();
        syncMode();
    }
    runtime.render(.016,session.time);
    last=performance.now();
    frame=requestAnimationFrame(loop);
}
async function changeScene(step) {
    const visit=session;
    if (!visit || visit.closing || gl.isContextLost() || (!runtime && !visit.switching)) return;
    clearTimeout(visit.skipTimer);
    if (!photo.hidden) setPhoto(false);
    if (runtime) {
        cancelAnimationFrame(frame);
        try { holdFrame(); }
        catch { releaseFrame(); portal.hidden=false; }
        if (!visit.playing) clear();
        runtime=null;
    }
    // A second bracket press supersedes even a build still waiting for maps.
    visit.controller.abort();
    visit.controller=new AbortController();
    const {signal}=visit.controller;
    visit.switching=true;
    if (step) visit.view=visit.time=0;
    const name=select(figures[(visit.index+step+figures.length)%figures.length]);
    alignStory();
    // Failed entries leave the photograph in place. Reuse its normal reveal
    // without tearing down the dialog or reopening the original story card.
    if (!portal.hidden) return enter(visit,name,null);
    waiting.inert=false;
    dialog.className='world rendering switching '+name;
    syncMode();
    dialog.setAttribute('aria-busy','true');
    canvas.focus({preventScroll:true});
    try {
        const world=await loadWorld(name,visit.controller);
        if (signal.aborted || visit.closing) return;
        visit.switching=false;
        dialog.classList.remove('switching');
        dialog.removeAttribute('aria-busy');
        begin(world);
        soundscape.change(name);
        revealFrame(760);
    } catch {
        unavailable(visit,signal);
    }
}
async function open(figure,{view=0,time=0,playing=false,direct=false}={}) {
    if (session || !gl) return;
    const visit=session={controller:new AbortController(),series:false,view,time,playing,direct,failures:0,
        weather:0,grade:0,scope:false};
    const name=select(figure);
    const card=direct ? null : framing(visit.image);
    syncStory(true);
    if (direct) alignStory();
    dialog.showModal();
    document.documentElement.classList.add('roaming');
    if (gl.isContextLost()) return waitForGraphics(visit);
    return enter(visit,name,card);
}
async function enter(visit,name,card) {
    const {signal}=visit.controller;
    portal.hidden=false;
    dialog.className='world loading '+name;
    dialog.setAttribute('aria-busy','true');
    ui.inert=true;
    ui.hidden=false;
    canvas.focus({preventScroll:true});
    try {
        visit.flight=card ? travel(card) : [];
        waiting.inert=false;
        visit.hint=waiting.animate({opacity:[0,1]},{
            delay:180,duration:240,easing:'ease-in-out',fill:'both'
        });
        if (card) visit.breath=lens.animate({transform:['scale(1)','scale(1.016)']},{
            delay:580,duration:5400,easing:'ease-in-out',iterations:Infinity,direction:'alternate'
        });
        const [world]=await Promise.all([loadWorld(name,visit.controller),finished(visit.flight)]);
        if (signal.aborted) return;
        for (const animation of visit.flight) animation.cancel();
        dialog.classList.add('rendering');
        dialog.removeAttribute('aria-busy');
        visit.switching=false;
        begin(world);
        soundscape.change(name);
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
    } catch {
        unavailable(visit,signal);
    }
}
function finish(leaving=false) {
    if (!session) return;
    if (!photo.hidden) setPhoto(false);
    clearTimeout(session.skipTimer);
    soundscape.stop();
    cancelAnimationFrame(frame);
    clear();
    session.controller.abort();
    releaseFrame();
    dialog.removeAttribute('aria-busy');
    for (const animation of dialog.getAnimations({subtree:true})) animation.cancel();
    session=runtime=null;
    if (!leaving) syncLink();
    dialog.close();
    dialog.className='world';
    stage.classList.remove('cinemascope');
    portal.hidden=true;
    if (document.fullscreenElement===document.documentElement) document.exitFullscreen().catch(()=>{});
    document.documentElement.classList.remove('roaming');
    trigger?.focus({preventScroll:true});
    syncStory(false);
}
async function close() {
    const visit=session;
    if (!visit || visit.closing) return;
    visit.closing=true;
    clearTimeout(visit.skipTimer);
    soundscape.stop();
    hideHint(visit);
    ui.inert=true;
    clear();
    dialog.classList.add('closing');
    if (!runtime) visit.controller.abort();
    const flying=()=>visit.flight?.[0]?.playState==='running';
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
            if (!photo.hidden) setPhoto(false);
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
    const {view,action:id,world,time,weather,grade}=button.dataset;
    if (runtime && world) {
        const step=figures.findIndex(f=>f.dataset.landscape===world)-session.index;
        showPanel();
        if (step) {
            runtime.control.interrupt();
            return changeScene(step);
        }
    }
    if (runtime && time!==undefined) chooseTime(Number(time));
    if (runtime && weather!==undefined) chooseWeather(Number(weather));
    if (runtime && grade!==undefined) {
        session.grade=Number(grade);
        runtime.setGrade(session.grade);
        highlight('grade',session.grade);
    }
    if (view!==undefined) go(Number(view));
    if (id) action(id);
};
function escape() {
    if (runtime && !ui.hidden && ui.dataset.panel) showPanel();
    else if (!photo.hidden) setPhoto(false);
    else close();
}
dialog.oncancel = e=>{e.preventDefault();escape();};
dialog.onclose=()=>{if (!dialog.open) finish();};
canvas.onpointerdown = e=>{
    if (!runtime || session.closing || e.button!==0 || drag) return;
    if (ui.dataset.panel==='atlas') showPanel();
    canvas.focus({preventScroll:true});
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
    if (!session?.closing) runtime?.zoom(e.deltaY*(e.deltaMode===1?16:1));
};
dialog.ondblclick=e=>{if (!ui.inert && (ui.hidden || e.target===canvas)) action('hide');};
const hotkeys={KeyF:'mode',KeyB:'compare',KeyH:'hide',KeyT:'time',KeyV:'full',KeyP:'tour',
    KeyN:'sound',KeyK:'postcard',KeyG:'weather',KeyC:'director',KeyM:'atlas',BracketLeft:'prev',BracketRight:'next'};
dialog.onkeydown=e=>{
    if (e.code==='Escape') { e.preventDefault(); if (!e.repeat) escape(); return; }
    if (session?.closing || e.altKey || e.metaKey || (e.ctrlKey && hotkeys[e.code])) return;
    if (e.target.matches('input[type="range"]') && /^(Arrow|Home|End|Page)/.test(e.code)) return;
    if (e.code==='Space' && e.target.matches('button:focus-visible')) return;
    if (dialog.classList.contains('unavailable')) {
        if (!e.repeat && e.code.startsWith('Bracket')) action(hotkeys[e.code]);
        return;
    }
    if (ui.inert && (!runtime || e.code.startsWith('Bracket'))) return;
    if (e.key==='Tab' || e.code==='Enter') return;
    e.preventDefault();
    if (!photo.hidden) {
        const step=e.shiftKey ? 1 : 5;
        const value=glide?.to ?? split;
        if (e.code==='ArrowLeft') return slideTo(value-step);
        if (e.code==='ArrowRight') return slideTo(value+step);
        if (e.code==='Home') return slideTo(0);
        if (e.code==='End') return slideTo(100);
    }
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
window.addEventListener('pagehide',e=>{ if (!e.persisted) finish(true); });
document.addEventListener('visibilitychange',()=>{
    if (document.hidden) soundscape.stop();
    else resumedAt=performance.now();
    if (document.hidden && session?.closing) return finish();
    clear();
    cancelAnimationFrame(frame);
    if (!document.hidden && runtime) {
        last=performance.now();
        frame=requestAnimationFrame(loop);
    }
});
const invitation=document.querySelector('.world-invitation');
const restorations=[];
function waitForGraphics(visit) {
    visit.advance=false;
    visit.waitingForGraphics=true;
    soundscape.stop();
    unavailable(visit,visit.controller.signal,strings.recovering);
}
canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if (!session) return;
    if (session.closing) return finish();
    waitForGraphics(session);
});
canvas.addEventListener('webglcontextrestored',()=>{
    // Let Three restore its state before scheduling any work.
    const visit=session;
    if (!visit?.waitingForGraphics || visit.closing) return;
    visit.waitingForGraphics=false;
    const now=performance.now();
    while (restorations.length && now-restorations[0]>=60000) restorations.shift();
    if (restorations.length>=2) {
        unavailable(visit,visit.controller.signal,strings.paused);
        return;
    }
    restorations.push(now);
    changeScene(0);
});
const observer = new IntersectionObserver(entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    prefetch();
},{rootMargin:'80%'});
gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
if (gl) {
    invitation.hidden=false;
    invitation.onclick=()=>open(figures[0],{direct:true});
    for (const f of figures) {
        const button=f.querySelector('button');
        button.hidden=false;
        button.onpointerenter=button.onfocus=prefetch;
        button.onclick=()=>open(f);
        observer.observe(f);
    }
    const target=destination();
    if (target) {
        open(target.figure,{...target,direct:true});
        // Browser fragment navigation and scroll restoration follow module startup.
        window.addEventListener('pageshow',()=>requestAnimationFrame(()=>{
            if (!session || session.closing) return;
            alignStory();
            // A fragment such as #journey can steal keyboard focus after showModal.
            if (document.activeElement===document.body) canvas.focus({preventScroll:true});
        }),{once:true});
    }
}
