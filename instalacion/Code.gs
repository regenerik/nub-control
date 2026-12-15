function normalizedUser_(value) {
  const name = String(value || "")
    .trim()
    .toLowerCase();
  ensure_(
    /^[a-z0-9][a-z0-9._@+-]{1,253}$/.test(name),
    "Usá un usuario de 2 a 254 caracteres con letras, números, punto o guion.",
  );
  return name;
}
function loginName_(user) {
  return String(user.username || user.email || "")
    .trim()
    .toLowerCase();
}
function entropy_() {
  return Uint8Array.from(
    Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      uid_() + uid_() + uid_(),
    ),
  );
}
function savePassword_(db, id, password) {
  ensure_(
    typeof password === "string" &&
      password.length >= 10 &&
      Utilities.newBlob(password).getBytes().length <= 72,
    "La contraseña debe tener al menos 10 caracteres y hasta 72 bytes.",
  );
  db.put("credential", id, {
    hash: NubCrypto.passwordHash(password, entropy_().slice(0, 16)),
  });
}
function initializeAccess_(db) {
  const users = db.list("user");
  if (
    users.some(
      (u) =>
        u.active && u.role === "Administrador" && db.get("credential", u.id),
    )
  )
    return;
  const username = normalizedUser_(prop_("INITIAL_ADMIN_USER") || "admin");
  const admins = users.filter((u) => u.role === "Administrador" && u.active);
  const admin =
    admins.find((u) => loginName_(u) === username) ||
    (admins.length === 1 ? admins[0] : null);
  ensure_(
    !users.length || admin,
    "Indicá el usuario de un administrador activo en INITIAL_ADMIN_USER.",
  );
  ensure_(
    !users.some((u) => u.id !== admin?.id && loginName_(u) === username),
    "Usuario en uso",
  );
  const id = admin?.id || uid_();
  savePassword_(db, id, prop_("INITIAL_ADMIN_PASSWORD"));
  db.put("user", id, {
    ...admin,
    name: admin?.name || "Administrador principal",
    username,
    role: "Administrador",
    active: true,
    version: (admin?.version || 0) + 1,
  });
}
function login_(db, input) {
  const cache = CacheService.getScriptCache(),
    username = String(input?.username || "")
      .trim()
      .toLowerCase(),
    password = input?.password;
  const denied = "Usuario o contraseña incorrectos.";
  ensure_(
    username.length <= 254 &&
      typeof password === "string" &&
      password.length <= 72 &&
      Utilities.newBlob(password).getBytes().length <= 72,
    denied,
  );
  const key = "attempt/" + digest_(username),
    count = Number(cache.get(key) || 0),
    all = Number(cache.get("login-window") || 0);
  ensure_(
    count < 5 && all < 60,
    "Demasiados intentos. Esperá unos minutos para volver a ingresar.",
  );
  cache.put("login-window", String(all + 1), 60);
  cache.put(key, String(count + 1), 600);
  const user = db.list("user").find((u) => loginName_(u) === username),
    saved = user && db.get("credential", user.id);
  const matches = NubCrypto.passwordMatches(
    password,
    saved?.hash ||
      "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
  );
  ensure_(matches && saved && user.active, denied);
  cache.remove(key);
  db.actor = user;
  db.action = "Inicio de sesión";
  const token = uid_() + uid_();
  db.put("session", digest_(token), {
    user: user.id,
    version: user.version,
    expires: Date.now() + 8 * 3600000,
  });
  return { token, user: publicUser_(user) };
}

// Recuperación privada desde el editor para el propietario de la hoja.
function resetAdminPassword_() {
  return locked_(() => {
    const db = db_(),
      name = normalizedUser_(prop_("INITIAL_ADMIN_USER") || "admin");
    const user = db
      .list("user")
      .find(
        (u) => loginName_(u) === name && u.active && u.role === "Administrador",
      );
    ensure_(user, "Elegí un administrador activo en INITIAL_ADMIN_USER.");
    db.action = "Restablecimiento de contraseña";
    db.reason = "Recuperación desde el editor";
    savePassword_(db, user.id, prop_("INITIAL_ADMIN_PASSWORD"));
    db.put("user", user.id, { ...user, version: user.version + 1 });
    db.commit();
    PropertiesService.getScriptProperties().deleteProperty(
      "INITIAL_ADMIN_PASSWORD",
    );
  });
}

/* bcryptjs
bcrypt.js
---------
Copyright (c) 2012 Nevins Bartolomeo <nevins.bartolomeo@gmail.com>
Copyright (c) 2012 Shane Girish <shaneGirish@gmail.com>
Copyright (c) 2025 Daniel Wirtz <dcode@dcode.io>

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:
1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.
3. The name of the author may not be used to endorse or promote products
   derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE AUTHOR ``AS IS'' AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

@noble/hashes
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
@noble/curves
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
@noble/ciphers
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)
Copyright (c) 2016 Thomas Pornin <pornin@bolet.org>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE. */
var NubCrypto=(function(){const setTimeout=()=>{throw Error('Solo se admite bcrypt sincrónico')};const TextEncoder=class{encode(s){return Uint8Array.from(Utilities.newBlob(s).getBytes())}};
"use strict";var NubCrypto=(()=>{var Ut=Object.defineProperty;var _r=Object.getOwnPropertyDescriptor;var Ir=Object.getOwnPropertyNames;var Sr=Object.prototype.hasOwnProperty;var Ur=(e,t)=>{for(var r in t)Ut(e,r,{get:t[r],enumerable:!0})},Lr=(e,t,r,n)=>{if(t&&typeof t=="object"||typeof t=="function")for(let o of Ir(t))!Sr.call(e,o)&&o!==r&&Ut(e,o,{get:()=>t[o],enumerable:!(n=_r(t,o))||n.enumerable});return e};var Hr=e=>Lr(Ut({},"__esModule",{value:!0}),e);var R0={};Ur(R0,{encryptPush:()=>N0,passwordHash:()=>T0,passwordMatches:()=>un,publicKey:()=>Ar,sign:()=>C0});var fn={};var cn=null;function Or(e){try{return crypto.getRandomValues(new Uint8Array(e))}catch{}try{return fn.randomBytes(e)}catch{}if(!cn)throw Error("Neither WebCryptoAPI nor a crypto module is available. Use bcrypt.setRandomFallback to set an alternative");return cn(e)}function Tr(e,t){if(e=e||ln,typeof e!="number")throw Error("Illegal arguments: "+typeof e+", "+typeof t);e<4?e=4:e>31&&(e=31);var r=[];return r.push("$2b$"),e<10&&r.push("0"),r.push(e.toString()),r.push("$"),r.push(ot(Or(ze),ze)),r.join("")}function Lt(e,t){if(typeof t>"u"&&(t=ln),typeof t=="number"&&(t=Tr(t)),typeof e!="string"||typeof t!="string")throw Error("Illegal arguments: "+typeof e+", "+typeof t);return Dr(e,t)}function Cr(e,t){for(var r=e.length^t.length,n=0;n<e.length;++n)r|=e.charCodeAt(n)^t.charCodeAt(n);return r===0}function un(e,t){if(typeof e!="string"||typeof t!="string")throw Error("Illegal arguments: "+typeof e+", "+typeof t);return t.length!==60?!1:Cr(Lt(e,t.substring(0,t.length-31)),t)}var ve=typeof setImmediate=="function"?setImmediate:typeof scheduler=="object"&&typeof scheduler.postTask=="function"?scheduler.postTask.bind(scheduler):setTimeout;function Nr(e){for(var t=0,r=0,n=0;n<e.length;++n)r=e.charCodeAt(n),r<128?t+=1:r<2048?t+=2:(r&64512)===55296&&(e.charCodeAt(n+1)&64512)===56320?(++n,t+=4):t+=3;return t}function Rr(e){for(var t=0,r,n,o=new Array(Nr(e)),f=0,c=e.length;f<c;++f)r=e.charCodeAt(f),r<128?o[t++]=r:r<2048?(o[t++]=r>>6|192,o[t++]=r&63|128):(r&64512)===55296&&((n=e.charCodeAt(f+1))&64512)===56320?(r=65536+((r&1023)<<10)+(n&1023),++f,o[t++]=r>>18|240,o[t++]=r>>12&63|128,o[t++]=r>>6&63|128,o[t++]=r&63|128):(o[t++]=r>>12|224,o[t++]=r>>6&63|128,o[t++]=r&63|128);return o}var Ne="./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".split(""),pe=[-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0,1,54,55,56,57,58,59,60,61,62,63,-1,-1,-1,-1,-1,-1,-1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,-1,-1,-1,-1,-1,-1,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,-1,-1,-1,-1,-1];function ot(e,t){var r=0,n=[],o,f;if(t<=0||t>e.length)throw Error("Illegal len: "+t);for(;r<t;){if(o=e[r++]&255,n.push(Ne[o>>2&63]),o=(o&3)<<4,r>=t){n.push(Ne[o&63]);break}if(f=e[r++]&255,o|=f>>4&15,n.push(Ne[o&63]),o=(f&15)<<2,r>=t){n.push(Ne[o&63]);break}f=e[r++]&255,o|=f>>6&3,n.push(Ne[o&63]),n.push(Ne[f&63])}return n.join("")}function qr(e,t){var r=0,n=e.length,o=0,f=[],c,i,s,a,d,u;if(t<=0)throw Error("Illegal len: "+t);for(;r<n-1&&o<t&&(u=e.charCodeAt(r++),c=u<pe.length?pe[u]:-1,u=e.charCodeAt(r++),i=u<pe.length?pe[u]:-1,!(c==-1||i==-1||(d=c<<2>>>0,d|=(i&48)>>4,f.push(String.fromCharCode(d)),++o>=t||r>=n)||(u=e.charCodeAt(r++),s=u<pe.length?pe[u]:-1,s==-1)||(d=(i&15)<<4>>>0,d|=(s&60)>>2,f.push(String.fromCharCode(d)),++o>=t||r>=n)));)u=e.charCodeAt(r++),a=u<pe.length?pe[u]:-1,d=(s&3)<<6>>>0,d|=a,f.push(String.fromCharCode(d)),++o;var x=[];for(r=0;r<o;r++)x.push(f[r].charCodeAt(0));return x}var ze=16,ln=10,Mr=16,Vr=100,sn=[608135816,2242054355,320440878,57701188,2752067618,698298832,137296536,3964562569,1160258022,953160567,3193202383,887688300,3232508343,3380367581,1065670069,3041331479,2450970073,2306472731],an=[3509652390,2564797868,805139163,3491422135,3101798381,1780907670,3128725573,4046225305,614570311,3012652279,134345442,2240740374,1667834072,1901547113,2757295779,4103290238,227898511,1921955416,1904987480,2182433518,2069144605,3260701109,2620446009,720527379,3318853667,677414384,3393288472,3101374703,2390351024,1614419982,1822297739,2954791486,3608508353,3174124327,2024746970,1432378464,3864339955,2857741204,1464375394,1676153920,1439316330,715854006,3033291828,289532110,2706671279,2087905683,3018724369,1668267050,732546397,1947742710,3462151702,2609353502,2950085171,1814351708,2050118529,680887927,999245976,1800124847,3300911131,1713906067,1641548236,4213287313,1216130144,1575780402,4018429277,3917837745,3693486850,3949271944,596196993,3549867205,258830323,2213823033,772490370,2760122372,1774776394,2652871518,566650946,4142492826,1728879713,2882767088,1783734482,3629395816,2517608232,2874225571,1861159788,326777828,3124490320,2130389656,2716951837,967770486,1724537150,2185432712,2364442137,1164943284,2105845187,998989502,3765401048,2244026483,1075463327,1455516326,1322494562,910128902,469688178,1117454909,936433444,3490320968,3675253459,1240580251,122909385,2157517691,634681816,4142456567,3825094682,3061402683,2540495037,79693498,3249098678,1084186820,1583128258,426386531,1761308591,1047286709,322548459,995290223,1845252383,2603652396,3431023940,2942221577,3202600964,3727903485,1712269319,422464435,3234572375,1170764815,3523960633,3117677531,1434042557,442511882,3600875718,1076654713,1738483198,4213154764,2393238008,3677496056,1014306527,4251020053,793779912,2902807211,842905082,4246964064,1395751752,1040244610,2656851899,3396308128,445077038,3742853595,3577915638,679411651,2892444358,2354009459,1767581616,3150600392,3791627101,3102740896,284835224,4246832056,1258075500,768725851,2589189241,3069724005,3532540348,1274779536,3789419226,2764799539,1660621633,3471099624,4011903706,913787905,3497959166,737222580,2514213453,2928710040,3937242737,1804850592,3499020752,2949064160,2386320175,2390070455,2415321851,4061277028,2290661394,2416832540,1336762016,1754252060,3520065937,3014181293,791618072,3188594551,3933548030,2332172193,3852520463,3043980520,413987798,3465142937,3030929376,4245938359,2093235073,3534596313,375366246,2157278981,2479649556,555357303,3870105701,2008414854,3344188149,4221384143,3956125452,2067696032,3594591187,2921233993,2428461,544322398,577241275,1471733935,610547355,4027169054,1432588573,1507829418,2025931657,3646575487,545086370,48609733,2200306550,1653985193,298326376,1316178497,3007786442,2064951626,458293330,2589141269,3591329599,3164325604,727753846,2179363840,146436021,1461446943,4069977195,705550613,3059967265,3887724982,4281599278,3313849956,1404054877,2845806497,146425753,1854211946,1266315497,3048417604,3681880366,3289982499,290971e4,1235738493,2632868024,2414719590,3970600049,1771706367,1449415276,3266420449,422970021,1963543593,2690192192,3826793022,1062508698,1531092325,1804592342,2583117782,2714934279,4024971509,1294809318,4028980673,1289560198,2221992742,1669523910,35572830,157838143,1052438473,1016535060,1802137761,1753167236,1386275462,3080475397,2857371447,1040679964,2145300060,2390574316,1461121720,2956646967,4031777805,4028374788,33600511,2920084762,1018524850,629373528,3691585981,3515945977,2091462646,2486323059,586499841,988145025,935516892,3367335476,2599673255,2839830854,265290510,3972581182,2759138881,3795373465,1005194799,847297441,406762289,1314163512,1332590856,1866599683,4127851711,750260880,613907577,1450815602,3165620655,3734664991,3650291728,3012275730,3704569646,1427272223,778793252,1343938022,2676280711,2052605720,1946737175,3164576444,3914038668,3967478842,3682934266,1661551462,3294938066,4011595847,840292616,3712170807,616741398,312560963,711312465,1351876610,322626781,1910503582,271666773,2175563734,1594956187,70604529,3617834859,1007753275,1495573769,4069517037,2549218298,2663038764,504708206,2263041392,3941167025,2249088522,1514023603,1998579484,1312622330,694541497,2582060303,2151582166,1382467621,776784248,2618340202,3323268794,2497899128,2784771155,503983604,4076293799,907881277,423175695,432175456,1378068232,4145222326,3954048622,3938656102,3820766613,2793130115,2977904593,26017576,3274890735,3194772133,1700274565,1756076034,4006520079,3677328699,720338349,1533947780,354530856,688349552,3973924725,1637815568,332179504,3949051286,53804574,2852348879,3044236432,1282449977,3583942155,3416972820,4006381244,1617046695,2628476075,3002303598,1686838959,431878346,2686675385,1700445008,1080580658,1009431731,832498133,3223435511,2605976345,2271191193,2516031870,1648197032,4164389018,2548247927,300782431,375919233,238389289,3353747414,2531188641,2019080857,1475708069,455242339,2609103871,448939670,3451063019,1395535956,2413381860,1841049896,1491858159,885456874,4264095073,4001119347,1565136089,3898914787,1108368660,540939232,1173283510,2745871338,3681308437,4207628240,3343053890,4016749493,1699691293,1103962373,3625875870,2256883143,3830138730,1031889488,3479347698,1535977030,4236805024,3251091107,2132092099,1774941330,1199868427,1452454533,157007616,2904115357,342012276,595725824,1480756522,206960106,497939518,591360097,863170706,2375253569,3596610801,1814182875,2094937945,3421402208,1082520231,3463918190,2785509508,435703966,3908032597,1641649973,2842273706,3305899714,1510255612,2148256476,2655287854,3276092548,4258621189,236887753,3681803219,274041037,1734335097,3815195456,3317970021,1899903192,1026095262,4050517792,356393447,2410691914,3873677099,3682840055,3913112168,2491498743,4132185628,2489919796,1091903735,1979897079,3170134830,3567386728,3557303409,857797738,1136121015,1342202287,507115054,2535736646,337727348,3213592640,1301675037,2528481711,1895095763,1721773893,3216771564,62756741,2142006736,835421444,2531993523,1442658625,3659876326,2882144922,676362277,1392781812,170690266,3921047035,1759253602,3611846912,1745797284,664899054,1329594018,3901205900,3045908486,2062866102,2865634940,3543621612,3464012697,1080764994,553557557,3656615353,3996768171,991055499,499776247,1265440854,648242737,3940784050,980351604,3713745714,1749149687,3396870395,4211799374,3640570775,1161844396,3125318951,1431517754,545492359,4268468663,3499529547,1437099964,2702547544,3433638243,2581715763,2787789398,1060185593,1593081372,2418618748,4260947970,69676912,2159744348,86519011,2512459080,3838209314,1220612927,3339683548,133810670,1090789135,1078426020,1569222167,845107691,3583754449,4072456591,1091646820,628848692,1613405280,3757631651,526609435,236106946,48312990,2942717905,3402727701,1797494240,859738849,992217954,4005476642,2243076622,3870952857,3732016268,765654824,3490871365,2511836413,1685915746,3888969200,1414112111,2273134842,3281911079,4080962846,172450625,2569994100,980381355,4109958455,2819808352,2716589560,2568741196,3681446669,3329971472,1835478071,660984891,3704678404,4045999559,3422617507,3040415634,1762651403,1719377915,3470491036,2693910283,3642056355,3138596744,1364962596,2073328063,1983633131,926494387,3423689081,2150032023,4096667949,1749200295,3328846651,309677260,2016342300,1779581495,3079819751,111262694,1274766160,443224088,298511866,1025883608,3806446537,1145181785,168956806,3641502830,3584813610,1689216846,3666258015,3200248200,1692713982,2646376535,4042768518,1618508792,1610833997,3523052358,4130873264,2001055236,3610705100,2202168115,4028541809,2961195399,1006657119,2006996926,3186142756,1430667929,3210227297,1314452623,4074634658,4101304120,2273951170,1399257539,3367210612,3027628629,1190975929,2062231137,2333990788,2221543033,2438960610,1181637006,548689776,2362791313,3372408396,3104550113,3145860560,296247880,1970579870,3078560182,3769228297,1714227617,3291629107,3898220290,166772364,1251581989,493813264,448347421,195405023,2709975567,677966185,3703036547,1463355134,2715995803,1338867538,1343315457,2802222074,2684532164,233230375,2599980071,2000651841,3277868038,1638401717,4028070440,3237316320,6314154,819756386,300326615,590932579,1405279636,3267499572,3150704214,2428286686,3959192993,3461946742,1862657033,1266418056,963775037,2089974820,2263052895,1917689273,448879540,3550394620,3981727096,150775221,3627908307,1303187396,508620638,2975983352,2726630617,1817252668,1876281319,1457606340,908771278,3720792119,3617206836,2455994898,1729034894,1080033504,976866871,3556439503,2881648439,1522871579,1555064734,1336096578,3548522304,2579274686,3574697629,3205460757,3593280638,3338716283,3079412587,564236357,2993598910,1781952180,1464380207,3163844217,3332601554,1699332808,1393555694,1183702653,3581086237,1288719814,691649499,2847557200,2895455976,3193889540,2717570544,1781354906,1676643554,2592534050,3230253752,1126444790,2770207658,2633158820,2210423226,2615765581,2414155088,3127139286,673620729,2805611233,1269405062,4015350505,3341807571,4149409754,1057255273,2012875353,2162469141,2276492801,2601117357,993977747,3918593370,2654263191,753973209,36408145,2530585658,25011837,3520020182,2088578344,530523599,2918365339,1524020338,1518925132,3760827505,3759777254,1202760957,3985898139,3906192525,674977740,4174734889,2031300136,2019492241,3983892565,4153806404,3822280332,352677332,2297720250,60907813,90501309,3286998549,1016092578,2535922412,2839152426,457141659,509813237,4120667899,652014361,1966332200,2975202805,55981186,2327461051,676427537,3255491064,2882294119,3433927263,1307055953,942726286,933058658,2468411793,3933900994,4215176142,1361170020,2001714738,2830558078,3274259782,1222529897,1679025792,2729314320,3714953764,1770335741,151462246,3013232138,1682292957,1483529935,471910574,1539241949,458788160,3436315007,1807016891,3718408830,978976581,1043663428,3165965781,1927990952,4200891579,2372276910,3208408903,3533431907,1412390302,2931980059,4132332400,1947078029,3881505623,4168226417,2941484381,1077988104,1320477388,886195818,18198404,3786409e3,2509781533,112762804,3463356488,1866414978,891333506,18488651,661792760,1628790961,3885187036,3141171499,876946877,2693282273,1372485963,791857591,2686433993,3759982718,3167212022,3472953795,2716379847,445679433,3561995674,3504004811,3574258232,54117162,3331405415,2381918588,3769707343,4154350007,1140177722,4074052095,668550556,3214352940,367459370,261225585,2610173221,4209349473,3468074219,3265815641,314222801,3066103646,3808782860,282218597,3406013506,3773591054,379116347,1285071038,846784868,2669647154,3771962079,3550491691,2305946142,453669953,1268987020,3317592352,3279303384,3744833421,2610507566,3859509063,266596637,3847019092,517658769,3462560207,3443424879,370717030,4247526661,2224018117,4143653529,4112773975,2788324899,2477274417,1456262402,2901442914,1517677493,1846949527,2295493580,3734397586,2176403920,1280348187,1908823572,3871786941,846861322,1172426758,3287448474,3383383037,1655181056,3139813346,901632758,1897031941,2986607138,3066810236,3447102507,1393639104,373351379,950779232,625454576,3124240540,4148612726,2007998917,544563296,2244738638,2330496472,2058025392,1291430526,424198748,50039436,29584100,3605783033,2429876329,2791104160,1057563949,3255363231,3075367218,3463963227,1469046755,985887462],bn=[1332899944,1700884034,1701343084,1684370003,1668446532,1869963892];function We(e,t,r,n){var o,f=e[t],c=e[t+1];return f^=r[0],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[1],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[2],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[3],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[4],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[5],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[6],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[7],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[8],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[9],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[10],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[11],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[12],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[13],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[14],o=n[f>>>24],o+=n[256|f>>16&255],o^=n[512|f>>8&255],o+=n[768|f&255],c^=o^r[15],o=n[c>>>24],o+=n[256|c>>16&255],o^=n[512|c>>8&255],o+=n[768|c&255],f^=o^r[16],e[t]=c^r[Mr+1],e[t+1]=f,e}function Re(e,t){for(var r=0,n=0;r<4;++r)n=n<<8|e[t]&255,t=(t+1)%e.length;return{key:n,offp:t}}function xn(e,t,r){for(var n=0,o=[0,0],f=t.length,c=r.length,i,s=0;s<f;s++)i=Re(e,n),n=i.offp,t[s]=t[s]^i.key;for(s=0;s<f;s+=2)o=We(o,0,t,r),t[s]=o[0],t[s+1]=o[1];for(s=0;s<c;s+=2)o=We(o,0,t,r),r[s]=o[0],r[s+1]=o[1]}function Kr(e,t,r,n){for(var o=0,f=[0,0],c=r.length,i=n.length,s,a=0;a<c;a++)s=Re(t,o),o=s.offp,r[a]=r[a]^s.key;for(o=0,a=0;a<c;a+=2)s=Re(e,o),o=s.offp,f[0]^=s.key,s=Re(e,o),o=s.offp,f[1]^=s.key,f=We(f,0,r,n),r[a]=f[0],r[a+1]=f[1];for(a=0;a<i;a+=2)s=Re(e,o),o=s.offp,f[0]^=s.key,s=Re(e,o),o=s.offp,f[1]^=s.key,f=We(f,0,r,n),n[a]=f[0],n[a+1]=f[1]}function dn(e,t,r,n,o){var f=bn.slice(),c=f.length,i;if(r<4||r>31)if(i=Error("Illegal number of rounds (4-31): "+r),n){ve(n.bind(this,i));return}else throw i;if(t.length!==ze)if(i=Error("Illegal salt length: "+t.length+" != "+ze),n){ve(n.bind(this,i));return}else throw i;r=1<<r>>>0;var s,a,d=0,u;typeof Int32Array=="function"?(s=new Int32Array(sn),a=new Int32Array(an)):(s=sn.slice(),a=an.slice()),Kr(t,e,s,a);function x(){if(o&&o(d/r),d<r)for(var y=Date.now();d<r&&(d=d+1,xn(e,s,a),xn(t,s,a),!(Date.now()-y>Vr)););else{for(d=0;d<64;d++)for(u=0;u<c>>1;u++)We(f,u<<1,s,a);var g=[];for(d=0;d<c;d++)g.push((f[d]>>24&255)>>>0),g.push((f[d]>>16&255)>>>0),g.push((f[d]>>8&255)>>>0),g.push((f[d]&255)>>>0);if(n){n(null,g);return}else return g}n&&ve(x)}if(typeof n<"u")x();else for(var l;;)if(typeof(l=x())<"u")return l||[]}function Dr(e,t,r,n){var o;if(typeof e!="string"||typeof t!="string")if(o=Error("Invalid string / salt: Not a string"),r){ve(r.bind(this,o));return}else throw o;var f,c;if(t.charAt(0)!=="$"||t.charAt(1)!=="2")if(o=Error("Invalid salt version: "+t.substring(0,2)),r){ve(r.bind(this,o));return}else throw o;if(t.charAt(2)==="$")f="\0",c=3;else{if(f=t.charAt(2),f!=="a"&&f!=="b"&&f!=="y"||t.charAt(3)!=="$")if(o=Error("Invalid salt revision: "+t.substring(2,4)),r){ve(r.bind(this,o));return}else throw o;c=4}if(t.charAt(c+2)>"$")if(o=Error("Missing salt rounds"),r){ve(r.bind(this,o));return}else throw o;var i=parseInt(t.substring(c,c+1),10)*10,s=parseInt(t.substring(c+1,c+2),10),a=i+s,d=t.substring(c+3,c+25);e+=f>="a"?"\0":"";var u=Rr(e),x=qr(d,ze);function l(y){var g=[];return g.push("$2"),f>="a"&&g.push(f),g.push("$"),a<10&&g.push("0"),g.push(a.toString()),g.push("$"),g.push(ot(x,x.length)),g.push(ot(y,bn.length*4-1)),g.join("")}if(typeof r>"u")return l(dn(u,x,a));dn(u,x,a,function(y,g){y?r(y,null):r(null,l(g))},n)}function hn(e,t){return ot(e,t)}var Ae=typeof globalThis=="object"&&"crypto"in globalThis?globalThis.crypto:void 0;function Ie(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"}function _e(e){if(!Number.isSafeInteger(e)||e<0)throw new Error("positive integer expected, got "+e)}function F(e,...t){if(!Ie(e))throw new Error("Uint8Array expected");if(t.length>0&&!t.includes(e.length))throw new Error("Uint8Array expected of length "+t+", got length="+e.length)}function Se(e){if(typeof e!="function"||typeof e.create!="function")throw new Error("Hash should be wrapped by utils.createHasher");_e(e.outputLen),_e(e.blockLen)}function Me(e,t=!0){if(e.destroyed)throw new Error("Hash instance has been destroyed");if(t&&e.finished)throw new Error("Hash#digest() has already been called")}function gn(e,t){F(e);let r=t.outputLen;if(e.length<r)throw new Error("digestInto() expects output buffer of length at least "+r)}function ee(...e){for(let t=0;t<e.length;t++)e[t].fill(0)}function ft(e){return new DataView(e.buffer,e.byteOffset,e.byteLength)}function te(e,t){return e<<32-t|e>>>t}var yn=typeof Uint8Array.from([]).toHex=="function"&&typeof Uint8Array.fromHex=="function",Zr=Array.from({length:256},(e,t)=>t.toString(16).padStart(2,"0"));function de(e){if(F(e),yn)return e.toHex();let t="";for(let r=0;r<e.length;r++)t+=Zr[e[r]];return t}var xe={_0:48,_9:57,A:65,F:70,a:97,f:102};function pn(e){if(e>=xe._0&&e<=xe._9)return e-xe._0;if(e>=xe.A&&e<=xe.F)return e-(xe.A-10);if(e>=xe.a&&e<=xe.f)return e-(xe.a-10)}function Ue(e){if(typeof e!="string")throw new Error("hex string expected, got "+typeof e);if(yn)return Uint8Array.fromHex(e);let t=e.length,r=t/2;if(t%2)throw new Error("hex string expected, got unpadded hex of length "+t);let n=new Uint8Array(r);for(let o=0,f=0;o<r;o++,f+=2){let c=pn(e.charCodeAt(f)),i=pn(e.charCodeAt(f+1));if(c===void 0||i===void 0){let s=e[f]+e[f+1];throw new Error('hex string expected, got non-hex character "'+s+'" at index '+f)}n[o]=c*16+i}return n}function wn(e){if(typeof e!="string")throw new Error("string expected");return new Uint8Array(new TextEncoder().encode(e))}function ge(e){return typeof e=="string"&&(e=wn(e)),F(e),e}function $(...e){let t=0;for(let n=0;n<e.length;n++){let o=e[n];F(o),t+=o.length}let r=new Uint8Array(t);for(let n=0,o=0;n<e.length;n++){let f=e[n];r.set(f,o),o+=f.length}return r}var qe=class{};function ct(e){let t=n=>e().update(ge(n)).digest(),r=e();return t.outputLen=r.outputLen,t.blockLen=r.blockLen,t.create=()=>e(),t}function st(e=32){if(Ae&&typeof Ae.getRandomValues=="function")return Ae.getRandomValues(new Uint8Array(e));if(Ae&&typeof Ae.randomBytes=="function")return Uint8Array.from(Ae.randomBytes(e));throw new Error("crypto.getRandomValues must be defined")}var Tt=BigInt(0),Ot=BigInt(1);function $e(e,t=""){if(typeof e!="boolean"){let r=t&&`"${t}"`;throw new Error(r+"expected boolean, got type="+typeof e)}return e}function ye(e,t,r=""){let n=Ie(e),o=e?.length,f=t!==void 0;if(!n||f&&o!==t){let c=r&&`"${r}" `,i=f?` of length ${t}`:"",s=n?`length=${o}`:`type=${typeof e}`;throw new Error(c+"expected Uint8Array"+i+", got "+s)}return e}function Ye(e){let t=e.toString(16);return t.length&1?"0"+t:t}function mn(e){if(typeof e!="string")throw new Error("hex string expected, got "+typeof e);return e===""?Tt:BigInt("0x"+e)}function Ve(e){return mn(de(e))}function Ct(e){return F(e),mn(de(Uint8Array.from(e).reverse()))}function it(e,t){return Ue(e.toString(16).padStart(t*2,"0"))}function Nt(e,t){return it(e,t).reverse()}function G(e,t,r){let n;if(typeof t=="string")try{n=Ue(t)}catch(f){throw new Error(e+" must be hex string or Uint8Array, cause: "+f)}else if(Ie(t))n=Uint8Array.from(t);else throw new Error(e+" must be hex string or Uint8Array");let o=n.length;if(typeof r=="number"&&o!==r)throw new Error(e+" of length "+r+" expected, got "+o);return n}var Ht=e=>typeof e=="bigint"&&Tt<=e;function En(e,t,r){return Ht(e)&&Ht(t)&&Ht(r)&&t<=e&&e<r}function Bn(e,t,r,n){if(!En(t,r,n))throw new Error("expected valid "+e+": "+r+" <= n < "+n+", got "+t)}function at(e){let t;for(t=0;e>Tt;e>>=Ot,t+=1);return t}var we=e=>(Ot<<BigInt(e))-Ot;function vn(e,t,r){if(typeof e!="number"||e<2)throw new Error("hashLen must be a number");if(typeof t!="number"||t<2)throw new Error("qByteLen must be a number");if(typeof r!="function")throw new Error("hmacFn must be a function");let n=l=>new Uint8Array(l),o=l=>Uint8Array.of(l),f=n(e),c=n(e),i=0,s=()=>{f.fill(1),c.fill(0),i=0},a=(...l)=>r(c,f,...l),d=(l=n(0))=>{c=a(o(0),l),f=a(),l.length!==0&&(c=a(o(1),l),f=a())},u=()=>{if(i++>=1e3)throw new Error("drbg: tried 1000 values");let l=0,y=[];for(;l<t;){f=a();let g=f.slice();y.push(g),l+=f.length}return $(...y)};return(l,y)=>{s(),d(l);let g;for(;!(g=y(u()));)d();return s(),g}}function Xe(e,t,r={}){if(!e||typeof e!="object")throw new Error("expected valid options object");function n(o,f,c){let i=e[o];if(c&&i===void 0)return;let s=typeof i;if(s!==f||i===null)throw new Error(`param "${o}" is invalid: expected ${f}, got ${s}`)}Object.entries(t).forEach(([o,f])=>n(o,f,!1)),Object.entries(r).forEach(([o,f])=>n(o,f,!0))}function Rt(e){let t=new WeakMap;return(r,...n)=>{let o=t.get(r);if(o!==void 0)return o;let f=e(r,...n);return t.set(r,f),f}}var X=BigInt(0),z=BigInt(1),Le=BigInt(2),In=BigInt(3),Sn=BigInt(4),Un=BigInt(5),jr=BigInt(7),Ln=BigInt(8),kr=BigInt(9),Hn=BigInt(16);function ne(e,t){let r=e%t;return r>=X?r:t+r}function An(e,t){if(e===X)throw new Error("invert: expected non-zero number");if(t<=X)throw new Error("invert: expected positive modulus, got "+t);let r=ne(e,t),n=t,o=X,f=z,c=z,i=X;for(;r!==X;){let a=n/r,d=n%r,u=o-c*a,x=f-i*a;n=r,r=d,o=c,f=i,c=u,i=x}if(n!==z)throw new Error("invert: does not exist");return ne(o,t)}function qt(e,t,r){if(!e.eql(e.sqr(t),r))throw new Error("Cannot find square root")}function On(e,t){let r=(e.ORDER+z)/Sn,n=e.pow(t,r);return qt(e,n,t),n}function Gr(e,t){let r=(e.ORDER-Un)/Ln,n=e.mul(t,Le),o=e.pow(n,r),f=e.mul(t,o),c=e.mul(e.mul(f,Le),o),i=e.mul(f,e.sub(c,e.ONE));return qt(e,i,t),i}function zr(e){let t=ce(e),r=Tn(e),n=r(t,t.neg(t.ONE)),o=r(t,n),f=r(t,t.neg(n)),c=(e+jr)/Hn;return(i,s)=>{let a=i.pow(s,c),d=i.mul(a,n),u=i.mul(a,o),x=i.mul(a,f),l=i.eql(i.sqr(d),s),y=i.eql(i.sqr(u),s);a=i.cmov(a,d,l),d=i.cmov(x,u,y);let g=i.eql(i.sqr(d),s),A=i.cmov(a,d,g);return qt(i,A,s),A}}function Tn(e){if(e<In)throw new Error("sqrt is not defined for small field");let t=e-z,r=0;for(;t%Le===X;)t/=Le,r++;let n=Le,o=ce(e);for(;_n(o,n)===1;)if(n++>1e3)throw new Error("Cannot find square root: probably non-prime P");if(r===1)return On;let f=o.pow(n,t),c=(t+z)/Le;return function(s,a){if(s.is0(a))return a;if(_n(s,a)!==1)throw new Error("Cannot find square root");let d=r,u=s.mul(s.ONE,f),x=s.pow(a,t),l=s.pow(a,c);for(;!s.eql(x,s.ONE);){if(s.is0(x))return s.ZERO;let y=1,g=s.sqr(x);for(;!s.eql(g,s.ONE);)if(y++,g=s.sqr(g),y===d)throw new Error("Cannot find square root");let A=z<<BigInt(d-y-1),L=s.pow(u,A);d=y,u=s.sqr(L),x=s.mul(x,u),l=s.mul(l,L)}return l}}function Wr(e){return e%Sn===In?On:e%Ln===Un?Gr:e%Hn===kr?zr(e):Tn(e)}var $r=["create","isValid","is0","neg","inv","sqrt","sqr","eql","add","sub","mul","pow","div","addN","subN","mulN","sqrN"];function Mt(e){let t={ORDER:"bigint",MASK:"bigint",BYTES:"number",BITS:"number"},r=$r.reduce((n,o)=>(n[o]="function",n),t);return Xe(e,r),e}function Yr(e,t,r){if(r<X)throw new Error("invalid exponent, negatives unsupported");if(r===X)return e.ONE;if(r===z)return t;let n=e.ONE,o=t;for(;r>X;)r&z&&(n=e.mul(n,o)),o=e.sqr(o),r>>=z;return n}function xt(e,t,r=!1){let n=new Array(t.length).fill(r?e.ZERO:void 0),o=t.reduce((c,i,s)=>e.is0(i)?c:(n[s]=c,e.mul(c,i)),e.ONE),f=e.inv(o);return t.reduceRight((c,i,s)=>e.is0(i)?c:(n[s]=e.mul(c,n[s]),e.mul(c,i)),f),n}function _n(e,t){let r=(e.ORDER-z)/Le,n=e.pow(t,r),o=e.eql(n,e.ONE),f=e.eql(n,e.ZERO),c=e.eql(n,e.neg(e.ONE));if(!o&&!f&&!c)throw new Error("invalid Legendre symbol result");return o?1:f?0:-1}function dt(e,t){t!==void 0&&_e(t);let r=t!==void 0?t:e.toString(2).length,n=Math.ceil(r/8);return{nBitLength:r,nByteLength:n}}function ce(e,t,r=!1,n={}){if(e<=X)throw new Error("invalid field: expected ORDER > 0, got "+e);let o,f,c=!1,i;if(typeof t=="object"&&t!=null){if(n.sqrt||r)throw new Error("cannot specify opts in two arguments");let x=t;x.BITS&&(o=x.BITS),x.sqrt&&(f=x.sqrt),typeof x.isLE=="boolean"&&(r=x.isLE),typeof x.modFromBytes=="boolean"&&(c=x.modFromBytes),i=x.allowedLengths}else typeof t=="number"&&(o=t),n.sqrt&&(f=n.sqrt);let{nBitLength:s,nByteLength:a}=dt(e,o);if(a>2048)throw new Error("invalid field: expected ORDER of <= 2048 bytes");let d,u=Object.freeze({ORDER:e,isLE:r,BITS:s,BYTES:a,MASK:we(s),ZERO:X,ONE:z,allowedLengths:i,create:x=>ne(x,e),isValid:x=>{if(typeof x!="bigint")throw new Error("invalid field element: expected bigint, got "+typeof x);return X<=x&&x<e},is0:x=>x===X,isValidNot0:x=>!u.is0(x)&&u.isValid(x),isOdd:x=>(x&z)===z,neg:x=>ne(-x,e),eql:(x,l)=>x===l,sqr:x=>ne(x*x,e),add:(x,l)=>ne(x+l,e),sub:(x,l)=>ne(x-l,e),mul:(x,l)=>ne(x*l,e),pow:(x,l)=>Yr(u,x,l),div:(x,l)=>ne(x*An(l,e),e),sqrN:x=>x*x,addN:(x,l)=>x+l,subN:(x,l)=>x-l,mulN:(x,l)=>x*l,inv:x=>An(x,e),sqrt:f||(x=>(d||(d=Wr(e)),d(u,x))),toBytes:x=>r?Nt(x,a):it(x,a),fromBytes:(x,l=!0)=>{if(i){if(!i.includes(x.length)||x.length>a)throw new Error("Field.fromBytes: expected "+i+" bytes, got "+x.length);let g=new Uint8Array(a);g.set(x,r?0:g.length-x.length),x=g}if(x.length!==a)throw new Error("Field.fromBytes: expected "+a+" bytes, got "+x.length);let y=r?Ct(x):Ve(x);if(c&&(y=ne(y,e)),!l&&!u.isValid(y))throw new Error("invalid field element: outside of range 0..ORDER");return y},invertBatch:x=>xt(u,x),cmov:(x,l,y)=>y?l:x});return Object.freeze(u)}function Cn(e){if(typeof e!="bigint")throw new Error("field order must be bigint");let t=e.toString(2).length;return Math.ceil(t/8)}function Vt(e){let t=Cn(e);return t+Math.ceil(t/2)}function Nn(e,t,r=!1){let n=e.length,o=Cn(t),f=Vt(t);if(n<16||n<f||n>1024)throw new Error("expected "+f+"-1024 bytes of input, got "+n);let c=r?Ct(e):Ve(e),i=ne(c,t-z)+z;return r?Nt(i,o):it(i,o)}function Xr(e,t,r,n){if(typeof e.setBigUint64=="function")return e.setBigUint64(t,r,n);let o=BigInt(32),f=BigInt(4294967295),c=Number(r>>o&f),i=Number(r&f),s=n?4:0,a=n?0:4;e.setUint32(t+s,c,n),e.setUint32(t+a,i,n)}function Rn(e,t,r){return e&t^~e&r}function qn(e,t,r){return e&t^e&r^t&r}var Pe=class extends qe{constructor(t,r,n,o){super(),this.finished=!1,this.length=0,this.pos=0,this.destroyed=!1,this.blockLen=t,this.outputLen=r,this.padOffset=n,this.isLE=o,this.buffer=new Uint8Array(t),this.view=ft(this.buffer)}update(t){Me(this),t=ge(t),F(t);let{view:r,buffer:n,blockLen:o}=this,f=t.length;for(let c=0;c<f;){let i=Math.min(o-this.pos,f-c);if(i===o){let s=ft(t);for(;o<=f-c;c+=o)this.process(s,c);continue}n.set(t.subarray(c,c+i),this.pos),this.pos+=i,c+=i,this.pos===o&&(this.process(r,0),this.pos=0)}return this.length+=t.length,this.roundClean(),this}digestInto(t){Me(this),gn(t,this),this.finished=!0;let{buffer:r,view:n,blockLen:o,isLE:f}=this,{pos:c}=this;r[c++]=128,ee(this.buffer.subarray(c)),this.padOffset>o-c&&(this.process(n,0),c=0);for(let u=c;u<o;u++)r[u]=0;Xr(n,o-8,BigInt(this.length*8),f),this.process(n,0);let i=ft(t),s=this.outputLen;if(s%4)throw new Error("_sha2: outputLen should be aligned to 32bit");let a=s/4,d=this.get();if(a>d.length)throw new Error("_sha2: outputLen bigger than state");for(let u=0;u<a;u++)i.setUint32(4*u,d[u],f)}digest(){let{buffer:t,outputLen:r}=this;this.digestInto(t);let n=t.slice(0,r);return this.destroy(),n}_cloneInto(t){t||(t=new this.constructor),t.set(...this.get());let{blockLen:r,buffer:n,length:o,finished:f,destroyed:c,pos:i}=this;return t.destroyed=c,t.finished=f,t.length=o,t.pos=i,o%r&&t.buffer.set(n),t}clone(){return this._cloneInto()}},ue=Uint32Array.from([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]);var Z=Uint32Array.from([3418070365,3238371032,1654270250,914150663,2438529370,812702999,355462360,4144912697,1731405415,4290775857,2394180231,1750603025,3675008525,1694076839,1203062813,3204075428]),j=Uint32Array.from([1779033703,4089235720,3144134277,2227873595,1013904242,4271175723,2773480762,1595750129,1359893119,2917565137,2600822924,725511199,528734635,4215389547,1541459225,327033209]);var ut=BigInt(4294967295),Mn=BigInt(32);function Pr(e,t=!1){return t?{h:Number(e&ut),l:Number(e>>Mn&ut)}:{h:Number(e>>Mn&ut)|0,l:Number(e&ut)|0}}function Vn(e,t=!1){let r=e.length,n=new Uint32Array(r),o=new Uint32Array(r);for(let f=0;f<r;f++){let{h:c,l:i}=Pr(e[f],t);[n[f],o[f]]=[c,i]}return[n,o]}var Kt=(e,t,r)=>e>>>r,Dt=(e,t,r)=>e<<32-r|t>>>r,He=(e,t,r)=>e>>>r|t<<32-r,Oe=(e,t,r)=>e<<32-r|t>>>r,Qe=(e,t,r)=>e<<64-r|t>>>r-32,Je=(e,t,r)=>e>>>r-32|t<<64-r;function se(e,t,r,n){let o=(t>>>0)+(n>>>0);return{h:e+r+(o/2**32|0)|0,l:o|0}}var Kn=(e,t,r)=>(e>>>0)+(t>>>0)+(r>>>0),Dn=(e,t,r,n)=>t+r+n+(e/2**32|0)|0,Zn=(e,t,r,n)=>(e>>>0)+(t>>>0)+(r>>>0)+(n>>>0),jn=(e,t,r,n,o)=>t+r+n+o+(e/2**32|0)|0,kn=(e,t,r,n,o)=>(e>>>0)+(t>>>0)+(r>>>0)+(n>>>0)+(o>>>0),Gn=(e,t,r,n,o,f)=>t+r+n+o+f+(e/2**32|0)|0;var Jr=Uint32Array.from([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),me=new Uint32Array(64),lt=class extends Pe{constructor(t=32){super(64,t,8,!1),this.A=ue[0]|0,this.B=ue[1]|0,this.C=ue[2]|0,this.D=ue[3]|0,this.E=ue[4]|0,this.F=ue[5]|0,this.G=ue[6]|0,this.H=ue[7]|0}get(){let{A:t,B:r,C:n,D:o,E:f,F:c,G:i,H:s}=this;return[t,r,n,o,f,c,i,s]}set(t,r,n,o,f,c,i,s){this.A=t|0,this.B=r|0,this.C=n|0,this.D=o|0,this.E=f|0,this.F=c|0,this.G=i|0,this.H=s|0}process(t,r){for(let u=0;u<16;u++,r+=4)me[u]=t.getUint32(r,!1);for(let u=16;u<64;u++){let x=me[u-15],l=me[u-2],y=te(x,7)^te(x,18)^x>>>3,g=te(l,17)^te(l,19)^l>>>10;me[u]=g+me[u-7]+y+me[u-16]|0}let{A:n,B:o,C:f,D:c,E:i,F:s,G:a,H:d}=this;for(let u=0;u<64;u++){let x=te(i,6)^te(i,11)^te(i,25),l=d+x+Rn(i,s,a)+Jr[u]+me[u]|0,g=(te(n,2)^te(n,13)^te(n,22))+qn(n,o,f)|0;d=a,a=s,s=i,i=c+l|0,c=f,f=o,o=n,n=l+g|0}n=n+this.A|0,o=o+this.B|0,f=f+this.C|0,c=c+this.D|0,i=i+this.E|0,s=s+this.F|0,a=a+this.G|0,d=d+this.H|0,this.set(n,o,f,c,i,s,a,d)}roundClean(){ee(me)}destroy(){this.set(0,0,0,0,0,0,0,0),ee(this.buffer)}};var zn=Vn(["0x428a2f98d728ae22","0x7137449123ef65cd","0xb5c0fbcfec4d3b2f","0xe9b5dba58189dbbc","0x3956c25bf348b538","0x59f111f1b605d019","0x923f82a4af194f9b","0xab1c5ed5da6d8118","0xd807aa98a3030242","0x12835b0145706fbe","0x243185be4ee4b28c","0x550c7dc3d5ffb4e2","0x72be5d74f27b896f","0x80deb1fe3b1696b1","0x9bdc06a725c71235","0xc19bf174cf692694","0xe49b69c19ef14ad2","0xefbe4786384f25e3","0x0fc19dc68b8cd5b5","0x240ca1cc77ac9c65","0x2de92c6f592b0275","0x4a7484aa6ea6e483","0x5cb0a9dcbd41fbd4","0x76f988da831153b5","0x983e5152ee66dfab","0xa831c66d2db43210","0xb00327c898fb213f","0xbf597fc7beef0ee4","0xc6e00bf33da88fc2","0xd5a79147930aa725","0x06ca6351e003826f","0x142929670a0e6e70","0x27b70a8546d22ffc","0x2e1b21385c26c926","0x4d2c6dfc5ac42aed","0x53380d139d95b3df","0x650a73548baf63de","0x766a0abb3c77b2a8","0x81c2c92e47edaee6","0x92722c851482353b","0xa2bfe8a14cf10364","0xa81a664bbc423001","0xc24b8b70d0f89791","0xc76c51a30654be30","0xd192e819d6ef5218","0xd69906245565a910","0xf40e35855771202a","0x106aa07032bbd1b8","0x19a4c116b8d2d0c8","0x1e376c085141ab53","0x2748774cdf8eeb99","0x34b0bcb5e19b48a8","0x391c0cb3c5c95a63","0x4ed8aa4ae3418acb","0x5b9cca4f7763e373","0x682e6ff3d6b2b8a3","0x748f82ee5defb2fc","0x78a5636f43172f60","0x84c87814a1f0ab72","0x8cc702081a6439ec","0x90befffa23631e28","0xa4506cebde82bde9","0xbef9a3f7b2c67915","0xc67178f2e372532b","0xca273eceea26619c","0xd186b8c721c0c207","0xeada7dd6cde0eb1e","0xf57d4f7fee6ed178","0x06f067aa72176fba","0x0a637dc5a2c898a6","0x113f9804bef90dae","0x1b710b35131c471b","0x28db77f523047d84","0x32caab7b40c72493","0x3c9ebe0a15c9bebc","0x431d67c49c100d4c","0x4cc5d4becb3e42b6","0x597f299cfc657e2a","0x5fcb6fab3ad6faec","0x6c44198c4a475817"].map(e=>BigInt(e))),Fr=zn[0],e0=zn[1],Ee=new Uint32Array(80),Be=new Uint32Array(80),bt=class extends Pe{constructor(t=64){super(128,t,16,!1),this.Ah=j[0]|0,this.Al=j[1]|0,this.Bh=j[2]|0,this.Bl=j[3]|0,this.Ch=j[4]|0,this.Cl=j[5]|0,this.Dh=j[6]|0,this.Dl=j[7]|0,this.Eh=j[8]|0,this.El=j[9]|0,this.Fh=j[10]|0,this.Fl=j[11]|0,this.Gh=j[12]|0,this.Gl=j[13]|0,this.Hh=j[14]|0,this.Hl=j[15]|0}get(){let{Ah:t,Al:r,Bh:n,Bl:o,Ch:f,Cl:c,Dh:i,Dl:s,Eh:a,El:d,Fh:u,Fl:x,Gh:l,Gl:y,Hh:g,Hl:A}=this;return[t,r,n,o,f,c,i,s,a,d,u,x,l,y,g,A]}set(t,r,n,o,f,c,i,s,a,d,u,x,l,y,g,A){this.Ah=t|0,this.Al=r|0,this.Bh=n|0,this.Bl=o|0,this.Ch=f|0,this.Cl=c|0,this.Dh=i|0,this.Dl=s|0,this.Eh=a|0,this.El=d|0,this.Fh=u|0,this.Fl=x|0,this.Gh=l|0,this.Gl=y|0,this.Hh=g|0,this.Hl=A|0}process(t,r){for(let B=0;B<16;B++,r+=4)Ee[B]=t.getUint32(r),Be[B]=t.getUint32(r+=4);for(let B=16;B<80;B++){let C=Ee[B-15]|0,M=Be[B-15]|0,Q=He(C,M,1)^He(C,M,8)^Kt(C,M,7),fe=Oe(C,M,1)^Oe(C,M,8)^Dt(C,M,7),D=Ee[B-2]|0,I=Be[B-2]|0,ae=He(D,I,19)^Qe(D,I,61)^Kt(D,I,6),J=Oe(D,I,19)^Je(D,I,61)^Dt(D,I,6),H=Zn(fe,J,Be[B-7],Be[B-16]),p=jn(H,Q,ae,Ee[B-7],Ee[B-16]);Ee[B]=p|0,Be[B]=H|0}let{Ah:n,Al:o,Bh:f,Bl:c,Ch:i,Cl:s,Dh:a,Dl:d,Eh:u,El:x,Fh:l,Fl:y,Gh:g,Gl:A,Hh:L,Hl:T}=this;for(let B=0;B<80;B++){let C=He(u,x,14)^He(u,x,18)^Qe(u,x,41),M=Oe(u,x,14)^Oe(u,x,18)^Je(u,x,41),Q=u&l^~u&g,fe=x&y^~x&A,D=kn(T,M,fe,e0[B],Be[B]),I=Gn(D,L,C,Q,Fr[B],Ee[B]),ae=D|0,J=He(n,o,28)^Qe(n,o,34)^Qe(n,o,39),H=Oe(n,o,28)^Je(n,o,34)^Je(n,o,39),p=n&f^n&i^f&i,h=o&c^o&s^c&s;L=g|0,T=A|0,g=l|0,A=y|0,l=u|0,y=x|0,{h:u,l:x}=se(a|0,d|0,I|0,ae|0),a=i|0,d=s|0,i=f|0,s=c|0,f=n|0,c=o|0;let b=Kn(ae,H,h);n=Dn(b,I,J,p),o=b|0}({h:n,l:o}=se(this.Ah|0,this.Al|0,n|0,o|0)),{h:f,l:c}=se(this.Bh|0,this.Bl|0,f|0,c|0),{h:i,l:s}=se(this.Ch|0,this.Cl|0,i|0,s|0),{h:a,l:d}=se(this.Dh|0,this.Dl|0,a|0,d|0),{h:u,l:x}=se(this.Eh|0,this.El|0,u|0,x|0),{h:l,l:y}=se(this.Fh|0,this.Fl|0,l|0,y|0),{h:g,l:A}=se(this.Gh|0,this.Gl|0,g|0,A|0),{h:L,l:T}=se(this.Hh|0,this.Hl|0,L|0,T|0),this.set(n,o,f,c,i,s,a,d,u,x,l,y,g,A,L,T)}roundClean(){ee(Ee,Be)}destroy(){ee(this.buffer),this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)}},Zt=class extends bt{constructor(){super(48),this.Ah=Z[0]|0,this.Al=Z[1]|0,this.Bh=Z[2]|0,this.Bl=Z[3]|0,this.Ch=Z[4]|0,this.Cl=Z[5]|0,this.Dh=Z[6]|0,this.Dl=Z[7]|0,this.Eh=Z[8]|0,this.El=Z[9]|0,this.Fh=Z[10]|0,this.Fl=Z[11]|0,this.Gh=Z[12]|0,this.Gl=Z[13]|0,this.Hh=Z[14]|0,this.Hl=Z[15]|0}};var ht=ct(()=>new lt);var Wn=ct(()=>new bt),$n=ct(()=>new Zt);var pt=class extends qe{constructor(t,r){super(),this.finished=!1,this.destroyed=!1,Se(t);let n=ge(r);if(this.iHash=t.create(),typeof this.iHash.update!="function")throw new Error("Expected instance of class which extends utils.Hash");this.blockLen=this.iHash.blockLen,this.outputLen=this.iHash.outputLen;let o=this.blockLen,f=new Uint8Array(o);f.set(n.length>o?t.create().update(n).digest():n);for(let c=0;c<f.length;c++)f[c]^=54;this.iHash.update(f),this.oHash=t.create();for(let c=0;c<f.length;c++)f[c]^=106;this.oHash.update(f),ee(f)}update(t){return Me(this),this.iHash.update(t),this}digestInto(t){Me(this),F(t,this.outputLen),this.finished=!0,this.iHash.digestInto(t),this.oHash.update(t),this.oHash.digestInto(t),this.destroy()}digest(){let t=new Uint8Array(this.oHash.outputLen);return this.digestInto(t),t}_cloneInto(t){t||(t=Object.create(Object.getPrototypeOf(this),{}));let{oHash:r,iHash:n,finished:o,destroyed:f,blockLen:c,outputLen:i}=this;return t=t,t.finished=o,t.destroyed=f,t.blockLen=c,t.outputLen=i,t.oHash=r._cloneInto(t.oHash),t.iHash=n._cloneInto(t.iHash),t}clone(){return this._cloneInto()}destroy(){this.destroyed=!0,this.oHash.destroy(),this.iHash.destroy()}},Ke=(e,t,r)=>new pt(e,t).update(r).digest();Ke.create=(e,t)=>new pt(e,t);var De=BigInt(0),Te=BigInt(1);function Fe(e,t){let r=t.negate();return e?r:t}function yt(e,t){let r=xt(e.Fp,t.map(n=>n.Z));return t.map((n,o)=>e.fromAffine(n.toAffine(r[o])))}function Qn(e,t){if(!Number.isSafeInteger(e)||e<=0||e>t)throw new Error("invalid window size, expected [1.."+t+"], got W="+e)}function jt(e,t){Qn(e,t);let r=Math.ceil(t/e)+1,n=2**(e-1),o=2**e,f=we(e),c=BigInt(e);return{windows:r,windowSize:n,mask:f,maxNumber:o,shiftBy:c}}function Yn(e,t,r){let{windowSize:n,mask:o,maxNumber:f,shiftBy:c}=r,i=Number(e&o),s=e>>c;i>n&&(i-=f,s+=Te);let a=t*n,d=a+Math.abs(i)-1,u=i===0,x=i<0,l=t%2!==0;return{nextN:s,offset:d,isZero:u,isNeg:x,isNegF:l,offsetF:a}}function t0(e,t){if(!Array.isArray(e))throw new Error("array expected");e.forEach((r,n)=>{if(!(r instanceof t))throw new Error("invalid point at index "+n)})}function n0(e,t){if(!Array.isArray(e))throw new Error("array of scalars expected");e.forEach((r,n)=>{if(!t.isValid(r))throw new Error("invalid scalar at index "+n)})}var kt=new WeakMap,Jn=new WeakMap;function Gt(e){return Jn.get(e)||1}function Xn(e){if(e!==De)throw new Error("invalid wNAF")}var gt=class{constructor(t,r){this.BASE=t.BASE,this.ZERO=t.ZERO,this.Fn=t.Fn,this.bits=r}_unsafeLadder(t,r,n=this.ZERO){let o=t;for(;r>De;)r&Te&&(n=n.add(o)),o=o.double(),r>>=Te;return n}precomputeWindow(t,r){let{windows:n,windowSize:o}=jt(r,this.bits),f=[],c=t,i=c;for(let s=0;s<n;s++){i=c,f.push(i);for(let a=1;a<o;a++)i=i.add(c),f.push(i);c=i.double()}return f}wNAF(t,r,n){if(!this.Fn.isValid(n))throw new Error("invalid scalar");let o=this.ZERO,f=this.BASE,c=jt(t,this.bits);for(let i=0;i<c.windows;i++){let{nextN:s,offset:a,isZero:d,isNeg:u,isNegF:x,offsetF:l}=Yn(n,i,c);n=s,d?f=f.add(Fe(x,r[l])):o=o.add(Fe(u,r[a]))}return Xn(n),{p:o,f}}wNAFUnsafe(t,r,n,o=this.ZERO){let f=jt(t,this.bits);for(let c=0;c<f.windows&&n!==De;c++){let{nextN:i,offset:s,isZero:a,isNeg:d}=Yn(n,c,f);if(n=i,!a){let u=r[s];o=o.add(d?u.negate():u)}}return Xn(n),o}getPrecomputes(t,r,n){let o=kt.get(r);return o||(o=this.precomputeWindow(r,t),t!==1&&(typeof n=="function"&&(o=n(o)),kt.set(r,o))),o}cached(t,r,n){let o=Gt(t);return this.wNAF(o,this.getPrecomputes(o,t,n),r)}unsafe(t,r,n,o){let f=Gt(t);return f===1?this._unsafeLadder(t,r,o):this.wNAFUnsafe(f,this.getPrecomputes(f,t,n),r,o)}createCache(t,r){Qn(r,this.bits),Jn.set(t,r),kt.delete(t)}hasCache(t){return Gt(t)!==1}};function Fn(e,t,r,n){let o=t,f=e.ZERO,c=e.ZERO;for(;r>De||n>De;)r&Te&&(f=f.add(o)),n&Te&&(c=c.add(o)),o=o.double(),r>>=Te,n>>=Te;return{p1:f,p2:c}}function er(e,t,r,n){t0(r,e),n0(n,t);let o=r.length,f=n.length;if(o!==f)throw new Error("arrays of points and scalars must have equal length");let c=e.ZERO,i=at(BigInt(o)),s=1;i>12?s=i-3:i>4?s=i-2:i>0&&(s=2);let a=we(s),d=new Array(Number(a)+1).fill(c),u=Math.floor((t.BITS-1)/s)*s,x=c;for(let l=u;l>=0;l-=s){d.fill(c);for(let g=0;g<f;g++){let A=n[g],L=Number(A>>BigInt(l)&a);d[L]=d[L].add(r[g])}let y=c;for(let g=d.length-1,A=c;g>0;g--)A=A.add(d[g]),y=y.add(A);if(x=x.add(y),l!==0)for(let g=0;g<s;g++)x=x.double()}return x}function Pn(e,t,r){if(t){if(t.ORDER!==e)throw new Error("Field.ORDER must match order: Fp == p, Fn == n");return Mt(t),t}else return ce(e,{isLE:r})}function tr(e,t,r={},n){if(n===void 0&&(n=e==="edwards"),!t||typeof t!="object")throw new Error(`expected valid ${e} CURVE object`);for(let s of["p","n","h"]){let a=t[s];if(!(typeof a=="bigint"&&a>De))throw new Error(`CURVE.${s} must be positive bigint`)}let o=Pn(t.p,r.Fp,n),f=Pn(t.n,r.Fn,n),i=["Gx","Gy","a",e==="weierstrass"?"b":"d"];for(let s of i)if(!o.isValid(t[s]))throw new Error(`CURVE.${s} must be valid field element of CURVE.Fp`);return t=Object.freeze(Object.assign({},t)),{CURVE:t,Fp:o,Fn:f}}var nr=(e,t)=>(e+(e>=0?t:-t)/rr)/t;function r0(e,t,r){let[[n,o],[f,c]]=t,i=nr(c*e,r),s=nr(-o*e,r),a=e-i*n-s*f,d=-i*o-s*c,u=a<be,x=d<be;u&&(a=-a),x&&(d=-d);let l=we(Math.ceil(at(r)/2))+je;if(a<be||a>=l||d<be||d>=l)throw new Error("splitScalar (endomorphism): failed, k="+e);return{k1neg:u,k1:a,k2neg:x,k2:d}}function Wt(e){if(!["compact","recovered","der"].includes(e))throw new Error('Signature format must be "compact", "recovered", or "der"');return e}function zt(e,t){let r={};for(let n of Object.keys(t))r[n]=e[n]===void 0?t[n]:e[n];return $e(r.lowS,"lowS"),$e(r.prehash,"prehash"),r.format!==void 0&&Wt(r.format),r}var $t=class extends Error{constructor(t=""){super(t)}},le={Err:$t,_tlv:{encode:(e,t)=>{let{Err:r}=le;if(e<0||e>256)throw new r("tlv.encode: wrong tag");if(t.length&1)throw new r("tlv.encode: unpadded data");let n=t.length/2,o=Ye(n);if(o.length/2&128)throw new r("tlv.encode: long form length too big");let f=n>127?Ye(o.length/2|128):"";return Ye(e)+f+o+t},decode(e,t){let{Err:r}=le,n=0;if(e<0||e>256)throw new r("tlv.encode: wrong tag");if(t.length<2||t[n++]!==e)throw new r("tlv.decode: wrong tlv");let o=t[n++],f=!!(o&128),c=0;if(!f)c=o;else{let s=o&127;if(!s)throw new r("tlv.decode(long): indefinite length not supported");if(s>4)throw new r("tlv.decode(long): byte length is too big");let a=t.subarray(n,n+s);if(a.length!==s)throw new r("tlv.decode: length bytes not complete");if(a[0]===0)throw new r("tlv.decode(long): zero leftmost byte");for(let d of a)c=c<<8|d;if(n+=s,c<128)throw new r("tlv.decode(long): not minimal encoding")}let i=t.subarray(n,n+c);if(i.length!==c)throw new r("tlv.decode: wrong value length");return{v:i,l:t.subarray(n+c)}}},_int:{encode(e){let{Err:t}=le;if(e<be)throw new t("integer: negative integers are not allowed");let r=Ye(e);if(Number.parseInt(r[0],16)&8&&(r="00"+r),r.length&1)throw new t("unexpected DER parsing assertion: unpadded hex");return r},decode(e){let{Err:t}=le;if(e[0]&128)throw new t("invalid signature integer: negative");if(e[0]===0&&!(e[1]&128))throw new t("invalid signature integer: unnecessary leading zero");return Ve(e)}},toSig(e){let{Err:t,_int:r,_tlv:n}=le,o=G("signature",e),{v:f,l:c}=n.decode(48,o);if(c.length)throw new t("invalid signature: left bytes after parsing");let{v:i,l:s}=n.decode(2,f),{v:a,l:d}=n.decode(2,s);if(d.length)throw new t("invalid signature: left bytes after parsing");return{r:r.decode(i),s:r.decode(a)}},hexFromSig(e){let{_tlv:t,_int:r}=le,n=t.encode(2,r.encode(e.r)),o=t.encode(2,r.encode(e.s)),f=n+o;return t.encode(48,f)}},be=BigInt(0),je=BigInt(1),rr=BigInt(2),wt=BigInt(3),o0=BigInt(4);function Ze(e,t){let{BYTES:r}=e,n;if(typeof t=="bigint")n=t;else{let o=G("private key",t);try{n=e.fromBytes(o)}catch{throw new Error(`invalid private key: expected ui8a of size ${r}, got ${typeof t}`)}}if(!e.isValidNot0(n))throw new Error("invalid private key: out of range [1..N-1]");return n}function f0(e,t={}){let r=tr("weierstrass",e,t),{Fp:n,Fn:o}=r,f=r.CURVE,{h:c,n:i}=f;Xe(t,{},{allowInfinityPoint:"boolean",clearCofactor:"function",isTorsionFree:"function",fromBytes:"function",toBytes:"function",endo:"object",wrapPrivateKey:"boolean"});let{endo:s}=t;if(s&&(!n.is0(f.a)||typeof s.beta!="bigint"||!Array.isArray(s.basises)))throw new Error('invalid endo: expected "beta": bigint and "basises": array');let a=fr(n,o);function d(){if(!n.isOdd)throw new Error("compression is not supported: Field does not have .isOdd()")}function u(H,p,h){let{x:b,y:w}=p.toAffine(),m=n.toBytes(b);if($e(h,"isCompressed"),h){d();let _=!n.isOdd(w);return $(or(_),m)}else return $(Uint8Array.of(4),m,n.toBytes(w))}function x(H){ye(H,void 0,"Point");let{publicKey:p,publicKeyUncompressed:h}=a,b=H.length,w=H[0],m=H.subarray(1);if(b===p&&(w===2||w===3)){let _=n.fromBytes(m);if(!n.isValid(_))throw new Error("bad point: is not on curve, wrong x");let v=g(_),E;try{E=n.sqrt(v)}catch(V){let N=V instanceof Error?": "+V.message:"";throw new Error("bad point: is not on curve, sqrt error"+N)}d();let S=n.isOdd(E);return(w&1)===1!==S&&(E=n.neg(E)),{x:_,y:E}}else if(b===h&&w===4){let _=n.BYTES,v=n.fromBytes(m.subarray(0,_)),E=n.fromBytes(m.subarray(_,_*2));if(!A(v,E))throw new Error("bad point: is not on curve");return{x:v,y:E}}else throw new Error(`bad point: got length ${b}, expected compressed=${p} or uncompressed=${h}`)}let l=t.toBytes||u,y=t.fromBytes||x;function g(H){let p=n.sqr(H),h=n.mul(p,H);return n.add(n.add(h,n.mul(H,f.a)),f.b)}function A(H,p){let h=n.sqr(p),b=g(H);return n.eql(h,b)}if(!A(f.Gx,f.Gy))throw new Error("bad curve params: generator point");let L=n.mul(n.pow(f.a,wt),o0),T=n.mul(n.sqr(f.b),BigInt(27));if(n.is0(n.add(L,T)))throw new Error("bad curve params: a or b");function B(H,p,h=!1){if(!n.isValid(p)||h&&n.is0(p))throw new Error(`bad point coordinate ${H}`);return p}function C(H){if(!(H instanceof I))throw new Error("ProjectivePoint expected")}function M(H){if(!s||!s.basises)throw new Error("no endo");return r0(H,s.basises,o.ORDER)}let Q=Rt((H,p)=>{let{X:h,Y:b,Z:w}=H;if(n.eql(w,n.ONE))return{x:h,y:b};let m=H.is0();p==null&&(p=m?n.ONE:n.inv(w));let _=n.mul(h,p),v=n.mul(b,p),E=n.mul(w,p);if(m)return{x:n.ZERO,y:n.ZERO};if(!n.eql(E,n.ONE))throw new Error("invZ was invalid");return{x:_,y:v}}),fe=Rt(H=>{if(H.is0()){if(t.allowInfinityPoint&&!n.is0(H.Y))return;throw new Error("bad point: ZERO")}let{x:p,y:h}=H.toAffine();if(!n.isValid(p)||!n.isValid(h))throw new Error("bad point: x or y not field elements");if(!A(p,h))throw new Error("bad point: equation left != right");if(!H.isTorsionFree())throw new Error("bad point: not in prime-order subgroup");return!0});function D(H,p,h,b,w){return h=new I(n.mul(h.X,H),h.Y,h.Z),p=Fe(b,p),h=Fe(w,h),p.add(h)}class I{constructor(p,h,b){this.X=B("x",p),this.Y=B("y",h,!0),this.Z=B("z",b),Object.freeze(this)}static CURVE(){return f}static fromAffine(p){let{x:h,y:b}=p||{};if(!p||!n.isValid(h)||!n.isValid(b))throw new Error("invalid affine point");if(p instanceof I)throw new Error("projective point not allowed");return n.is0(h)&&n.is0(b)?I.ZERO:new I(h,b,n.ONE)}static fromBytes(p){let h=I.fromAffine(y(ye(p,void 0,"point")));return h.assertValidity(),h}static fromHex(p){return I.fromBytes(G("pointHex",p))}get x(){return this.toAffine().x}get y(){return this.toAffine().y}precompute(p=8,h=!0){return J.createCache(this,p),h||this.multiply(wt),this}assertValidity(){fe(this)}hasEvenY(){let{y:p}=this.toAffine();if(!n.isOdd)throw new Error("Field doesn't support isOdd");return!n.isOdd(p)}equals(p){C(p);let{X:h,Y:b,Z:w}=this,{X:m,Y:_,Z:v}=p,E=n.eql(n.mul(h,v),n.mul(m,w)),S=n.eql(n.mul(b,v),n.mul(_,w));return E&&S}negate(){return new I(this.X,n.neg(this.Y),this.Z)}double(){let{a:p,b:h}=f,b=n.mul(h,wt),{X:w,Y:m,Z:_}=this,v=n.ZERO,E=n.ZERO,S=n.ZERO,U=n.mul(w,w),V=n.mul(m,m),N=n.mul(_,_),O=n.mul(w,m);return O=n.add(O,O),S=n.mul(w,_),S=n.add(S,S),v=n.mul(p,S),E=n.mul(b,N),E=n.add(v,E),v=n.sub(V,E),E=n.add(V,E),E=n.mul(v,E),v=n.mul(O,v),S=n.mul(b,S),N=n.mul(p,N),O=n.sub(U,N),O=n.mul(p,O),O=n.add(O,S),S=n.add(U,U),U=n.add(S,U),U=n.add(U,N),U=n.mul(U,O),E=n.add(E,U),N=n.mul(m,_),N=n.add(N,N),U=n.mul(N,O),v=n.sub(v,U),S=n.mul(N,V),S=n.add(S,S),S=n.add(S,S),new I(v,E,S)}add(p){C(p);let{X:h,Y:b,Z:w}=this,{X:m,Y:_,Z:v}=p,E=n.ZERO,S=n.ZERO,U=n.ZERO,V=f.a,N=n.mul(f.b,wt),O=n.mul(h,m),R=n.mul(b,_),K=n.mul(w,v),Y=n.add(h,b),q=n.add(m,_);Y=n.mul(Y,q),q=n.add(O,R),Y=n.sub(Y,q),q=n.add(h,w);let k=n.add(m,v);return q=n.mul(q,k),k=n.add(O,K),q=n.sub(q,k),k=n.add(b,w),E=n.add(_,v),k=n.mul(k,E),E=n.add(R,K),k=n.sub(k,E),U=n.mul(V,q),E=n.mul(N,K),U=n.add(E,U),E=n.sub(R,U),U=n.add(R,U),S=n.mul(E,U),R=n.add(O,O),R=n.add(R,O),K=n.mul(V,K),q=n.mul(N,q),R=n.add(R,K),K=n.sub(O,K),K=n.mul(V,K),q=n.add(q,K),O=n.mul(R,q),S=n.add(S,O),O=n.mul(k,q),E=n.mul(Y,E),E=n.sub(E,O),O=n.mul(Y,R),U=n.mul(k,U),U=n.add(U,O),new I(E,S,U)}subtract(p){return this.add(p.negate())}is0(){return this.equals(I.ZERO)}multiply(p){let{endo:h}=t;if(!o.isValidNot0(p))throw new Error("invalid scalar: out of range");let b,w,m=_=>J.cached(this,_,v=>yt(I,v));if(h){let{k1neg:_,k1:v,k2neg:E,k2:S}=M(p),{p:U,f:V}=m(v),{p:N,f:O}=m(S);w=V.add(O),b=D(h.beta,U,N,_,E)}else{let{p:_,f:v}=m(p);b=_,w=v}return yt(I,[b,w])[0]}multiplyUnsafe(p){let{endo:h}=t,b=this;if(!o.isValid(p))throw new Error("invalid scalar: out of range");if(p===be||b.is0())return I.ZERO;if(p===je)return b;if(J.hasCache(this))return this.multiply(p);if(h){let{k1neg:w,k1:m,k2neg:_,k2:v}=M(p),{p1:E,p2:S}=Fn(I,b,m,v);return D(h.beta,E,S,w,_)}else return J.unsafe(b,p)}multiplyAndAddUnsafe(p,h,b){let w=this.multiplyUnsafe(h).add(p.multiplyUnsafe(b));return w.is0()?void 0:w}toAffine(p){return Q(this,p)}isTorsionFree(){let{isTorsionFree:p}=t;return c===je?!0:p?p(I,this):J.unsafe(this,i).is0()}clearCofactor(){let{clearCofactor:p}=t;return c===je?this:p?p(I,this):this.multiplyUnsafe(c)}isSmallOrder(){return this.multiplyUnsafe(c).is0()}toBytes(p=!0){return $e(p,"isCompressed"),this.assertValidity(),l(I,this,p)}toHex(p=!0){return de(this.toBytes(p))}toString(){return`<Point ${this.is0()?"ZERO":this.toHex()}>`}get px(){return this.X}get py(){return this.X}get pz(){return this.Z}toRawBytes(p=!0){return this.toBytes(p)}_setWindowSize(p){this.precompute(p)}static normalizeZ(p){return yt(I,p)}static msm(p,h){return er(I,o,p,h)}static fromPrivateKey(p){return I.BASE.multiply(Ze(o,p))}}I.BASE=new I(f.Gx,f.Gy,n.ONE),I.ZERO=new I(n.ZERO,n.ONE,n.ZERO),I.Fp=n,I.Fn=o;let ae=o.BITS,J=new gt(I,t.endo?Math.ceil(ae/2):ae);return I.BASE.precompute(8),I}function or(e){return Uint8Array.of(e?2:3)}function fr(e,t){return{secretKey:t.BYTES,publicKey:1+e.BYTES,publicKeyUncompressed:1+2*e.BYTES,publicKeyHasPrefix:!0,signature:2*t.BYTES}}function c0(e,t={}){let{Fn:r}=e,n=t.randomBytes||st,o=Object.assign(fr(e.Fp,r),{seed:Vt(r.ORDER)});function f(l){try{return!!Ze(r,l)}catch{return!1}}function c(l,y){let{publicKey:g,publicKeyUncompressed:A}=o;try{let L=l.length;return y===!0&&L!==g||y===!1&&L!==A?!1:!!e.fromBytes(l)}catch{return!1}}function i(l=n(o.seed)){return Nn(ye(l,o.seed,"seed"),r.ORDER)}function s(l,y=!0){return e.BASE.multiply(Ze(r,l)).toBytes(y)}function a(l){let y=i(l);return{secretKey:y,publicKey:s(y)}}function d(l){if(typeof l=="bigint")return!1;if(l instanceof e)return!0;let{secretKey:y,publicKey:g,publicKeyUncompressed:A}=o;if(r.allowedLengths||y===g)return;let L=G("key",l).length;return L===g||L===A}function u(l,y,g=!0){if(d(l)===!0)throw new Error("first arg must be private key");if(d(y)===!1)throw new Error("second arg must be public key");let A=Ze(r,l);return e.fromHex(y).multiply(A).toBytes(g)}return Object.freeze({getPublicKey:s,getSharedSecret:u,keygen:a,Point:e,utils:{isValidSecretKey:f,isValidPublicKey:c,randomSecretKey:i,isValidPrivateKey:f,randomPrivateKey:i,normPrivateKeyToScalar:l=>Ze(r,l),precompute(l=8,y=e.BASE){return y.precompute(l,!1)}},lengths:o})}function s0(e,t,r={}){Se(t),Xe(r,{},{hmac:"function",lowS:"boolean",randomBytes:"function",bits2int:"function",bits2int_modN:"function"});let n=r.randomBytes||st,o=r.hmac||((h,...b)=>Ke(t,h,$(...b))),{Fp:f,Fn:c}=e,{ORDER:i,BITS:s}=c,{keygen:a,getPublicKey:d,getSharedSecret:u,utils:x,lengths:l}=c0(e,r),y={prehash:!1,lowS:typeof r.lowS=="boolean"?r.lowS:!1,format:void 0,extraEntropy:!1},g="compact";function A(h){let b=i>>je;return h>b}function L(h,b){if(!c.isValidNot0(b))throw new Error(`invalid signature ${h}: out of range 1..Point.Fn.ORDER`);return b}function T(h,b){Wt(b);let w=l.signature,m=b==="compact"?w:b==="recovered"?w+1:void 0;return ye(h,m,`${b} signature`)}class B{constructor(b,w,m){this.r=L("r",b),this.s=L("s",w),m!=null&&(this.recovery=m),Object.freeze(this)}static fromBytes(b,w=g){T(b,w);let m;if(w==="der"){let{r:S,s:U}=le.toSig(ye(b));return new B(S,U)}w==="recovered"&&(m=b[0],w="compact",b=b.subarray(1));let _=c.BYTES,v=b.subarray(0,_),E=b.subarray(_,_*2);return new B(c.fromBytes(v),c.fromBytes(E),m)}static fromHex(b,w){return this.fromBytes(Ue(b),w)}addRecoveryBit(b){return new B(this.r,this.s,b)}recoverPublicKey(b){let w=f.ORDER,{r:m,s:_,recovery:v}=this;if(v==null||![0,1,2,3].includes(v))throw new Error("recovery id invalid");if(i*rr<w&&v>1)throw new Error("recovery id is ambiguous for h>1 curve");let S=v===2||v===3?m+i:m;if(!f.isValid(S))throw new Error("recovery id 2 or 3 invalid");let U=f.toBytes(S),V=e.fromBytes($(or((v&1)===0),U)),N=c.inv(S),O=M(G("msgHash",b)),R=c.create(-O*N),K=c.create(_*N),Y=e.BASE.multiplyUnsafe(R).add(V.multiplyUnsafe(K));if(Y.is0())throw new Error("point at infinify");return Y.assertValidity(),Y}hasHighS(){return A(this.s)}toBytes(b=g){if(Wt(b),b==="der")return Ue(le.hexFromSig(this));let w=c.toBytes(this.r),m=c.toBytes(this.s);if(b==="recovered"){if(this.recovery==null)throw new Error("recovery bit must be present");return $(Uint8Array.of(this.recovery),w,m)}return $(w,m)}toHex(b){return de(this.toBytes(b))}assertValidity(){}static fromCompact(b){return B.fromBytes(G("sig",b),"compact")}static fromDER(b){return B.fromBytes(G("sig",b),"der")}normalizeS(){return this.hasHighS()?new B(this.r,c.neg(this.s),this.recovery):this}toDERRawBytes(){return this.toBytes("der")}toDERHex(){return de(this.toBytes("der"))}toCompactRawBytes(){return this.toBytes("compact")}toCompactHex(){return de(this.toBytes("compact"))}}let C=r.bits2int||function(b){if(b.length>8192)throw new Error("input is too large");let w=Ve(b),m=b.length*8-s;return m>0?w>>BigInt(m):w},M=r.bits2int_modN||function(b){return c.create(C(b))},Q=we(s);function fe(h){return Bn("num < 2^"+s,h,be,Q),c.toBytes(h)}function D(h,b){return ye(h,void 0,"message"),b?ye(t(h),void 0,"prehashed message"):h}function I(h,b,w){if(["recovered","canonical"].some(R=>R in w))throw new Error("sign() legacy options not supported");let{lowS:m,prehash:_,extraEntropy:v}=zt(w,y);h=D(h,_);let E=M(h),S=Ze(c,b),U=[fe(S),fe(E)];if(v!=null&&v!==!1){let R=v===!0?n(l.secretKey):v;U.push(G("extraEntropy",R))}let V=$(...U),N=E;function O(R){let K=C(R);if(!c.isValidNot0(K))return;let Y=c.inv(K),q=e.BASE.multiply(K).toAffine(),k=c.create(q.x);if(k===be)return;let rt=c.create(Y*c.create(N+k*S));if(rt===be)return;let rn=(q.x===k?0:2)|Number(q.y&je),on=rt;return m&&A(rt)&&(on=c.neg(rt),rn^=1),new B(k,on,rn)}return{seed:V,k2sig:O}}function ae(h,b,w={}){h=G("message",h);let{seed:m,k2sig:_}=I(h,b,w);return vn(t.outputLen,c.BYTES,o)(m,_)}function J(h){let b,w=typeof h=="string"||Ie(h),m=!w&&h!==null&&typeof h=="object"&&typeof h.r=="bigint"&&typeof h.s=="bigint";if(!w&&!m)throw new Error("invalid signature, expected Uint8Array, hex string or Signature instance");if(m)b=new B(h.r,h.s);else if(w){try{b=B.fromBytes(G("sig",h),"der")}catch(_){if(!(_ instanceof le.Err))throw _}if(!b)try{b=B.fromBytes(G("sig",h),"compact")}catch{return!1}}return b||!1}function H(h,b,w,m={}){let{lowS:_,prehash:v,format:E}=zt(m,y);if(w=G("publicKey",w),b=D(G("message",b),v),"strict"in m)throw new Error("options.strict was renamed to lowS");let S=E===void 0?J(h):B.fromBytes(G("sig",h),E);if(S===!1)return!1;try{let U=e.fromBytes(w);if(_&&S.hasHighS())return!1;let{r:V,s:N}=S,O=M(b),R=c.inv(N),K=c.create(O*R),Y=c.create(V*R),q=e.BASE.multiplyUnsafe(K).add(U.multiplyUnsafe(Y));return q.is0()?!1:c.create(q.x)===V}catch{return!1}}function p(h,b,w={}){let{prehash:m}=zt(w,y);return b=D(b,m),B.fromBytes(h,"recovered").recoverPublicKey(b).toBytes()}return Object.freeze({keygen:a,getPublicKey:d,getSharedSecret:u,utils:x,lengths:l,Point:e,sign:ae,verify:H,recoverPublicKey:p,Signature:B,hash:t})}function i0(e){let t={a:e.a,b:e.b,p:e.Fp.ORDER,n:e.n,h:e.h,Gx:e.Gx,Gy:e.Gy},r=e.Fp,n=e.allowedPrivateKeyLengths?Array.from(new Set(e.allowedPrivateKeyLengths.map(c=>Math.ceil(c/2)))):void 0,o=ce(t.n,{BITS:e.nBitLength,allowedLengths:n,modFromBytes:e.wrapPrivateKey}),f={Fp:r,Fn:o,allowInfinityPoint:e.allowInfinityPoint,endo:e.endo,isTorsionFree:e.isTorsionFree,clearCofactor:e.clearCofactor,fromBytes:e.fromBytes,toBytes:e.toBytes};return{CURVE:t,curveOpts:f}}function a0(e){let{CURVE:t,curveOpts:r}=i0(e),n={hmac:e.hmac,randomBytes:e.randomBytes,lowS:e.lowS,bits2int:e.bits2int,bits2int_modN:e.bits2int_modN};return{CURVE:t,curveOpts:r,hash:e.hash,ecdsaOpts:n}}function x0(e,t){let r=t.Point;return Object.assign({},t,{ProjectivePoint:r,CURVE:Object.assign({},e,dt(r.Fn.ORDER,r.Fn.BITS))})}function cr(e){let{CURVE:t,curveOpts:r,hash:n,ecdsaOpts:o}=a0(e),f=f0(t,r),c=s0(f,n,o);return x0(e,c)}function mt(e,t){let r=n=>cr({...e,hash:n});return{...r(t),create:r}}var sr={p:BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff"),n:BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"),h:BigInt(1),a:BigInt("0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc"),b:BigInt("0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b"),Gx:BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"),Gy:BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")},ir={p:BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000ffffffff"),n:BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973"),h:BigInt(1),a:BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000fffffffc"),b:BigInt("0xb3312fa7e23ee7e4988e056be3f82d19181d9c6efe8141120314088f5013875ac656398d8a2ed19d2a85c8edd3ec2aef"),Gx:BigInt("0xaa87ca22be8b05378eb1c71ef320ad746e1d3b628ba79b9859f741e082542a385502f25dbf55296c3a545e3872760ab7"),Gy:BigInt("0x3617de4a96262c6f5d9e98bf9292dc29f8f41dbd289a147ce9da3113b5f0b8c00a60b1ce1d7e819d7a431d7c90ea0e5f")},ar={p:BigInt("0x1ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"),n:BigInt("0x01fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffa51868783bf2f966b7fcc0148f709a5d03bb5c9b8899c47aebb6fb71e91386409"),h:BigInt(1),a:BigInt("0x1fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffc"),b:BigInt("0x0051953eb9618e1c9a1f929a21a0b68540eea2da725b99b315f3b8b489918ef109e156193951ec7e937b1652c0bd3bb1bf073573df883d2c34f1ef451fd46b503f00"),Gx:BigInt("0x00c6858e06b70404e9cd9e3ecb662395b4429c648139053fb521f828af606b4d3dbaa14b5e77efe75928fe1dc127a2ffa8de3348b3c1856a429bf97e7e31c2e5bd66"),Gy:BigInt("0x011839296a789a3bc0045c8a5fb42c7d1bd998f54449579b446817afbd17273e662c97ee72995ef42640c550b9013fad0761353c7086a272c24088be94769fd16650")},d0=ce(sr.p),u0=ce(ir.p),l0=ce(ar.p);var xr=mt({...sr,Fp:d0,lowS:!1},ht);var wo=mt({...ir,Fp:u0,lowS:!1},$n);var mo=mt({...ar,Fp:l0,lowS:!1,allowedPrivateKeyLengths:[130,131,132]},Wn);var Et=xr;var Bt=ht;function b0(e,t,r){return Se(e),r===void 0&&(r=new Uint8Array(e.outputLen)),Ke(e,ge(r),ge(t))}var Yt=Uint8Array.from([0]),dr=Uint8Array.of();function h0(e,t,r,n=32){Se(e),_e(n);let o=e.outputLen;if(n>255*o)throw new Error("Length should be <= 255*HashLen");let f=Math.ceil(n/o);r===void 0&&(r=dr);let c=new Uint8Array(f*o),i=Ke.create(e,t),s=i._cloneInto(),a=new Uint8Array(i.outputLen);for(let d=0;d<f;d++)Yt[0]=d+1,s.update(d===0?dr:a).update(r).update(Yt).digestInto(a),c.set(a,o*d),i._cloneInto(s);return i.destroy(),s.destroy(),ee(a,Yt),c.slice(0,n)}var Xt=(e,t,r,n,o)=>h0(e,b0(e,t,r),n,o);function ur(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"}function p0(e){if(typeof e!="boolean")throw new Error(`boolean expected, not ${e}`)}function W(e,...t){if(!ur(e))throw new Error("Uint8Array expected");if(t.length>0&&!t.includes(e.length))throw new Error("Uint8Array expected of length "+t+", got length="+e.length)}function et(e,t=!0){if(e.destroyed)throw new Error("Hash instance has been destroyed");if(t&&e.finished)throw new Error("Hash#digest() has already been called")}function Pt(e,t){W(e);let r=t.outputLen;if(e.length<r)throw new Error("digestInto() expects output buffer of length at least "+r)}function lr(e){return new Uint8Array(e.buffer,e.byteOffset,e.byteLength)}function re(e){return new Uint32Array(e.buffer,e.byteOffset,Math.floor(e.byteLength/4))}function oe(...e){for(let t=0;t<e.length;t++)e[t].fill(0)}function ke(e){return new DataView(e.buffer,e.byteOffset,e.byteLength)}var g0=new Uint8Array(new Uint32Array([287454020]).buffer)[0]===68;function y0(e){if(typeof e!="string")throw new Error("string expected");return new Uint8Array(new TextEncoder().encode(e))}function Ge(e){if(typeof e=="string")e=y0(e);else if(ur(e))e=Ce(e);else throw new Error("Uint8Array expected, got "+typeof e);return e}function br(e,t){if(e.length!==t.length)return!1;let r=0;for(let n=0;n<e.length;n++)r|=e[n]^t[n];return r===0}var hr=(e,t)=>{function r(n,...o){if(W(n),!g0)throw new Error("Non little-endian hardware is not yet supported");if(e.nonceLength!==void 0){let d=o[0];if(!d)throw new Error("nonce / iv required");e.varSizeNonce?W(d):W(d,e.nonceLength)}let f=e.tagLength;f&&o[1]!==void 0&&W(o[1]);let c=t(n,...o),i=(d,u)=>{if(u!==void 0){if(d!==2)throw new Error("cipher output not supported");W(u)}},s=!1;return{encrypt(d,u){if(s)throw new Error("cannot encrypt() twice with same key + nonce");return s=!0,W(d),i(c.encrypt.length,u),c.encrypt(d,u)},decrypt(d,u){if(W(d),f&&d.length<f)throw new Error("invalid ciphertext length: smaller than tagLength="+f);return i(c.decrypt.length,u),c.decrypt(d,u)}}}return Object.assign(r,e),r};function pr(e,t,r=!0){if(t===void 0)return new Uint8Array(e);if(t.length!==e)throw new Error("invalid output length, expected "+e+", got: "+t.length);if(r&&!tt(t))throw new Error("invalid output, must be aligned");return t}function vt(e,t,r,n){if(typeof e.setBigUint64=="function")return e.setBigUint64(t,r,n);let o=BigInt(32),f=BigInt(4294967295),c=Number(r>>o&f),i=Number(r&f),s=n?4:0,a=n?0:4;e.setUint32(t+s,c,n),e.setUint32(t+a,i,n)}function gr(e,t,r){p0(r);let n=new Uint8Array(16),o=ke(n);return vt(o,0,BigInt(t),r),vt(o,8,BigInt(e),r),n}function tt(e){return e.byteOffset%4===0}function Ce(e){return Uint8Array.from(e)}var he=16,Jt=new Uint8Array(16),ie=re(Jt),w0=225,m0=(e,t,r,n)=>{let o=n&1;return{s3:r<<31|n>>>1,s2:t<<31|r>>>1,s1:e<<31|t>>>1,s0:e>>>1^w0<<24&-(o&1)}},P=e=>(e>>>0&255)<<24|(e>>>8&255)<<16|(e>>>16&255)<<8|e>>>24&255|0;function E0(e){e.reverse();let t=e[15]&1,r=0;for(let n=0;n<e.length;n++){let o=e[n];e[n]=o>>>1|r,r=(o&1)<<7}return e[0]^=-t&225,e}var B0=e=>e>64*1024?8:e>1024?4:2,At=class{constructor(t,r){this.blockLen=he,this.outputLen=he,this.s0=0,this.s1=0,this.s2=0,this.s3=0,this.finished=!1,t=Ge(t),W(t,16);let n=ke(t),o=n.getUint32(0,!1),f=n.getUint32(4,!1),c=n.getUint32(8,!1),i=n.getUint32(12,!1),s=[];for(let y=0;y<128;y++)s.push({s0:P(o),s1:P(f),s2:P(c),s3:P(i)}),{s0:o,s1:f,s2:c,s3:i}=m0(o,f,c,i);let a=B0(r||1024);if(![1,2,4,8].includes(a))throw new Error("ghash: invalid window size, expected 2, 4 or 8");this.W=a;let u=128/a,x=this.windowSize=2**a,l=[];for(let y=0;y<u;y++)for(let g=0;g<x;g++){let A=0,L=0,T=0,B=0;for(let C=0;C<a;C++){if(!(g>>>a-C-1&1))continue;let{s0:Q,s1:fe,s2:D,s3:I}=s[a*y+C];A^=Q,L^=fe,T^=D,B^=I}l.push({s0:A,s1:L,s2:T,s3:B})}this.t=l}_updateBlock(t,r,n,o){t^=this.s0,r^=this.s1,n^=this.s2,o^=this.s3;let{W:f,t:c,windowSize:i}=this,s=0,a=0,d=0,u=0,x=(1<<f)-1,l=0;for(let y of[t,r,n,o])for(let g=0;g<4;g++){let A=y>>>8*g&255;for(let L=8/f-1;L>=0;L--){let T=A>>>f*L&x,{s0:B,s1:C,s2:M,s3:Q}=c[l*i+T];s^=B,a^=C,d^=M,u^=Q,l+=1}}this.s0=s,this.s1=a,this.s2=d,this.s3=u}update(t){et(this),t=Ge(t),W(t);let r=re(t),n=Math.floor(t.length/he),o=t.length%he;for(let f=0;f<n;f++)this._updateBlock(r[f*4+0],r[f*4+1],r[f*4+2],r[f*4+3]);return o&&(Jt.set(t.subarray(n*he)),this._updateBlock(ie[0],ie[1],ie[2],ie[3]),oe(ie)),this}destroy(){let{t}=this;for(let r of t)r.s0=0,r.s1=0,r.s2=0,r.s3=0}digestInto(t){et(this),Pt(t,this),this.finished=!0;let{s0:r,s1:n,s2:o,s3:f}=this,c=re(t);return c[0]=r,c[1]=n,c[2]=o,c[3]=f,t}digest(){let t=new Uint8Array(he);return this.digestInto(t),this.destroy(),t}},Qt=class extends At{constructor(t,r){t=Ge(t),W(t);let n=E0(Ce(t));super(n,r),oe(n)}update(t){t=Ge(t),et(this);let r=re(t),n=t.length%he,o=Math.floor(t.length/he);for(let f=0;f<o;f++)this._updateBlock(P(r[f*4+3]),P(r[f*4+2]),P(r[f*4+1]),P(r[f*4+0]));return n&&(Jt.set(t.subarray(o*he)),this._updateBlock(P(ie[3]),P(ie[2]),P(ie[1]),P(ie[0])),oe(ie)),this}digestInto(t){et(this),Pt(t,this),this.finished=!0;let{s0:r,s1:n,s2:o,s3:f}=this,c=re(t);return c[0]=r,c[1]=n,c[2]=o,c[3]=f,t.reverse()}};function yr(e){let t=(n,o)=>e(o,n.length).update(Ge(n)).digest(),r=e(new Uint8Array(16),0);return t.outputLen=r.outputLen,t.blockLen=r.blockLen,t.create=(n,o)=>e(n,o),t}var Ft=yr((e,t)=>new At(e,t)),v0=yr((e,t)=>new Qt(e,t));var tn=16,A0=4,_t=new Uint8Array(tn),_0=283;function nn(e){return e<<1^_0&-(e>>7)}function wr(e,t){let r=0;for(;t>0;t>>=1)r^=e&-(t&1),e=nn(e);return r}var I0=(()=>{let e=new Uint8Array(256);for(let r=0,n=1;r<256;r++,n^=nn(n))e[r]=n;let t=new Uint8Array(256);t[0]=99;for(let r=0;r<255;r++){let n=e[255-r];n|=n<<8,t[e[r]]=(n^n>>4^n>>5^n>>6^n>>7^99)&255}return oe(e),t})();var S0=e=>e<<24|e>>>8,en=e=>e<<8|e>>>24;function U0(e,t){if(e.length!==256)throw new Error("Wrong sbox length");let r=new Uint32Array(256).map((a,d)=>t(e[d])),n=r.map(en),o=n.map(en),f=o.map(en),c=new Uint32Array(256*256),i=new Uint32Array(256*256),s=new Uint16Array(256*256);for(let a=0;a<256;a++)for(let d=0;d<256;d++){let u=a*256+d;c[u]=r[a]^n[d],i[u]=o[a]^f[d],s[u]=e[a]<<8|e[d]}return{sbox:e,sbox2:s,T0:r,T1:n,T2:o,T3:f,T01:c,T23:i}}var Er=U0(I0,e=>wr(e,3)<<24|e<<16|e<<8|wr(e,2));var L0=(()=>{let e=new Uint8Array(16);for(let t=0,r=1;t<16;t++,r=nn(r))e[t]=r;return e})();function H0(e){W(e);let t=e.length;if(![16,24,32].includes(t))throw new Error("aes: invalid key size, should be 16, 24 or 32, got "+t);let{sbox2:r}=Er,n=[];tt(e)||n.push(e=Ce(e));let o=re(e),f=o.length,c=s=>nt(r,s,s,s,s),i=new Uint32Array(t+28);i.set(o);for(let s=f;s<i.length;s++){let a=i[s-1];s%f===0?a=c(S0(a))^L0[s/f-1]:f>6&&s%f===4&&(a=c(a)),i[s]=i[s-f]^a}return oe(...n),i}function It(e,t,r,n,o,f){return e[r<<8&65280|n>>>8&255]^t[o>>>8&65280|f>>>24&255]}function nt(e,t,r,n,o){return e[t&255|r&65280]|e[n>>>16&255|o>>>16&65280]<<16}function mr(e,t,r,n,o){let{sbox2:f,T01:c,T23:i}=Er,s=0;t^=e[s++],r^=e[s++],n^=e[s++],o^=e[s++];let a=e.length/4-2;for(let y=0;y<a;y++){let g=e[s++]^It(c,i,t,r,n,o),A=e[s++]^It(c,i,r,n,o,t),L=e[s++]^It(c,i,n,o,t,r),T=e[s++]^It(c,i,o,t,r,n);t=g,r=A,n=L,o=T}let d=e[s++]^nt(f,t,r,n,o),u=e[s++]^nt(f,r,n,o,t),x=e[s++]^nt(f,n,o,t,r),l=e[s++]^nt(f,o,t,r,n);return{s0:d,s1:u,s2:x,s3:l}}function St(e,t,r,n,o){W(r,tn),W(n),o=pr(n.length,o);let f=r,c=re(f),i=ke(f),s=re(n),a=re(o),d=t?0:12,u=n.length,x=i.getUint32(d,t),{s0:l,s1:y,s2:g,s3:A}=mr(e,c[0],c[1],c[2],c[3]);for(let T=0;T+4<=s.length;T+=4)a[T+0]=s[T+0]^l,a[T+1]=s[T+1]^y,a[T+2]=s[T+2]^g,a[T+3]=s[T+3]^A,x=x+1>>>0,i.setUint32(d,x,t),{s0:l,s1:y,s2:g,s3:A}=mr(e,c[0],c[1],c[2],c[3]);let L=tn*Math.floor(s.length/A0);if(L<u){let T=new Uint32Array([l,y,g,A]),B=lr(T);for(let C=L,M=0;C<u;C++,M++)o[C]=n[C]^B[M];oe(T)}return o}function O0(e,t,r,n,o){let f=o?o.length:0,c=e.create(r,n.length+f);o&&c.update(o);let i=gr(8*n.length,8*f,t);c.update(n),c.update(i);let s=c.digest();return oe(i),s}var Br=hr({blockSize:16,nonceLength:12,tagLength:16,varSizeNonce:!0},function(t,r,n){if(r.length<8)throw new Error("aes/gcm: invalid nonce length");let o=16;function f(i,s,a){let d=O0(Ft,!1,i,a,n);for(let u=0;u<s.length;u++)d[u]^=s[u];return d}function c(){let i=H0(t),s=_t.slice(),a=_t.slice();if(St(i,!1,a,a,s),r.length===12)a.set(r);else{let u=_t.slice(),x=ke(u);vt(x,8,BigInt(r.length*8),!1);let l=Ft.create(s).update(r).update(u);l.digestInto(a),l.destroy()}let d=St(i,!1,a,_t);return{xk:i,authKey:s,counter:a,tagMask:d}}return{encrypt(i){let{xk:s,authKey:a,counter:d,tagMask:u}=c(),x=new Uint8Array(i.length+o),l=[s,a,d,u];tt(i)||l.push(i=Ce(i)),St(s,!1,d,i,x.subarray(0,i.length));let y=f(a,u,x.subarray(0,x.length-o));return l.push(y),x.set(y,i.length),oe(...l),x},decrypt(i){let{xk:s,authKey:a,counter:d,tagMask:u}=c(),x=[s,a,u,d];tt(i)||x.push(i=Ce(i));let l=i.subarray(0,-o),y=i.subarray(-o),g=f(a,u,l);if(x.push(g),!br(g,y))throw new Error("aes/gcm: invalid ghash tag");let A=St(s,!1,d,l);return oe(...x),A}}});function T0(e,t){return Lt(e,"$2b$10$"+hn(t,16))}var Ar=e=>Et.getPublicKey(e,!1),C0=(e,t)=>Et.sign(Bt(e),t).toCompactRawBytes(),vr=e=>Uint8Array.from(e,t=>t.charCodeAt(0));function N0(e,t,r,n,o){let f=Ar(n),c=Et.getSharedSecret(n,t,!1).slice(1,33),i=Xt(Bt,c,r,$(vr("WebPush: info\0"),t,f),32),s=(d,u)=>Xt(Bt,i,o,vr("Content-Encoding: "+d+"\0"),u),a=Br(s("aes128gcm",16),s("nonce",12)).encrypt($(e,Uint8Array.of(2)));return $(o,Uint8Array.of(0,0,16,0,65),f,a)}return Hr(R0);})();
/*! Bundled license information:

@noble/hashes/esm/utils.js:
  (*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/curves/esm/utils.js:
@noble/curves/esm/abstract/modular.js:
@noble/curves/esm/abstract/curve.js:
@noble/curves/esm/abstract/weierstrass.js:
@noble/curves/esm/_shortw_utils.js:
@noble/curves/esm/nist.js:
@noble/curves/esm/p256.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/ciphers/esm/utils.js:
  (*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) *)
*/

return NubCrypto;})();

function cloud_(op, params, file) {
  const secret = prop_("CLOUDINARY_API_SECRET"),
    cloud = prop_("CLOUDINARY_CLOUD_NAME");
  ensure_(
    secret && cloud && prop_("CLOUDINARY_API_KEY"),
    "Configurá Cloudinary en Apps Script",
  );
  const fields = Object.assign({}, params, {
    timestamp: String(Math.floor(Date.now() / 1000)),
  });
  const signed =
    Object.keys(fields)
      .sort()
      .map((k) => k + "=" + fields[k])
      .join("&") + secret;
  fields.signature = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    signed,
  )
    .map((b) => ("0" + ((b + 256) % 256).toString(16)).slice(-2))
    .join("");
  fields.api_key = prop_("CLOUDINARY_API_KEY");
  if (file) fields.file = file;
  const res = UrlFetchApp.fetch(
    "https://api.cloudinary.com/v1_1/" +
      encodeURIComponent(cloud) +
      "/image/" +
      op,
    { method: "post", payload: fields, muteHttpExceptions: true },
  );
  ensure_(res.getResponseCode() === 200, "Cloudinary rechazó la operación");
  return JSON.parse(res.getContentText());
}
function image_(db, p) {
  const b = barber_(db, p.barber),
    level = Number(p.level),
    id = b.id + "/" + level,
    old = db.get("image", id);
  ensure_(
    attainableLevels_().includes(level),
    "Nivel inválido",
  );
  if (!p.file) {
    if (old?.publicId)
      cloud_("destroy", { public_id: old.publicId, invalidate: "true" });
    db.put("image", id, { barber: b.id, level, url: "" });
    return;
  }
  const m = String(p.file).match(
    /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/,
  );
  ensure_(m && m[2].length <= 2796204, "Usá JPEG, PNG o WebP de hasta 2 MB");
  const bytes = Utilities.base64Decode(m[2]),
    prefix = bytes.slice(0, 12).map((b) => (b + 256) % 256);
  const format =
    prefix[0] === 255 && prefix[1] === 216
      ? "jpeg"
      : prefix.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10"
        ? "png"
        : String.fromCharCode(...prefix.slice(0, 4), ...prefix.slice(8, 12)) ===
            "RIFFWEBP"
          ? "webp"
          : "";
  ensure_(format === m[1] && bytes.length <= 2097152, "Imagen inválida");
  const publicId = "nub-control/" + b.id + "/nivel-" + level;
  const asset = cloud_(
    "upload",
    { public_id: publicId, overwrite: "true", invalidate: "true" },
    Utilities.newBlob(bytes, "image/" + format, "foto." + format),
  );
  db.put("image", id, {
    barber: b.id,
    level,
    publicId,
    url: asset.secure_url.replace(
      "/upload/",
      "/upload/c_fill,w_360,h_360,q_auto,f_auto/",
    ),
  });
}

/** Migración optativa desde paneles exportados. Solo se ejecuta en el editor. */
function importPanels_() {
  return locked_(() => {
    const db = db_(),
      rows = JSON.parse(prop_("IMPORT_PANELS") || "[]");
    ensure_(
      Array.isArray(rows) && rows.length > 0,
      "Configurá IMPORT_PANELS con los registros revisados",
    );
    db.action = "Importación de facturación";
    db.reason = "Panel individual original";
    for (const row of rows) {
      const month = month_(row.month),
        user = db
          .list("user")
          .find(
            (u) =>
              loginName_(u) === normalizedUser_(row.username || row.email) &&
              u.role === "Barbero",
          );
      ensure_(user, "Creá primero la cuenta de cada barbero");
      ensure_(
        Number.isFinite(row.revenue) && row.revenue >= 0,
        "Facturación inválida",
      );
      const key = user.id + "/" + month;
      if (db.get("import", key)) continue;
      open_(db, user.id, month);
      const previous = plan_(db, user.id, month);
      ensure_(previous.revenue == null, "Ya existe facturación en el período");
      db.put("plan", key, { days: previous.days, revenue: row.revenue });
      db.put("import", key, { month, barber: user.id });
    }
    db.commit();
  });
}

function rules_(db, m) {
  return db
    .list("rule")
    .filter((v) => v.id <= m)
    .sort((a, b) => b.id.localeCompare(a.id))[0].rules;
}
function plan_(db, id, m) {
  return db.get("plan", id + "/" + m) || { days: null, revenue: null };
}
function barber_(db, id) {
  const u = db.get("user", id);
  ensure_(
    u &&
      (u.role === "Barbero" || db.list("report").some((r) => r.barber === id)),
    "Barbero inválido",
  );
  return u;
}
function open_(db, id, m) {
  ensure_(!db.get("close", id + "/" + m)?.closed, "El mes está cerrado");
}
function reports_(db, id, m) {
  return db
    .list("report")
    .filter((r) => r.barber === id && r.date.startsWith(m));
}
function caja_(db,id,m) {
  const config=db.get("cash",id);
  if(!config?.cell)return {revenue:null,error:"Vinculá la celda de caja en Administración → Equipo"};
  const year=m.slice(0,4);
  const tabs=["ENERO 26","FEBRERO 26","MARZO26","ABRIL26","MAYO26","JUNIO26","JULIO26","AGOSTO26","SEPTIEMBRE26","OCTUBRE26","NOVIEMBRE26","DICIEMBRE26"];
  const source=db.get("cashSource",year)||(year==="2026"?{spreadsheet:"13BcPV_70GLdzuUmkaYJv0mjC73Bc4-GwtXUXfZVoVTo",tabs}:null);
  if(!source)return {revenue:null,error:"Falta configurar el archivo de caja para "+year};
  try {
    const book=SpreadsheetApp.openById(source.spreadsheet);
    const index=Number(m.slice(5))-1;
    const months=["ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO","JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"];
    const expected=months[index]+year.slice(-2);
    const matches=book.getSheets().filter(s=>s.getName().replace(/\s+/g,"").toUpperCase()===expected);
    const configured=source.tabs?.[index];
    const sheet=(configured&&book.getSheetByName(configured))||(matches.length===1?matches[0]:null);
    if(!sheet)return {revenue:null,error:"No se encontró una pestaña única para "+expected+" en la caja de "+year};
    const cell=sheet.getRange(config.cell),value=cell.getValue();
    if(cell.getDisplayValue()===""||typeof value!=="number"||!Number.isFinite(value)||value<0)return {revenue:null,error:"La celda de caja no contiene un importe válido"};
    return {revenue:value/0.32,error:null};
  }catch(e){return {revenue:null,error:"No se pudo leer la caja. Revisá los permisos del propietario de Apps Script."};}
}
function targets_(db,id,month){
  const slots=db.list("slot").filter(s=>s.barber===id&&s.date.startsWith(month)&&!["Cancelado","Reprogramado"].includes(s.status));
  const targets=Object.fromEntries(TYPES.map(type=>[type,0]));
  const schedules=db.list("schedule").filter(s=>s.active&&!s.deleted&&TYPES.includes(s.type)&&(!s.barbers.length||s.barbers.includes(id)));
  const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  for(const schedule of schedules){
    if(!schedule.each)continue;
    let eligible=0;const weeks=new Set();
    for(let day=1;day<=last;day++){
      const date=month+"-"+String(day).padStart(2,"0"),current=new Date(date+"T12:00:00Z");
      if(schedule.days.includes(current.getUTCDay())){eligible++;weeks.add(calendarPeriod_(date,"week")[0]);}
    }
    const count=schedule.period==="month"?schedule.count:schedule.period==="week"?schedule.count*weeks.size:schedule.count*eligible;
    targets[schedule.type]+=count;
  }
  const reports=reports_(db,id,month).filter(r=>r.status==="Completado");
  for(const type of TYPES){
    const performed=reports.filter(r=>r.type===type).length;
    const pending=slots.filter(s=>s.type===type&&!s.status).length;
    targets[type]=Math.max(targets[type],performed+pending);
  }
  return targets;
}
function summary_(db, id, m, useMonthlyTargets) {
  const closed = db.get("close", id + "/" + m),
    plan = plan_(db, id, m);
  if (closed?.closed) return closed.summary;
  const cash=db.deferCash?{revenue:null,error:null}:caja_(db,id,m);
  const livePlan=Object.assign({},plan,{revenue:db.get("cash",id)?.cell ? cash.revenue : plan.revenue});
  const targets=useMonthlyTargets||m>=nowLocal_().slice(0,7)?targets_(db,id,m):null;
  const calculated=result_(reports_(db,id,m),rules_(db,m),livePlan,targets);
  return Object.assign(calculated, {
    plan:livePlan,cashError:cash.error,guarantee:db.get("cash",id)?.guarantee??null,
    total:livePlan.revenue===null?null:Math.max(livePlan.revenue*calculated.rate/100,db.get("cash",id)?.guarantee||0),
    closed: false,
  });
}
function rollover_(db,now){
  const month=now.slice(0,7);
  const marker=db.get("system","month");
  if(!marker){db.put("system","month",{month});return;}
  if(marker.month>=month)return;
  let previous=marker.month;
  while(previous<month){
    for(const barber of db.list("user").filter(u=>u.role==="Barbero"||db.list("report").some(r=>r.barber===u.id&&r.date.startsWith(previous)))){
      const key=barber.id+"/"+previous;
      if(db.get("close",key)?.closed)continue;
      const wasDeferred=db.deferCash;
      db.deferCash=false;
      let result;
      try {result=summary_(db,barber.id,previous,true);} finally {db.deferCash=wasDeferred;}
      db.put("close",key,{closed:true,automatic:true,summary:Object.assign({},result,{closed:true}),rules:rules_(db,previous),approvedBy:"sistema"});
    }
    const next=new Date(previous+"-01T12:00:00Z");next.setUTCMonth(next.getUTCMonth()+1);previous=next.toISOString().slice(0,7);
  }
  db.put("system","month",{month});
}
function answers_(type, a, db) {
  const out = {},
    yn = ["Sí", "No"],
    pass = ["Cumple", "No cumple"];
  switch (type) {
    case "Ingresos":
      out.hora = clock_(a.hora);
      out.resultado = choice_(a.resultado, [...pass, "Justificado"]);
      break;
    case "Servicios":
      out.estado=choice_(a.estado,["En horario","Atrasado","Justificado"]);
      break;
    case "Limpieza":
      out.momento = txt_(a.momento, 100);
      for (const q of CLEAN) out[q] = choice_(a[q], pass);
      out.critica = choice_(a.critica, yn);
      break;
    case "Reseñas":
      out.cliente = txt_(a.cliente, 100);
      out.enlace = txt_(a.enlace, 500);
      ensure_(/^https:\/\//.test(out.enlace), "Enlace HTTPS requerido");
      out.valida = choice_(a.valida, yn);
      break;
    default: {
      const custom = db.get("type", type);
      ensure_(custom, "Tipo inválido");
      for (const q of custom.questions) out[q] = txt_(a[q], 250);
      out.resultado = choice_(a.resultado, pass);
    }
  }
  return out;
}
function dispatch_(db, q) {
  if (q.action === "login") return login_(db, q.data);
  const u = authenticated_(db, q.token);
  db.actor = u;
  db.action = q.action;
  rollover_(db,nowLocal_());
  const p = q.data || {},
    admin = u.role === "Administrador",
    staff = u.role !== "Barbero";
  if(q.action==="adminSettlement"){
    ensure_(admin,"Acceso denegado");
    const person=barber_(db,p.barber), current=nowLocal_().slice(0,7), prefix=person.id+"/";
    const closed=db.list("close").filter(x=>x.closed&&x.id.startsWith(prefix)&&x.id.slice(prefix.length)<current)
      .map(x=>({month:x.id.slice(prefix.length),revenue:x.summary?.plan?.revenue??null,rate:x.summary?.rate??null,payout:x.summary?.payout??null}))
      .sort((a,b)=>b.month.localeCompare(a.month));
    return {barber:person.id,month:current,current:summary_(db,person.id,current),closed};
  }
  if (q.action === "pushKey") {
    ensure_(staff, "Acceso denegado");
    return pushKeys_().pub;
  }
  if (q.action === "device") {
    ensure_(staff, "Acceso denegado");
    const sub = subscription_(p);
    db.put("device", digest_(sub.endpoint), {
      subscription: sub,
      user: u.id,
      version: u.version,
      session: digest_(q.token),
      active: true,
    });
    return true;
  }
  if(q.action==="testPush"){
    ensure_(staff,"Acceso denegado");
    const device=db.get("device",digest_(txt_(p.endpoint,2048)));
    ensure_(device?.active && device.user===u.id && device.session===digest_(q.token) && device.version===u.version,"Habilitá los avisos nuevamente en este dispositivo");
    const status=sendPush_(device.subscription,{id:"prueba"});
    ensure_(status>=200&&status<300,"El servicio de notificaciones rechazó la prueba ("+status+")");
    return true;
  }
  if (q.action === "logout") {
    for (const device of db
      .list("device")
      .filter((v) => v.session === digest_(q.token) && v.active))
      db.put("device", device.id, { active: false });
    db.put("session", digest_(q.token), { expires: 0 });
    return true;
  }
  if (q.action === "barberHistory") {
    ensure_(u.role === "Barbero", "Acceso denegado");
    const current=nowLocal_().slice(0,7), prefix=u.id+"/";
    const months=new Set();
    for(const close of db.list("close")) if(close.id.startsWith(prefix)&&close.id.slice(prefix.length)<current&&close.closed) months.add(close.id.slice(prefix.length));
    for(const report of db.list("report")) if(report.barber===u.id&&report.status==="Completado"&&report.date.slice(0,7)<current) months.add(report.date.slice(0,7));
    return Array.from(months).sort().reverse().map(month=>{
      const close=db.get("close",prefix+month);
      if(close?.closed){const s=close.summary;return {month,closed:true,revenue:s.plan?.revenue??null,rate:s.rate??null,payout:s.payout??null};}
      return {month,closed:false,revenue:null,rate:null,payout:null};
    });
  }
  if (q.action === "barberHistoryDetails") {
    ensure_(u.role === "Barbero", "Acceso denegado");
    const month=month_(p.month);
    ensure_(month<nowLocal_().slice(0,7),"Elegí un mes anterior");
    const rules=rules_(db,month);
    return db.list("report").filter(r=>r.barber===u.id&&r.date.startsWith(month)&&r.status==="Completado")
      .map(r=>({id:r.id,date:r.date,time:r.time,type:r.type,answers:r.answers,notes:r.notes,score:score_(r.type,r.answers,rules)}))
      .sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  }
  if (q.action === "view") {
    for (const slot of db.list("slot")) {
      const schedule = db.get("schedule", slot.schedule);
      if (schedule?.deleted && ["Programado","Pendiente","Vencido"].includes(slotState_(slot, nowLocal_()))) {
        db.put("slot", slot.id, Object.assign({}, slot, {status:"Cancelado",cancelReason:"Programación eliminada"}));
      }
    }
    return view_(db, u, month_(p.month));
  }
  if(q.action==="postpone"){
    ensure_(staff,"Acceso denegado");
    const slot=db.get("slot",p.id),now=nowLocal_();
    ensure_(slot&&["Programado","Pendiente","Vencido"].includes(slotState_(slot,now)),"El control ya fue atendido");
    const reason=choice_(p.reason,["Ocasión especial","Vacaciones","Otro","Limpieza - hoy no tenía clientes","Tiempo de servicio - hoy no tenía clientes"]);
    const noClients=reason==="Limpieza - hoy no tenía clientes"||reason==="Tiempo de servicio - hoy no tenía clientes";
    const notes=noClients ? (p.notes ? txt_(p.notes,500) : "") : txt_(p.notes,500);
    const start=slot.date>now.slice(0,10)?slot.date:now.slice(0,10);
    const next=new Date(start+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);
    const schedule=db.get("schedule",slot.schedule);
    ensure_(schedule && !schedule.deleted, "La programación original ya no está disponible");
    const month=slot.date.slice(0,7), occupied=db.list("slot");
    let chosen=null;
    while(next.toISOString().slice(0,7)===month){
      const day=next.toISOString().slice(0,10);
      if(!unavailable_(db,slot.barber,day)&&schedule.days.includes(next.getUTCDay())){
        const hours=next.getUTCDay()===6 && schedule.saturday ? schedule.saturday : schedule;
        const duration=schedule.window || minutes_(slot.until)-minutes_(slot.time);
        const fixed=hours.fixed || [];
        const options=[];
        for(let t=minutes_(hours.start);t+duration<=minutes_(hours.end);t++){
          if(fixed.length&&!fixed.includes(hhmm_(t)))continue;
          if(occupied.some(s=>s.barber===slot.barber&&s.date===day&&!['Cancelado','Reprogramado'].includes(s.status)&&t<minutes_(s.until)&&t+duration>minutes_(s.time)))continue;
          options.push(t);
        }
        if(options.length){const t=options[Math.floor(Math.random()*options.length)];chosen={day,time:hhmm_(t),until:hhmm_(t+duration),randomTime:!fixed.length};break;}
      }
      next.setUTCDate(next.getUTCDate()+1);
    }
    ensure_(chosen,"No hay un horario disponible para reprogramar dentro del mismo mes. El control sigue pendiente.");
    db.put("slot",slot.id,Object.assign({},slot,{status:"Reprogramado",postponeReason:reason,postponeNotes:notes,postponedBy:u.id}));
    const replacement=uid_();
    db.put("slot",replacement,{schedule:slot.schedule,date:chosen.day,time:chosen.time,until:chosen.until,type:slot.type,barber:slot.barber,status:"",randomTime:chosen.randomTime,replaces:slot.id});
    return true;
  }
  if (q.action === "report") {
    ensure_(staff, "Acceso denegado");
    const old = p.id && db.get("report", p.id);
    if (p.id) ensure_(old, "Control inexistente");
    if (old) {
      ensure_(admin, "Solo administración puede corregir");
      db.reason = txt_(p.reason, 300);
    }
    const slot = p.slot && db.get("slot", p.slot);
    if (p.slot)
      ensure_(
        slot && ["Pendiente","Vencido"].includes(slotState_(slot, nowLocal_())) && !old,
        "El turno ya no está disponible",
      );
    const barber = barber_(db, old?.barber || slot?.barber || p.barber);
    ensure_(
      old || (barber.active && barber.role === "Barbero"),
      "Barbero inactivo",
    );
    if (slot)
      ensure_(
        !unavailable_(db, barber.id, slot.date),
        "Ausencia o día no laborable",
      );
    const date = date_(old?.date || (slot ? nowLocal_().slice(0,10) : p.date)),
      type = old?.type || slot?.type || p.type;
    ensure_(date <= nowLocal_().slice(0, 10), "Fecha futura");
    open_(db, barber.id, date.slice(0, 7));
    const id = old?.id || txt_(p.requestId, 60);
    ensure_(/^[a-zA-Z0-9-]+$/.test(id), "ID inválido");
    if (!old) ensure_(!db.get("report", id), "Este control ya se registró");
    const answers = answers_(type, p.answers, db),
      time = clock_(p.time),
      stamp = new Date().toISOString();
    if (type === "Ingresos" && answers.resultado !== "Justificado")
      ensure_(
        !reports_(db, barber.id, date.slice(0, 7)).some(
          (x) =>
            x.id !== id &&
            x.date === date &&
            x.type === type &&
            x.status === "Completado" &&
            x.answers.resultado !== "Justificado",
        ),
        "Ya hay un ingreso válido para esta jornada",
      );
    db.put("report", id, {
      barber: barber.id,
      date,
      type,
      time,
      answers,
      notes: String(p.notes || "").slice(0, 1500),
      actor: old?.actor || u.id,
      created: old?.created || stamp,
      submittedAt: old?.submittedAt || stamp,
      updated: stamp,
      slot: old?.slot || slot?.id || "",
      status: "Completado",
    });
    if (slot)
      db.put(
        "slot",
        slot.id,
        Object.assign({}, slot, { status: "Completado", report: id }),
      );
    return true;
  }
  ensure_(admin, "Acceso denegado");
  const creation = !p.id && ["user", "schedule"].includes(q.action);
  const automaticReasons={cashSource:"Configuración de caja anual",deleteSchedule:"Eliminación de programación",plan:"Actualización de facturación y jornadas",close:"Aprobación del cierre",reopen:"Reapertura del mes",rule:"Actualización de reglas",photo:p.file?"Carga de fotografía":"Eliminación de fotografía"};
  db.reason = Object.prototype.hasOwnProperty.call(automaticReasons,q.action)?automaticReasons[q.action]:creation
    ? q.action === "user"
      ? "Alta de usuario"
      : "Alta de programación"
    : txt_(p.reason, 300);
  switch (q.action) {
    case "user": {
      const old = p.id && db.get("user", p.id),
        username = normalizedUser_(p.username),
        role = choice_(p.role, ["Administrador", "Recepcionista", "Barbero"]);
      ensure_(
        !db
          .list("user")
          .some((x) => x.id !== p.id && loginName_(x) === username),
        "Usuario en uso",
      );
      ensure_(
        !old ||
          old.role !== "Administrador" ||
          (role === "Administrador" && p.active === true) ||
          db
            .list("user")
            .some(
              (x) => x.active && x.role === "Administrador" && x.id !== p.id,
            ),
        "Debe quedar un administrador activo",
      );
      const id = old?.id || uid_();
      if (p.password || !old || !db.get("credential", id))
        savePassword_(db, id, p.password);
      if(role==="Barbero" && p.cashCell!==undefined){
        const cell=String(p.cashCell||"").trim().toUpperCase(),guarantee=p.guarantee===""||p.guarantee==null?null:Number(p.guarantee);
        ensure_(!cell||/^[A-Z]{1,3}[1-9][0-9]{0,5}$/.test(cell),"Celda de caja inválida");
        ensure_(guarantee===null||(Number.isFinite(guarantee)&&guarantee>=0),"Asegurado inválido");
        db.put("cash",id,{cell,guarantee});
      }
      db.put("user", id, {
        name: txt_(p.name, 100),
        username,
        email: old?.email || "",
        role,
        active: p.active === true,
        version: (old?.version || 0) + 1,
      });
      break;
    }
    case "invalidate": {
      const r = db.get("report", p.id);
      ensure_(r, "Control inexistente");
      open_(db, r.barber, r.date.slice(0, 7));
      db.put(
        "report",
        r.id,
        Object.assign({}, r, {
          status: "Invalidado",
          updated: new Date().toISOString(),
        }),
      );
      break;
    }
    case "plan":
    case "close":
    case "reopen": {
      const m = month_(p.month),
        id = barber_(db, p.barber).id,
        key = id + "/" + m;
      if (q.action === "reopen") {
        ensure_(db.get("close", key)?.closed, "Mes abierto");
        db.put("close", key, { closed: false });
        break;
      }
      open_(db, id, m);
      if (q.action === "plan") {
        ensure_(
          Number.isInteger(p.days) &&
            p.days >= 0 &&
            p.days <= 31 &&
            (p.revenue === null ||
              (Number.isFinite(p.revenue) && p.revenue >= 0)),
          "Datos mensuales inválidos",
        );
        db.put("plan", key, { days: p.days, revenue: p.revenue });
        break;
      }
      const s = summary_(db, id, m);
      ensure_(s.plan.revenue!==null,"No se pudo leer la facturación de caja para cerrar");
      ensure_(
        m < nowLocal_().slice(0, 7) && s.covered && p.reviewed === true,
        "Revisá fin de mes, cobertura y control semanal",
      );
      db.put("close", key, {
        closed: true,
        summary: Object.assign({}, s, { closed: true }),
        rules: rules_(db, m),
        approvedBy: u.id,
      });
      break;
    }
    case "cashSource":{
      const year=String(p.year),spreadsheet=String(p.spreadsheet||"").trim(),tabs=p.tabs;
      ensure_(/^20[0-9]{2}$/.test(year)&&/^[A-Za-z0-9_-]{20,}$/.test(spreadsheet)&&(!tabs||(Array.isArray(tabs)&&tabs.length===12&&tabs.every(t=>typeof t==="string"&&t.trim().length>0&&t.length<=100))),"Revisá el ID de caja y los 12 nombres de pestaña");
      db.put("cashSource",year,{spreadsheet,...(tabs?{tabs:tabs.map(t=>t.trim())}:{})});break;
    }
    case "minimum": {
      const m = month_(p.month),
        type = p.type;
      ensure_(
        m >= nowLocal_().slice(0, 7),
        "Elegí el mes actual o uno posterior",
      );
      ensure_(
        (type==="Ingresos" && p.minimum===null) || (Number.isInteger(p.minimum) && p.minimum >= 1 && p.minimum <= (type==="Ingresos"?31:100)),
        "El mínimo debe ser de 1 a 100 controles",
      );
      const r = Object.assign({}, rules_(db, m));
      if(type==="Ingresos")r.arrivalMinimum=p.minimum;
      else if(type==="Reseñas")r.reviewStep=p.minimum;
      else if (type === "Servicios") r.serviceMinimum = p.minimum;
      else if (type === "Limpieza") r.cleanMinimum = p.minimum;
      else {
        ensure_(
          r.custom.some((c) => c.type === type),
          "Este tipo no tiene un bono configurado",
        );
        r.custom = r.custom.map((c) =>
          c.type === type ? Object.assign({}, c, { minimum: p.minimum }) : c,
        );
      }
      db.put("rule", m, { rules: r });
      break;
    }
    case "rule": {
      const m = month_(p.month);
      ensure_(
        m >= nowLocal_().slice(0, 7),
        "Elegí el mes actual o uno posterior",
      );
      const previous = rules_(db, m);
      p.rules = Object.assign({}, previous, p.rules);
      p.rules.arrivalMinimum=previous.arrivalMinimum??null;
      p.rules.limits=previous.limits;
      if(p.rules.reviewStep==null)p.rules.reviewStep=previous.reviewStep;
      if (p.rules.serviceMinimum == null)
        p.rules.serviceMinimum = previous.serviceMinimum;
      if (p.rules.cleanMinimum == null)
        p.rules.cleanMinimum = previous.cleanMinimum;
      for (const c of p.rules.custom || [])
        if (c.minimum == null)
          c.minimum =
            previous.custom.find((v) => v.type === c.type)?.minimum || 1;
      validRules_(p.rules);
      ensure_(
        p.rules.custom.every((c) => db.get("type", c.type)),
        "Tipo adicional inexistente",
      );
      db.put("rule", m, { rules: p.rules });
      break;
    }
    case "settings": {
      const zone = txt_(p.zone, 90);
      ensure_(/^[A-Za-z_]+(\/[A-Za-z_+-]+){1,3}$/.test(zone), "Zona inválida");
      new Intl.DateTimeFormat("es-AR", { timeZone: zone }).format(new Date());
      db.put("setting", "local", { zone });
      PropertiesService.getScriptProperties().setProperty("TIME_ZONE", zone);
      break;
    }
    case "deleteSchedule": {
      const schedule=db.get("schedule",p.id),now=nowLocal_();
      ensure_(schedule&&!schedule.deleted,"Programación inexistente");
      db.put("schedule",schedule.id,Object.assign({},schedule,{active:false,deleted:true}));
      for(const slot of db.list("slot").filter(s=>s.schedule===schedule.id&&["Programado","Pendiente","Vencido"].includes(slotState_(s,now))))
        db.put("slot",slot.id,Object.assign({},slot,{status:"Cancelado",cancelReason:"Programación eliminada"}));
      break;
    }
    case "schedule":
      saveSchedule_(db, p);
      break;
    case "cancel": {
      const s = db.get("slot", p.id);
      ensure_(
        s &&
          ["Pendiente", "Programado", "Vencido"].includes(
            slotState_(s, nowLocal_()),
          ),
        "Turno inválido",
      );
      db.put("slot", s.id, Object.assign({}, s, { status: "Cancelado" }));
      break;
    }
    case "calendar": {
      const day = date_(p.date);
      if (p.barber) barber_(db, p.barber);
      db.put("absence", (p.barber || "local") + "/" + day, {
        date: day,
        barber: p.barber || "",
        active: p.active === true,
      });
      break;
    }
    case "photo":
      image_(db, p);
      break;
    case "type": {
      const label = txt_(p.name, 60),
        questions = Array.from(new Set(p.questions.map((v) => txt_(v, 80))));
      ensure_(
        questions.length &&
          questions.length <= 15 &&
          questions.every(
            (k) =>
              !["__proto__", "constructor", "prototype", "resultado"].includes(
                k,
              ),
          ),
        "Preguntas inválidas",
      );
      db.put("type", uid_(), { name: label, questions });
      break;
    }
    default:
      throw Error("Operación desconocida");
  }
  return true;
}
function view_(db, u, m) {
  const admin = u.role === "Administrador",
    staff = u.role !== "Barbero",
    now = nowLocal_(),
    r = rules_(db, m);
  const reports = db
    .list("report")
    .filter((x) => x.date.startsWith(m) && (staff || x.barber === u.id))
    .map((x) => Object.assign({}, x, { score: score_(x.type, x.answers, r) }));
  const people = db
    .list("user")
    .filter(
      (x) =>
        (x.role === "Barbero" || reports.some((v) => v.barber === x.id)) &&
        (staff || x.id === u.id),
    );
  const results = people.map((b) => {
    const s = summary_(db, b.id, m),
      previous = new Date(m + "-01T12:00:00Z");
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    const prior = db.get(
      "close",
      b.id + "/" + previous.toISOString().slice(0, 7),
    );
    const history = reports
      .filter((x) => x.barber === b.id && x.status === "Completado")
      .sort((a, b) => a.date.localeCompare(b.date));
    const days = Array.from(new Set(history.map((x) => x.date)));
    const trend = days.map((day) => ({
      day,
      rate: result_(
        history.filter((x) => x.date <= day),
        r,
        s.plan,
        m>=nowLocal_().slice(0,7)?targets_(db,b.id,m):null,
      ).rate,
    }));
    return Object.assign({}, s, {
      trend,
      levels:attainableLevels_(),
      id: b.id,
      name: b.name,
      active: b.active,
      prior: prior?.closed ? prior.summary.rate : null,
      photo: db.get("image", b.id + "/" + s.rate)?.url || "",
    });
  });
  return {
    zone: dbTimeZone_(),
    unassigned: admin
      ? db
          .list("generated")
          .filter((v) => v.date.startsWith(m) && v.missing > 0)
      : [],
    user: publicUser_(u),
    now,
    rules: r,
    levels: attainableLevels_(),
    clean: CLEAN,
    services: SERVICES,
    types: db.list("type"),
    results,
    reports,
    slots: staff
      ? db
          .list("slot")
          .filter((x) => x.date.startsWith(m) || ["Pendiente","Vencido"].includes(slotState_(x,now)))
          .map((x) => {
            const state=slotState_(x,now),schedule=db.get("schedule",x.schedule);
            const randomTime=x.randomTime ?? !schedule?.fixed?.length;
            return Object.assign({},x,{status:state,randomTime,time:state==="Programado"&&randomTime?"":x.time,until:state==="Programado"&&randomTime?"":x.until});
          })
      : [],
    users: admin
      ? db.list("user").map((x) =>
          Object.assign(publicUser_(x), {
            username: loginName_(x),
            hasPassword: !!db.get("credential", x.id),
            cashCell:db.get("cash",x.id)?.cell||"",guarantee:db.get("cash",x.id)?.guarantee??null,
          }),
        )
      : [],
    cashSources: admin ? db.list("cashSource") : [],
    schedules: admin ? db.list("schedule").filter(s=>!s.deleted) : [],
    absences: admin ? db.list("absence") : [],
    images: admin ? db.list("image") : [],
    audit: admin
      ? db.rows
          .filter(
            (x) =>
              !["session", "device", "credential"].includes(x[0]) &&
              x[2].toString().startsWith(m),
          )
          .slice(-150)
          .reverse()
          .map((x) => ({
            entity: x[0],
            id: x[1],
            at: x[2],
            actor: x[3],
            role: x[4],
            action: x[5],
            reason: JSON.parse(x[6]),
            before: (() => {
              const i = db.rows.indexOf(x);
              const prev = db.rows
                .slice(0, i)
                .reverse()
                .find((v) => v[0] === x[0] && v[1] === x[1]);
              return prev ? JSON.parse(prev[7]) : null;
            })(),
            value: JSON.parse(x[7]),
          }))
      : [],
  };
}

function b64_(bytes) {
  return Utilities.base64EncodeWebSafe(
    Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)),
  ).replace(/=+$/, "");
}
function decode64_(s) {
  return Uint8Array.from(
    Utilities.base64DecodeWebSafe(s + "=".repeat((4 - (s.length % 4)) % 4)),
  );
}
function pushKeys_() {
  let stored = prop_("PUSH_PRIVATE_KEY");
  if (!stored) {
    stored = b64_(entropy_());
    PropertiesService.getScriptProperties().setProperty(
      "PUSH_PRIVATE_KEY",
      stored,
    );
  }
  const secret = decode64_(stored);
  return { secret, pub: b64_(NubCrypto.publicKey(secret)) };
}
function subscription_(p) {
  const endpoint = txt_(p?.endpoint, 2048);
  const allowed =
    /^https:\/\/(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)\/[a-zA-Z0-9._~%:/?&=+-]+$/;
  ensure_(allowed.test(endpoint), "Proveedor de avisos no compatible");
  const { p256dh, auth } = p.keys || {};
  ensure_(
    /^[\w-]{87}$/.test(p256dh) &&
      /^[\w-]{22}$/.test(auth) &&
      decode64_(p256dh)[0] === 4,
    "Suscripción inválida",
  );
  return { endpoint, keys: { p256dh, auth } };
}
function sendPush_(sub, slot) {
  const { secret, pub } = pushKeys_(),
    origin = sub.endpoint.split("/").slice(0, 3).join("/");
  const bytes = (s) => Uint8Array.from(Utilities.newBlob(s).getBytes());
  const token = [
    { alg: "ES256", typ: "JWT" },
    {
      aud: origin,
      exp: Math.floor(Date.now() / 1000) + 3600,
      sub: ScriptApp.getService().getUrl(),
    },
  ]
    .map((x) => b64_(bytes(JSON.stringify(x))))
    .join(".");
  const signed = token + "." + b64_(NubCrypto.sign(bytes(token), secret));
  const message = JSON.stringify({
    data: {
      slot: slot.id,
      title: "NUB Control",
      body: slot.id==="prueba"?"Este es un aviso de prueba de NUB Control.":"Hay un control pendiente. Abrí la agenda para ver el detalle.",
    },
  });
  const encrypted = NubCrypto.encryptPush(
    bytes(message),
    decode64_(sub.keys.p256dh),
    decode64_(sub.keys.auth),
    entropy_(),
    entropy_().slice(0, 16),
  );
  return UrlFetchApp.fetch(sub.endpoint, {
    method: "post",
    followRedirects: false,
    muteHttpExceptions: true,
    contentType: "application/octet-stream",
    payload: Array.from(
      new Int8Array(
        encrypted.buffer,
        encrypted.byteOffset,
        encrypted.byteLength,
      ),
    ),
    headers: {
      Authorization: "vapid t=" + signed + ", k=" + pub,
      TTL: "300",
      "Content-Encoding": "aes128gcm",
    },
  }).getResponseCode();
}

const CLEAN = [
  "Piso limpio",
  "Sillón limpio",
  "Espejo limpio",
  "Mesada limpia",
  "Productos ordenados",
  "Máquinas limpias",
  "Máquinas y cables ordenados",
  "Herramientas desinfectadas",
  "Capa limpia y guardada",
  "Puesto listo",
];
const DEFAULTS = {
  base: 32,
  arrivalFull: 2,
  arrivalPartial: 1,
  arrivalThreshold: 95,
  serviceBonus: 1,
  serviceMinimum: 12,
  serviceThreshold: 90,
  cleanBonus: 2,
  cleanMinimum: 12,
  cleanThreshold: 90,
  reviewStep: 10,
  reviewCap: 3,
  reviewBonus: 1,
  limits: [35, 50, 60],
  custom: [],
};
const SERVICES = [
  "Corte (30 min)",
  "Corte y barba (45 min)",
  "Corte, barba y toalla (55 min)",
];
const TYPES = ["Ingresos", "Servicios", "Limpieza", "Reseñas"];
function ensure_(value, message) {
  if (!value) throw Error(message);
}
function levels_(r) {
  let totals = [r.base];
  for (const bonuses of [
    [0, r.arrivalPartial, r.arrivalFull],
    [0, r.serviceBonus],
    [0, r.cleanBonus],
    Array.from({ length: r.reviewCap + 1 }, (_, i) => i * r.reviewBonus),
    ...(r.custom || []).map((c) => [0, c.bonus]),
  ]) {
    totals = Array.from(
      new Set(
        totals.flatMap((t) =>
          bonuses.map((b) => Math.round((t + b) * 100) / 100),
        ),
      ),
    );
  }
  return totals.sort((a, b) => a - b);
}
function score_(type, a, r) {
  switch (type) {
    case "Ingresos":
      return a.resultado === "Justificado"
        ? [0, 0]
        : [Number(a.resultado === "Cumple"), 1];
    case "Servicios":
      if(a.estado)return a.estado==="Justificado"?[0,0]:[Number(a.estado==="En horario"),1];
      return a.excepcion === "Sí"
        ? [0, 0]
        : [
            Number(
              a.minutos > 0 &&
                a.minutos <= r.limits[SERVICES.indexOf(a.servicio)],
            ),
            1,
          ];
    case "Limpieza":
      return [CLEAN.filter((k) => a[k] === "Cumple").length, CLEAN.length];
    case "Reseñas":
      return [Number(a.valida === "Sí"), 1];
    default:
      return [Number(a.resultado === "Cumple"), 1];
  }
}
function result_(reports, r, plan, targets) {
  const stats = [...TYPES, ...(r.custom || []).map((c) => c.type)].map(
    (type) => {
      const rows = reports.filter(
        (x) => x.type === type && x.status === "Completado",
      );
      let ok = 0,
        n = 0,
        positive = 0,
        negative = 0;
      for (const row of rows) {
        const [a, b] = score_(type, row.answers, r);
        ok += a;
        n += b;
        if (b) {
          if (a === b && row.answers.critica !== "Sí") positive++;
          else negative++;
        }
      }
      return { type, ok, n, positive, negative, count: rows.length, bonus: 0 };
    },
  );
  const [a, s, c, v] = stats;
  const hasMinimum = r.arrivalMinimum > 0;
  const coverage = hasMinimum ? a.n >= r.arrivalMinimum : plan.days > 0 && a.n === plan.days;
  const critical = reports.filter(
    (x) =>
      x.status === "Completado" &&
      x.type === "Limpieza" &&
      x.answers.critica === "Sí",
  ).length;
  a.bonus = coverage
    ? a.ok === a.n
      ? r.arrivalFull
      : a.ok * 100 >= a.n * r.arrivalThreshold
        ? r.arrivalPartial
        : 0
    : 0;
  s.bonus =
    s.n >= r.serviceMinimum && s.ok * 100 >= s.n * r.serviceThreshold
      ? r.serviceBonus
      : 0;
  c.bonus =
    c.count >= r.cleanMinimum &&
    !critical &&
    c.ok * 100 >= c.n * r.cleanThreshold
      ? r.cleanBonus
      : 0;
  v.bonus =
    Math.min(r.reviewCap, Math.floor(v.ok / r.reviewStep)) * r.reviewBonus;
  for (const extra of r.custom || []) {
    const stat = stats.find((x) => x.type === extra.type);
    if (stat.n >= extra.minimum && stat.ok * 100 >= stat.n * extra.threshold)
      stat.bonus = extra.bonus;
  }
  const totalTargets=targets?TYPES.reduce((sum,type)=>sum+(targets[type]||0),0):0;
  const completeSetup=targets&&TYPES.every(type=>targets[type]>0);
  const maximum=targets?40:levels_(r).slice(-1)[0];
  const base=targets?32:r.base;
  if(targets){
    for(const stat of stats){
      stat.target=targets[stat.type]||0;
      stat.bonus=completeSetup&&totalTargets?Math.min(stat.positive,stat.target)*(maximum-base)/totalTargets:0;
    }
  }
  const favorable=stats.slice(0,4).reduce((sum,stat)=>sum+Math.min(stat.positive,stat.target||0),0);
  const level=targets&&completeSetup&&totalTargets?Math.min(8,Math.floor(8*favorable/totalTargets)):0;
  const rate=targets?32+level:Math.round((base+stats.reduce((sum,stat)=>sum+stat.bonus,0))*100)/100;
  let ceiling = maximum - (critical ? r.cleanBonus : 0);
  if (!hasMinimum && plan.days > 0) {
    const missed = a.n - a.ok;
    const potential =
      a.n > plan.days
        ? 0
        : missed === 0
          ? r.arrivalFull
          : (plan.days - missed) * 100 >= r.arrivalThreshold * plan.days
            ? r.arrivalPartial
            : 0;
    ceiling -= r.arrivalFull - potential;
  }
  if(hasMinimum && a.n>a.ok)ceiling-=r.arrivalFull-r.arrivalPartial;
  if(targets)ceiling=completeSetup&&totalTargets?32+Math.floor(8*(totalTargets-Math.min(totalTargets,stats.slice(0,4).reduce((lost,stat)=>lost+stat.negative,0)))/totalTargets):maximum;
  return {
    stats,
    totalTargets,
    rate,
    base,
    level:targets?level:undefined,
    maximum,
    ceiling,
    critical,
    covered: targets ? TYPES.every((type,i)=>targets[type]>0&&stats[i].positive+stats[i].negative>=targets[type]) : coverage && s.n >= r.serviceMinimum && c.count >= r.cleanMinimum,
    payout: plan.revenue == null ? null : (plan.revenue * rate) / 100,
  };
}
function attainableLevels_(){
  return Array.from({length:9},(_,level)=>32+level);
}
function validRules_(r) {
  if(r.maxCommission!=null)ensure_(Number.isFinite(r.maxCommission)&&r.maxCommission>=r.base&&r.maxCommission<=100,"La comisión máxima debe estar entre la base y 100 %");
  for (const k of Object.keys(DEFAULTS).filter(
    (k) => !["limits", "custom"].includes(k),
  )) {
    ensure_(
      Number.isFinite(r[k]) && r[k] >= 0 && r[k] <= 1000,
      "Parámetro inválido: " + k,
    );
  }
  for (const k of ["serviceMinimum", "cleanMinimum", "reviewStep", "reviewCap"])
    ensure_(
      Number.isInteger(r[k]) && r[k] > 0 && r[k] <= 100,
      "Cantidad inválida",
    );
  ensure_(
    Array.isArray(r.custom) &&
      r.custom.length <= 12 &&
      new Set(r.custom.map((c) => c.type)).size === r.custom.length &&
      r.custom.every(
        (c) =>
          typeof c.type === "string" &&
          Number.isInteger(c.minimum) &&
          c.minimum > 0 &&
          Number.isFinite(c.threshold) &&
          c.threshold >= 0 &&
          c.threshold <= 100 &&
          Number.isInteger(c.bonus) &&
          c.bonus >= 0 &&
          c.bonus <= 100,
      ),
    "Criterio adicional inválido",
  );
  ensure_(
    r.arrivalPartial <= r.arrivalFull &&
      [r.arrivalThreshold, r.serviceThreshold, r.cleanThreshold].every(
        (v) => v <= 100,
      ) &&
      levels_(r).slice(-1)[0] <= 100,
    "Porcentajes inválidos",
  );
  ensure_(
    Array.isArray(r.limits) &&
      r.limits.length === 3 &&
      r.limits.every((v) => Number.isInteger(v) && v > 0),
    "Duraciones inválidas",
  );
  return r;
}

function minutes_(v) {
  const parts = clock_(v).split(":").map(Number);
  return parts[0] * 60 + parts[1];
}
function hhmm_(m) {
  return (
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0")
  );
}
function slotState_(s, now) {
  if (s.status) return s.status;
  if (now < s.date + "T" + s.time) return "Programado";
  return now > s.date + "T" + s.until ? "Vencido" : "Pendiente";
}
function saveSchedule_(db, p) {
  const type = choice_(p.type, [...TYPES, ...db.list("type").map((t) => t.id)]),
    start = minutes_(p.start),
    end = minutes_(p.end);
  ensure_(
    Array.isArray(p.days) &&
      p.days.length &&
      p.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    "Días inválidos",
  );
  ensure_(
    Number.isInteger(p.count) &&
      p.count >= 1 &&
      p.count <= 30 &&
      Number.isInteger(p.window) &&
      p.window > 0 &&
      end - start >= p.window,
    "Horario o plazo inválido",
  );
  const period = choice_(p.period || "day", ["day", "week", "month"]);
  const fixed = Array.from(new Set(p.fixed || []));
  ensure_(
    !fixed.length ||
      ((period !== "day" || fixed.length === p.count) &&
        fixed.every(
          (t) => minutes_(t) >= start && minutes_(t) + p.window <= end,
        )),
    "Horarios fijos inválidos",
  );
  let saturday=null;
  if(p.saturday){
    const saturdayStart=minutes_(p.saturday.start), saturdayEnd=minutes_(p.saturday.end);
    ensure_(saturdayEnd-saturdayStart>=p.window,"Horario del sábado inválido");
    const saturdayFixed=Array.from(new Set(p.saturday.fixed||[]));
    ensure_(Boolean(fixed.length)===Boolean(saturdayFixed.length),"Indicá los horarios fijos del sábado");
    ensure_(!saturdayFixed.length||((period!=="day"||saturdayFixed.length===p.count)&&saturdayFixed.every(t=>minutes_(t)>=saturdayStart&&minutes_(t)+p.window<=saturdayEnd)),"Horarios fijos del sábado inválidos");
    saturday={start:p.saturday.start,end:p.saturday.end,fixed:saturdayFixed};
  }
  const barbers = Array.from(new Set(p.barbers));
  barbers.forEach((id) => barber_(db, id));
  if (p.id) {
    const existing=db.get("schedule",p.id);
    ensure_(existing&&!existing.deleted,"Programación inexistente");
    const now=nowLocal_();
    for(const slot of db.list("slot").filter(s=>s.schedule===p.id&&!s.status&&s.date+"T"+s.time>now))
      db.put("slot",slot.id,Object.assign({},slot,{status:"Cancelado",cancelReason:"Programación editada"}));
    const key=p.id+"/"+now.slice(0,10);
    if(db.get("generated",key))db.put("generated",key,{date:now.slice(0,10),reset:true});
  }
  db.put("schedule", p.id || uid_(), {
    type,
    period,
    saturday,
    days: p.days,
    start: p.start,
    end: p.end,
    count: p.count,
    window: p.window,
    fixed,
    barbers,
    each: p.each === true,
    active: p.active === true,
  });
}
function unavailable_(db, id, d) {
  return (
    db.get("absence", "local/" + d)?.active ||
    db.get("absence", id + "/" + d)?.active ||
    !db.get("user", id)?.active
  );
}
// UTC calendar arithmetic on the local business date avoids DST offsets.
function calendarPeriod_(date, period) {
  const start = new Date(date + "T12:00:00Z"),
    end = new Date(start);
  if (period === "week") {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    end.setTime(start.getTime());
    end.setUTCDate(end.getUTCDate() + 6);
  } else {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  }
  return [start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)];
}
function quantityToday_(rule, date, group, db, random) {
  if (!rule.period || rule.period === "day") {
    const existing=db.list("slot").filter(s=>s.schedule===rule.id&&s.date===date&&s.status!=="Cancelado"&&s.status!=="Reprogramado"&&(!rule.each||s.barber===group[0].id));
    return Math.max(0,rule.count-existing.length);
  }
  let [first, last] = calendarPeriod_(date, rule.period);
  if(rule.period==="week"){
    const monthStart=date.slice(0,7)+"-01";
    const monthEnd=new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10);
    first=first<monthStart?monthStart:first;
    last=last>monthEnd?monthEnd:last;
  }
  const used = db
    .list("slot")
    .filter(
      (s) =>
        s.schedule === rule.id && s.status !== "Cancelado" && s.status !== "Reprogramado" &&
        s.date >= first &&
        s.date <= last &&
        (!rule.each || s.barber === group[0].id),
    ).length;
  const left = Math.max(0, rule.count - used);
  let days = 0;
  for (
    const cursor = new Date(date + "T12:00:00Z");
    cursor.toISOString().slice(0, 10) <= last;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const day = cursor.toISOString().slice(0, 10);
    if (
      rule.days.includes(cursor.getUTCDay()) &&
      group.some((b) => !unavailable_(db, b.id, day))
    )
      days++;
  }
  if (!days) return 0;
  return Math.floor(left / days) + Number(random() < (left % days) / days);
}
function generate_(db, date, random, currentTime) {
  const day = new Date(date + "T12:00:00Z").getUTCDay();
  const occupied = db
    .list("slot")
    .filter((s) => s.date === date && s.status !== "Cancelado");
  const earliest = currentTime ? minutes_(currentTime) : 0;
  for (const rule of db
    .list("schedule")
    .filter((s) => s.active && s.days.includes(day))) {
    const key = rule.id + "/" + date;
    if (db.get("generated", key) && !db.get("generated",key).reset) continue;
    const barbers = db
      .list("user")
      .filter(
        (b) =>
          b.active &&
          b.role === "Barbero" &&
          (!rule.barbers.length || rule.barbers.includes(b.id)),
      );
    const hours = day===6 && rule.saturday ? rule.saturday : rule;
    const groups = rule.each ? barbers.map((b) => [b]) : [barbers];
    let missing = 0;
    for (const group of groups) {
      const present = group.filter((b) => !unavailable_(db, b.id, date));
      if (!present.length) continue;
      const count = quantityToday_(rule, date, group, db, random);
      for (let i = 0; i < count; i++) {
        const candidates = [];
        const low = Math.max(minutes_(hours.start), earliest),
          high = minutes_(hours.end) - rule.window;
        const fixed =
          rule.period && rule.period !== "day"
            ? hours.fixed
            : hours.fixed.slice(i, i + 1);
        for (const b of present) {
          for (let t = low; t <= high; t++) {
            if (fixed.length && !fixed.includes(hhmm_(t))) continue;
            if (
              !occupied.some(
                (s) =>
                  s.barber === b.id &&
                  t < minutes_(s.until) &&
                  t + rule.window > minutes_(s.time),
              )
            )
              candidates.push([b.id, t]);
          }
        }
        if (!candidates.length) {
          missing++;
          continue;
        }
        const [barber, t] =
          candidates[Math.floor(random() * candidates.length)];
        occupied.push(
          db.put("slot", uid_(), {
            schedule: rule.id,
            date,
            time: hhmm_(t),
            until: hhmm_(t + rule.window),
            type: rule.type,
            barber,
            status: "",
            randomTime: !hours.fixed.length,
          }),
        );
      }
    }
    db.put("generated", key, { date, missing });
  }
}

function tick_() {
  const jobs = locked_(() => {
    const db = db_();
    const now = nowLocal_();
    db.action = "Programación automática";
    rollover_(db, now);
    generate_(db, now.slice(0, 10), Math.random, now.slice(11));
    const jobs = [];
    for (const slot of db.list("slot")) {
      if (!["Pendiente", "Vencido"].includes(slotState_(slot, now))) continue;
      for (const device of db.list("device")) {
        const user = db.get("user", device.user);
        const key = slot.id + "/" + device.id;
        const notice = db.get("notice", key);
        if (!device.active || !device.subscription || !user?.active ||
            user.role === "Barbero" || user.version !== device.version ||
            notice?.sent || notice?.leaseUntil > Date.now() || jobs.length >= 20) continue;
        const claim = uid_();
        db.put("notice", key, { claim, leaseUntil: Date.now() + 120000 });
        jobs.push({key, claim, slot, device});
      }
    }
    db.commit();
    return jobs;
  });

  for (const job of jobs) {
    let status = 0;
    try {
      status = sendPush_(job.device.subscription, job.slot);
    } catch (error) {
      console.warn("Fallo en envío push: " + String(error));
    }
    locked_(() => {
      const db = db_();
      const notice = db.get("notice", job.key);
      if (notice?.claim !== job.claim || notice.sent) return;
      db.action = "Envío de notificación";
      if (status >= 200 && status < 300) {
        db.put("notice", job.key, { sent: nowLocal_() });
      } else {
        db.put("notice", job.key, { leaseUntil: 0 });
        if ([404, 410].includes(status)) {
          const current = db.get("device", job.device.id);
          if (current?.active && JSON.stringify(current.subscription) === JSON.stringify(job.device.subscription))
            db.put("device", job.device.id, Object.assign({}, current, {active:false}));
        }
      }
      db.commit();
    });
  }
}

// El editor ejecuta instalarNubControl con la cuenta propietaria. La Web App recibe las solicitudes mediante doPost.
const HEADER = [
  "Entidad",
  "ID",
  "Fecha UTC",
  "Actor",
  "Rol",
  "Operación",
  "Motivo",
  "Datos JSON",
];
function prop_(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}
function uid_() {
  return Utilities.getUuid();
}
function digest_(v) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v),
  );
}
function locked_(f) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    throw Error("El sistema está procesando otra operación. Esperá unos segundos y volvé a intentar.");
  }
  try {
    return f();
  } finally {
    lock.releaseLock();
  }
}
function nowLocal_() {
  return Utilities.formatDate(new Date(), dbTimeZone_(), "yyyy-MM-dd'T'HH:mm");
}
function dbTimeZone_() {
  return prop_("TIME_ZONE") || "America/Argentina/Buenos_Aires";
}
function book_() {
  const id = (prop_("SHEET_ID") || "").trim();
  ensure_(/^[A-Za-z0-9_-]+$/.test(id), "Revisá SHEET_ID en Apps Script y ejecutá instalarNubControl desde la hoja.");
  return SpreadsheetApp.openById(id);
}
function instalarNubControl() {
  return locked_(() => {
    if (!prop_("SHEET_ID")) {
      const bound = SpreadsheetApp.getActiveSpreadsheet();
      ensure_(bound, "Abrí Apps Script desde la hoja del proyecto.");
      PropertiesService.getScriptProperties().setProperty(
        "SHEET_ID",
        bound.getId(),
      );
    }
    const b = book_(),
      sheet = b.getSheetByName("Registro") || b.insertSheet("Registro");
    if (!sheet.getLastRow()) sheet.appendRow(HEADER);
    ensure_(
      JSON.stringify(sheet.getRange(1, 1, 1, 8).getValues()[0]) ===
        JSON.stringify(HEADER),
      "Encabezados incompatibles",
    );
    const db = db_();
    initializeAccess_(db);
    if (!db.list("rule").length) db.put("rule", "2000-01", { rules: DEFAULTS });
    db.commit();
    PropertiesService.getScriptProperties().deleteProperty(
      "INITIAL_ADMIN_PASSWORD",
    );
    if (
      !ScriptApp.getProjectTriggers().some(
        (t) => t.getHandlerFunction() === "tick_",
      )
    )
      ScriptApp.newTrigger("tick_").timeBased().everyMinutes(5).create();
  });
}
function db_() {
  const sh = book_().getSheetByName("Registro"),
    rows = sh.getDataRange().getValues().slice(1),
    index = new Map(),
    queue = [];
  for (const [kind, id, , , , , , json] of rows)
    index.set(kind + "/" + id, JSON.parse(json));
  const db = {
    actor: { id: "sistema", role: "Sistema" },
    action: "Inicialización",
    reason: "",
    rows,
    list: (kind) =>
      Array.from(index.entries())
        .filter(([k]) => k.startsWith(kind + "/"))
        .map(([, v]) => v),
    get: (kind, id) => index.get(kind + "/" + id),
    put(kind, id, values) {
      const item = Object.assign({}, values, { id }),
        json = JSON.stringify(item);
      ensure_(json.length < 49000, "Registro demasiado extenso");
      queue.push([
        kind,
        id,
        new Date().toISOString(),
        db.actor.id,
        db.actor.role,
        db.action,
        JSON.stringify(db.reason),
        json,
      ]);
      index.set(kind + "/" + id, item);
      return item;
    },
    commit() {
      if (queue.length) {
        const range = sh.getRange(sh.getLastRow() + 1, 1, queue.length, 8);
        range.setNumberFormat("@");
        range.setValues(queue);
        SpreadsheetApp.flush();
        queue.length = 0;
      }
    },
  };
  return db;
}
function txt_(s, max) {
  ensure_(
    typeof s === "string" && s.trim().length > 0 && s.length <= max,
    "Texto inválido",
  );
  return s.trim();
}
function month_(s) {
  ensure_(/^20\d\d-(0[1-9]|1[0-2])$/.test(s), "Mes inválido");
  return s;
}
function date_(s) {
  month_(String(s).slice(0, 7));
  ensure_(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s,
    "Fecha inválida",
  );
  return s;
}
function clock_(v) {
  ensure_(/^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Hora inválida");
  return v;
}
function choice_(v, allowed) {
  ensure_(allowed.includes(v), "Opción inválida");
  return v;
}
function doPost(e) {
  try {
    ensure_(e.postData.length <= 3200000, "Solicitud demasiado grande");
    const q = JSON.parse(e.postData.contents);
    let snapshot;
    const data = locked_(() => {
      const db = db_();
      if(q.action==="view"||q.action==="adminSettlement")db.deferCash=true;
      const value = dispatch_(db, q);
      db.commit();
      snapshot=db;
      return value;
    });
    if(q.action==="view"){
      const month=month_(q.data.month);
      for(const person of data.results){
        if(person.closed)continue;
        const cash=caja_(snapshot,person.id,month);
        const configured=snapshot.get("cash",person.id);
        if(configured?.cell)person.plan.revenue=cash.revenue;
        person.cashError=cash.error;
        const revenue=person.plan.revenue;
        person.payout=revenue==null?null:revenue*person.rate/100;
        person.total=revenue==null?null:Math.max(person.payout,person.guarantee||0);
      }
    }
    if(q.action==="adminSettlement"&&!data.current.closed){
      const cash=caja_(snapshot,data.barber,data.month), configured=snapshot.get("cash",data.barber), person=data.current;
      if(configured?.cell)person.plan.revenue=cash.revenue;
      person.cashError=cash.error;
      const revenue=person.plan.revenue;
      person.payout=revenue==null?null:revenue*person.rate/100;
      person.total=revenue==null?null:Math.max(person.payout,person.guarantee||0);
    }
    return json_({ ok: true, data });
  } catch (e) {
    return json_({
      ok: false,
      error: String(e.message || "Error del servicio").slice(0, 250),
    });
  }
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function publicUser_(u) {
  return { id: u.id, name: u.name, role: u.role, active: u.active };
}
function authenticated_(db, token) {
  const s = db.get("session", digest_(String(token))),
    u = s && db.get("user", s.user);
  ensure_(
    u &&
      u.active &&
      db.get("credential", u.id) &&
      u.version === s.version &&
      s.expires > Date.now(),
    "Sesión expirada",
  );
  return u;
}
