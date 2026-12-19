
const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
    function randomSeed() { return Math.floor(Math.random() * 900000000) + 100000000; }
    function seededRandom(seed) { let value = seed >>> 0; return () => { value += 0x6D2B79F5; let t = value; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    const pick = (rng, list) => list[Math.floor(rng() * list.length)];
    const int = (rng, min, max) => Math.floor(rng() * (max - min + 1)) + min;
    const chance = (rng, probability) => rng() < probability;
    const n = value => Number(value.toFixed(1));
const PALETTES = [
        { skin: "#6b6861", shade: "#34303a", light: "#a69b8b", ink: "#0d0b10", iris: "#e0b65c", accent: "#708e80", deep: "#1b171f" },
        { skin: "#70575d", shade: "#3b2934", light: "#ac8585", ink: "#0c080e", iris: "#c4d36c", accent: "#86546a", deep: "#1d111a" },
        { skin: "#58645f", shade: "#2d3b3b", light: "#a0b0a2", ink: "#091011", iris: "#dfb66a", accent: "#688f8a", deep: "#182120" },
        { skin: "#786348", shade: "#49392f", light: "#b49b76", ink: "#110d0a", iris: "#b3c47d", accent: "#a56e55", deep: "#241b16" },
        { skin: "#555c6d", shade: "#303442", light: "#9ba3a7", ink: "#0a0b13", iris: "#e2b765", accent: "#7f93aa", deep: "#191d29" },
        { skin: "#754d5a", shade: "#422938", light: "#ad7d83", ink: "#10070e", iris: "#cadb85", accent: "#965d77", deep: "#21121e" },
        { skin: "#626b4d", shade: "#39432f", light: "#a3a782", ink: "#0c1109", iris: "#d3a36b", accent: "#84935e", deep: "#1b2416" },
        { skin: "#765b4c", shade: "#44302d", light: "#af8970", ink: "#120a09", iris: "#9ed0c2", accent: "#a57661", deep: "#241714" },
        { skin: "#5e5866", shade: "#34303f", light: "#a19aa1", ink: "#0c0a11", iris: "#d2ad6c", accent: "#92758e", deep: "#1d1926" },
        { skin: "#827966", shade: "#51483f", light: "#b9aa91", ink: "#17120f", iris: "#a6c99e", accent: "#978b82", deep: "#29221f" }
      ];
      const MOODS = ["dissociated", "predatory", "terrified", "anguished", "calm", "blank"];
      const ANATOMIES = ["abyssal", "insectoid", "porcelain", "biomech", "cosmic", "almost-human", "flesh-mutation", "mineral"];
      const FACE_ENUMS = {
        mood: new Set(["random", ...MOODS]),
        anatomy: new Set(["random", ...ANATOMIES]),
        eyeStyle: new Set(["random", "uneven", "clustered", "vertical", "many", "embedded"]),
        mouthStyle: new Set(["random", "stretched", "teeth", "vertical", "sealed", "double"]),
        structure: new Set(["soft", "mixed", "angular"])
      };
      const FACE_DEFAULTS = { mood:"random", anatomy:"random", eyeStyle:"random", mouthStyle:"random", structure:"mixed", weirdness:100, number:1, edits:[] };
      const FACE_EDIT_KEYS = /^(?:eye-\d{1,2}|mouth|mouth-2|nose|ears|appendages|details)$/;
      const FACE_EDIT_DEFAULT = Object.freeze({ x:0, y:0, sx:1, sy:1, skewX:0, skewY:0, distort:0, rotation:0, flipX:false });
      function sanitizeFaceEdits(raw) {
        if (raw === undefined) return [];
        if (!Array.isArray(raw) || raw.length > 16) return null;
        const seen = new Set(), clean = [];
        for (const item of raw) {
          if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.key !== 'string' || !FACE_EDIT_KEYS.test(item.key) || seen.has(item.key)) return null;
          const allowed = new Set(['key','x','y','sx','sy','skewX','skewY','distort','rotation','flipX']);
          if (Object.keys(item).some(key => !allowed.has(key))) return null;
          const number = (key, fallback, min, max) => {
            if (item[key] === undefined) return fallback;
            if (typeof item[key] !== 'number' || !Number.isFinite(item[key])) return null;
            return Math.max(min, Math.min(max, item[key]));
          };
          const x = number('x',0,-180,180), y = number('y',0,-180,180), sx = number('sx',1,.35,2.8), sy = number('sy',1,.35,2.8);
          const skewX = number('skewX',0,-55,55), skewY = number('skewY',0,-55,55), distort = number('distort',0,-70,70), rotation = number('rotation',0,-180,180);
          if ([x,y,sx,sy,skewX,skewY,distort,rotation].some(value => value === null)) return null;
          if (item.flipX !== undefined && typeof item.flipX !== 'boolean') return null;
          seen.add(item.key);
          const edit = { key:item.key, x, y, sx, sy, skewX, skewY, distort, rotation, flipX:item.flipX === true };
          if (Object.keys(FACE_EDIT_DEFAULT).some(key => edit[key] !== FACE_EDIT_DEFAULT[key])) clean.push(edit);
        }
        return clean;
      }
      function boundedFaceNumber(value, min, max, fallback) {
        const parsed = typeof value === "number" ? value : (typeof value === "string" && /^\d{1,12}$/.test(value) ? Number(value) : NaN);
        return Number.isSafeInteger(parsed) ? Math.max(min, Math.min(max, parsed)) : fallback;
      }
      function sanitizeFaceConfig(raw) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
        const seed = boundedFaceNumber(raw.seed, 1, 0xffffffff, null);
        if (seed === null) return null;
        const edits = sanitizeFaceEdits(raw.edits);
        if (edits === null) return null;
        const finiteWeirdness = typeof raw.weirdness === "number" || (typeof raw.weirdness === "string" && /^\d{1,3}(?:\.\d+)?$/.test(raw.weirdness)) ? Number(raw.weirdness) : NaN;
        const enumValue = (key) => FACE_ENUMS[key].has(raw[key]) ? raw[key] : FACE_DEFAULTS[key];
        return {
          seed,
          mood: enumValue("mood"),
          anatomy: enumValue("anatomy"),
          eyeStyle: enumValue("eyeStyle"),
          mouthStyle: enumValue("mouthStyle"),
          structure: enumValue("structure"),
          weirdness: Number.isFinite(finiteWeirdness) ? Math.max(0, Math.min(100, finiteWeirdness)) : FACE_DEFAULTS.weirdness,
          number: boundedFaceNumber(raw.number, 1, 999999, FACE_DEFAULTS.number),
          edits
        };
      }
      function sanitizeFaceLabel(value, fallback = "") {
        return String(typeof value === "string" ? value : fallback).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 80);
      }
      const ANATOMY_LABELS = { abyssal: "Abyssal organism", insectoid: "Insectoid", porcelain: "Living porcelain", biomech: "Bio-mechanical", cosmic: "Cosmic anomaly", "almost-human": "Almost human", "flesh-mutation": "Flesh mutation", mineral: "Mineral / bone" };
      const NAME_A = ["The sideways", "The patient", "The distant", "The damp", "The polite", "The hungry", "The forgotten", "The overripe", "The velvet", "The borrowed", "The unfinished", "The nervous", "The hollow", "The curious", "The last"];
      const NAME_B = ["witness", "visitor", "relative", "observer", "stranger", "ancestor", "neighbor", "impostor", "sleepwalker", "specimen", "caretaker", "messenger", "guest", "reflection", "thing"];

      function createFacePath(cx, cy, w, h, form, rng) {
        const left = cx - w, right = cx + w, top = cy - h, bottom = cy + h;
        const asym = (rng() - .5) * .18;
        const topX = cx + asym * w;
        if (form === "square") {
          return `M ${n(topX-w*.48)} ${n(top)} C ${n(left+w*.08)} ${n(top-h*.06)} ${n(left-w*.04)} ${n(cy-h*.65)} ${n(left)} ${n(cy-h*.12)} Q ${n(left-w*.08)} ${n(cy+h*.58)} ${n(cx-w*.52)} ${n(bottom-h*.03)} Q ${n(cx)} ${n(bottom+h*.12)} ${n(cx+w*.56)} ${n(bottom-h*.08)} Q ${n(right+w*.08)} ${n(cy+h*.48)} ${n(right)} ${n(cy-h*.08)} C ${n(right+w*.03)} ${n(top-h*.58)} ${n(cx+w*.54)} ${n(top-h*.08)} ${n(topX+w*.48)} ${n(top)} Z`;
        }
        if (form === "diamond") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.62)} ${n(top-h*.02)} ${n(right+w*.07)} ${n(cy-h*.33)} ${n(right)} ${n(cy+h*.04)} Q ${n(cx+w*.82)} ${n(cy+h*.83)} ${n(cx+w*.14)} ${n(bottom)} Q ${n(cx-w*.03)} ${n(bottom+h*.09)} ${n(cx-w*.19)} ${n(bottom-h*.02)} Q ${n(left-w*.08)} ${n(cy+h*.42)} ${n(left)} ${n(cy-h*.02)} C ${n(left-w*.02)} ${n(top-h*.35)} ${n(cx-w*.57)} ${n(top-h*.02)} ${n(topX)} ${n(top)} Z`;
        }
        if (form === "pear") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.78)} ${n(top-h*.08)} ${n(right+w*.04)} ${n(cy-h*.38)} ${n(right-w*.02)} ${n(cy+h*.25)} C ${n(right-w*.07)} ${n(cy+h*.82)} ${n(cx+w*.58)} ${n(bottom+h*.14)} ${n(cx)} ${n(bottom)} C ${n(cx-w*.57)} ${n(bottom+h*.11)} ${n(left-w*.08)} ${n(cy+h*.73)} ${n(left)} ${n(cy+h*.08)} C ${n(left-w*.08)} ${n(cy-h*.55)} ${n(cx-w*.67)} ${n(top-h*.03)} ${n(topX)} ${n(top)} Z`;
        }
        if (form === "long") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.57)} ${n(top-h*.04)} ${n(right+w*.18)} ${n(cy-h*.46)} ${n(right-w*.04)} ${n(cy+h*.08)} C ${n(right-w*.13)} ${n(cy+h*.72)} ${n(cx+w*.5)} ${n(bottom+h*.05)} ${n(cx)} ${n(bottom)} C ${n(cx-w*.53)} ${n(bottom+h*.06)} ${n(left-w*.06)} ${n(cy+h*.68)} ${n(left)} ${n(cy-h*.05)} C ${n(left-w*.07)} ${n(top-h*.42)} ${n(cx-w*.55)} ${n(top-h*.03)} ${n(topX)} ${n(top)} Z`;
        }
        if (form === "wide") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.72)} ${n(top-h*.03)} ${n(right+w*.23)} ${n(cy-h*.2)} ${n(right+w*.12)} ${n(cy+h*.2)} C ${n(right+w*.1)} ${n(cy+h*.82)} ${n(cx+w*.42)} ${n(bottom+h*.1)} ${n(cx)} ${n(bottom)} C ${n(cx-w*.46)} ${n(bottom+h*.1)} ${n(left-w*.1)} ${n(cy+h*.78)} ${n(left-w*.1)} ${n(cy+h*.08)} C ${n(left-w*.17)} ${n(cy-h*.28)} ${n(cx-w*.66)} ${n(top-h*.02)} ${n(topX)} ${n(top)} Z`;
        }
        if (form === "triangular") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.4)} ${n(top-h*.12)} ${n(right+w*.18)} ${n(cy-h*.48)} ${n(right)} ${n(cy-h*.02)} Q ${n(cx+w*.75)} ${n(cy+h*.62)} ${n(cx+w*.18)} ${n(bottom)} Q ${n(cx)} ${n(bottom+h*.06)} ${n(cx-w*.18)} ${n(bottom)} Q ${n(cx-w*.75)} ${n(cy+h*.62)} ${n(left)} ${n(cy-h*.02)} C ${n(left-w*.18)} ${n(cy-h*.48)} ${n(cx-w*.4)} ${n(top-h*.12)} ${n(topX)} ${n(top)} Z`;
        }
        if (form === "notched") {
          return `M ${n(topX)} ${n(top)} C ${n(cx+w*.52)} ${n(top-h*.08)} ${n(right+w*.12)} ${n(cy-h*.58)} ${n(right)} ${n(cy-h*.06)} L ${n(right-w*.09)} ${n(cy+h*.23)} Q ${n(right-w*.3)} ${n(cy+h*.55)} ${n(cx+w*.48)} ${n(bottom-h*.02)} Q ${n(cx)} ${n(bottom+h*.12)} ${n(cx-w*.43)} ${n(bottom-h*.08)} Q ${n(left-w*.2)} ${n(cy+h*.62)} ${n(left)} ${n(cy+h*.08)} L ${n(left+w*.1)} ${n(cy-h*.19)} C ${n(left+w*.04)} ${n(top-h*.52)} ${n(cx-w*.55)} ${n(top-h*.04)} ${n(topX)} ${n(top)} Z`;
        }
        return `M ${n(topX)} ${n(top)} C ${n(cx+w*.65)} ${n(top-h*.04)} ${n(right+w*.15)} ${n(cy-h*.46)} ${n(right)} ${n(cy+h*.08)} C ${n(right+w*.05)} ${n(cy+h*.76)} ${n(cx+w*.52)} ${n(bottom+h*.07)} ${n(cx)} ${n(bottom)} C ${n(cx-w*.55)} ${n(bottom+h*.05)} ${n(left-w*.1)} ${n(cy+h*.75)} ${n(left)} ${n(cy+h*.02)} C ${n(left-w*.08)} ${n(top-h*.45)} ${n(cx-w*.61)} ${n(top-h*.04)} ${n(topX)} ${n(top)} Z`;
      }

      function faceEditFor(config, key) { return config.edits?.find(edit => edit.key === key) || FACE_EDIT_DEFAULT; }
      function faceEditTransform(edit, cx, cy) {
        const sx = (edit.sx || 1) * (edit.flipX ? -1 : 1), sy = edit.sy || 1;
        return `translate(${n(edit.x || 0)} ${n(edit.y || 0)}) translate(${n(cx)} ${n(cy)}) rotate(${n(edit.rotation || 0)}) skewX(${n(edit.skewX || 0)}) skewY(${n(edit.skewY || 0)}) scale(${n(sx)} ${n(sy)}) translate(${n(-cx)} ${n(-cy)})`;
      }
      function facePartAttrs(config, key, cx, cy, label) {
        const edit=faceEditFor(config,key),filter=Math.abs(edit.distort)>.01?` filter="url(#face-${config.seed}-warp-${key})"`:'';
        return `class="face-edit-part" data-face-key="${key}" data-face-label="${esc(label)}" data-face-origin-x="${n(cx)}" data-face-origin-y="${n(cy)}" tabindex="0" focusable="true" role="button" aria-label="Sculpt ${esc(label)}" transform="${faceEditTransform(edit,cx,cy)}"${filter}`;
      }
      function makeEye(x, y, size, mood, palette, rng, weirdness, index, anatomy, config) {
        const weird = weirdness / 100;
        const w = size * pick(rng, [.72, .88, 1, 1.18, 1.42]);
        const h = size * pick(rng, [.48, .62, .8, 1.04, 1.28]);
        const tilt = int(rng, -24, 24) * (.35 + weird * .8);
        const ex = x + (rng() - .5) * 12 * weird;
        const ey = y + (rng() - .5) * 16 * weird;
        const shape = pick(rng, ["almond", "round", "vertical", "narrow", "diamond", "drooping"]);
        const irisR = Math.max(4, size * pick(rng, [.25, .32, .4, .48]));
        const px = ex + int(rng, -Math.round(size*.24), Math.round(size*.24));
        const py = ey + int(rng, -Math.round(size*.14), Math.round(size*.14));
        const socket = `<ellipse cx="${n(ex)}" cy="${n(ey)}" rx="${n(w*1.3)}" ry="${n(h*1.38)}" fill="#100e14" opacity=".88"/><ellipse cx="${n(ex)}" cy="${n(ey+2)}" rx="${n(w*1.12)}" ry="${n(h*1.2)}" fill="${palette.deep}" opacity=".9"/>`;
        let white = "";
        if (shape === "almond") white = `<path d="M ${n(ex-w)} ${n(ey)} Q ${n(ex)} ${n(ey-h*1.5)} ${n(ex+w)} ${n(ey)} Q ${n(ex)} ${n(ey+h*1.5)} ${n(ex-w)} ${n(ey)}Z" fill="${palette.light}"/>`;
        if (shape === "round") white = `<ellipse cx="${n(ex)}" cy="${n(ey)}" rx="${n(w*.88)}" ry="${n(h*.9)}" fill="${palette.light}"/>`;
        if (shape === "vertical") white = `<ellipse cx="${n(ex)}" cy="${n(ey)}" rx="${n(w*.72)}" ry="${n(h*1.3)}" fill="${palette.light}"/>`;
        if (shape === "narrow") white = `<path d="M ${n(ex-w)} ${n(ey+2)} Q ${n(ex)} ${n(ey-h*.55)} ${n(ex+w)} ${n(ey-2)} Q ${n(ex)} ${n(ey+h*.7)} ${n(ex-w)} ${n(ey+2)}Z" fill="${palette.light}"/>`;
        if (shape === "diamond") white = `<path d="M ${n(ex)} ${n(ey-h*1.3)} L ${n(ex+w)} ${n(ey)} L ${n(ex)} ${n(ey+h*1.3)} L ${n(ex-w)} ${n(ey)}Z" fill="${palette.light}"/>`;
        if (shape === "drooping") white = `<path d="M ${n(ex-w)} ${n(ey-h*.35)} Q ${n(ex)} ${n(ey-h*1.25)} ${n(ex+w)} ${n(ey-h*.18)} Q ${n(ex+w*.55)} ${n(ey+h*1.6)} ${n(ex-w*.6)} ${n(ey+h*.5)}Z" fill="${palette.light}"/>`;
        let pupil = "";
        const pupilType = pick(rng, ["slit", "pin", "double", "ring", "star"]);
        if (pupilType === "slit") pupil = `<ellipse cx="${n(px)}" cy="${n(py)}" rx="${n(irisR*.34)}" ry="${n(irisR*1.24)}" fill="${palette.ink}"/>`;
        if (pupilType === "pin") pupil = `<circle cx="${n(px)}" cy="${n(py)}" r="${n(irisR*.2)}" fill="${palette.ink}"/>`;
        if (pupilType === "double") pupil = `<circle cx="${n(px-irisR*.34)}" cy="${n(py)}" r="${n(irisR*.54)}" fill="${palette.ink}"/><circle cx="${n(px+irisR*.34)}" cy="${n(py)}" r="${n(irisR*.54)}" fill="${palette.ink}"/>`;
        if (pupilType === "ring") pupil = `<circle cx="${n(px)}" cy="${n(py)}" r="${n(irisR*.78)}" fill="none" stroke="${palette.ink}" stroke-width="${n(Math.max(2,irisR*.3))}"/><circle cx="${n(px)}" cy="${n(py)}" r="${n(irisR*.2)}" fill="${palette.ink}"/>`;
        if (pupilType === "star") pupil = `<path d="M ${n(px)} ${n(py-irisR)} L ${n(px+irisR*.28)} ${n(py-irisR*.25)} L ${n(px+irisR)} ${n(py)} L ${n(px+irisR*.28)} ${n(py+irisR*.25)} L ${n(px)} ${n(py+irisR)} L ${n(px-irisR*.28)} ${n(py+irisR*.25)} L ${n(px-irisR)} ${n(py)} L ${n(px-irisR*.28)} ${n(py-irisR*.25)}Z" fill="${palette.ink}"/>`;
        const iris = `<circle cx="${n(px)}" cy="${n(py)}" r="${n(irisR*1.15)}" fill="${palette.accent}"/><circle cx="${n(px)}" cy="${n(py)}" r="${n(irisR)}" fill="${palette.iris}"/>${pupil}<circle cx="${n(px-irisR*.22)}" cy="${n(py-irisR*.3)}" r="${n(Math.max(1.7,irisR*.13))}" fill="#fff" opacity=".9"/>`;
        const lid = `<path d="M ${n(ex-w*1.05)} ${n(ey-h*.04)} Q ${n(ex)} ${n(ey-h*1.7)} ${n(ex+w*1.05)} ${n(ey-h*.04)}" fill="none" stroke="${palette.ink}" stroke-width="${n(size*.16)}" stroke-linecap="round"/><path d="M ${n(ex-w*.88)} ${n(ey+h*.12)} Q ${n(ex)} ${n(ey+h*1.55)} ${n(ex+w*.88)} ${n(ey+h*.12)}" fill="none" stroke="${palette.shade}" stroke-width="${n(size*.09)}" stroke-linecap="round"/>`;
        let veins = "";
        if (weird > 42 && chance(rng, .76)) {
          const count = int(rng, 2, 5);
          veins = Array.from({length: count}, () => {
            const side = chance(rng,.5) ? -1 : 1;
            const sx = ex + side * int(rng, Math.round(w*.55), Math.round(w*.95));
            const sy = ey + int(rng,-Math.round(h*.55),Math.round(h*.55));
            return `<path d="M ${n(sx)} ${n(sy)} q ${n(side*int(rng,5,12))} ${n(int(rng,-8,8))} ${n(side*int(rng,12,21))} ${n(int(rng,7,19))}" fill="none" stroke="${palette.accent}" stroke-width="1.5" opacity=".62"/>`;
          }).join("");
        }
        const stitches = weird > 82 && chance(rng,.26) ? `<path d="M ${n(ex-w*1.12)} ${n(ey)} l 9 -7 m -8 13 l 9 -7 M ${n(ex+w*.86)} ${n(ey)} l 8 -7 m -7 13 l 8 -7" stroke="${palette.light}" stroke-width="2.4" stroke-linecap="round"/>` : "";
        const extraPupils = weird > 88 && chance(rng,.22) ? `<circle cx="${n(ex+int(rng,-w*.35,w*.35))}" cy="${n(ey+int(rng,-h*.3,h*.3))}" r="${n(irisR*.19)}" fill="${palette.ink}"/>` : "";
        const expression = mood === "terrified" ? `<path d="M ${n(ex-w)} ${n(ey-h*1.45)} Q ${n(ex)} ${n(ey-h*2.05)} ${n(ex+w)} ${n(ey-h*1.45)}" fill="none" stroke="${palette.ink}" stroke-width="${n(size*.13)}" stroke-linecap="round"/>` : "";
        const gazeX = int(rng, -7, 7);
        const gazeY = int(rng, -5, 5);
        const gazeDelay = (-(rng() * 9)).toFixed(2);
        const gazeDuration = (5.5 + rng() * 7).toFixed(2);
        // Different duration and phase per eye make the blink independent and visibly staggered.
        const blinkDuration = (4.2 + (index % 4) * .62 + rng() * .9).toFixed(2);
        const blinkDelay = (-(index * .83 + rng() * 3.7)).toFixed(2);
        const blinkStyle = `--blink-duration:${blinkDuration}s;--blink-delay:${blinkDelay}s`;
        const gaze = `<g class="face-gaze" style="--gaze-x:${gazeX}px;--gaze-y:${gazeY}px;--gaze-delay:${gazeDelay}s;--gaze-duration:${gazeDuration}s">${white}${iris}${extraPupils}</g>`;
        const shutLid = `<path class="face-eye-shut" d="M ${n(ex-w*1.08)} ${n(ey)} Q ${n(ex)} ${n(ey-h*.35)} ${n(ex+w*1.08)} ${n(ey)} Q ${n(ex)} ${n(ey+h*.72)} ${n(ex-w*1.08)} ${n(ey)}Z" fill="${palette.skin}" stroke="${palette.ink}" stroke-width="${n(Math.max(2,size*.1))}" stroke-linejoin="round"/><path class="face-eye-shut" d="M ${n(ex-w*.78)} ${n(ey+2)} Q ${n(ex)} ${n(ey+h*.45)} ${n(ex+w*.78)} ${n(ey+2)}" fill="none" stroke="${palette.light}" stroke-width="${n(Math.max(1.5,size*.045))}"/>`;
        const blinkPhase = (Math.abs(Number(blinkDelay)) + index * .371).toFixed(3);
        const key = `eye-${index}`;
        return `<g ${facePartAttrs(config,key,ex,ey,index===0?'left eye':index===1?'right eye':`extra eye ${index-1}`)}><g class="face-eye-motion" data-eye-x="${n(ex)}" data-eye-y="${n(ey)}" data-eye-tilt="${n(tilt)}" data-eye-period="${blinkDuration}" data-eye-phase="${blinkPhase}" data-gaze-x="${gazeX}" data-gaze-y="${gazeY}"><g class="face-eye-blink" data-eye-live="true" style="${blinkStyle}">${veins}${socket}${gaze}${lid}${stitches}${expression}</g><g class="face-eye-lid" style="${blinkStyle}">${shutLid}</g></g></g>`;
      }

      function makeMouth(cx, y, palette, mood, rng, weirdness, requestedStyle = "random") {
        const w = int(rng, 34, 66) * (1 + weirdness / 145);
        const h = int(rng, 13, 27);
        const styles = weirdness >= 85 ? ["slit", "teeth", "vertical", "zipper", "spiral", "ragged", "stitched"] : ["smile", "frown", "oval", "slit", "teeth", "wavy", "vertical", "zipper", "spiral", "ragged", "stitched"];
        const mapped = { stretched: "smile", vertical: "vertical", sealed: "stitched" };
        const style = requestedStyle === "random" || requestedStyle === "double" ? pick(rng, styles) : (mapped[requestedStyle] || requestedStyle);
        const fill = palette.deep;
        let mouth = "";
        if (style === "smile") {
          mouth = `<path d="M ${n(cx-w)} ${n(y)} Q ${n(cx)} ${n(y+h*2.7)} ${n(cx+w)} ${n(y)} Q ${n(cx)} ${n(y+h*.5)} ${n(cx-w)} ${n(y)}Z" fill="${fill}" stroke="${palette.ink}" stroke-width="7" stroke-linejoin="round"/><path d="M ${n(cx-w*.76)} ${n(y+h*.52)} Q ${n(cx)} ${n(y+h*1.2)} ${n(cx+w*.76)} ${n(y+h*.52)}" stroke="${palette.light}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
        } else if (style === "frown") {
          mouth = `<path d="M ${n(cx-w)} ${n(y+h)} Q ${n(cx)} ${n(y-h*.85)} ${n(cx+w)} ${n(y+h*.4)}" stroke="${palette.ink}" stroke-width="9" fill="none" stroke-linecap="round"/>`;
        } else if (style === "oval" || style === "vertical") {
          mouth = `<path d="M ${n(cx)} ${n(y-h*1.3)} C ${n(cx-w*.72)} ${n(y-h*.6)} ${n(cx-w*.7)} ${n(y+h)} ${n(cx)} ${n(y+h*1.4)} C ${n(cx+w*.7)} ${n(y+h)} ${n(cx+w*.72)} ${n(y-h*.6)} ${n(cx)} ${n(y-h*1.3)}Z" fill="${fill}" stroke="${palette.ink}" stroke-width="7"/><path d="M ${n(cx-w*.32)} ${n(y+h*.72)} Q ${n(cx)} ${n(y+h*1.3)} ${n(cx+w*.3)} ${n(y+h*.68)}" stroke="${palette.accent}" stroke-width="5" fill="none" opacity=".9"/>`;
        } else if (style === "slit") {
          mouth = `<path d="M ${n(cx-w)} ${n(y)} Q ${n(cx)} ${n(y-h*.82)} ${n(cx+w)} ${n(y)} Q ${n(cx)} ${n(y+h*.78)} ${n(cx-w)} ${n(y)}Z" fill="${fill}" stroke="${palette.ink}" stroke-width="7"/>`;
        } else if (style === "teeth" || style === "ragged") {
          const toothCount = int(rng, style === "ragged" ? 7 : 9, style === "ragged" ? 14 : 17);
          const teeth = Array.from({length: toothCount}, (_, i) => {
            const tx = cx-w*.8 + i*(w*1.6/Math.max(1,toothCount-1));
            const toothHeight = int(rng, style === "ragged" ? 8 : 10, style === "ragged" ? 25 : 20);
            const direction = i % 2 ? 1 : -1;
            return `<path d="M ${n(tx)} ${n(y)} l ${n(int(rng,3,7))} ${n(toothHeight*direction)} l ${n(int(rng,3,7))} ${n(-toothHeight*direction)}" fill="${palette.light}" stroke="${palette.ink}" stroke-width="1.6"/>`;
          }).join("");
          mouth = `<path d="M ${n(cx-w)} ${n(y)} Q ${n(cx)} ${n(y-h*1.1)} ${n(cx+w)} ${n(y)} Q ${n(cx)} ${n(y+h*1.35)} ${n(cx-w)} ${n(y)}Z" fill="${fill}" stroke="${palette.ink}" stroke-width="7"/>${teeth}`;
        } else if (style === "wavy") {
          mouth = `<path d="M ${n(cx-w)} ${n(y)} C ${n(cx-w*.55)} ${n(y-h*1.2)} ${n(cx-w*.24)} ${n(y+h*1.3)} ${n(cx)} ${n(y)} S ${n(cx+w*.55)} ${n(y-h*1.1)} ${n(cx+w)} ${n(y+h*.1)}" fill="none" stroke="${palette.ink}" stroke-width="9" stroke-linecap="round"/>`;
        } else if (style === "zipper") {
          const teeth = Array.from({length: 13}, (_, i) => { const tx = cx-w*.8 + i*(w*1.6/12); return `<path d="M ${n(tx)} ${n(y-6)} l 7 12" stroke="${palette.light}" stroke-width="3.2" stroke-linecap="round"/>`; }).join("");
          mouth = `<path d="M ${n(cx-w)} ${n(y)} Q ${n(cx)} ${n(y-h*.6)} ${n(cx+w)} ${n(y)}" fill="none" stroke="${palette.ink}" stroke-width="8" stroke-linecap="round"/>${teeth}`;
        } else if (style === "spiral") {
          mouth = `<path d="M ${n(cx)} ${n(y)} m -2 0 c -30 -24 -44 25 -10 31 c 38 7 54 -43 14 -54 c -17 -5 -36 4 -43 18" fill="none" stroke="${palette.ink}" stroke-width="8" stroke-linecap="round"/>`;
        } else {
          mouth = `<path d="M ${n(cx-w)} ${n(y)} Q ${n(cx)} ${n(y-h*.22)} ${n(cx+w)} ${n(y)}" fill="none" stroke="${palette.ink}" stroke-width="6" stroke-linecap="round"/><path d="M ${n(cx-w*.76)} ${n(y-7)} l 8 14 m ${n(w*.28)} -17 l 8 14 m ${n(w*.28)} -17 l 8 14 m ${n(w*.28)} -17 l 8 14" stroke="${palette.accent}" stroke-width="2.5" stroke-linecap="round"/>`;
        }
        return { svg: mouth, style };
      }

      function makeFace(config) {
                config = sanitizeFaceConfig(config) || { seed: randomSeed(), ...FACE_DEFAULTS };
        const rng = seededRandom(config.seed);
        const weird = clamp(config.weirdness, 0, 100) / 100;
        const mood = config.mood === "random" ? pick(rng, MOODS) : config.mood;
        const anatomy = config.anatomy === "random" ? pick(rng, ANATOMIES) : config.anatomy;
        const palette = pick(rng, PALETTES);
        const prefix = `face-${config.seed}`;
        const cx = 300 + int(rng, -9, 9) * weird;
        const cy = 304 + int(rng, -8, 8) * weird;
        const w = int(rng, 145, 174) * (anatomy === "insectoid" ? 1.04 : 1);
        const h = int(rng, 192, 222) * (chance(rng, weird * .48) ? pick(rng, [.82, 1.12, 1.22]) : 1);
        const forms = config.structure === "soft"
          ? ["round", "pear", "long", "wide"]
          : config.structure === "angular"
            ? ["square", "diamond", "long", "triangular", "notched"]
            : ["round", "pear", "long", "wide", "square", "diamond", "triangular", "notched"];
        const form = pick(rng, forms);
        const head = createFacePath(cx, cy, w, h, form, rng);
        const stroke = int(rng, 7, 11);

        // The face always keeps a recognizable pair of primary eyes. Mutations grow around them.
        const eyeStyle = config.eyeStyle || "random";
        const eyeLayout = eyeStyle === "random" ? pick(rng, ["uneven", "uneven", "clustered", "vertical", "many", "embedded"]) : eyeStyle;
        const eyeSpacing = int(rng, 68, 120);
        const eyeBaseY = cy - h * pick(rng, [.24, .28, .32]);
        const mainSize = int(rng, 30, 42);
        const primary = [
          { x: cx - eyeSpacing + int(rng,-17,13)*weird, y: eyeBaseY + int(rng,-17,16)*weird, size: mainSize * pick(rng,[.88,1,1.12]) },
          { x: cx + eyeSpacing + int(rng,-13,18)*weird, y: eyeBaseY + int(rng,-14,20)*weird, size: mainSize * pick(rng,[.8,1,1.24]) }
        ];
        let additional = [];
        const extraCount = eyeLayout === "many" ? int(rng,4,7) : eyeLayout === "embedded" ? int(rng,3,6) : weird > .92 ? int(rng,2,4) : weird > .78 && chance(rng,.7) ? int(rng,1,3) : 0;
        for (let i=0;i<extraCount;i++) {
          let x, y;
          if (eyeLayout === "clustered") {
            const side = i % 2 ? 1 : -1;
            x = cx + side * int(rng, 8, 70);
            y = cy - h * pick(rng,[.42,.32,.18,.08]);
          } else if (eyeLayout === "vertical") {
            x = cx + int(rng,-20,20);
            y = cy - h * pick(rng,[.68,.54,.43,.12]);
          } else if (eyeLayout === "embedded") {
            const side = chance(rng,.5) ? -1 : 1;
            x = cx + side * int(rng, w*.27, w*.66);
            y = cy + int(rng,-h*.05,h*.45);
          } else {
            x = cx + int(rng,-w*.64,w*.64);
            y = cy + int(rng,-h*.7,h*.05);
          }
          additional.push({ x, y, size: int(rng,12,25) * (eyeLayout === "many" ? 1.05 : .82) });
        }
        if (eyeLayout === "clustered" && additional.length < 2) {
          const side = chance(rng,.5) ? -1 : 1;
          additional.push({ x: cx + side*int(rng,20,50), y: eyeBaseY-int(rng,25,50), size: 17 });
          additional.push({ x: cx + side*int(rng,35,73), y: eyeBaseY+int(rng,15,37), size: 13 });
        }
        const eyeMarkup = primary.map((e,i) => makeEye(e.x,e.y,e.size,mood,palette,rng,weird*100,i,anatomy,config)).join("") + additional.map((e,i) => makeEye(e.x,e.y,e.size,"blank",palette,rng,Math.max(80,weird*100),i+2,anatomy,config)).join("");

        // A central bridge anchors the eyes and mouth as a face, even when the details mutate.
        const noseX = cx + int(rng,-22,22)*weird;
        const noseY = cy + int(rng,18,43);
        const noseStyle = pick(rng,["hook","split","long","ridge","collapsed"]);
        let nose = "";
        if (noseStyle === "hook") nose = `<path d="M ${n(noseX-4)} ${n(noseY-45)} C ${n(noseX-16)} ${n(noseY-1)} ${n(noseX-31)} ${n(noseY+28)} ${n(noseX+2)} ${n(noseY+30)} Q ${n(noseX+26)} ${n(noseY+28)} ${n(noseX+13)} ${n(noseY+11)}" fill="none" stroke="${palette.ink}" stroke-width="${stroke+2}" stroke-linecap="round"/><ellipse cx="${n(noseX+2)}" cy="${n(noseY+23)}" rx="11" ry="6" fill="${palette.deep}"/>`;
        if (noseStyle === "split") nose = `<path d="M ${n(noseX)} ${n(noseY-34)} L ${n(noseX-22)} ${n(noseY+22)} L ${n(noseX-2)} ${n(noseY+11)} L ${n(noseX+22)} ${n(noseY+25)} Z" fill="${palette.shade}" stroke="${palette.ink}" stroke-width="5" stroke-linejoin="round"/>`;
        if (noseStyle === "long") nose = `<path d="M ${n(noseX-5)} ${n(noseY-53)} C ${n(noseX-17)} ${n(noseY+3)} ${n(noseX+11)} ${n(noseY+8)} ${n(noseX-17)} ${n(noseY+42)} Q ${n(noseX+9)} ${n(noseY+54)} ${n(noseX+25)} ${n(noseY+29)}" fill="${palette.shade}" stroke="${palette.ink}" stroke-width="5" stroke-linejoin="round"/>`;
        if (noseStyle === "ridge") nose = `<path d="M ${n(noseX)} ${n(noseY-44)} L ${n(noseX-20)} ${n(noseY+21)} Q ${n(noseX)} ${n(noseY+37)} ${n(noseX+23)} ${n(noseY+18)}" fill="${palette.light}" opacity=".55" stroke="${palette.ink}" stroke-width="5"/>`;
        if (noseStyle === "collapsed") nose = `<path d="M ${n(noseX-27)} ${n(noseY+4)} Q ${n(noseX)} ${n(noseY-25)} ${n(noseX+27)} ${n(noseY+5)} Q ${n(noseX+7)} ${n(noseY+39)} ${n(noseX-27)} ${n(noseY+4)}Z" fill="${palette.deep}" stroke="${palette.ink}" stroke-width="5"/><ellipse cx="${n(noseX-10)}" cy="${n(noseY+8)}" rx="5" ry="8" fill="${palette.ink}"/><ellipse cx="${n(noseX+11)}" cy="${n(noseY+8)}" rx="5" ry="8" fill="${palette.ink}"/>`;

        const mouthY = cy + h * pick(rng,[.49,.54,.59]) + int(rng,-10,15)*weird;
        const mouthX = cx + int(rng,-25,25)*weird;
        const mouth = makeMouth(mouthX,mouthY,palette,mood,rng,weird*100,config.mouthStyle || "random");
        let secondMouth = "", secondMouthX = cx, secondMouthY = mouthY;
        const doubleMouth = config.mouthStyle === "double" || (weird > .94 && chance(rng,.62));
        if (doubleMouth) {
          const side = chance(rng,.5) ? -1 : 1;
          const sx = cx + side * int(rng,64,94);
          const sy = cy + h * int(rng,24,38) / 100;
          secondMouthX = sx; secondMouthY = sy;
          const sw = int(rng,17,31);
          secondMouth = `<path d="M ${n(sx-sw)} ${n(sy)} Q ${n(sx)} ${n(sy-int(rng,7,18))} ${n(sx+sw)} ${n(sy+int(rng,-3,6))} Q ${n(sx)} ${n(sy+int(rng,10,18))} ${n(sx-sw)} ${n(sy)}Z" fill="${palette.deep}" stroke="${palette.ink}" stroke-width="5"/><path d="M ${n(sx-sw*.55)} ${n(sy+2)} l 6 8 m 6 -9 l 6 8 m 6 -8 l 6 8" stroke="${palette.light}" stroke-width="2.5"/>`;
        }

        const earMode = chance(rng, .76);
        const outerEars = earMode ? `
          <path d="M ${n(cx-w*.87)} ${n(cy-28)} C ${n(cx-w-65)} ${n(cy-100)} ${n(cx-w-67)} ${n(cy+42)} ${n(cx-w*.88)} ${n(cy+82)} Q ${n(cx-w*1.04)} ${n(cy+4)} ${n(cx-w*.87)} ${n(cy-28)}Z" fill="${palette.shade}" stroke="${palette.ink}" stroke-width="${stroke}"/>
          <path d="M ${n(cx+w*.87)} ${n(cy-28)} C ${n(cx+w+65)} ${n(cy-100)} ${n(cx+w+67)} ${n(cy+42)} ${n(cx+w*.88)} ${n(cy+82)} Q ${n(cx+w*1.04)} ${n(cy+4)} ${n(cx+w*.87)} ${n(cy-28)}Z" fill="${palette.shade}" stroke="${palette.ink}" stroke-width="${stroke}"/>` : "";
        const neck = `<path d="M ${n(cx-70)} ${n(cy+h*.72)} L ${n(cx-85)} 580 Q ${n(cx)} 600 ${n(cx+86)} 580 L ${n(cx+68)} ${n(cy+h*.72)}Z" fill="${palette.deep}" stroke="${palette.ink}" stroke-width="7"/><path d="M 164 600 Q 180 528 ${n(cx-62)} 520 Q ${n(cx)} 537 ${n(cx+62)} 520 Q 420 528 438 600Z" fill="${palette.shade}" stroke="${palette.ink}" stroke-width="7"/>`;

        let appendages = "";
        const appendageCount = anatomy === "insectoid" ? int(rng,2,5) : weird > .84 ? int(rng,0,3) : int(rng,0,1);
        for (let i=0;i<appendageCount;i++) {
          const side = chance(rng,.5) ? -1 : 1;
          const sx = cx + side*int(rng,70,145);
          const sy = cy - int(rng,110,190);
          const ex = sx + side*int(rng,25,78);
          const ey = sy - int(rng,35,100);
          appendages += `<path d="M ${n(sx)} ${n(sy)} C ${n(sx+side*24)} ${n(sy-30)} ${n(ex-side*10)} ${n(ey+25)} ${n(ex)} ${n(ey)}" fill="none" stroke="${palette.ink}" stroke-width="${int(rng,4,8)}" stroke-linecap="round"/><path d="M ${n(ex)} ${n(ey)} l ${n(side*7)} -${int(rng,9,19)}" stroke="${palette.accent}" stroke-width="3" stroke-linecap="round"/>`;
        }

        const editableEars = outerEars ? `<g ${facePartAttrs(config,'ears',cx,cy,'ears')}>${outerEars}</g>` : '';
        const editableAppendages = appendages ? `<g ${facePartAttrs(config,'appendages',cx,cy,'appendages')}>${appendages}</g>` : '';
        let markings = "";
        const detailCount = int(rng,12,22 + Math.round(weird*28));
        for (let i=0;i<detailCount;i++) {
          const side = chance(rng,.5) ? -1 : 1;
          const x = cx + side*int(rng,15,w*.8);
          const y = cy + int(rng,-h*.68,h*.78);
          const size = int(rng,2,7);
          const kind = int(rng,0,5);
          if (kind === 0) markings += `<circle cx="${n(x)}" cy="${n(y)}" r="${size}" fill="${palette.ink}" opacity=".22"/>`;
          if (kind === 1) markings += `<path d="M ${n(x-size*2)} ${n(y-size)} q ${n(size*2)} ${n(size*3)} ${n(size*4)} 0" fill="none" stroke="${palette.ink}" stroke-width="2.5" opacity=".55"/>`;
          if (kind === 2) markings += `<path d="M ${n(x)} ${n(y-size*1.6)} l ${n(size)} ${n(size*2)} l ${n(-size)} ${n(size*1.6)}" fill="none" stroke="${palette.light}" stroke-width="2" opacity=".48"/>`;
          if (kind === 3) markings += `<path d="M ${n(x-size*1.5)} ${n(y)} l ${n(size*3)} ${n(-size*.3)}" stroke="${palette.ink}" stroke-width="2.5" stroke-linecap="round" opacity=".48"/>`;
          if (kind === 4 && weird > .65) markings += `<circle cx="${n(x)}" cy="${n(y)}" r="${size+3}" fill="none" stroke="${palette.accent}" stroke-width="2" opacity=".7"/>`;
          if (kind === 5 && weird > .78) markings += `<path d="M ${n(x-7)} ${n(y-4)} l 14 9 m -11 -12 l 14 9" stroke="${palette.ink}" stroke-width="2.5" stroke-linecap="round"/>`;
        }

        let extraAnatomy = "";
        if (anatomy === "abyssal" || anatomy === "flesh-mutation") {
          for (let i=0;i<6;i++) {
            const x = cx - w*.78 + i*int(rng,25,35);
            extraAnatomy += `<path d="M ${n(x)} ${n(cy+30+i*4)} Q ${n(x+int(rng,-18,18))} ${n(cy+72+i*5)} ${n(x+int(rng,-12,12))} ${n(cy+109+i*7)}" fill="none" stroke="${palette.accent}" stroke-width="${int(rng,2,4)}" opacity=".72"/>`;
          }
        }
        if (anatomy === "porcelain" || anatomy === "mineral") {
          extraAnatomy += Array.from({length:12},() => { const x=cx+int(rng,-w*.72,w*.72), y=cy+int(rng,-h*.7,h*.65), dx=int(rng,-28,28), dy=int(rng,15,48); return `<path d="M ${n(x)} ${n(y)} l ${n(dx)} ${n(dy)} l ${n(-dx*.4)} ${n(dy*.45)}" fill="none" stroke="${palette.ink}" stroke-width="2.3" opacity=".65"/>`; }).join("");
        }
        if (anatomy === "biomech") {
          extraAnatomy += `<path d="M ${n(cx-w*.72)} ${n(cy+4)} L ${n(cx-w*.58)} ${n(cy+58)} M ${n(cx+w*.72)} ${n(cy+4)} L ${n(cx+w*.58)} ${n(cy+58)}" stroke="${palette.accent}" stroke-width="6"/><circle cx="${n(cx-w*.68)}" cy="${n(cy+24)}" r="9" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="3"/><circle cx="${n(cx+w*.68)}" cy="${n(cy+24)}" r="9" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="3"/>`;
        }
        if (anatomy === "cosmic") {
          extraAnatomy += Array.from({length:28},() => { const x=cx+int(rng,-w*.78,w*.78), y=cy+int(rng,-h*.8,h*.8), r=pick(rng,[1.5,2,3]); return `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${palette.light}" opacity=".8"/>`; }).join("");
        }
        if (anatomy === "insectoid") {
          extraAnatomy += `<path d="M ${n(cx-28)} ${n(cy-h+20)} Q ${n(cx-72)} ${n(cy-h-50)} ${n(cx-102)} ${n(cy-h-62)} M ${n(cx+28)} ${n(cy-h+20)} Q ${n(cx+72)} ${n(cy-h-50)} ${n(cx+102)} ${n(cy-h-62)}" fill="none" stroke="${palette.ink}" stroke-width="6" stroke-linecap="round"/><circle cx="${n(cx-102)}" cy="${n(cy-h-62)}" r="8" fill="${palette.accent}"/><circle cx="${n(cx+102)}" cy="${n(cy-h-62)}" r="8" fill="${palette.accent}"/>`;
        }

        const asymmetry = `<path d="M ${n(cx-w*.72)} ${n(cy-h*.4)} Q ${n(cx-w*.35)} ${n(cy-h*.54)} ${n(cx-w*.08)} ${n(cy-h*.38)} M ${n(cx+w*.1)} ${n(cy-h*.39)} Q ${n(cx+w*.39)} ${n(cy-h*.57)} ${n(cx+w*.69)} ${n(cy-h*.33)}" fill="none" stroke="${palette.ink}" stroke-width="${int(rng,4,9)}" stroke-linecap="round" opacity=".9"/>`;
        const cheekFolds = `<path d="M ${n(cx-w*.67)} ${n(cy+h*.17)} Q ${n(cx-w*.49)} ${n(cy+h*.32)} ${n(cx-w*.55)} ${n(cy+h*.51)} M ${n(cx+w*.68)} ${n(cy+h*.16)} Q ${n(cx+w*.48)} ${n(cy+h*.35)} ${n(cx+w*.56)} ${n(cy+h*.52)}" fill="none" stroke="${palette.ink}" stroke-width="3.2" opacity=".55"/>`;
        const warpKeys = [...Array.from({length:2+additional.length},(_,index)=>`eye-${index}`),'nose','mouth',...(secondMouth?['mouth-2']:[]),...(outerEars?['ears']:[]),...(appendages?['appendages']:[]),'details'];
        const warpFilters = warpKeys.map(key => {
          const keySeed = Array.from(key).reduce((value,char)=>(value*33+char.charCodeAt(0))>>>0,config.seed>>>0)%997+1;
          const amount = faceEditFor(config,key).distort;
          return `<filter id="${prefix}-warp-${key}" data-face-warp-key="${key}" x="-45%" y="-45%" width="190%" height="190%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="1" seed="${keySeed}" result="warpNoise"/><feDisplacementMap in="SourceGraphic" in2="warpNoise" scale="${n(amount)}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
        }).join('');
        const faceGradient = `<defs>
          <linearGradient id="${prefix}-skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${palette.light}"/><stop offset=".34" stop-color="${palette.skin}"/><stop offset=".78" stop-color="${palette.shade}"/><stop offset="1" stop-color="${palette.deep}"/></linearGradient>
          <linearGradient id="${prefix}-shade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>
          <filter id="${prefix}-grain"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" seed="${config.seed % 997}"/><feColorMatrix values=".45 0 0 0 0 0 .42 0 0 0 0 0 .4 0 0 0 0 0 .16 0"/></filter>
          ${warpFilters}
          <clipPath id="${prefix}-clip"><path d="${head}"/></clipPath>
        </defs>`;
        const faceBase = `<path d="${head}" fill="url(#${prefix}-skin)" stroke="${palette.ink}" stroke-width="${stroke}" stroke-linejoin="round"/><path d="${head}" fill="url(#${prefix}-shade)"/>`;
        const crown = weird > .7 && chance(rng,.55) ? `<path d="M ${n(cx-w*.68)} ${n(cy-h+42)} Q ${n(cx-w*.3)} ${n(cy-h-55)} ${n(cx)} ${n(cy-h+18)} Q ${n(cx+w*.35)} ${n(cy-h-35)} ${n(cx+w*.7)} ${n(cy-h+35)}" fill="none" stroke="${palette.ink}" stroke-width="${int(rng,5,10)}" stroke-linecap="round"/>` : "";
        const scars = weird > .68 && chance(rng,.8) ? `<path d="M ${n(cx-w*.55)} ${n(cy+h*.08)} l 24 22 -9 20 22 18 M ${n(cx+w*.48)} ${n(cy-h*.05)} l -18 19 10 16 -17 24" fill="none" stroke="${palette.ink}" stroke-width="${int(rng,2,5)}" stroke-linecap="round" opacity=".82"/>` : "";
        const skinNoise = weird > .55 ? `<path d="${head}" filter="url(#${prefix}-grain)" opacity=".2"/>` : "";
        const editableDetails = `<g ${facePartAttrs(config,'details',cx,cy,'skin details')}>${skinNoise}${markings}${extraAnatomy}${asymmetry}${cheekFolds}${scars}</g>`;
        const editableNose = `<g ${facePartAttrs(config,'nose',noseX,noseY,'nose')}>${nose}</g>`;
        const editableMouth = `<g ${facePartAttrs(config,'mouth',mouthX,mouthY,'mouth')}><g class="face-mouth-life">${mouth.svg}</g></g>`;
        const editableSecondMouth = secondMouth ? `<g ${facePartAttrs(config,'mouth-2',secondMouthX,secondMouthY,'second mouth')}>${secondMouth}</g>` : '';

        return `<svg id="faceArt" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img" aria-label="An uncanny ${esc(ANATOMY_LABELS[anatomy] || anatomy)} face" class="face-art">
          <g class="face-breath">
            ${faceGradient}
            <g opacity=".12"><circle cx="300" cy="300" r="237" fill="none" stroke="${palette.accent}" stroke-width="2"/><circle cx="300" cy="300" r="213" fill="none" stroke="${palette.light}" stroke-dasharray="2 11" stroke-width="2"/></g>
            ${neck}${editableEars}${editableAppendages}
            <path d="${head}" fill="${palette.deep}" opacity=".48" transform="translate(0 10)"/>
            ${faceBase}${crown}
            <g clip-path="url(#${prefix}-clip)">${editableDetails}</g>
            ${eyeMarkup}${editableNose}${editableMouth}${editableSecondMouth}
            <path d="${head}" fill="none" stroke="${palette.ink}" stroke-width="${stroke}" stroke-linejoin="round"/>
            <g fill="none" stroke="${palette.accent}" stroke-width="3" opacity=".62"><path d="M ${n(cx-w*.73)} ${n(cy-h*.08)} q -16 12 -8 30"/><path d="M ${n(cx+w*.73)} ${n(cy-h*.08)} q 16 12 8 30"/></g>
            <g fill="${palette.accent}" opacity=".75"><circle cx="${n(cx-w*.7)}" cy="${n(cy+h*.45)}" r="3.5"/><circle cx="${n(cx+w*.69)}" cy="${n(cy+h*.43)}" r="3.5"/></g>
          </g>
        </svg>`;
      }

export {
  randomSeed, seededRandom, sanitizeFaceConfig, sanitizeFaceLabel,
  makeFace, PALETTES, MOODS, ANATOMIES, FACE_ENUMS, FACE_DEFAULTS,
  ANATOMY_LABELS
};
export function specimenName(config) {
  const safe = sanitizeFaceConfig(config);
  if (!safe) return 'Unnamed specimen';
  const rng = seededRandom(safe.seed ^ 0xA53A9B4D);
  return pick(rng, NAME_A) + ' ' + pick(rng, NAME_B);
}
export function faceSummary(config) {
  const safe = sanitizeFaceConfig(config);
  if (!safe) return { mood: 'Unknown', anatomy: 'Unknown', eyes: 'Unknown' };
  const rng = seededRandom(safe.seed);
  const mood = safe.mood === 'random' ? pick(rng, MOODS) : safe.mood;
  const anatomy = safe.anatomy === 'random' ? pick(rng, ANATOMIES) : safe.anatomy;
  const eyes = anatomy === 'insectoid' ? 'MULTI' : (safe.weirdness > 77 ? 'VARIABLE' : 'ASYMMETRIC');
  const label = value => String(value).replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
  return { mood: label(mood), anatomy: ANATOMY_LABELS[anatomy] || label(anatomy), eyes };
}
