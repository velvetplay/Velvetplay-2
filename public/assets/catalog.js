"use strict";

const creators=[
{name:"Monny🥵 💦",age:26,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/n7e1qdtky8s4k1pjrmxrz/IMG-20261208-WA0043.jpg?rlkey=9s3nfpnvo21td431tj0ke2mq8&raw=1"},
{name:"😍 Moraa",age:30,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/9cg4n4fdr9iych5qwb0x4/lv_0_20261208080639.jpg?rlkey=hqyv4a45pktdl8scjgk4ucc55&raw=1"},
{name:"Blondie👅🥵",age:18,country:"Kenya",flag:"🇰🇪",online:true,image:"1QtRBLCPEkDg6QNUwoOlUbBiAr3hcFoLh"},
{name:"Sheryll 😜",age:26,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/jhlurbipqs9xa4nxmck6j/IMG_9bebce4a-46b9-4a4a-b7c0-410d2c654efd.jpg?rlkey=qxsdsy90krtnoylp57ik2lpye&raw=1"},
{name:"Aziad 🥵💦",age:27,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/ai1y6lk2fisx757hrn4ku/file_000000005d68821191220ccafbc23d99.png?rlkey=thnnk4t6whz46vk8smaz3gxt0&raw=1"},
{name:"Mungai Eve 🥵",age:26,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/ypwasm6v88kydy3prj0bq/Mungai-Eve?rlkey=kmt8dk2h3h4tan57unzuz6k8c&raw=1"},
{name:"Hannah Bentah 🥵",age:28,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/3edsd8ewlvqoa587au9o8/Hannah-Bentah?rlkey=aatcbjq6sx4o5i11dj7rqrw3t&raw=1"},
{name:"Mjaka Mfine❤",age:24,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/b0ll70s0x9j0r6hk4zy8f/file_00000000a8d88211b514299dd72a57a4.png?rlkey=8f1keo5g6nyx1t6j2sr5w25de&raw=1"},
{name:"🥵🤪 Jennifer",age:22,country:"Uganda",flag:"🇺🇬",online:true,image:"1SVvPBMFHqUp_S84SVMk1EiJn7GP9Ymhn"},
{name:"🤪 Essie",age:26,country:"Uganda",flag:"🇺🇬",online:true,image:"1-pbQ4xKQL1CMkJDZYEp-pVYeGxo7MW6W"},
{name:"🥵💦 Kemmy",age:23,country:"Kenya",flag:"🇰🇪",online:true,image:"1kvzEowr8IXZ58wqzhJ9BsgxHxfh50BYY"},
{name:"😚 Stacy",age:26,country:"Kenya",flag:"🇰🇪",online:true,image:"1V1LIJ7t5lbQwZnHY1kaAUNdrWXszkit7"},
{name:"😍 Wanjiku",age:19,country:"Kenya",flag:"🇰🇪",online:true,image:"1s8LTxAIw3KgdULGEcQpXcq_EfB0sh3DY"},
{name:"😚🥵 Joina",age:21,country:"Tanzania",flag:"🇹🇿",online:true,image:"17xeD8VKnr0kXi0vNWtsdOvKwY2SHU2X4"},
{name:"🤪 Brendah",age:21,country:"Tanzania",flag:"🇹🇿",online:true,image:"104gLq79PKlUO7sLZUuIurIMEFBkwpbzz"},
{name:"🥵 Alexa",age:24,country:"Kenya",flag:"🇰🇪",online:true,image:"1FaYHK7LYNHr-vDGz3dX6NXyt_Jc5mnZm"},
{name:"🥵 Shicks",age:26,country:"Kenya",flag:"🇰🇪",online:true,image:"1afPEU9iabo1Jz1XjOr4_9M_tT0gHf2YT"},
{name:"🥵💦 Shantell",age:27,country:"Kenya",flag:"🇰🇪",online:true,image:"1vdUCTlw4spF6rSbgIkPVk1E6fSUJVf9B"},
{name:"🥵💦 Joy",age:25,country:"Kenya",flag:"🇰🇪",online:true,image:"1CU5qzhKhaF0nWzFPDPAdaKtCq6E10GYU"},
{name:"❤️ Amira",age:20,country:"Uganda",flag:"🇺🇬",online:true,image:"1LcIoAFMlM_vZp1Wz2M5nJnDBo4n4b3ul"},
{name:"😜 Betty",age:18,country:"Kenya",flag:"🇰🇪",online:true,image:"1yfVRjp_LbOgTMEt7WtaK8Hpv58bi_xBN"},
{name:"Stessy🥵💦",age:25,country:"Kenya",flag:"🇰🇪",online:true,image:"https://www.dropbox.com/scl/fi/og2wnl8b2uhkukbm3dwac/Kanini.jpg?rlkey=evc939jq4y5zt0sbblrf3loj8&st=odd1dubt&raw=1"},
{name:"Lizzy ❤️",age:29,country:"Uganda",flag:"🇺🇬",online:true,image:"https://www.dropbox.com/scl/fi/ipwxtx3mu61ew3938x4ko/IMG_20261121_053744_756.jpg?rlkey=33harr912vkr3jej71pduf3xk&st=oxtg7twe&raw=1"},
{name:"Fabella 🥵",age:24,country:"Canada",flag:"🇨🇦",online:true,image:"https://www.dropbox.com/scl/fi/85tiqlyt23iyg0zauquis/IMG_20261121_053955_534.jpg?rlkey=005nhcb5zlra71ul9i90l5bgm&st=dnwonnh6&raw=1"},
{name:"Nyxilla🌸",age:27,country:"USA",flag:"🇺🇸",online:true,image:"https://www.dropbox.com/scl/fi/go0xbv6xa9lx2p537wjwz/IMG_20261121_053908_545.jpg?rlkey=3pnh5ox3nmf28e6wph8g8blpu&st=vhwuk5f1&raw=1"},
{name:"Nanah😜",age:24,country:"Australia",flag:"🇦🇺",online:true,image:"https://www.dropbox.com/scl/fi/y7rkznn1yoxi9ldzwl0u1/IMG_20261121_053752_256.jpg?rlkey=jru79nmzlb8zmsdle7wbsyeik&st=wpwucxk2&raw=1"},
{name:"Maximilla 🥵",age:29,country:"Canada",flag:"🇨🇦",online:true,image:"https://www.dropbox.com/scl/fi/59pl96ih4vuyvytzeoew4/IMG_20261121_053723_989.jpg?rlkey=oymglzdojzwl7sgsgzypaecrp&st=7onmfje9&raw=1"},
{name:"Brixa🥵",age:26,country:"USA",flag:"🇺🇸",online:true,image:"https://www.dropbox.com/scl/fi/sz509eg5eilz9ukki8bkj/IMG_20261121_053609_300.jpg?rlkey=l1e6181f4hwp6bkuk49m0w6i0&st=5wrch8el&raw=1"}
];

const creatorVideoUrls={
"Emmah":"https://www.dropbox.com/scl/fi/35kb0s5mdx2js47js8oas/Emmah.mp4?rlkey=807l114ppum6wabbzy29a5ut2&st=h33lz5co&raw=1",
"Aziad":["https://www.dropbox.com/scl/fi/skz5arv0xhlb4nppymyac/VID_20261203_020720_170.mp4?rlkey=mcl2r2oadcb36io3m7f7o83le&raw=1","https://www.dropbox.com/scl/fi/1ssup2fikv13ur6ni3c1i/VID_20261206_030534_120.mp4?rlkey=19daino4kf7n6q0s7i882zhib&raw=1","https://www.dropbox.com/scl/fi/2nd9ksi0wzvk7y5l6m71j/VID_20261206_030625_976.mp4?rlkey=hfoynubi9sgjrccqggqf7akxl&raw=1","https://www.dropbox.com/scl/fi/3yj16ll7k82ymenilrbki/VID_20261206_030016_882.mp4?rlkey=371jq75tcpveaxn7i3wlsn1eo&raw=1","https://www.dropbox.com/scl/fi/7m7ja3jz4lpag6ddxawok/1913276086256828660-2.mp4?rlkey=su2ho1kowr35xsuq3l3vd64ds&raw=1"],
"Sheryll":[
"https://www.dropbox.com/scl/fi/9uwph0tzf9g6bdtv3nyyf/1796512584610.mp4?rlkey=r9xxyhklayu1lro3247ce0734&raw=1",
"https://www.dropbox.com/scl/fi/y2vgrjep2ugyafw7nedkb/1796515674752.mp4?rlkey=icxl9qqmkiu0hmi383n5z4zdg&raw=1",
"https://www.dropbox.com/scl/fi/bnopbcoedfagm074dqyvl/VID_20261206_025617_780.mp4?rlkey=sz86djolrojd675jjvjkjt6zh&raw=1",
"https://www.dropbox.com/scl/fi/pz852p1ymhf5r7kz498yq/video_2025-08-18_05-39-17.mp4?rlkey=ydimitrek51zybmacjpg2jeep&raw=1"
],
"Moraa":[
"https://www.dropbox.com/scl/fi/oshbkkt127up8f92pw88h/video_2026-09-23_05-29-25.mp4?rlkey=4k7kn36odyc4a9np878a2bpok&raw=1",
"https://www.dropbox.com/scl/fi/nxsp98et6po8s65ulrrsk/video_2026-09-21_06-56-52.mp4?rlkey=275vwj1ii18pyf1xhi4bgped6&raw=1",
"https://www.dropbox.com/scl/fi/tb6hgsf8r6vr8hrsb7km8/video_2026-09-22_05-46-38.mp4?rlkey=yoripme7e4ikc3taz4vzbktz7&raw=1"
],
"Blondie":["https://www.dropbox.com/scl/fi/ddvqb59fbiitqhukjg23j/Farida.mp4?rlkey=3hp09tbvu52uogcti6t7k59q5&raw=1","https://www.dropbox.com/scl/fi/e43gj6xrghbot2repknif/VID_20261206_022651_745.mp4?rlkey=dthdd17r4tr8r2ni0vq48b5sd&raw=1","https://www.dropbox.com/scl/fi/f39z61x2l6929w7rh3aau/VID_20261206_021539_257.mp4?rlkey=3j59zy5uxaw8jm2tukwqc1kp5&raw=1","https://www.dropbox.com/scl/fi/lshgaq9jwov14j6oj0jnd/VID_20261206_020611_861.mp4?rlkey=hc7s3zp9qwom1vthdk5it4mr9&raw=1","https://www.dropbox.com/scl/fi/sojtul6xtybou55kg518f/Tracydbitch-2083617902654321128-01.mp4?rlkey=fpwarotc7geo6ksibuzvmo48l&raw=1","https://www.dropbox.com/scl/fi/1ist54g2w4vm86ine4il7/Blondie.mp4?rlkey=lgvmltra321a5cbrd9n5oiw4b&raw=1"],
"MungaiEve":"https://www.dropbox.com/scl/fi/wxbgfa5tqavpdv4r3402b/VID_20261206_030448_670.mp4?rlkey=jx6v6jrvfxtxtqw9fbdjk0g2l&raw=1",
"Makena":"https://www.dropbox.com/scl/fi/80s8uss87whmoyzche4lp/Makena.mp4?rlkey=hku37tu1f8n80trjl65h7um5c&st=k9lmvf05&raw=1",
"Joi":"https://www.dropbox.com/scl/fi/9kjcvrx3jfz97tvww85ji/Joi.mp4?rlkey=1ni0l3yju44x5cq3lkkb9f6a5&st=vw92pz3j&raw=1",
"Cindy":"https://www.dropbox.com/scl/fi/i2ng0921hd1rzxtxy3z0u/Cindy.mp4?rlkey=i63v39dy3rr9o5e7vbhonu2vh&st=4dw3nilg&raw=1",
"Camilla":"https://www.dropbox.com/scl/fi/g98kwd45jke5d9wxnskqm/Camilla.mp4?rlkey=vscm39yfmevyfpiw6q90gkgbx&st=4x20nuhh&raw=1",
"MjakaMfine":["https://www.dropbox.com/scl/fi/b47ypdx6kdu0ncu2d910g/VID_20261206_025700_061.mp4?rlkey=288l1wpodpijqdfen0ozgxf89&raw=1","https://www.dropbox.com/scl/fi/cm2jv6dhohhu0uzu7dayb/1796515764096.mp4?rlkey=0gs3zpw734jr8i3ygo20xp66m&raw=1","https://www.dropbox.com/scl/fi/cv7o0eat28rn09wzhe37c/1796515735379.mp4?rlkey=xz1zpybab2tfuokye1e4m9tye&raw=1"],
"Jennifer":"https://www.dropbox.com/scl/fi/2obtrewpyvrdkyn6jzz1a/VID-20261205-WA0044.mp4?rlkey=r7rmigxzg35txx6277jb7297v&raw=1",
"Essie":"https://www.dropbox.com/scl/fi/temwnl0fhlg3onrq6p7im/Essie.mp4?rlkey=yukipkv5vg6jhdt1hcr5e6ebx&st=taw3b258&raw=1",
"Kemmy":"https://www.dropbox.com/scl/fi/ff1554y5cjjq752mji0xo/VID-20261206-WA0010.mp4?rlkey=sfgw1tafx8c41ha13wom44qm6&raw=1",
"Stacy":"https://www.dropbox.com/scl/fi/x3jkk9y4w8gel9qrlmyjj/Stacy.mp4?rlkey=km1azf33i6yxfao0ot6mbhgsk&st=g5hhkec6&raw=1",
"Wanjiku":"https://www.dropbox.com/scl/fi/xktd6sruu92b9cs04xo8l/Wanjiku.mp4?rlkey=o59tkmnhf7lwl60h1kcxauyu9&st=hbl91f9q&raw=1",
"Joina":"https://www.dropbox.com/scl/fi/av8d772c7jwt6fwqxxuhf/Joina.mp4?rlkey=mfu2yziiprzz8prkoq0awlz7q&st=li1hvj1u&raw=1",
"Brendah":"https://www.dropbox.com/scl/fi/t6u4op8c44xnqo7ixi6wk/Brendah.mp4?rlkey=3rlvbchwdd9qbcrytg6kwlw6k&st=75jl9m0k&raw=1",
"Alexa":"https://www.dropbox.com/scl/fi/u8wwoypbo3cb227fg4uuf/Alexa.mp4?rlkey=3vabgxwv2d4jjytnxgomcr1y2&st=6f0s47b7&raw=1",
"Shicks":"https://www.dropbox.com/scl/fi/ezkwmuvu79jt3qmb59j8d/Shicks.mp4?rlkey=h6qjnh5mskzwhskg51ajdabx1&st=fz5epbnq&raw=1",
"Shantell":"https://www.dropbox.com/scl/fi/9hcb2391z9rz6pegqe9uo/Shantell.mp4?rlkey=7g0qno1rp51a4woem2krw3fgn&st=867t6wk7&raw=1",
"Joy":"https://www.dropbox.com/scl/fi/nletkvbt8ic4gc6a3vxqq/Joy.mp4?rlkey=6uoelk0evtkovngouaub81ccd&st=7bxfldka&raw=1",
"Amira":"https://www.dropbox.com/scl/fi/6j4068h8q8ja6t4w7uwvs/VID-20261205-WA0041.mp4?rlkey=qxq592ytob3u9rexqmmt6fq7b&raw=1",
"Betty":"https://www.dropbox.com/scl/fi/pnxyjyn5qam74xbuoyxyu/Betty.mp4?rlkey=vhde0lyek07f4atydfvidk6jb&st=bm47brd4&raw=1",
"Stessy":"https://www.dropbox.com/scl/fi/2obtrewpyvrdkyn6jzz1a/VID-20261205-WA0044.mp4?rlkey=r7rmigxzg35txx6277jb7297v&raw=1",
"Lizzy":"https://www.dropbox.com/scl/fi/yct87mt6citalgzyf1plx/Lizzy.mp4?rlkey=x96r47xx0m8phquk2wpostp1j&st=prkn1fa0&raw=1",
"Fabella":"https://www.dropbox.com/scl/fi/gau6x4efefuwchh3bjqb4/VID-20261206-WA0003.mp4?rlkey=4z452rxp0odq05gfipxc8wa94&raw=1",
"Nyxilla":["https://www.dropbox.com/scl/fi/jc3t86aztwcpq8nlzttg0/video_2026-09-27_04-21-37.mp4?rlkey=hgehj8fl9b585m23a3fx5dnnk&raw=1","https://www.dropbox.com/scl/fi/3j1lkewatt5fpw1q1i5ba/VID_20261206_031109_135.mp4?rlkey=yeaj0yj9pmx6qesm38mlkqaui&raw=1"],
"Nanah":"https://www.dropbox.com/scl/fi/23w0qfl8qnppabbimtxse/VID-20261205-WA0045.mp4?rlkey=21y7wxcgtkwuq7gipmuqym39z&raw=1",
"Maximilla":"https://www.dropbox.com/scl/fi/mmb9ueorb7nalby27px3d/Maximilla.mp4?rlkey=0aj2k8lns1xb59ho3l8ar8l6m&st=b2178cka&raw=1",
"Monny":["https://www.dropbox.com/scl/fi/q594y12ulsd0zw44y9lax/VID-20261113-WA0044-3.mp4?rlkey=hb9m8ay5cwupaxda7dyj656jo&raw=1","https://www.dropbox.com/scl/fi/24z5mt2ze74s9m4lbcku4/VID-20261203-WA0068.mp4?rlkey=w938b6yi00z6dz5f2jy2tykfz&raw=1","https://www.dropbox.com/scl/fi/tdcqyug36mkxi3mljhr0i/VID-20261203-WA0109.mp4?rlkey=e68rtlds7nv8l30ro6edirka9&raw=1"],
"Brixa":["https://www.dropbox.com/scl/fi/zi0p1hiew4fvmq0nuoku6/Brixa.mp4?rlkey=yeyhxc2smf3ux8oibiw6t2701&st=oyin2sby&raw=1","https://www.dropbox.com/scl/fi/23w0qfl8qnppabbimtxse/VID-20261205-WA0045.mp4?rlkey=21y7wxcgtkwuq7gipmuqym39z&raw=1"],
"HannahBentah":["https://www.dropbox.com/scl/fi/2rmik195q1ywcrkf43aim/VID-20261204-WA0202.mp4?rlkey=2khqm8n3mn5futs5gixnn6q8h&raw=1","https://www.dropbox.com/scl/fi/h5qp4rqrbc9ess22yhayl/VID_20261206_024221_208.mp4?rlkey=gyuj9izf3gd4pjqs8g4pfd6c8&raw=1","https://www.dropbox.com/scl/fi/6uivug8bb9rbspqz3p1rw/1796515811563.mp4?rlkey=81awacjzn70h0yey538su6n2z&raw=1"]
};

const freePromoVideoUrl="https://www.dropbox.com/scl/fi/3lqafi9wm2smsfxiov8eb/lv_0_20261212002241.mp4?rlkey=87g4xxl8083z10m1miytdupzn&raw=1";
const PROMO_WATCHED_KEY="velvetplay_free_promo_watched";


const packages=[
{minutes:15,price:50,hot:true},
{minutes:35,price:100},
{minutes:50,price:150},
{minutes:70,price:200},
{minutes:100,price:250},
{minutes:130,price:300},
{minutes:160,price:350}
];
