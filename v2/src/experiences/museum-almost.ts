import type { ExperienceContext, ExperienceManifest, ExperienceModule } from '../lib/app-contract.ts';
import type { AppStorage } from '../lib/storage/app-storage.ts';
import type { JsonValue, StoredRecord } from '../lib/storage/model.ts';
import { readLegacyLocalStorageKeys } from '../lib/storage/legacy-readers.ts';
import {
  executeOwnerMigration,
  previewOwnerMigration,
  type OwnerMigrationPlan,
  type OwnerMigrationPreview,
  type OwnerMigrationSafetySnapshot,
} from '../lib/storage/migration-preflight.ts';

const LEGACY_FAVORITES_KEY = 'curioid-museum-favorites-v2';
const COLLECTION_RECORD_ID = 'favorites';
const COLLECTION_SCHEMA = 1;

export type MuseumArtifact = readonly [title:string, metadata:string, description:string, note:string, code:string, artwork:string, category:string];

export const MUSEUM_ARTIFACTS: readonly MuseumArtifact[] = [
    ['The Third-Tine Spoon','1954 · Housewares','A serving spoon manufactured with three tines at its tip. The third tine is visible in photographs but absent from the physical object. Its shadow continues to show all three.','The spoon was recalled after customers began setting three places at tables for two.','SPOON / 054','spoon','Housewares'],
    ['Weather Dial No. 13','1978 · Domestic instruments','A brass wall dial with settings for sun, rain, fog and a narrow blank space between fog and sun. The blank space is labelled “later”.','The manufacturer said the thirteenth setting was a printing error. No replacement face was ever produced.','DIAL / 178','dial','Instruments'],
    ['Motel Key Zero','1986 · Hospitality','A heavy room key from a motel that listed rooms 1 through 28. The tag reads 0. The key fits the linen cupboard, the front door and a lock that is no longer in the building.','The front desk ledger shows room zero as occupied every night of the motel’s operation.','KEY / 086','key','Hospitality'],
    ['The Quiet Phonograph','1992 · Audio equipment','A portable record player with a felt platter and no speaker. Its instruction card describes how to adjust the volume.','A service note says “unit plays correctly; sound remains inside”.','AUDIO / 092','record','Audio'],
    ['Window Sample C','2001 · Architectural salvage','A double-glazed window removed from a building that had no exterior walls. Condensation forms on the inner pane only when someone stands behind it.','The sample is stored facing inward. Curators disagree about which side that means.','GLASS / 201','window','Architecture'],
    ['The Unsent Postcard','2011 · Correspondence','A postcard showing a seaside town at low tide. The address is legible, but the message has been written on the stamp.','The post office returned it to the sender, citing an incomplete destination. The sender field is blank.','MAIL / 211','postcard','Correspondence'],
    ['A Map of the Back Room','2019 · Cartography','A folded map of the museum’s storage room. Each time it is opened, one additional shelf appears. The printed legend has no symbol for shelves.','The map is kept in a drawer that is not shown on the map.','MAP / 219','map','Paper records'],
    ['The Familiar Button','2023 · Interface parts','A single beige keyboard key marked “HOME”. It has no stem, no switch and no matching keyboard. Pressing it leaves a faint impression in the pad beneath it.','It was found in the pocket of a coat that had been on display for six years.','KEY / 223','button','Interface parts'],
    ['The Spare Shadow','1961 · Personal effects','A dark rectangle cut from a photograph. It has the same shape as the shadow of a person standing beside a window.','The donor insisted the shadow belonged to a relative who was still alive.','SHADE / 061','shadow','Personal effects'],
    ['A Receipt for One Tuesday','1983 · Paper records','A thermal receipt listing one Tuesday, two minutes, a small repair and a total of zero. The paper has not faded.','The cash register was installed in a shop that did not open on Tuesdays.','PAPER / 083','receipt','Paper records'],
    ['The Unreturnable Umbrella','1997 · Lost property','A compact umbrella with a handle that turns toward the nearest window when left unattended. The fabric is always dry.','The lost-property form lists the weather as “indoors”.','UMBRELLA / 097','umbrella','Personal effects'],
    ['The Borrowed Hinge','2004 · Building parts','A brass hinge with three screw holes on one leaf and four on the other. It is mounted to a board with no door attached.','The restoration note says the door was returned, but the hinge was not.','HINGE / 104','hinge','Architecture'],
    ['The Last Doorstop','1972 · Maintenance','A wedge of pale wood worn smooth on both sides. It holds doors open, but no one has recorded a door closing against it.','The maintenance log contains a final entry: “Door has agreed to remain.”','WOOD / 072','doorstop','Maintenance'],
    ['A Comb With One Tooth Too Many','1989 · Personal effects','A small pocket comb with an even number of teeth and a stamped odd-numbered inventory label.','The factory mould is correct. The count changes only when the comb is photographed.','COMB / 089','comb','Personal effects'],
    ['The Blue Hour Jar','2008 · Containers','A sealed glass jar containing a pale blue glow that appears strongest just before sunset, regardless of where it is stored.','The conservation note requests that staff do not open it “while the light is still settling”.','JAR / 208','jar','Containers'],
    ['A Clock That Skips Lunch','1968 · Timekeeping','A desk clock that keeps accurate time until 12:00. For one hour, the minute hand moves in small circles and then resumes normally.','The clock has been tested in three countries. All three lunch hours were affected.','CLOCK / 068','clock','Instruments'],
    ['The Unlit Lantern','1943 · Lighting','A brass camping lantern with a clean wick and a full reservoir. It casts a warm circle on the wall without producing visible light.','The inventory photograph shows a person holding it. No person is listed in the inventory.','LAMP / 043','lantern','Lighting'],
    ['The Return Address','2014 · Correspondence','A small label printed with a complete address that belongs to no street. It has been used on six returned parcels.','All six parcels arrived at the same post office, although each was posted in a different town.','MAIL / 214','address','Correspondence'],
    ['The Smallest Bell','1959 · Audio equipment','A bell the size of a shirt button. Its clapper is too large to fit inside the bell, but the object rings when held near an open drawer.','The drawer was removed from the archive in 1976. The bell still rings near the empty cabinet.','BELL / 059','bell','Audio'],
    ['The Cabinet Keyhole','1975 · Building parts','A polished brass keyhole plate with no opening behind it. The surrounding wood has the wear marks of a frequently used key.','The cabinet was found with the plate facing into the wall.','LOCK / 075','lock','Architecture'],
    ['The Receipt for a Missing Table','1999 · Hospitality','A restaurant receipt for a table number that does not exist. The service charge is listed as “returned to room”.','The restaurant has no rooms. Its floor plan includes a door behind the kitchen that is not visible to visitors.','BILL / 099','table','Paper records'],
    ['The Unfinished Photograph','1936 · Photography','A contact print showing a room, a chair and a person-shaped area where the emulsion is unusually clear.','The negative is complete. The photographer wrote “please leave space” on the envelope.','PHOTO / 036','photo','Photography'],
    ['A Compass With Two Norths','1981 · Navigation','A small compass whose needle settles between two points marked N. Both points are printed in the same typeface.','The manufacturer’s correction notice recommends following the point that feels familiar.','NAV / 181','compass','Instruments'],
    ['The Museum’s Second Key','2024 · Unclassified','A key cut to fit the museum’s front entrance. It was made from a blank supplied by the museum itself, but no one remembers ordering it.','The key is kept in the museum. The record says it was received from the museum.','KEY / 224','secondkey','Unclassified'],
    ['Receipt for a Quiet Afternoon','1999 · Paper records','A narrow receipt itemising two hours of silence, one chair and a window left open. The total is marked as paid in advance.','The shop that issued it sold no goods and closed before the receipt was printed.','PAPER / 225','receipt','Paper records'],
    ['The Compass That Points Indoors','2016 · Navigation','A brass compass whose needle points toward the nearest ceiling, regardless of the room or floor.','The conservation report says it should be stored flat. It was found pointing at a cupboard.','NAV / 226','compass','Navigation'],
    ['Window Handle, Room Unknown','1988 · Architecture','A polished handle with four screw holes and a faint rectangle of lighter paint. No matching window appears in the building inventory.','The handle was removed from a wall that has never had an opening.','HANDLE / 227','window','Architecture'],
    ['The Umbrella for Clear Days','1975 · Personal effects','A compact umbrella with a pale lining that casts a small, convincing rain shadow on dry floors.','The fabric has never been wet. Its owner filed a warranty claim for excessive sunshine.','UMBRELLA / 228','umbrella','Personal effects'],
    ['The Bell That Rings Later','2021 · Instruments','A desk bell with no moving parts. When tapped, it produces a sound several minutes after the visitor has left the room.','The audio log records the bell ringing during a power cut, then again when the lights returned.','BELL / 229','bell','Instruments'],
    ['A Table with a Missing Edge','1959 · Furniture','A small wooden table whose rear edge cannot be found by touch. Objects placed near it remain in place, but their shadows fall beyond the tabletop.','The workshop invoice lists four edges and five corners.','TABLE / 230','table','Furniture'],
    ['Portrait of the Empty Seat','2006 · Photography','A framed photograph of a chair in a waiting room. The seat is empty, but the upholstery is compressed and still warm in the image.','The negative shows the chair empty before and after the exposure.','PHOTO / 231','photo','Photography'],
    ['Lock for an Open Door','1963 · Building parts','A mortice lock with a keyhole on both sides and a latch that retracts when the door is already open.','The locksmith’s note says it was fitted successfully. The door was not present at the appointment.','LOCK / 232','lock','Architecture'],
    ['The Clock with a Spare Minute','1995 · Timekeeping','A small clock with an extra minute mark between every regular minute. The hands move normally until they reach one of the additions.','The spare marks are numbered in a different handwriting.','CLOCK / 233','clock','Timekeeping'],
    ['Photograph of a Doorway in Use','2012 · Photography','A photograph showing a doorway with a faint motion blur on both sides, as if someone is entering and leaving at once.','The photographer identified the subject as “the room continuing”.','PHOTO / 234','photo','Photography'],
    ['The Label That Replaced the Object','1970 · Paper records','A small museum label with a clean outline where an object should be. The label has its own accession number and a complete care history.','A former curator remembers cataloguing the object, but not the label.','LABEL / 235','receipt','Paper records'],
    ['The Doorbell with No House','2025 · Unclassified','A ceramic doorbell button mounted on a piece of plaster. It produces a soft chime when the museum’s front door is opened.','The front door is several rooms away and has no electrical connection to the display.','BELL / 236','bell','Unclassified'],
    ['The Chair Reserved for the Camera','2003 · Furniture','A waiting-room chair with a brass reservation plate. The plate is engraved with the serial number of the camera used to photograph it.','The chair is always found facing the camera, even after the room has been rearranged.','FURN / 237','table','Furniture'],
    ['The Envelope with a Return Window','1971 · Correspondence','An envelope with a small glass window showing the sender’s address. The address changes when the envelope is turned over.','The postmark is dated one day before the paper was manufactured.','MAIL / 238','postcard','Correspondence'],
    ['The Cup That Holds the Previous Drink','1984 · Housewares','A porcelain cup that is clean and dry, but whose inner surface briefly displays the colour of the last drink placed near it.','The catalogue lists six drinks. The donor remembers seven.','CUP / 239','jar','Housewares'],
    ['The Lift Button for This Floor','1990 · Architecture','A brass lift button with no number. It lights only when the lift is already on the floor where the button is mounted.','The building has no lift, but the button has a valid maintenance record.','LIFT / 240','button','Architecture'],
    ['The Photograph That Develops Later','1932 · Photography','A small contact print of an empty corridor. A second doorway appears in the image after it has been left in a dark drawer.','The photographer’s notes say the extra doorway was present before the exposure.','PHOTO / 241','photo','Photography'],
    ['The Candle with a Cold Flame','1967 · Lighting','A wax candle with a flame-shaped glass wick. It casts a moving shadow but produces no heat and leaves no melted wax.','The fire-safety inspection classified it as an open flame.','LAMP / 242','lantern','Lighting'],
    ['The Key for the Inside of a Pocket','2009 · Personal effects','A short key with a smooth bow and no cut teeth. Its owner kept it in a pocket that had no opening.','The pocket was removed from the coat for conservation. The key is still listed as inside it.','KEY / 243','key','Personal effects'],
    ['The Calendar with a Missing Week','1998 · Timekeeping','A desk calendar that moves from the 12th to the 20th without changing month. The paper is continuous and the binding is intact.','Every appointment written during the missing week was attended.','CAL / 244','clock','Timekeeping'],
    ['The Glass of Water with a Horizon','2018 · Containers','A cylindrical drinking glass filled to the middle with clear water. A horizon line appears at the same height when the glass is empty.','The line remains level when the glass is carried sideways.','GLASS / 245','jar','Containers'],
    ['The Umbrella Stand for One More Umbrella','1951 · Hospitality','A brass umbrella stand with six slots. Five umbrellas fit comfortably; the sixth slot is occupied by a narrow dry space.','The stand was weighed before and after the missing umbrella was returned. Its weight did not change.','HALL / 246','umbrella','Hospitality'],
    ['The Bell with a Second Shadow','1979 · Audio','A small service bell that casts two shadows under a single ceiling light. Both shadows move when the bell is turned.','The second shadow is slightly delayed in photographs.','AUDIO / 247','bell','Audio'],
    ['The Floor Plan of the Upstairs Below','2022 · Paper records','A printed floor plan for a basement level that is labelled “upstairs”. Its stair symbols point toward the ceiling on every copy.','The building’s architect signed the plan and requested that it not be corrected.','PLAN / 248','map','Paper records'],
    ['The Door Handle That Turns Both Ways','1964 · Maintenance','A door handle that rotates clockwise and counter-clockwise without moving its latch. The door opens when the handle is left untouched.','The maintenance card says “repair completed by not using”.','HARD / 249','hinge','Maintenance'],
    ['A Map of the Nearest Far Away','2013 · Navigation','A folded street map showing the nearest place that is more than a thousand kilometres away. The scale is correct, but the streets are not.','The map’s blue route is marked “walkable” and ends at the museum’s coat room.','NAV / 250','map','Navigation'],
    ['The Comb with a Quiet Tooth','1948 · Personal effects','A wooden comb whose fourth tooth is made from a material that absorbs the sound of brushing. The tooth is warm after use.','The conservation report asks staff not to count the teeth while holding it.','COMB / 251','comb','Personal effects'],
    ['The Clock That Keeps the Room','2001 · Timekeeping','A wall clock that shows the correct time only when it is removed from the wall and carried to another room.','The room it leaves begins to display the time it had before the clock arrived.','CLOCK / 252','clock','Timekeeping'],
    ['The Cabinet with a Spare Interior','1980 · Furniture','A small filing cabinet with three drawers. Each drawer is the same depth, but the bottom drawer contains a complete miniature copy of the cabinet.','The miniature has three drawers of its own. The bottom one has not been opened.','FURN / 253','table','Furniture'],
    ['The Last Page of a Blank Notebook','2026 · Paper records','A blank notebook whose final page has a faint impression of a handwritten paragraph. The page before it is missing.','The paragraph describes the notebook being returned to the archive.','PAPER / 254','receipt','Paper records']
  ]

const DRAWINGS: Readonly<Record<string,string>> = {
      spoon:'<ellipse cx="100" cy="47" rx="25" ry="34"/><path d="M100 80v86m-12-4 24 0"/>',dial:'<circle cx="100" cy="90" r="62"/><path d="M100 32v14m0 88v14M42 90h14m88 0h14M100 90l32-33"/><text x="100" y="104" text-anchor="middle">13</text>',key:'<circle cx="67" cy="77" r="31"/><path d="M98 77h73v17h-22v18h-18V94H98"/>',record:'<circle cx="100" cy="90" r="60"/><circle cx="100" cy="90" r="36"/><circle cx="100" cy="90" r="8"/>',window:'<rect x="42" y="32" width="116" height="116"/><path d="M100 32v116M42 90h116M52 42l96 96M148 42 52 138"/>',postcard:'<rect x="32" y="45" width="136" height="90" rx="4"/><path d="m40 112 38-37 28 19 24-24 30 42"/><rect x="141" y="50" width="18" height="21"/>',map:'<path d="M36 43l48-12 38 14 42-13v112l-42 13-38-14-48 12zM84 31v112m38-98v112"/>',button:'<rect x="48" y="45" width="104" height="92" rx="16"/><rect x="64" y="59" width="72" height="64" rx="9"/><text x="100" y="99" text-anchor="middle">HOME</text>',shadow:'<path d="M100 24c-42 25-64 56-57 88 5 25 33 39 57 44 24-5 52-19 57-44 7-32-15-63-57-88z"/><path d="M100 40v112"/>',receipt:'<path d="M54 24h92v132l-15-8-15 8-16-8-16 8-15-8-15 8z"/><path d="M72 51h55M72 72h55M72 93h42M72 114h55"/>',umbrella:'<path d="M28 86a72 72 0 0 1 144 0Q136 67 100 86 65 67 28 86zM100 86v62q-1 20-18 8"/>',hinge:'<rect x="55" y="28" width="90" height="124" rx="6"/><path d="M100 28v124M88 48h24m-24 36h24m-24 36h24"/>',doorstop:'<path d="M38 140 84 48q8-18 17 0l61 92z"/><path d="M74 112h78"/>',comb:'<path d="M36 58h128v30H36z"/><path d="M48 88v42m15-42v42m15-42v42m15-42v42m15-42v42m15-42v42m15-42v42m15-42v42"/>',jar:'<path d="M70 33h60v14l10 11v80q0 14-14 14H74q-14 0-14-14V58l10-11z"/><path d="M70 67h60m-60 48q30-20 60 0"/>',clock:'<circle cx="100" cy="90" r="62"/><path d="M100 42v48l28 14"/><path d="M55 145l90-110"/>',lantern:'<path d="M70 42h60l12 90H58zM83 42v-15h34v15M70 132h60l-9 18H79z"/><path d="M100 59v53"/>',address:'<rect x="35" y="38" width="130" height="104" rx="4"/><path d="M49 57h34v34H49zM95 62h54M95 78h44M49 108h100"/>',bell:'<path d="M56 119h88q-17-22-17-56a27 27 0 0 0-54 0q0 34-17 56z"/><path d="M88 134q12 17 24 0"/>',lock:'<rect x="47" y="76" width="106" height="78" rx="9"/><path d="M70 76V55a30 30 0 0 1 60 0v21M100 105v21"/>',table:'<path d="M34 58h132v18H34zM48 76v73m104-73v73"/><path d="M60 42h80"/>',photo:'<rect x="33" y="39" width="134" height="102" rx="4"/><circle cx="100" cy="89" r="24"/><path d="M46 125l29-26 23 18 22-20 34 28"/>',compass:'<circle cx="100" cy="90" r="62"/><path d="M122 56 108 99 76 124 91 83z"/><path d="M100 20v12m0 116v12M30 90h12m116 0h12"/>',secondkey:'<circle cx="65" cy="81" r="23"/><path d="M88 81h75v17h-23v17h-18V98H88"/><circle cx="65" cy="81" r="8"/>'
    };
export const MUSEUM_ARTWORK_KEYS: readonly string[] = Object.freeze(Object.keys(DRAWINGS));
export const MUSEUM_ARTIFACT_COUNT = MUSEUM_ARTIFACTS.length;
const RECORD_IDS = new Set(MUSEUM_ARTIFACTS.map((_, index) => museumRecordId(index)));

export const MUSEUM_MANIFEST: ExperienceManifest = Object.freeze({
  id: 'museum-almost',
  title: 'Museum of Almost Real Things',
  summary: 'A growing catalogue of familiar objects with small, stubborn impossibilities.',
  version: '2.1.0',
  coreApiVersion: '2.0',
  category: 'stories',
  entry: 'museum-almost',
  routeAliases: ['museum-almost', 'original.html#curioid=museum-almost'],
  capabilities: ['storage'] as const,
  presentations: ['standalone'] as const,
  storage: {
    owner: 'museum-almost',
    namespace: 'museum-almost/collection',
    schemaVersion: COLLECTION_SCHEMA,
    migrationIds: ['museum-favorites-v2'],
    legacySources: [{
      kind: 'local-storage',
      name: LEGACY_FAVORITES_KEY,
      access: 'read-only',
      notes: 'Legacy favorite indices are copied into stable museum-object IDs. The source key is never changed.',
    }] as const,
  },
  nestedModeIds: [] as const,
});

export function museumRecordId(index: number): string {
  return 'museum-object-' + String(index + 1).padStart(3, '0');
}

function museumArtifactAt(index: number): MuseumArtifact {
  const artifact = MUSEUM_ARTIFACTS[index];
  if (!artifact) throw new RangeError('Museum artifact index is outside the recovered collection.');
  return artifact;
}

export interface MuseumFavoritesParse {
  readonly valid: boolean;
  readonly favoriteIds: readonly string[];
  readonly reason?: string;
}

/** Convert the exact legacy array of numeric indices to stable 2.0 record IDs. */
export function parseMuseumLegacyFavorites(raw: string | null): MuseumFavoritesParse {
  if (raw === null) return { valid: true, favoriteIds: [] };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { return { valid: false, favoriteIds: [], reason: 'The saved favorites value is not valid JSON.' }; }
  if (!Array.isArray(parsed) || parsed.length > MUSEUM_ARTIFACTS.length ||
      parsed.some(value => !Number.isInteger(value) || value < 0 || value >= MUSEUM_ARTIFACTS.length)) {
    return { valid: false, favoriteIds: [], reason: 'The saved favorites list contains an unsupported artifact index.' };
  }
  const favoriteIds = [...new Set((parsed as number[]).map(museumRecordId))];
  return { valid: true, favoriteIds };
}

function parseStoredFavorites(payload: JsonValue): string[] | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const record = payload as { [key: string]: JsonValue };
  const ids = record.favoriteIds;
  if (record.version !== COLLECTION_SCHEMA || !Array.isArray(ids) ||
      ids.length > MUSEUM_ARTIFACTS.length ||
      ids.some(id => typeof id !== 'string' || !RECORD_IDS.has(id))) return null;
  return [...new Set(ids as string[])];
}

function favoritesPayloadSource(payload: JsonValue): string {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '2.1-native';
  const source = (payload as { [key: string]: JsonValue }).source;
  return typeof source === 'string' ? source : '2.1-native';
}

function createFavoritesPayload(favoriteIds: readonly string[], source = '2.1-native'): JsonValue {
  return {
    version: COLLECTION_SCHEMA,
    favoriteIds: [...favoriteIds],
    source,
    savedAt: new Date().toISOString(),
  };
}

function legacyFavoritesSnapshot(rawValue: string | null): JsonValue {
  return { key: LEGACY_FAVORITES_KEY, rawValue };
}

function createMuseumFavoritesMigrationPlan(storage: AppStorage): OwnerMigrationPlan {
  return {
    ownerAppId: MUSEUM_MANIFEST.storage.owner,
    sourceId: `localStorage:${LEGACY_FAVORITES_KEY}`,
    sourceSchemaVersion: 2,
    destination: storage,
    destinationRecordId: COLLECTION_RECORD_ID,
    transformId: 'museum-favorites.v2-to-collection.v1',
    transform(sourceSnapshot: JsonValue): JsonValue {
      if (!sourceSnapshot || typeof sourceSnapshot !== 'object' || Array.isArray(sourceSnapshot)) {
        throw new TypeError('The Museum legacy favorites snapshot must be an exact key/value object.');
      }
      const source = sourceSnapshot as { [key: string]: JsonValue };
      if (source.key !== LEGACY_FAVORITES_KEY || (source.rawValue !== null && typeof source.rawValue !== 'string')) {
        throw new Error('The Museum legacy favorites snapshot does not match the declared source key.');
      }
      const rawValue = source.rawValue as string | null;
      if (rawValue === null) throw new Error('There is no Museum legacy favorites list to import.');
      const parsed = parseMuseumLegacyFavorites(rawValue);
      if (!parsed.valid) throw new Error(parsed.reason || 'The Museum legacy favorites list failed validation.');
      // Keep the preview transform deterministic; timestamps are added only by later live saves.
      return {
        version: COLLECTION_SCHEMA,
        favoriteIds: [...parsed.favoriteIds],
        source: LEGACY_FAVORITES_KEY,
      };
    },
    validate(destinationPayload: JsonValue): void {
      const ids = parseStoredFavorites(destinationPayload);
      if (!ids || !destinationPayload || typeof destinationPayload !== 'object' || Array.isArray(destinationPayload) ||
          (destinationPayload as { [key: string]: JsonValue }).source !== LEGACY_FAVORITES_KEY) {
        throw new Error('The Museum migration did not produce a valid v1 owner-scoped favorites record.');
      }
    },
  };
}

function svgArtwork(type: string): SVGSVGElement {
  const source = DRAWINGS[type] || DRAWINGS.button || '';
  const parsed = new DOMParser().parseFromString(
    '<svg xmlns="http://www.w3.org/2000/svg">' + source + '</svg>',
    'image/svg+xml',
  );
  const sourceSvg = parsed.documentElement;
  if (sourceSvg.localName !== 'svg' || parsed.querySelector('parsererror')) {
    throw new Error('Museum artwork failed its SVG source validation.');
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  const safeTags = new Set(['ellipse', 'path', 'circle', 'rect', 'text']);
  const numeric = new Set(['cx', 'cy', 'rx', 'ry', 'r', 'x', 'y', 'width', 'height']);
  const safeSvg = document.createElementNS(svgNS, 'svg');
  safeSvg.setAttribute('viewBox', '0 0 200 180');
  safeSvg.setAttribute('aria-hidden', 'true');
  const group = document.createElementNS(svgNS, 'g');
  group.setAttribute('fill', 'none');
  group.setAttribute('stroke', '#d6ff69');
  group.setAttribute('stroke-width', '5');
  group.setAttribute('stroke-linecap', 'round');
  group.setAttribute('stroke-linejoin', 'round');
  for (const sourceNode of sourceSvg.children) {
    if (!safeTags.has(sourceNode.localName)) throw new Error('Museum artwork contains an unsupported SVG element.');
    const node = document.createElementNS(svgNS, sourceNode.localName);
    for (const attribute of sourceNode.attributes) {
      const name = attribute.name, value = attribute.value;
      if (numeric.has(name)) {
        if (!/^-?\d+(?:\.\d+)?$/.test(value)) throw new Error('Museum artwork contains an invalid coordinate.');
      } else if (name === 'd') {
        if (!/^[0-9MmLlHhVvCcQqSsTtAaZz ,.+-]+$/.test(value)) throw new Error('Museum artwork contains an invalid path.');
      } else if (name === 'text-anchor') {
        if (value !== 'middle') throw new Error('Museum artwork contains an invalid text alignment.');
      } else {
        throw new Error('Museum artwork contains an unsupported SVG attribute.');
      }
      node.setAttribute(name, value);
    }
    if (sourceNode.localName === 'text') node.textContent = sourceNode.textContent || '';
    group.appendChild(node);
  }
  safeSvg.appendChild(group);
  return safeSvg;
}

export function createMuseumAlmostModule(storage: AppStorage): ExperienceModule {
  return {
    async mount(context: ExperienceContext) {
      const root = context.root;
      const search = root.querySelector<HTMLInputElement>('[data-museum-search]');
      const collection = root.querySelector<HTMLSelectElement>('[data-museum-collection]');
      const grid = root.querySelector<HTMLElement>('[data-museum-grid]');
      const count = root.querySelector<HTMLElement>('[data-museum-count]');
      const detailArt = root.querySelector<HTMLElement>('[data-museum-detail-art]');
      const detailCode = root.querySelector<HTMLElement>('[data-museum-detail-code]');
      const detailTitle = root.querySelector<HTMLElement>('[data-museum-detail-title]');
      const detailDescription = root.querySelector<HTMLElement>('[data-museum-detail-description]');
      const detailNote = root.querySelector<HTMLElement>('[data-museum-detail-note]');
      const favoriteButton = root.querySelector<HTMLButtonElement>('[data-museum-favorite-toggle]');
      const favoritesList = root.querySelector<HTMLElement>('[data-museum-favorites]');
      const savedCount = root.querySelector<HTMLElement>('[data-museum-saved-count]');
      const status = root.querySelector<HTMLElement>('[data-museum-status]');
      const randomButton = root.querySelector<HTMLButtonElement>('[data-museum-random]');
      const migrationPanel = root.querySelector<HTMLElement>('[data-museum-migration]');
      const migrationMessage = root.querySelector<HTMLElement>('[data-museum-migration-message]');
      const migrationImportButton = root.querySelector<HTMLButtonElement>('[data-museum-migration-import]');
      const migrationFreshButton = root.querySelector<HTMLButtonElement>('[data-museum-migration-fresh]');
      if (!search || !collection || !grid || !count || !detailArt || !detailCode || !detailTitle ||
          !detailDescription || !detailNote || !favoriteButton || !favoritesList || !savedCount || !status || !randomButton ||
          !migrationPanel || !migrationMessage || !migrationImportButton || !migrationFreshButton) {
        throw new Error('Museum of Almost Real Things is missing a required interface element.');
      }

      let favoriteIds: string[] = [];
      let favoritesSource = '2.1-native';
      let selectedIndex = 0;
      let visibleIndices = MUSEUM_ARTIFACTS.map((_, index) => index);
      let recordUpdatedAt: string | null = null;
      let favoritesReadOnly = false;
      let favoritesSaving = false;
      let migrationPending = false;
      let migrationPlan: OwnerMigrationPlan | null = null;
      let migrationPreview: OwnerMigrationPreview | null = null;
      let disposed = false;
      let pendingSave: Promise<void> = Promise.resolve();

      const setStatus = (message: string, tone: 'normal' | 'good' | 'warning' = 'normal') => {
        status.textContent = message;
        status.dataset.tone = tone;
      };
      const isFavorite = (index: number) => favoriteIds.includes(museumRecordId(index));
      const updateFavoriteControl = () => {
        const saved = isFavorite(selectedIndex);
        favoriteButton.textContent = saved ? '★ Saved artifact' : '☆ Save artifact';
        favoriteButton.setAttribute('aria-pressed', String(saved));
        favoriteButton.disabled = favoritesReadOnly || favoritesSaving || migrationPending;
      };

      const selectRecord = (index: number) => {
        if (!Number.isInteger(index) || index < 0 || index >= MUSEUM_ARTIFACTS.length) return;
        selectedIndex = index;
        const artifact = museumArtifactAt(index);
        detailArt.replaceChildren(svgArtwork(artifact[5]));
        detailCode.textContent = artifact[4];
        detailTitle.textContent = artifact[0];
        detailDescription.textContent = artifact[2];
        detailNote.textContent = artifact[3];
        root.querySelectorAll<HTMLElement>('[data-museum-card]').forEach(card => {
          const selected = Number(card.dataset.museumIndex) === index;
          card.classList.toggle('is-selected', selected);
          card.setAttribute('aria-pressed', String(selected));
        });
        updateFavoriteControl();
      };

      const renderGrid = () => {
        const term = search.value.trim().toLocaleLowerCase();
        const category = collection.value;
        visibleIndices = MUSEUM_ARTIFACTS.map((artifact, index) => ({ artifact, index }))
          .filter(({ artifact }) => (category === 'all' || artifact[6] === category) &&
            (!term || artifact.slice(0, 4).join(' ').toLocaleLowerCase().includes(term)))
          .map(({ index }) => index);
        grid.replaceChildren();
        if (!visibleIndices.length) {
          const empty = document.createElement('p');
          empty.className = 'museum-empty';
          empty.textContent = 'No objects match this search. Try another word or collection.';
          grid.appendChild(empty);
        }
        for (const index of visibleIndices) {
          const artifact = museumArtifactAt(index);
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'museum-card';
          button.dataset.museumCard = '';
          button.dataset.museumIndex = String(index);
          button.setAttribute('aria-pressed', String(selectedIndex === index));
          const art = document.createElement('span');
          art.className = 'museum-card-art';
          art.appendChild(svgArtwork(artifact[5]));
          const code = document.createElement('span');
          code.className = 'museum-card-code';
          code.textContent = artifact[4];
          const title = document.createElement('strong');
          title.textContent = artifact[0];
          const meta = document.createElement('small');
          meta.textContent = artifact[1];
          button.append(art, code, title, meta);
          grid.appendChild(button);
        }
        count.textContent = visibleIndices.length + ' / ' + MUSEUM_ARTIFACTS.length + ' OBJECTS';
        const firstVisible = visibleIndices[0];
        if (visibleIndices.length && !visibleIndices.includes(selectedIndex) && firstVisible !== undefined) selectRecord(firstVisible);
        else if (!visibleIndices.length) updateFavoriteControl();
      };

      const renderFavorites = () => {
        favoritesList.replaceChildren();
        if (!favoriteIds.length) {
          const empty = document.createElement('p');
          empty.className = 'museum-favorites-empty';
          empty.textContent = 'No artifacts saved yet. Keep a record here to revisit it.';
          favoritesList.appendChild(empty);
        } else {
          const heading = document.createElement('p');
          heading.className = 'museum-favorites-heading';
          heading.textContent = 'Saved artifacts';
          favoritesList.appendChild(heading);
          for (const id of favoriteIds) {
            const index = MUSEUM_ARTIFACTS.findIndex((_, itemIndex) => museumRecordId(itemIndex) === id);
            if (index < 0) continue;
            const artifact = MUSEUM_ARTIFACTS[index];
            if (!artifact) continue;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'museum-favorite-link';
            button.dataset.museumFavoriteRecord = String(index);
            button.textContent = artifact[0];
            favoritesList.appendChild(button);
          }
        }
        savedCount.textContent = String(favoriteIds.length);
      };

      const persistFavorites = async (nextIds: string[]) => {
        const payload = createFavoritesPayload(nextIds, favoritesSource);
        const saved = await storage.compareAndPut(COLLECTION_RECORD_ID, recordUpdatedAt, payload);
        if (!saved) {
          const current = await storage.getRecord(COLLECTION_RECORD_ID);
          const currentIds = current ? parseStoredFavorites(current.payload) : null;
          if (current && currentIds) {
            favoriteIds = currentIds;
            favoritesSource = favoritesPayloadSource(current.payload);
            recordUpdatedAt = current.updatedAt;
            renderFavorites();
            updateFavoriteControl();
          }
          favoritesReadOnly = true;
          favoriteButton.disabled = true;
          setStatus('This favorites list changed in another tab. The newer saved list was preserved. Reload the Museum before editing.', 'warning');
          return;
        }
        favoriteIds = nextIds;
        recordUpdatedAt = saved.updatedAt;
        renderFavorites();
        updateFavoriteControl();
        setStatus('Saved in this browser. Your original Museum record remains unchanged.', 'good');
      };

      const toggleFavorite = async () => {
        if (favoritesReadOnly || favoritesSaving || migrationPending || disposed) return;
        favoritesSaving = true;
        favoriteButton.disabled = true;
        const nextIds = favoriteIds.includes(museumRecordId(selectedIndex))
          ? favoriteIds.filter(id => id !== museumRecordId(selectedIndex))
          : [...favoriteIds, museumRecordId(selectedIndex)];
        const task = pendingSave.then(() => persistFavorites(nextIds));
        pendingSave = task.catch(() => undefined);
        try {
          await task;
        } catch (error) {
          favoritesReadOnly = true;
          setStatus('The favorite could not be saved. Existing records were left untouched. ' + String((error as Error)?.message || error).slice(0, 130), 'warning');
        } finally {
          favoritesSaving = false;
          updateFavoriteControl();
        }
      };

      const saveMigrationSafetySnapshot = async (snapshot: OwnerMigrationSafetySnapshot): Promise<void> => {
        const id = `migration-safety-${snapshot.sourceSnapshotSha256.slice(0, 12)}-${snapshot.destinationPayloadSha256.slice(0, 12)}`;
        const json = JSON.parse(JSON.stringify(snapshot)) as JsonValue;
        const matches = (value: JsonValue): boolean => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          const saved = value as { [key: string]: JsonValue };
          return saved.format === snapshot.format &&
            saved.formatVersion === snapshot.formatVersion &&
            saved.ownerAppId === snapshot.ownerAppId &&
            saved.destinationNamespace === snapshot.destinationNamespace &&
            saved.destinationRecordId === snapshot.destinationRecordId &&
            saved.sourceSnapshotSha256 === snapshot.sourceSnapshotSha256 &&
            saved.destinationPayloadSha256 === snapshot.destinationPayloadSha256 &&
            JSON.stringify(saved.sourceSnapshot) === JSON.stringify(snapshot.sourceSnapshot) &&
            JSON.stringify(saved.previousDestinationRecord) === JSON.stringify(snapshot.previousDestinationRecord);
        };
        const inserted = await storage.compareAndPut(id, null, json);
        if (!inserted) {
          const existing = await storage.getRecord(id);
          if (!existing || !matches(existing.payload)) {
            throw new Error('The Museum safety snapshot already exists with different source or destination content.');
          }
        }
        const readBack = await storage.getRecord(id);
        if (!readBack || readBack.ownerAppId !== MUSEUM_MANIFEST.storage.owner ||
            readBack.namespace !== MUSEUM_MANIFEST.storage.namespace ||
            readBack.schemaVersion !== MUSEUM_MANIFEST.storage.schemaVersion || !matches(readBack.payload)) {
          throw new Error('The Museum safety snapshot failed owner/schema/payload read-back.');
        }
      };

      const finishFavoritesSelection = (record: StoredRecord, nextIds: string[], message: string): void => {
        favoriteIds = nextIds;
        favoritesSource = favoritesPayloadSource(record.payload);
        recordUpdatedAt = record.updatedAt;
        migrationPending = false;
        migrationPanel.hidden = true;
        migrationImportButton.disabled = false;
        migrationFreshButton.disabled = false;
        renderFavorites();
        updateFavoriteControl();
        setStatus(message, 'good');
      };

      const setFavoritesReadOnly = (message: string): void => {
        favoritesReadOnly = true;
        migrationPending = false;
        migrationPanel.hidden = true;
        favoriteButton.disabled = true;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setStatus(message, 'warning');
      };

      const importLegacyFavorites = async (): Promise<void> => {
        if (disposed || !migrationPending || !migrationPlan || !migrationPreview) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        setStatus('Checking the original favorites and saving a recovery snapshot...', 'normal');
        try {
          const result = await executeOwnerMigration(migrationPlan, migrationPreview, {
            approved: true,
            readSourceSnapshot: async () => {
              const values = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_FAVORITES_KEY]);
              return legacyFavoritesSnapshot(values[0]?.value ?? null);
            },
            persistSafetySnapshot: saveMigrationSafetySnapshot,
          });
          const imported = parseStoredFavorites(result.record.payload);
          if (!imported) throw new Error('The imported Museum favorites failed their app-specific validator.');
          finishFavoritesSelection(
            result.record,
            imported,
            'Previous favorites imported and verified. A same-owner rollback copy was saved; the original key is unchanged.',
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown migration error.';
          const stalePreview = /source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
          if (stalePreview) {
            migrationImportButton.disabled = true;
            migrationFreshButton.disabled = false;
            setStatus('The original favorites or new collection changed after review. Reload to review current data, or start fresh; nothing was overwritten.', 'warning');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('Import did not complete. The original favorites were left untouched. You can retry or start fresh. ' + message, 'warning');
          }
          console.error('[CURIOID] Museum favorites migration:', error);
        }
      };

      const startFreshFavorites = async (): Promise<void> => {
        if (disposed || !migrationPending) return;
        migrationImportButton.disabled = true;
        migrationFreshButton.disabled = true;
        try {
          const created = await storage.compareAndPut(
            COLLECTION_RECORD_ID,
            null,
            createFavoritesPayload([], '2.1-fresh'),
          );
          if (created) {
            finishFavoritesSelection(created, [], 'A fresh Museum collection is ready. The original favorites remain untouched.');
            return;
          }
          const concurrent = await storage.getRecord(COLLECTION_RECORD_ID);
          const concurrentIds = concurrent ? parseStoredFavorites(concurrent.payload) : null;
          if (concurrent && concurrentIds) {
            finishFavoritesSelection(concurrent, concurrentIds, 'A collection created in another tab was preserved and loaded.');
          } else if (concurrent) {
            setFavoritesReadOnly('A collection created in another tab is invalid. Its contents were preserved and no replacement was attempted.');
          } else {
            migrationImportButton.disabled = false;
            migrationFreshButton.disabled = false;
            setStatus('A fresh collection could not be created. The original favorites remain untouched.', 'warning');
          }
        } catch (error) {
          migrationImportButton.disabled = false;
          migrationFreshButton.disabled = false;
          setStatus('A fresh collection could not be created. Your original favorites remain untouched. ' + (error instanceof Error ? error.message : 'Unknown storage error.'), 'warning');
        }
      };

      const migrationImportClick = (): void => { void importLegacyFavorites(); };
      const migrationFreshClick = (): void => { void startFreshFavorites(); };
      migrationImportButton.addEventListener('click', migrationImportClick, { signal: context.signal });
      migrationFreshButton.addEventListener('click', migrationFreshClick, { signal: context.signal });

      const initializeFavorites = async () => {
        try {
          const current = await storage.getRecord(COLLECTION_RECORD_ID);
          if (current) {
            const parsed = parseStoredFavorites(current.payload);
            if (!parsed) {
              setFavoritesReadOnly('The saved Museum favorites have an unknown format. They were left untouched and this archive is read-only.');
              return;
            }
            favoriteIds = parsed;
            favoritesSource = favoritesPayloadSource(current.payload);
            recordUpdatedAt = current.updatedAt;
            setStatus('Your saved Museum collection is ready.', 'good');
            return;
          }
          const legacyValue = readLegacyLocalStorageKeys(window.localStorage, [LEGACY_FAVORITES_KEY])[0]?.value ?? null;
          const parsed = parseMuseumLegacyFavorites(legacyValue);
          if (!parsed.valid) {
            setFavoritesReadOnly('The original favorites record is malformed and has been left untouched. This archive is read-only until it is recovered.');
            return;
          }
          if (legacyValue !== null) {
            migrationPlan = createMuseumFavoritesMigrationPlan(storage);
            migrationPreview = await previewOwnerMigration(migrationPlan, legacyFavoritesSnapshot(legacyValue));
            if (migrationPreview.destinationSnapshot) {
              const concurrent = parseStoredFavorites(migrationPreview.destinationSnapshot.payload);
              if (concurrent) {
                finishFavoritesSelection(
                  migrationPreview.destinationSnapshot,
                  concurrent,
                  'A collection created in another tab was preserved and loaded. The original favorites remain unchanged.',
                );
              } else {
                setFavoritesReadOnly('A collection created in another tab is invalid. Its contents were preserved and no replacement was attempted.');
              }
              migrationPlan = null;
              migrationPreview = null;
              return;
            }
            migrationPending = true;
            migrationMessage.textContent = `A previous collection with ${parsed.favoriteIds.length} saved artifact${parsed.favoriteIds.length === 1 ? '' : 's'} was found. Choose whether to import it into CURIOID 2.1 or start fresh. The original favorites key will remain unchanged, and an owner-scoped rollback copy will be saved before import.`;
            migrationPanel.hidden = false;
            setStatus('Previous favorites found. Review the import choice before saving new artifacts.', 'normal');
            updateFavoriteControl();
            return;
          }
          setStatus('Ready. Save an artifact to create your private Museum collection.', 'normal');
        } catch (error) {
          setFavoritesReadOnly('The archive opened in read-only mode because its saved records could not be recovered. ' + String((error as Error)?.message || error).slice(0, 130));
          console.error('[CURIOID] Museum favorites initialization:', error);
        }
      };

      const renderAll = () => {
        renderGrid();
        renderFavorites();
        selectRecord(visibleIndices[0] ?? 0);
      };

      root.addEventListener('click', event => {
        if (!(event.target instanceof Element)) return;
        const card = event.target.closest<HTMLElement>('[data-museum-card]');
        if (card && root.contains(card)) {
          selectRecord(Number(card.dataset.museumIndex));
          return;
        }
        const favorite = event.target.closest<HTMLElement>('[data-museum-favorite-record]');
        if (favorite && root.contains(favorite)) {
          selectRecord(Number(favorite.dataset.museumFavoriteRecord));
          return;
        }
        if (event.target.closest('[data-museum-favorite-toggle]')) {
          void toggleFavorite();
          return;
        }
        if (event.target.closest('[data-museum-random]')) {
          const pool = visibleIndices.length ? visibleIndices : MUSEUM_ARTIFACTS.map((_, index) => index);
          let index = pool[Math.floor(Math.random() * pool.length)] ?? 0;
          if (pool.length > 1 && index === selectedIndex) {
            const nextIndex = pool[(pool.indexOf(index) + 1) % pool.length];
            if (nextIndex !== undefined) index = nextIndex;
          }
          selectRecord(index);
        }
      }, { signal: context.signal });

      search.addEventListener('input', renderGrid, { signal: context.signal });
      collection.addEventListener('change', renderGrid, { signal: context.signal });

      await initializeFavorites();
      renderAll();
      return {
        async save() { await pendingSave; },
        async dispose() {
          disposed = true;
          await pendingSave;
        },
      };
    },
  };
}

