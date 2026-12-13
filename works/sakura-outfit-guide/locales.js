// 两套穿搭共用行程、地点和导航。每套造型单独描述。
const springLocales = {
  "ja": {
    "nav": [
      "重ね着",
      "着こなし",
      "旅の記録",
      "小物",
      "夜桜"
    ],
    "sections": [
      "春の気温と重ね着",
      "春の着こなし五選",
      "桜を巡る一週間",
      "靴とバッグ、小物選び"
    ],
    "explore": "ガイドを見る",
    "group": "スタイルを選ぶ",
    "menLabel": "メンズ",
    "womenLabel": "レディース",
    "status": [
      "メンズの着こなしを表示中",
      "レディースの着こなしを表示中"
    ],
    "cities": {
      "横滨": "横浜",
      "镰仓": "鎌倉",
      "东京": "東京",
      "京都": "京都",
      "奈良": "奈良",
      "大阪": "大阪",
      "姬路": "姫路"
    },
    "galleryTitles": [
      "山下公園の朝",
      "古都鎌倉を歩く",
      "長谷寺でお参り",
      "江の島の潮風",
      "新宿御苑の花吹雪",
      "代々木公園の午後",
      "目黒川の夜桜",
      "六本木ヒルズの灯り",
      "上野の桜並木",
      "千鳥ヶ淵を望む",
      "隅田公園から見上げるスカイツリー",
      "谷中銀座をぶらり",
      "井の頭池のスワンボート",
      "六義園のしだれ桜",
      "伏見の十石舟",
      "佐保川のほとり",
      "奈良公園の鹿たち",
      "背割堤の桜並木",
      "醍醐寺の春",
      "東寺の夜景",
      "蹴上インクライン",
      "哲学の道を歩く",
      "渡月橋のたもと",
      "清水の舞台",
      "祇園白川の宵桜",
      "円山公園の祇園しだれ",
      "仁和寺の御室桜",
      "平安神宮の紅しだれ",
      "万博記念公園の太陽の塔",
      "大阪城の天守を仰ぐ",
      "桜ノ宮の水辺",
      "造幣局の桜の通り抜け",
      "四天王寺の春",
      "白鷺城と桜"
    ],
    "men": {
      "title": "桜の季節のメンズコーデガイド",
      "description": "桜を巡る春の旅に。カレッジニット、ストリート、肩の力を抜いたジャケットスタイルを集めたメンズガイド。",
      "audienceKicker": "カレッジ · ストリート · きれいめ",
      "heroTitle": "春の桜<br><span>メンズの着こなし帖</span>",
      "heroDescription": "ニットベストからスタジャン、シティボーイの定番シャツ、軽やかなトレンチまで。桜を見に行く日の装いを集めました。",
      "climateHeader": "3月下旬から4月上旬の気温はおよそ10〜20℃。朝晩の冷え込みに備えて薄手の服を重ねると、昼の散策から夜の食事まで快適に過ごせます。",
      "climateTitle": "シルエットから考える",
      "climateIntro": "少しゆとりのある服を選んで、主役は一着に。三つの層に分けて組み立てます。",
      "climateItems": [
        "<strong>肌に近い一枚</strong> 白いTシャツ、ボーダー、オックスフォードシャツは着回しがききます。",
        "<strong>中に重ねる一枚</strong> ニットベストやカーディガン、薄手のスウェットで表情を添えて。",
        "<strong>羽織り</strong> スタジャン、ショートトレンチ、ゆったりしたジャケットや軽いシェルを行き先に合わせて。"
      ],
      "climateTip": "キャップ、レトロなスニーカー、カレッジニット。どれか一つを主役にすると全体がすっきりまとまります。",
      "lookbookHeader": "朝の待ち合わせから夜桜まで。カレッジ、街着、きれいめを取り入れた五つのコーディネートです。",
      "looks": [
        {
          "title": "ショートトレンチ",
          "description": "短めのベージュのトレンチに白Tかボーダーを。ゆったりしたストレートパンツとレトロなスニーカーで週末らしい軽さを出します。"
        },
        {
          "title": "リラックススーツ",
          "description": "落ち着いた色のゆったりしたスーツにパーカやニットポロを合わせます。足元はスニーカーで、昼の展覧会から夜のレストランへ。"
        },
        {
          "title": "カレッジニット",
          "description": "大きめのオックスフォードシャツにニットベストを重ねて。濃い色のストレートパンツとローファーで、知的な雰囲気に仕上げます。"
        },
        {
          "title": "スタジャンとチノパン",
          "description": "無地のスウェットに丈の短いスタジャンを羽織り、太めのチノパンとランニングシューズを合わせます。公園でも海辺でも歩きやすい装いです。"
        },
        {
          "title": "シティボーイのシャツ",
          "description": "青と白の大きめのシャツに、紺のワイドパンツと帆布のトートを。街を歩き回る日は軽いショルダーバッグも便利です。"
        }
      ],
      "galleryHeader": "横浜から姫路へ。定番のニットやジャケットを着回しながら、桜の名所を巡ります。",
      "galleryDescriptions": [
        "朝の海辺には短めのトレンチとストレートパンツ、レトロなスニーカーを。",
        "オックスフォードシャツにニットベストを重ねて、鎌倉の古い街並みへ。",
        "くすんだ青のジャケットに白Tと濃色パンツで、古寺にもなじむ爽やかさを。",
        "パーカにスタジャンと太めのデニムを合わせ、湘南の潮風を楽しむ。",
        "グレーのスーツをニットポロとスニーカーで軽やかに。",
        "デニムジャケットにカーゴパンツとレトロなランニングシューズを。",
        "ゆったりしたタートルに紺のショートコートを重ねて夜桜へ。",
        "黒いインナーとグレーのジャケットにシルバーをひとさじ。",
        "ボーダーと大きめのシャツ、帆布のトートで上野を散歩。",
        "ベージュのフィールドジャケットとストレートデニムで水辺へ。",
        "ショートトレンチにキャップと白い靴。川風に映える爽やかな装い。",
        "白シャツとニットベストにトートを持って、商店街をゆっくり歩く。",
        "柔らかなカーディガンと太めのパンツで、静かな池のほとりへ。",
        "パーカにダークカラーのコートを重ねて、少し大人っぽく。",
        "クリーム色のニットと太めの軍パン、スニーカーで春の日差しの中へ。",
        "オリーブ色のシェルとチノパンなら川沿いの散策も快適。",
        "スタジャンにボーダーとレトロなスニーカーで鹿と一緒に一枚。",
        "パーカに防風ベストを重ねて、長い堤を歩く日に。",
        "現代風の羽織とワイドパンツで、古寺のたたずまいに寄り添う。",
        "黒いニットをキャメルのコートで包んで、夜の装いに温かみを。",
        "軽いジャケットとカーゴパンツに斜め掛けバッグで線路跡を探検。",
        "ゆったりしたシャツとニットベストで、哲学の道に似合う知的な雰囲気に。",
        "生成りのニットとアースカラーのワイドパンツで嵐山の景色に溶け込む。",
        "張りのあるトレンチに白Tと濃色パンツ。木造の舞台に映える組み合わせ。",
        "ロングコートとサイドゴアブーツ、小さめのバッグで宵の小路へ。",
        "立ち襟のジャケットとスニーカーで、にぎわう夜桜の下を歩く。",
        "リネンのスーツにニットポロを合わせて、春の風が通る着こなしに。",
        "シンプルなスーツと白いスニーカーで鮮やかな紅しだれを引き立てる。",
        "スウェットとワイドパンツにワークベストを重ねて身軽に。",
        "ミドル丈のコートの中は無地のスウェットで、端正なシルエットに。",
        "ウインドブレーカーにジョガーパンツとランニングシューズで川沿いへ。",
        "シャツに薄手のニットベストを重ねて、遅咲きの桜を眺める。",
        "帆布の短いジャケットと濃色のストレートパンツが朱色の伽藍に映える。",
        "淡いリネンスーツにレトロなスニーカーを合わせ、白い城と薄紅の桜の下へ。"
      ],
      "detailsHeader": "スニーカーと斜め掛けバッグで軽快に。時計や革靴を合わせれば、落ち着いた表情に変わります。",
      "detailTitles": [
        "小物を一つか二つ",
        "足元とバッグ"
      ],
      "detailDescriptions": [
        "キャップ、細いフレームの眼鏡、シンプルな腕時計から一つか二つ選ぶと、さりげないアクセントになります。",
        "一日中歩く日はスニーカー、少し改まった場にはローファーを。帆布のトートや軽い斜め掛けバッグが便利です。"
      ],
      "vibeTitle": "夜桜を見た帰り道",
      "vibeDescription": "昼間のニットやストリートの重ね着に濃色のコートを一枚。夜の街にも自然になじみます。"
    },
    "women": {
      "title": "桜の季節のレディースコーデガイド",
      "description": "カレッジ、Y2K、甘辛ミックス、森ガール、シティガール。桜を巡る春の旅に合わせたレディースの着こなし。",
      "audienceKicker": "カレッジ · 甘辛ミックス · シティガール",
      "heroTitle": "春の桜<br><span>レディースの着こなし帖</span>",
      "heroDescription": "ニットベストに短めのカーディガン。Y2Kのきらめきや自然な色合いを取り入れて、お花見の行き先に合わせた装いに。",
      "climateHeader": "3月下旬から4月上旬の気温はおよそ10〜20℃。朝晩は肌寒く、日中は暖かいので、さっと脱ぎ着できる重ね着が便利です。",
      "climateTitle": "重ね方で気分を変えて",
      "climateIntro": "肌触りのよい一枚をベースに、ニットや短めのアウター、小物でその日の雰囲気を決めます。",
      "climateItems": [
        "<strong>肌に近い一枚</strong> 白シャツ、短めのトップス、柔らかなインナーは重ね着にぴったり。",
        "<strong>中に重ねる一枚</strong> ニットベストや短いカーディガン、薄手のスウェットで変化を。",
        "<strong>羽織り</strong> スタジャン、ショートトレンチ、軽いシェルや柔らかなジャケットでシルエットを整えます。"
      ],
      "climateTip": "カレッジ風にまとめる日は、プリーツスカートやニット、細いタイをいつもの服に取り入れてみましょう。",
      "lookbookHeader": "カレッジ、甘辛ミックス、森ガール、シティガール、そして少しのY2K。桜を巡る旅の五つの装いです。",
      "looks": [
        {
          "title": "カレッジ風ニットベスト",
          "description": "白シャツにニットベストとミモレ丈のプリーツスカートを。少しゆとりを持たせて、足元はローファーと短い靴下で軽やかに。"
        },
        {
          "title": "スタジャンの甘辛ミックス",
          "description": "短いスタジャンに無地のトップスとプリーツスカートかカーゴパンツを。厚底スニーカーで足元に重みを出して、公園や海辺での撮影へ。"
        },
        {
          "title": "ショートカーディガン",
          "description": "クリーム色のカーディガンとキャミソールに、ハイウエストのプリーツスカートかストレートデニムを。小さなバッグとレトロなスニーカーでY2Kらしさを添えます。"
        },
        {
          "title": "森ガールの軽い重ね着",
          "description": "柔らかなシャツワンピースに短いニットやリネンベストを重ねます。自然な色の靴下と軽い革靴で、庭園や古寺、静かな川辺へ。"
        },
        {
          "title": "シティガールの機能服",
          "description": "短めのトップスとハイウエストのワイドパンツにトレンチや軽いシェルを。シルバーの小物と斜め掛けバッグで、昼のお花見から夜の食事まで。"
        }
      ],
      "galleryHeader": "横浜から姫路へ。短めのニットとスタジャン、動きやすい重ね着で、桜の名所と街を歩く一週間です。",
      "galleryDescriptions": [
        "ショートトレンチにプリーツスカートとスニーカーで、潮風の中を軽やかに。",
        "白シャツにニットベストを重ねて、鎌倉の古い街を歩く。",
        "短いカーディガンと柔らかなロングスカートが古寺の静けさになじむ。",
        "スタジャンとカーゴパンツ、厚底靴の甘辛ミックスで湘南の海へ。",
        "柔らかなグレーのスーツに短めのトップスで、すっきりと街らしく。",
        "デニムジャケットとプリーツスカートにレトロなランニングシューズを。",
        "紺のトレンチにシルバーの小物で、夜桜に映えるY2Kのきらめきを。",
        "黒いワンピースに大きめのジャケットを羽織り、夜の街へ。",
        "大きめのシャツにストレートデニムと帆布のトートで気取らずに。",
        "白いフィールドジャケットとカーゴスカートが水辺の桜に映える。",
        "短めのトレンチとハイウエストのワイドパンツが川風に揺れる。",
        "白シャツとプリーツスカートにニットを肩掛けして、懐かしい商店街へ。",
        "クリーム色のカーディガンと小花柄のスカートで池のほとりを歩く。",
        "墨色のロングコートからY2K風のトップスをのぞかせて。",
        "アイボリーのざっくりしたニットと淡い杏色のパンツで柔らかく。",
        "セージ色のトレンチとベージュのフレアスカートが川辺の緑となじむ。",
        "スタジャンとチェックのプリーツスカートで、カレッジ風の甘辛ミックスに。",
        "パーカに防風ベストとストレートパンツなら長い散策も快適。",
        "現代風の羽織と揺れるロングスカートで古寺の静かな雰囲気に。",
        "キャラメル色のコートと短めのカーディガンで東寺の暖かな灯りの中へ。",
        "軽いジャケットとカーゴスカートで線路跡を歩く。",
        "大きめのシャツにニットベストを重ねて、哲学の道に似合う知的な装いに。",
        "生成りのニットと土色のワイドパンツで嵐山の風景に溶け込む。",
        "張りのあるトレンチと白いワンピースで木の舞台に凜とした印象を。",
        "濃色のコートにスクエアトウのブーツと小ぶりのバッグで石畳を歩く。",
        "スタジャンと軽いスカートで夜桜のにぎわいに溶け込む。",
        "淡いリネンスーツと短いニットで、風通しよくしなやかに。",
        "アイボリーのセットアップにシルバーの小物で、紅しだれの下にきらめきを。",
        "シャツとフレアスカートにワークベストを重ねて、動きやすく立体的に。",
        "淡いグレーのコートとハイウエストのパンツが天守に映える。",
        "ウインドブレーカーに裾を絞ったスカートとスニーカーで水辺へ。",
        "薄手のニットベストとシャツワンピースで遅咲きの桜並木を歩く。",
        "ベージュの帆布ジャケットに濃色のロングスカートで朱塗りの塔の前へ。",
        "淡いリネンスーツと薄紅のショートトップスで白い城と桜に色を合わせて。"
      ],
      "detailsHeader": "靴とバッグ、わずかな金属の輝きで、カレッジから甘辛ミックス、森ガール、シティガールへと雰囲気を変えられます。",
      "detailTitles": [
        "髪飾りとタイ、シルバー",
        "ローファーと厚底靴、バッグ"
      ],
      "detailDescriptions": [
        "細いタイやカチューシャ、ピンバッジでカレッジ風に。シルバーのピアスと細いフレームの眼鏡ならY2Kらしい雰囲気も楽しめます。",
        "ローファーはプリーツや柔らかな重ね着に、厚底スニーカーは甘辛ミックスに。バッグは短めのショルダー、帆布のトート、斜め掛けから選んで。"
      ],
      "vibeTitle": "夜桜の下でも自分らしく",
      "vibeDescription": "ニットにもワンピースにも温かなコートを一枚。昼間の装いのまま、夜の桜を楽しみましょう。"
    }
  },
  "en": {
    "nav": [
      "Layers",
      "Lookbook",
      "Itinerary",
      "Accessories",
      "After dark"
    ],
    "sections": [
      "Dressing for spring weather",
      "Five spring looks",
      "A week under the blossoms",
      "Shoes, bags and accessories"
    ],
    "explore": "Explore the guide",
    "group": "Choose a collection",
    "menLabel": "Men",
    "womenLabel": "Women",
    "status": [
      "Showing the men’s collection",
      "Showing the women’s collection"
    ],
    "cities": {
      "横滨": "Yokohama",
      "镰仓": "Kamakura",
      "东京": "Tokyo",
      "京都": "Kyoto",
      "奈良": "Nara",
      "大阪": "Osaka",
      "姬路": "Himeji"
    },
    "galleryTitles": [
      "Morning at Yamashita Park",
      "Kamakura’s old streets",
      "A wish at Hasedera",
      "Sea air on Enoshima",
      "Petals at Shinjuku Gyoen",
      "An afternoon in Yoyogi",
      "Meguro River at dusk",
      "Lights of Roppongi Hills",
      "Ueno’s cherry avenue",
      "The view from Chidorigafuchi",
      "Skytree from Sumida Park",
      "A stroll through Yanaka",
      "Swan boats on Inokashira Pond",
      "Weeping cherry at Rikugien",
      "A boat ride in Fushimi",
      "Along the Saho River",
      "Deer in Nara Park",
      "Sewaritei embankment",
      "The old halls of Daigoji",
      "Toji after dark",
      "The Keage Incline",
      "The Philosopher’s Path",
      "Beside Togetsukyo Bridge",
      "The stage at Kiyomizudera",
      "Shirakawa at twilight",
      "Gion’s weeping cherry",
      "Omuro cherries at Ninnaji",
      "Pink cascades at Heian Shrine",
      "The Tower of the Sun",
      "Below Osaka Castle",
      "Sakuranomiya riverside",
      "The Mint’s cherry walk",
      "Spring at Shitennoji",
      "Himeji’s White Heron Castle"
    ],
    "men": {
      "title": "Cherry Blossom Style Guide for Men",
      "description": "A spring lookbook for cherry blossom season in Japan, with varsity knits, streetwear and relaxed tailoring.",
      "audienceKicker": "Campus classics · Tokyo streetwear · Tailoring",
      "heroTitle": "Sakura<br><span>Spring style for men</span>",
      "heroDescription": "Pack a varsity knit, a baseball jacket and a sharp trench. Here’s how to take them from a morning walk to a late dinner.",
      "climateHeader": "In late March and early April, temperatures in Japan often range from 10 to 20°C. Light layers make it easy to dress for cool mornings, sunny parks and dinner after dark.",
      "climateTitle": "Start with the silhouette",
      "climateIntro": "Choose a relaxed fit and let one piece set the tone. Build the rest of the look in three layers.",
      "climateItems": [
        "<strong>Base</strong> A white tee, striped top or Oxford shirt works with almost anything.",
        "<strong>Mid layer</strong> A sweater vest, college cardigan or light sweatshirt adds warmth and texture.",
        "<strong>Outer layer</strong> Switch between a varsity jacket, short trench, loose blazer and light shell to suit the day."
      ],
      "climateTip": "Pick one accent, like a baseball cap, retro trainers or a varsity knit. Keep the other pieces simple.",
      "lookbookHeader": "Five outfits for a full day of blossom viewing, from an early train to an evening in the city.",
      "looks": [
        {
          "title": "The short trench",
          "description": "Wear a cropped khaki trench over a white tee or stripes. Loose straight trousers and retro trainers keep the lines clean and the stride easy."
        },
        {
          "title": "Relaxed tailoring",
          "description": "Pair a muted, unstructured suit with a hoodie or knit polo and low-top trainers. It works just as well in a gallery as it does over dinner."
        },
        {
          "title": "College knit",
          "description": "Pull a sweater vest over a roomy Oxford shirt and finish with dark straight trousers and loafers. Leave the shirt untucked for a softer line."
        },
        {
          "title": "Varsity jacket",
          "description": "Layer a short baseball jacket over a plain sweatshirt. Wide chinos and vintage running shoes give you room to move along the shore or through the park."
        },
        {
          "title": "The City Boy shirt",
          "description": "Balance a generous blue-and-white shirt with wide navy trousers. Take a canvas tote for the day, or a light crossbody bag when you want your hands free."
        }
      ],
      "galleryHeader": "Follow the route from Yokohama to Himeji. Each stop pairs a place with a different way to wear the same spring staples.",
      "galleryDescriptions": [
        "A short trench, straight trousers and retro trainers for an early walk by the sea.",
        "An Oxford shirt and sweater vest suit the old streets of Kamakura.",
        "A mist-blue jacket over a white tee and dark trousers keeps the temple visit casual.",
        "A varsity jacket, hoodie and loose jeans catch the Shonan breeze.",
        "A grey suit, knit polo and low-tops strike a relaxed note in the formal garden.",
        "A denim jacket, cargo trousers and retro runners bring Tokyo street style to the park.",
        "A short navy coat softens the line of a loose turtleneck under the lights.",
        "Black layers, a grey blazer and a flash of silver for a night in the city.",
        "Stripes, an open overshirt and a canvas tote make an easy City Boy look.",
        "A sand-coloured field jacket and straight jeans are practical by the moat.",
        "A short trench, cap and white trainers hold their shape in the river breeze.",
        "A sweater vest, white shirt and tote for browsing the shops in Yanaka.",
        "Soft knitwear and loose trousers set the pace for a quiet afternoon by the pond.",
        "A dark overcoat dresses up the hoodie underneath.",
        "Cream knitwear, loose fatigues and trainers pick up the afternoon light.",
        "An olive shell and chinos are easy to walk in along the river.",
        "A varsity jacket, striped tee and retro runners for a day among the deer.",
        "A windproof vest over a hoodie keeps the breeze off on the long embankment.",
        "A modern haori and wide trousers echo the lines of the temple roofs.",
        "Camel over black knitwear brings warmth to the evening palette.",
        "A light shell, cargo trousers and crossbody bag for exploring the old tracks.",
        "A sweater vest over a loose shirt lends a bookish air to this quiet walk.",
        "A cream knit and wide earth-tone trousers blend into the hills of Arashiyama.",
        "A crisp trench, white tee and dark trousers stand out against the timber.",
        "A long coat, Chelsea boots and a small crossbody bag for the lantern-lit streets.",
        "A stand-collar jacket and retro trainers suit a busy evening in the park.",
        "A loose linen suit and knit polo stay cool in the spring sun.",
        "A simple suit and white low-tops let the vivid pink blossoms take centre stage.",
        "A utility vest adds pockets to a sweatshirt and wide trousers.",
        "A mid-length coat over a plain sweatshirt echoes the castle’s clean lines.",
        "A windbreaker, joggers and runners keep things light by the river.",
        "A fine sweater vest over a shirt for the last blossoms of the season.",
        "A canvas jacket and dark straight trousers pair well with vermilion walls.",
        "Light linen tailoring and retro trainers mirror the pale castle and pink flowers."
      ],
      "detailsHeader": "A watch or a pair of loafers sharpens the silhouette. Trainers and a crossbody bag make it easier to spend the whole day on foot.",
      "detailTitles": [
        "Small accents",
        "Shoes and bags for a long day"
      ],
      "detailDescriptions": [
        "Try a baseball cap, thin frames or a simple watch. One or two are enough to suggest a varsity or streetwear influence.",
        "Retro trainers are comfortable all day, while loafers work well for dinner. Carry a canvas tote or a compact crossbody bag."
      ],
      "vibeTitle": "After the last blossom walk",
      "vibeDescription": "Layer a dark coat over the day’s knits and streetwear for the walk home."
    },
    "women": {
      "title": "Cherry Blossom Style Guide for Women",
      "description": "A spring lookbook for cherry blossom season in Japan, from campus knits and soft layers to Y2K accents and city tailoring.",
      "audienceKicker": "Campus knits · Soft layers · City Girl",
      "heroTitle": "Sakura<br><span>Spring style for women</span>",
      "heroDescription": "Start with a cropped cardigan or sweater vest. Add a little Y2K shine, soft woodland colours or a clean city silhouette.",
      "climateHeader": "Temperatures in Japan often range from 10 to 20°C in late March and early April. Pack layers that you can put on at dusk or slip into your bag at midday.",
      "climateTitle": "One base, several silhouettes",
      "climateIntro": "Begin with a comfortable base. Change the knit, jacket or accessories to dress for each stop.",
      "climateItems": [
        "<strong>Base</strong> A white shirt, cropped tee or soft tank leaves room for another layer.",
        "<strong>Mid layer</strong> Try a sweater vest, cropped cardigan or light sweatshirt for texture.",
        "<strong>Outer layer</strong> A varsity jacket, short trench, soft blazer or light shell frames the silhouette."
      ],
      "climateTip": "For a campus look, pick a pleated skirt, knit or narrow tie and mix it with everyday pieces.",
      "lookbookHeader": "Five looks for a day among the blossoms, from campus pleats and soft woodland layers to city tailoring and a touch of Y2K.",
      "looks": [
        {
          "title": "Varsity knits",
          "description": "Layer a sweater vest over a white shirt and pleated midi skirt. Loafers, short socks and a loose fit make an easy outfit for a day outside."
        },
        {
          "title": "The varsity mix",
          "description": "Wear a cropped baseball jacket over a plain top. Pair with a pleated skirt or cargo trousers and chunky trainers for a walk by the sea."
        },
        {
          "title": "Cropped cardigan",
          "description": "A cream cardigan and fitted tank meet the waist of a pleated skirt or straight jeans. A small shoulder bag and retro trainers add a hint of Y2K."
        },
        {
          "title": "Woodland layers",
          "description": "Layer a short knit or linen vest over a soft shirt dress. Neutral socks and light leather shoes suit quiet gardens, temple paths and river walks."
        },
        {
          "title": "City Girl essentials",
          "description": "Pair a cropped top and high-waisted wide trousers with a short trench or shell. Silver jewellery and a crossbody bag carry the look through dinner."
        }
      ],
      "galleryHeader": "A week of spring outfits from Yokohama to Himeji. Watch how cropped knits, varsity jackets and practical layers change from park to city street.",
      "galleryDescriptions": [
        "A short trench, pleated skirt and trainers catch the sea breeze.",
        "A sweater vest over a white shirt brings campus style to the old streets.",
        "A short cardigan and soft, long skirt suit the stillness of the temple.",
        "A varsity jacket, cargo trousers and platforms meet the Shonan wind.",
        "A soft grey suit and cropped top draw a clean line through the garden.",
        "A denim jacket, pleats and retro running shoes for a lively afternoon.",
        "A navy trench and silver accents catch the evening lights.",
        "A loose blazer gives a black dress an easy line after dark.",
        "An oversized shirt, straight jeans and a canvas tote for a day in Ueno.",
        "A cream field jacket and cargo skirt stand out along the water.",
        "A cropped trench and high-waisted trousers open up in the river breeze.",
        "A knit draped over a white shirt and pleated skirt for a leisurely shopping trip.",
        "A cream cardigan and floral skirt echo the petals on the pond.",
        "An ink-coloured overcoat frames a Y2K top under the weeping cherry.",
        "A chunky ivory knit and pale apricot trousers bring warmth to the boat ride.",
        "A sage trench and beige flared skirt echo the riverbank colours.",
        "Pair a varsity jacket with a checked pleated skirt for a walk among the deer.",
        "A windproof vest over a hoodie and straight trousers for the long walk.",
        "A modern haori over a flowing skirt echoes the temple’s sweeping roof.",
        "A caramel coat and cropped cardigan pick up the light around Toji.",
        "A lightweight shell and cargo skirt for a day exploring the tracks.",
        "A sweater vest over a roomy shirt gives this walk a bookish feel.",
        "Cream knitwear and wide, earthy trousers match the hills beyond the bridge.",
        "A crisp trench over a white dress stands out against dark wood.",
        "A long dark coat, square-toed boots and shoulder bag for the stone lanes.",
        "A varsity jacket and light skirt move easily through the evening crowds.",
        "A pale linen suit and cropped knit are airy in the afternoon sun.",
        "Silver accents on an ivory suit catch the light under the pink blossoms.",
        "A utility vest over a shirt and flared skirt adds structure and pockets.",
        "A light grey coat and high-waisted trousers make a strong silhouette.",
        "A windbreaker, drawstring skirt and trainers travel lightly along the river.",
        "A thin sweater vest over a shirt dress for the late cherry blossoms.",
        "A beige canvas jacket and dark skirt frame the bright vermilion pagoda.",
        "Pale linen tailoring and a pink crop top echo the white castle and blossoms."
      ],
      "detailsHeader": "Change the mood with shoes, bags and a little metal. A few small pieces can take a soft daytime outfit into the city at night.",
      "detailTitles": [
        "Hair, ties and silver",
        "Loafers, platforms and bags"
      ],
      "detailDescriptions": [
        "A narrow tie, headband or pin brings a collegiate touch. Silver earrings and slim glasses shift the outfit towards Y2K.",
        "Pair loafers with pleats and soft layers, or wear platform trainers with a varsity jacket. Pick a shoulder bag, canvas tote or light crossbody to suit the day."
      ],
      "vibeTitle": "Evening under the cherry trees",
      "vibeDescription": "Pull a warm coat over a fine knit, a soft dress or a glimpse of silver for the last walk of the night."
    }
  }
};
