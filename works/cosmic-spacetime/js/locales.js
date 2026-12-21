// 场景只负责发出原始叙事和手势提示。显示时按当前语言查找，切换语言不会中断镜头。
export const controls = {
  "zh": {
    "name": "时空织物 · 一束光子的 138 亿年",
    "boot": "一束光子的 138 亿年",
    "canvas": "时空织物五幕三维叙事舞台",
    "fallback": "静态观测说明",
    "description": "从宇宙暴胀到因果光锥，沿一束光子的旅程探索时空曲率、引力透镜与黑洞视界。",
    "unavailable": "当前浏览器无法显示 WebGL 三维场景。",
    "back": "← 返回 hect0x7",
    "chapters": "跳转到章节",
    "links": [
      "暴胀",
      "曲率",
      "透镜",
      "黑洞",
      "光锥"
    ],
    "sound": "宇宙声景",
    "lab": "相对论实验",
    "merge": "双星并合",
    "merging": "并合中",
    "inspiral": "双星越靠越近，绕转加快，引力波的频率随之升高",
    "ringdown": "双星并合，最后几道波峰向外传播，余振逐渐消退",
    "mass": "质量",
    "play": "自动播放完整五幕宇宙叙事",
    "pause": "暂停自动叙事"
  },
  "ja": {
    "name": "時空の織物 · 光子が旅する138億年",
    "boot": "光子が旅する138億年",
    "canvas": "時空の織物、全五幕の三次元シーン",
    "fallback": "作品の説明",
    "description": "宇宙のインフレーションから光円錐まで。光子とともに、時空の曲がり、重力レンズ、ブラックホールの地平面を巡ります。",
    "unavailable": "このブラウザではWebGLの立体映像を表示できません。",
    "back": "← 作品集に戻る",
    "chapters": "章を選択",
    "links": [
      "膨張",
      "曲率",
      "レンズ",
      "ブラックホール",
      "光円錐"
    ],
    "sound": "宇宙の音",
    "lab": "相対論の実験",
    "merge": "連星合体",
    "merging": "合体中",
    "inspiral": "連星の間隔が縮まり、公転が速くなるにつれて重力波の周波数も上がります",
    "ringdown": "合体後、最後の波が広がり、振動は次第に弱まります",
    "mass": "質量",
    "play": "全五幕を自動再生",
    "pause": "自動再生を一時停止"
  },
  "en": {
    "name": "Spacetime · A photon’s 13.8-billion-year journey",
    "boot": "A photon’s 13.8-billion-year journey",
    "canvas": "Spacetime, a 3D story in five acts",
    "fallback": "About the experience",
    "description": "Follow a photon from cosmic inflation to the light cone through curved spacetime, a gravitational lens and the event horizon of a black hole.",
    "unavailable": "Your browser can’t display this WebGL scene.",
    "back": "← Back to hect0x7",
    "chapters": "Go to a chapter",
    "links": [
      "Inflation",
      "Curvature",
      "Lensing",
      "Black hole",
      "Light cone"
    ],
    "sound": "Cosmic soundscape",
    "lab": "Relativity lab",
    "merge": "Merge pair",
    "merging": "Merging",
    "inspiral": "The pair spirals inward. Each orbit is faster, and the waves rise in pitch.",
    "ringdown": "The pair has merged. The last crests travel outward as the remnant settles.",
    "mass": "Mass",
    "play": "Play all five chapters",
    "pause": "Pause the story"
  }
};

const captions = {
  "01 · 奇点与宇宙暴胀": {
    ja: "01 · 特異点と宇宙のインフレーション",
    en: "01 · The singularity and inflation",
  },
  "最初只有一点炽热的微光，尚未有时间与空间": {
    ja: "時間も空間もまだない頃、熱を帯びた小さな光だけがあった",
    en: "Before time and space, there was a single point of light.",
  },
  "按住星空汇聚星尘，松开引爆 · 也可轻触或滚动": {
    ja: "長押しで星屑を集め、離して点火 · タップやスクロールでも進めます",
    en: "Hold to gather stardust and release to ignite. You can also tap or scroll.",
  },
  "02 · 广义相对论 · 时空曲率": {
    ja: "02 · 一般相対論と時空の曲がり",
    en: "02 · The curvature of spacetime",
  },
  "星系物质汇聚成阱，质量在此告诉时空如何弯曲": {
    ja: "銀河の物質が集まって深いくぼみを作り、質量が時空を曲げる",
    en: "Matter gathers into a well. Its mass curves the fabric of spacetime.",
  },
  "轻触时空织物投放星体，或点击双星激起引力波涟漪": {
    ja: "時空をタップして星を置く · 連星をタップして重力波を起こす",
    en: "Tap the grid to add a star, or tap the binary to send out gravitational waves.",
  },
  "03 · 引力透镜 · 弯曲星海": {
    ja: "03 · 重力レンズと星の光",
    en: "03 · Gravitational lensing",
  },
  "透明的引力质量悬浮于星海之间，悄然折弯远方星系的星光": {
    ja: "星の海に漂う見えない質量が、遠い銀河から届く光をそっと曲げる",
    en: "Unseen mass bends the light of distant galaxies.",
  },
  "移动指针滑过旋涡星系观测爱因斯坦环，轻触透镜核心坍缩入黑洞": {
    ja: "レンズを渦巻銀河に重ねてリングを観測 · 核をタップしてブラックホールへ",
    en: "Move the lens over a spiral galaxy to form a ring. Tap the core to enter the black hole.",
  },
  "04 · 黑洞视界 · 史瓦西深渊": {
    ja: "04 · ブラックホールの事象の地平面",
    en: "04 · The event horizon",
  },
  "当质量突破史瓦西半径，时空彻底塌缩为吞噬光线的深渊": {
    ja: "物質がシュヴァルツシルト半径の内側に収縮し、光も逃げられなくなる",
    en: "Matter collapses inside its Schwarzschild radius. Even light cannot escape.",
  },
  "长按激发双极喷流 · 拖动环绕 · 轻触黑洞中央穿越视界": {
    ja: "長押しでジェットを放つ · ドラッグで周回 · 中心をタップして地平面の先へ",
    en: "Hold to launch twin jets. Drag to orbit or tap the centre to cross the horizon.",
  },
  "05 · 因果光锥 · 回归奇点": {
    ja: "05 · 光円錐から特異点へ",
    en: "05 · The light cone",
  },
  "越过视界，过去与未来被对称的 45° 光锥清晰划界": {
    ja: "地平面の向こう、対称な45度の光円錐が過去と未来を分ける",
    en: "Beyond the horizon, two cones of light mark the past and the future.",
  },
  "轻触双光锥发射因果光脉冲，或轻触底端原点重返宇宙初生": {
    ja: "光円錐をタップして光を放つ · 下端の原点をタップして宇宙の始まりへ",
    en: "Tap either cone to send a pulse of light. Tap the base to return to the beginning.",
  },
  "暂停叙事": {
    ja: "一時停止",
    en: "Pause",
  },
  "自动叙事": {
    ja: "自動再生",
    en: "Autoplay",
  },
  "松开，点燃初生宇宙": {
    ja: "指を離して、宇宙に火を灯す",
    en: "Release to ignite the universe",
  },
  "「宇宙暴胀」亿万分之一秒内，一点奇点向右剧烈暴胀成炽热火球": {
    ja: "宇宙のインフレーション · 一瞬のうちに小さな光が灼熱の火球へと膨らむ",
    en: "Inflation · In a fraction of a second, a point of light swells into a fireball.",
  },
  "时空正在剧烈膨胀…": {
    ja: "時空が急速に広がっていく…",
    en: "Spacetime is expanding rapidly…",
  },
  "「38 万年 · 宇宙微波背景」第一束自由光子脱耦，印下原初冷暖光斑": {
    ja: "38万年後 · 光が自由に進み始め、宇宙背景放射に温度のむらを刻む",
    en: "380,000 years · Light travels freely, tracing hot and cold patches in the cosmic background.",
  },
  "黑暗时代正在苏醒，第一代恒星即将点亮…": {
    ja: "暗黒時代が終わり、最初の星が灯ろうとしている…",
    en: "The first stars are about to end the cosmic dark ages…",
  },
  "「第一代恒星与星系」星系沿金色引力丝在加速膨胀中诞生": {
    ja: "最初の星と銀河 · 広がる宇宙に金色の糸が伸び、沿うように銀河が生まれる",
    en: "The first stars and galaxies form along the golden threads of the cosmic web.",
  },
  "暗能量正在拉宽时空喇叭口…": {
    ja: "ダークエネルギーが時空の広がりを加速させていく…",
    en: "Dark energy accelerates the expansion of space…",
  },
  "「138 亿年 · 加速膨胀」暗能量拉宽时空喇叭口，星系团在深空璀璨汇聚": {
    ja: "138億年後 · 宇宙の膨張は加速し、深い闇に銀河団がきらめく",
    en: "13.8 billion years · The universe expands ever faster. Galaxy clusters shine in the dark.",
  },
  "轻触开口处亮起的星系团，坠入弯曲时空": {
    ja: "開口部に光る銀河団をタップして、曲がった時空へ",
    en: "Tap the bright cluster at the wide end to fall into curved spacetime.",
  },
  "初代星系团引力节点 · 坠入弯曲时空": {
    ja: "最初の銀河団 · 曲がった時空へ",
    en: "Galaxy cluster · Fall into curved spacetime",
  },
  "初始奇点 · 按住汇聚星尘": {
    ja: "始まりの特異点 · 長押しで星屑を集める",
    en: "Primordial singularity · Hold to gather stardust",
  },
  "时间原点奇点 · 138 亿年前的起点": {
    ja: "時間の原点 · 138億年前の始まり",
    en: "The origin of time · 13.8 billion years ago",
  },
  "普朗克 CMB 微波背景切片 (38 万年)": {
    ja: "プランク衛星が捉えた宇宙背景放射 · 38万年後",
    en: "Planck map · The microwave background at 380,000 years",
  },
  "双星旋进搅动时空度规，四极引力波向深空荡漾": {
    ja: "連星が互いに近づきながら時空を揺らし、重力波が宇宙へ広がる",
    en: "Two stars spiral together, sending ripples of gravity through space.",
  },
  "继续轻触时空投放星体，或点击中央坍缩深喉跃入弯曲星海": {
    ja: "時空をタップして星を追加 · 中心のくぼみをタップして重力レンズへ",
    en: "Tap to add more stars, or tap the central well to explore gravitational lensing.",
  },
  "质量越聚越深，星光沿测地线弯折，势阱趋近视界坍缩": {
    ja: "質量が集まり、光の通り道が曲がる。重力の井戸は崩壊の限界へ",
    en: "Mass gathers, starlight bends and the deepening well approaches collapse.",
  },
  "轻触中央坍缩深喉，跃入弯曲星海": {
    ja: "中心のくぼみをタップして、重力レンズへ",
    en: "Tap the centre of the well to explore gravitational lensing.",
  },
  "致密中子脉冲星 · 轻触加速双星旋进与引力波": {
    ja: "パルサー · タップして連星の接近と重力波を加速",
    en: "Pulsar · Tap to speed up the spiral and its waves",
  },
  "视界坍缩核心 · 跃入弯曲星海": {
    ja: "崩壊する核 · 曲がる星の海へ",
    en: "Collapsing core · Enter a sea of bent starlight",
  },
  "恒星质量核 · 轻触加深势阱并激起引力波": {
    ja: "恒星の核 · タップして重力の井戸を深くし、波を起こす",
    en: "Stellar core · Tap to deepen the well and send out waves",
  },
  "弗拉姆时空织物 · 轻触投放星体加深弯曲": {
    ja: "フラムの放物面 · タップして星を置き、曲がりを深くする",
    en: "Flamm’s paraboloid · Tap to add a star and deepen the curve",
  },
  "「爱因斯坦环」完美对齐，星系光线在暗物质晕周遭闭合成环": {
    ja: "アインシュタインリング · 銀河とレンズが一直線に並び、光が輪を描く",
    en: "An Einstein ring · The lens and galaxy align, closing the light into a circle.",
  },
  "继续游弋探索或点击叠加透镜，轻触右侧致密核坍缩入黑洞": {
    ja: "タップでレンズを追加 · 右の高密度の核をタップしてブラックホールへ",
    en: "Tap to add a lens. Tap the dense core on the right to enter the black hole.",
  },
  "大质量暗物质晕如宇宙透镜，将身后遥远星系的光线弯成巨弧": {
    ja: "巨大な暗黒物質のハローがレンズとなり、遠い銀河の光を大きな弧に曲げる",
    en: "A massive halo of dark matter bends a distant galaxy’s light into a sweeping arc.",
  },
  "移动鼠标拖曳透明引力透镜划过任意星系，轻触右侧致密核坍缩入黑洞": {
    ja: "レンズを銀河に重ねる · 右側の核をタップしてブラックホールへ",
    en: "Move the lens over a galaxy. Tap the core on the right to enter the black hole.",
  },
  "致密暗质量核 · 坍缩跃入黑洞视界": {
    ja: "高密度の暗い核 · ブラックホールの地平面へ",
    en: "Dense dark core · Enter the black hole",
  },
  "多重暗物质晕叠加出复杂星系团焦散线，远方星海裂变为多重弧影": {
    ja: "暗黒物質のハローが重なり、遠い銀河の像がいくつもの弧に分かれる",
    en: "Overlapping halos split the images of distant galaxies into multiple arcs.",
  },
  "移动鼠标与已置透镜交汇，或轻触右侧致密暗质量核坍缩入黑洞": {
    ja: "レンズを重ねて観測 · 右の核をタップしてブラックホールへ",
    en: "Move across a lens to combine their effects. Tap the core on the right to continue.",
  },
  "极向喷流 · 松开后可拖动环绕": {
    ja: "極ジェット · 離してからドラッグで周回",
    en: "Polar jets · Release, then drag to orbit",
  },
  "炽热的等离子体沿吸积盘的两极喷向深空": {
    ja: "高温のプラズマが降着円盤の両極から深い宇宙へ噴き出す",
    en: "Jets of hot plasma shoot into deep space from both poles of the accretion disc.",
  },
  "松开后拖动视角 · 轻触黑洞中央进入光锥": {
    ja: "離してからドラッグで視点を移動 · 中心をタップして光円錐へ",
    en: "Release and drag to orbit. Tap the centre to enter the light cone.",
  },
  "长按激发喷流 · 拖动环绕 · 轻触黑洞中央穿越视界": {
    ja: "長押しでジェット · ドラッグで周回 · 中心をタップして地平面の先へ",
    en: "Hold for jets, drag to orbit or tap the centre to cross the horizon.",
  },
  "被潮汐撕裂的炽热等离子沿螺旋轨道坠向视界，最后一瞬被红移定格": {
    ja: "潮汐力に引き伸ばされたプラズマが渦を巻いて落ち、最後の光が赤く遠のく",
    en: "Tidal forces stretch the falling plasma into a spiral. Its last light fades to red.",
  },
  "继续拖动环绕吸积盘，或轻触中央黑洞视界穿越因果边界": {
    ja: "ドラッグで降着円盤を周回 · 中心をタップして地平面の先へ",
    en: "Drag to orbit the disc or tap the centre to cross the horizon.",
  },
  "当质量坍缩至史瓦西半径之内，连光也被锁入永夜视界": {
    ja: "物質がシュヴァルツシルト半径の内側へ崩れ落ち、光さえも闇に閉じ込められる",
    en: "Matter falls inside its Schwarzschild radius. The horizon traps even light.",
  },
  "轻触穿越视界 · 长按激发喷流": {
    ja: "タップで地平面の先へ · 長押しでジェット",
    en: "Tap to cross the horizon · Hold for jets",
  },
  "吸积盘 · 轻触激发坠入视界的等离子流": {
    ja: "降着円盤 · タップしてプラズマを落とす",
    en: "Accretion disc · Tap to release a stream of plasma",
  },
  "拖动环绕吸积盘，轻触中央黑洞视界穿越因果边界": {
    ja: "ドラッグで降着円盤を周回 · 中心をタップして因果の境界を越える",
    en: "Drag to orbit the disc. Tap the centre to cross the boundary.",
  },
  "「类时 / 类光 · 因果相连」凡光脉冲所及之处，皆与此刻存在真实因果关联": {
    ja: "時間的・光的な隔たり · 光の届く範囲には、今この瞬間との因果関係がある",
    en: "Inside or on the light cone, events can be causally connected to this moment.",
  },
  "轻触蓝色「此刻」平面探查类空边界，或轻触底端原点重返宇宙暴胀": {
    ja: "青い「今」の面をタップして境界を調べる · 下端の原点で宇宙の始まりへ",
    en: "Tap the blue plane to test the boundary, or tap the base to return to inflation.",
  },
  "「类空 · 因果不可达」超出光速极限的此刻星海，彼此尚未互通消息": {
    ja: "空間的な隔たり · 光がまだ届かず、互いに知らせを送れない",
    en: "Outside the cone, no signal travelling at the speed of light can connect these events.",
  },
  "顺着过去光锥回望时间尽头 · 轻触底端原点，重返宇宙暴胀": {
    ja: "過去の光円錐をたどり、下端の原点をタップして宇宙の始まりへ",
    en: "Follow the past light cone down. Tap the origin to return to inflation.",
  },
  "越过黑洞视界，宇宙的过去与未来被 45° 光锥清晰划界": {
    ja: "地平面の向こうでは、45度の光円錐が宇宙の過去と未来を隔てる",
    en: "Beyond the event horizon, 45° light cones trace the past and future.",
  },
  "轻触光锥或蓝色此刻平面检验因果边界，轻触底端奇点重返宇宙暴胀": {
    ja: "光円錐や青い面をタップして因果の境界を調べる · 下端から始まりへ",
    en: "Tap a cone or the blue plane to test causality. Tap the base to start again.",
  },
  "时间原点奇点 (t = 0) · 重返宇宙暴胀": {
    ja: "時間の原点（t = 0）· インフレーションへ戻る",
    en: "Origin of time (t = 0) · Return to inflation",
  },
  "45° 因果光锥 · 轻触发射光脉冲（类时 / 类光）": {
    ja: "45度の光円錐 · タップして光を放つ",
    en: "45° light cone · Tap to send a pulse",
  },
  "此刻类空平面 · 轻触探查因果不可达边界": {
    ja: "「今」の平面 · タップして因果の境界を探る",
    en: "The present · Tap to test the limits of causality",
  },
  "「类时 / 类光 · 因果相连」此处的星光与此刻存在真实因果关联": {
    ja: "時間的・光的な隔たり · この星の光は今この瞬間と因果でつながる",
    en: "This starlight can reach the present. Its source lies on or inside the light cone.",
  },
};

export function caption(text) {
  if (!text || Portfolio.lang === 'zh') return text;
  // 未收录的场景消息按原文显示。
  return Object.hasOwn(captions, text) ? captions[text][Portfolio.lang] : text;
}
