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
import type { FieldNotesService } from '../lib/field-notes-service.ts';

export type StrangeArchiveKind='atlas'|'minutes'|'doors'|'tomorrow';
type Row=readonly string[];
type MinuteRow=readonly [string,string,string,string,string];
const atlasRecords=[
    ['Avenfall','A valley where every stream bends toward a house that is not built.','VALLEY / WESTERN SHEET'],['Bellweather Reach','A coast whose lighthouse reports ships before they leave port.','COAST / CHART 04'],['Cinder Mile','A road measured in the distance between two extinguished fires.','ROAD / INLAND'],['Drowned Orchard','An orchard visible only when the water is perfectly still.','LOWLAND / NORTH'],['Elder Static','A settlement recorded as a frequency, not a coordinate.','SIGNAL / UNKNOWN'],['Fallowglass','A field of transparent crops that cast opaque shadows.','FIELD / EAST'],['Gloam Station','A station with a timetable but no arrivals or departures.','TRANSIT / BELOW'],['Hush Meridian','A line where recorded sound loses its final syllable.','BOUNDARY / 12'],['Ivory Current','A river that flows uphill for one minute at dusk.','WATER / SOUTH'],['Juniper Null','A forest whose trees grow in evenly spaced circles.','FOREST / 08'],['Kestrel Room','A room on a map with no building around it.','INTERIOR / UNPLACED'],['Low Lantern','A harbour light that shines downward into the seabed.','PORT / DEEP'],['Morrow Fold','A crease in a plain that shortens the way home.','TERRAIN / FOLD'],['Nacre Mile','A measured route whose distance changes with the weather.','ROAD / COASTAL'],['Orison Vale','A valley where echoes arrive before the original sound.','VALLEY / HIGH'],['Pale Switch','A railway junction with a platform on the wrong side of the track.','RAIL / 02'],['Quiet Number','A district identified by a number residents cannot remember.','DISTRICT / 00'],['Rookwater','A reservoir that reflects a different season from the one above it.','WATER / WEST'],['Salt Index','A flat plain marked by footprints no one has made.','PLAIN / 11'],['Tallow Gate','A gate that appears on local maps only after it is opened.','PASS / BORDER'],['Under September','A village whose calendar remains one month behind.','VILLAGE / INLAND'],['Vellum Bay','A bay that redraws its coastline after every tide.','COAST / 09'],['White Orchard','A grove of trees with pale fruit that never ripens.','ORCHARD / NORTH'],['Xylo Crossing','A crossing where footsteps make a faint wooden note.','CROSSING / 03'],['Yarrow Index','A directory of streets that exist only in handwritten form.','CITY / REGISTER'],['Zero Harbour','A harbour with a depth reading of exactly zero at all times.','PORT / 00'],['Amber Stair','A staircase carved into a cliff that descends into the sea.','CLIFF / EAST'],['Beneath Bell','A tunnel whose bells ring only when nobody is inside.','TUNNEL / SUBLEVEL'],['Copper Sleep','A suburb where every porch light turns on at the same minute.','SUBURB / 17'],['Drift Office','A government office whose address moves one block each year.','CIVIC / TEMPORARY'],['Elsewhere Park','A park with a second set of paths visible in winter.','PARK / NORTH'],['Forgotten Weather','A weather station that records conditions from the previous day.','OBSERVATORY / 05']
  ] as const;
const missingMinuteRecords=[
    ['07:12','4 minutes','North stairwell','A visitor reached the landing before leaving the floor below.','The clock in the stairwell advanced normally. The visitor arrived with dust on both shoes, though the landing had not been used that morning.'],
    ['11:46','19 minutes','Public library / map desk','A folded map returned with a coastline that was not printed.','The missing interval was reported by a librarian who had been sorting maps of the same county for twenty-three years.'],
    ['16:03','2 minutes','Bus route 8','Every passenger remembered the bus stopping. The driver did not.','The ticket machine issued one ticket with a timestamp two minutes in the future.'],
    ['02:21','31 minutes','Apartment 4C','A kettle cooled before it was switched off.','The resident insists the tea was already poured. The kitchen clock has no battery compartment.'],
    ['09:09','8 minutes','Dental waiting room','The same magazine appeared open to the same page in two different visits.','The page contains an advertisement for a product discontinued before the magazine was printed.'],
    ['13:55','12 minutes','Greenhouse 2','A plant produced a shadow shaped like a window.','No window is present on the greenhouse wall. The shadow disappeared when the plant was moved.'],
    ['18:40','6 minutes','Railway platform','A train announcement described a station that was removed in 1987.','Several people wrote down the station name. Their spellings differ by one letter.'],
    ['05:17','43 seconds','Kitchen / west wall','A wall clock ticked once for each person asleep in the house.','The house was empty. The owner was staying elsewhere and heard the same ticking over the phone.'],
    ['12:30','15 minutes','Municipal pool','A swimmer reached the other end without crossing the water.','The lifeguard recorded a dry footprint at the bottom of the pool. The pool was full.'],
    ['20:06','9 minutes','Cinema 3','The closing credits began before the final scene.','The projectionist checked the reel. The final scene was still physically attached to the film.'],
    ['08:02','3 minutes','Corner shop','A customer paid with coins dated next year.','The coins were accepted, counted and returned as change. No coin with that date is currently in circulation.'],
    ['14:14','27 minutes','Archive basement','A filing cabinet was heard opening inside a sealed room.','The sound repeated every fourteen minutes until the room was opened. The cabinet was empty and cold.'],
    ['10:38','5 minutes','Hotel lift','The lift stopped between floors and opened onto a corridor with carpet.','The hotel has no carpeted corridors. The guest returned to the lift carrying a room key from another floor.'],
    ['23:01','11 minutes','Riverside path','A person saw their own bicycle travelling ahead without a rider.','The bicycle was later found locked at home. The person had walked to the river.'],
    ['06:44','1 minute','Bakery','The oven timer rang before the dough was mixed.','The baker followed the timer and found the loaf already cooling on the rack.'],
    ['15:22','22 minutes','School gym','A basketball bounced once after being placed in a locked cupboard.','The cupboard was inspected. The ball was still on the shelf, with a fresh mark on the floor beneath it.'],
    ['03:33','13 minutes','Night bus depot','A route map gained an extra stop named after the depot.','The stop was removed from the map the following morning. The timetable still includes it on Tuesdays.'],
    ['17:17','7 minutes','Garden shed','A radio announced tomorrow’s local weather in yesterday’s voice.','The forecast was accurate. The voice belonged to a person who had not yet joined the station.'],
    ['12:02','38 minutes','Public garden','A bench was warm in the rain and cold in direct sun.','The temperature difference remained after the bench was moved to a storage room.'],
    ['19:28','4 minutes','Laundry room','A washing machine finished a cycle that had not started.','The drum was dry. The clothes inside belonged to a resident who moved away years earlier.'],
    ['04:50','16 minutes','Apartment roof','A weather vane pointed toward the building.','It turned slowly whenever somebody on the top floor said their own name.'],
    ['21:11','10 minutes','Museum cloakroom','A coat was checked in and returned with a second sleeve.','The new sleeve has the correct museum label and the wrong owner’s initials.'],
    ['09:27','52 seconds','Crossing signal','The pedestrian light displayed a walking figure facing backwards.','The crossing completed normally. One pedestrian arrived on the opposite pavement with wet shoes.'],
    ['16:49','18 minutes','Office kitchenette','A cup was found full of tea that nobody remembered making.','The tea was still warm. The cup had been washed and put away before the interval began.']
  ] as const;
const doorRegistry=[
    ['A / 01','The Room With the Unused Light','A clean room with a single lamp. The bulb is warm, but no electricity reaches this wing.','A small envelope is on the sill. It contains a photograph of the room from outside.'],
    ['A / 02','The Staircase That Ends Upstairs','The stairs rise toward a ceiling. Somewhere above it, a door closes softly.','The handrail is polished only on the side facing the wall.'],
    ['A / 03','The Borrowed Kitchen','A kitchen arranged for a family whose names appear on no local register.','Four cups are set out. One is still warm.'],
    ['B / 01','The Waiting Room for Arrivals','There are six chairs and a number dispenser. The display is already showing your number.','A paper ticket rests under the chair. Its timestamp is tomorrow morning.'],
    ['B / 02','The Windowless Conservatory','Plants grow toward a source of light that is not present in the room.','A leaf carries a tiny printed address. It belongs to this building.'],
    ['B / 03','The Hall of Spare Doors','The walls are covered with doors of different sizes. Each one opens into the same hallway.','A maintenance note says the hallway is expected to be shorter next week.'],
    ['C / 01','The Dry Aquarium','A long glass tank holds a room instead of water. Something moves behind the furniture.','The filter is running. Its label says it removes memories from the water.'],
    ['C / 02','The Bedroom With Two Mornings','A pale window shows sunrise. A second sunrise is visible in the mirror.','The alarm clock is set for both. Only one alarm is plugged in.'],
    ['C / 03','The Records Room of Unwritten Names','Shelves contain folders with blank labels. One folder has your initials, but no name.','The newest entry is written in ink that has not dried yet.'],
    ['D / 01','The Lift That Skips One Floor','The panel has buttons for every floor except the one the lift announces.','The floor indicator briefly displays a small house.'],
    ['D / 02','The Quiet Boiler Room','The pipes are warm and make a sound like distant applause.','The pressure gauge is labelled with a date instead of a unit.'],
    ['D / 03','The Office of Returned Keys','Every key is tagged with a room number that does not exist.','A key on the desk is still turning, though it is not in a lock.'],
    ['E / 01','The Hallway Behind the Wallpaper','A narrow corridor is visible through a loose edge of wallpaper.','The wallpaper pattern continues along the corridor and onto its floor.'],
    ['E / 02','The Room That Is Already Empty','A moving crew has finished clearing a room before the building was constructed.','A single box remains. It is labelled with the building’s current address.'],
    ['E / 03','The Door With the Inside Handle','The handle is on the wrong side. Opening it reveals a familiar hallway.','A note asks the visitor to close the door from the other side.'],
    ['F / 01','The Weather Cupboard','A small cupboard contains a different kind of weather for each day of the week.','Today’s shelf is empty, but the room smells of wet pavement.'],
    ['F / 02','The Guest Room for Previous Tenants','The bed is made. The wardrobe contains a coat in your size.','The guest book contains a note thanking you for staying last year.'],
    ['F / 03','The Door That Opens Inward Twice','The first opening reveals a short hall. The second opening reveals the first door, from the other side.','The hinge has no screws and no visible pin.']
  ] as const;
const futureRecords=[
    ['The Quiet Tram','2041 · Transit','A tram that changes route according to the noise level inside it. The quieter the carriage, the further it travels from the city centre.','Its route map includes one stop called “home”. No passenger has found it twice.'],
    ['Window Orchard','2038 · Housing','A modular apartment facade with growing pockets between the glass panes. Residents can grow herbs without opening a window.','The plants lean toward rooms that are not occupied.'],
    ['Public Shade No. 4','2050 · Civic design','A network of retractable shade sails that follows the sun using a mechanical clockwork system. It is powered by no electricity.','The central sail turns at night, when there is no sun to follow.'],
    ['The Borrowed Lift','2046 · Architecture','A lift that does not travel vertically. It moves the passenger to the nearest room with the same view.','Building inspectors could not agree whether it was a lift or a corridor.'],
    ['Pocket Weather Station','2035 · Domestic devices','A countertop object that reports the weather expected in the room where it is placed.','It occasionally reports weather for a room that has not been built.'],
    ['The Long Bench','2055 · Public furniture','A continuous bench designed to connect separate public squares through underground supports.','The bench is longer than the distance between its published endpoints.'],
    ['The Apology Kiosk','2044 · Civic design','A public terminal where residents can register apologies to people they cannot identify.','The kiosk prints a receipt for the other person. It has no paper tray.'],
    ['Indoor Tide Control','2058 · Climate','A civic system that lowers the waterline in public buildings during unusually high tides.','The gauges are installed on the fourth floor of buildings inland.'],
    ['A Door for Each Forecast','2049 · Architecture','A row of narrow doors installed in a public hall. Each door opens onto a different predicted weather condition.','One door is always wet on the inside.'],
    ['The Shared Ceiling','2042 · Housing','A modular ceiling that lets neighboring apartments share daylight through movable reflective panels.','At night, it reflects a room that is not part of the building.'],
    ['Queue of One','2037 · Public furniture','A waiting system where one seat is reserved for the next person to arrive, regardless of how many people are already waiting.','The seat occasionally moves to the front of an empty queue.'],
    ['The Reversible Street','2061 · Transit','A street whose markings can be rotated overnight to change which side feels like the main route.','The old directions remain visible beneath the new paint.'],
    ['The Domestic Fog Cabinet','2047 · Domestic devices','A small cabinet that stores household fog for use in rooms that feel too definite.','The manual warns that fog may settle in a room that has not been selected.'],
    ['Public Bench for Two Shadows','2052 · Public furniture','A narrow bench designed to cast two separate shadows at midday.','The second shadow is longer in winter, even when the bench is indoors.'],
    ['The Last Bus Stop','2070 · Transit','A bus stop that appears only when the route has no further passengers. It offers a journey back to the place the passenger has just left.','The timetable lists a service that has not yet been cancelled.'],
    ['A School for Unfinished Lessons','2048 · Education','A classroom where students can leave a lesson unfinished and return when they are ready.','The blackboard fills in the missing part overnight.'],
    ['The Borrowed Voice Exchange','2064 · Communication','A public phone booth that lets callers borrow a voice suited to a difficult conversation.','The booth remembers which voice you used last time.'],
    ['A Clinic for Lost Symptoms','2051 · Health','A quiet room where patients can describe a feeling that has disappeared before an appointment.','The waiting list contains the name of the room itself.'],
    ['The Hour Deposit','2060 · Timekeeping','A municipal desk where residents can deposit one hour and collect it during a difficult week.','No one can explain why the drawer is always warm.'],
    ['The Unscheduled Garden','2043 · Food systems','A public garden where beds are planted according to what the soil is ready to grow, not the calendar.','The harvest is listed before the seeds are chosen.'],
    ['An Elevator for Rooms','2072 · Architecture','A building service that exchanges the contents of two rooms while leaving the walls in place.','Residents report that the furniture returns before the room does.'],
    ['The Night Window Network','2068 · Communication','A system of lit windows that lets distant neighborhoods send slow signals using shutters and curtains.','Some windows answer before the signal is sent.'],
    ['An Umbrella for the Moon','2091 · Space','A small orbital shade designed to protect an experimental greenhouse from direct lunar glare.','The greenhouse is located on Earth. The umbrella is not.'],
    ['The Municipal Quiet Button','2059 · Other','A large public button that reduces background noise in a square for thirty seconds.','The square remains quiet for one second longer than the button is pressed.'],
    ['The Borrowed Horizon','2088 · Architecture','A modular public horizon installed between dense buildings so residents can see a changing distant landscape from the same bench.','The horizon panels were returned by the supplier before they were delivered.'],
    ['Apartment for One More','2064 · Housing','A compact apartment layout that can create one additional room by rearranging its storage walls.','The spare room appears only in the fire-escape plan.'],
    ['The Memory Crosswalk','2072 · Civic design','A crossing that lets pedestrians replay the last ten seconds of the street before choosing when to cross.','The replay begins with the pedestrian already on the other side.'],
    ['Rain Archive','2090 · Climate','A civic library that stores regional rainfall as layered glass tiles, one tile for every recorded storm.','The newest shelf is always wet, even during drought years.'],
    ['Public Staircase Exchange','2054 · Public furniture','A service where neighbourhoods can exchange unused staircases to suit changing foot traffic.','The first staircase was delivered to a location with no upper floor.'],
    ['Neighbourhood of Moving Windows','2101 · Architecture','A housing prototype where windows shift one room at a time to follow daylight and local views.','Residents report that the windows occasionally settle on a view from a different address.'],
    ['Quiet Signal Network','2061 · Communication','A low-bandwidth public signal system that uses small changes in street lighting to communicate local notices.','The lamps began sending acknowledgements to notices that had not been issued.'],
    ['Understreet Orchard','2098 · Food systems','A network of subterranean fruit gardens that use warm utility tunnels and recycled water.','The first harvest was recorded before the trees were planted.'],
    ['Borrowed Shade Service','2077 · Climate','A public shade canopy that moves between streets according to where people are waiting.','It sometimes remains above a person after they have gone home.'],
    ['Deep Waiting Room','2084 · Health','A calm public waiting space designed to make long appointments feel shorter through acoustics and changing light.','The room’s clock runs at the correct speed only when nobody checks it.'],
    ['Night Route Library','2093 · Education','A mobile library that opens after dark along routes chosen by people who have not yet arrived.','Its catalogue contains titles that will be written the following morning.'],
    ['Civic Office for Missing Numbers','2051 · Administration','A public desk where residents can report house numbers, bus routes and room labels that have disappeared.','The office has a number of its own, but it cannot be found on the building.'],
    ['The Staircase Exchange','2062 · Architecture','A public service that lets residents trade one inconvenient staircase for another from a nearby building. Every stair is measured, tagged and given a return date.','The first exchange was completed between two buildings that had no stairs. Both report improved access.'],
    ['Cloud Storage Depot','2071 · Climate','A municipal reservoir that stores low clouds above drought-prone districts and releases them by appointment.','The cloud assigned to the western district has been waiting in the queue since the previous winter.'],
    ['Neighbourhood of Borrowed Doors','2049 · Housing','A housing scheme in which doors can be borrowed from another building for a weekend, changing the way rooms connect.','The original front door has not been returned. Its new address is listed as “inside”.'],
    ['The Quiet Ambulance','2088 · Health','An emergency vehicle designed to arrive without a siren, using a network of lights and a route that clears itself ahead of time.','The route is cleared for several minutes before the emergency call is placed.'],
    ['Public Bench with a Departure Board','2058 · Public furniture','A long bench at a bus stop that displays the departure times of people who are sitting on it. The timetable is private by default.','One seat is always marked as delayed, even when nobody is waiting.'],
    ['The Rain Archive','2090 · Climate','A city archive that stores rainfall as sound recordings, allowing residents to replay the weather from a particular street and date.','The recording for a day without rain contains the longest storm.'],
    ['The House that Shares a Shadow','2077 · Housing','Two compact homes share one roof and one shadow, which moves between them according to the occupants’ schedules.','The shadow remains in the garden after both houses have been moved.'],
    ['A Library of Unsent Instructions','2044 · Education','A public library for instructions that were written but never delivered. Visitors can borrow a procedure and return it with notes.','The most borrowed instruction is titled “How to Leave This Building”.'],
    ['The Reverse Food Market','2068 · Food systems','A market where residents bring empty containers and receive a meal based on the shape and history of the container.','One jar has been returned every Tuesday with a different label and the same smell of sea air.'],
    ['Orbital Lost Property','2112 · Space','A small station that receives objects released from long-duration spacecraft and tries to match them with their owners on Earth.','A wool glove arrived with a return address inside a room that has not been built yet.'],
    ['The Public Hourglass','2055 · Timekeeping','A civic clock that shows the amount of time a neighbourhood has spent together rather than the hour of the day.','The sand runs upward during public holidays, but only from the street.'],
    ['The Office for Temporary Gravity','2130 · Administration','A municipal office that issues permits for short periods of altered gravity during construction, moving day and indoor gardening.','One permit remains active in a room that was demolished forty years ago.'],
    ['The Moonlit Crossing','2101 · Transit','A pedestrian crossing that appears only when the moon is below the horizon, connecting two streets that are otherwise separated by a blank wall.','The crossing signal is audible in the daytime, but its green figure is only visible at night.'],
    ['The Houseplant Weather Service','2064 · Domestic devices','A home device that forecasts indoor weather by monitoring the posture of houseplants and the direction of their leaves.','It issued a severe wind warning for a room with no windows.'],
    ['A School for Unlearning Directions','2099 · Education','A short course that teaches residents to navigate by sound, smell and familiar details instead of maps or street names.','Graduates can find their way home, but their homes have begun to move.'],
    ['The Museum of Future Dust','2124 · Culture','A sealed public museum that collects dust from buildings that have not yet been constructed. Each sample is labelled with its future address.','One sample is dated for a building that was demolished before the museum opened.'],
    ['The Municipal Doorway Forecast','2073 · Civic design','A city planning service that predicts which doorways will become important to residents before the buildings are occupied.','The highest-rated doorway is in the middle of an empty square.'],
    ['The Last Quiet Frequency','2140 · Communication','A protected civic radio channel reserved for messages that cannot be transmitted while anyone is listening.','The channel has a perfect signal and no recorded first transmission.']
  ] as const;
const room0059:MinuteRow=['00:59','59 seconds','Room 00-59 / Unlisted','A room number on the Palace receipt, absent from the floor plan.','The register says 59 rooms are listed. The attached drawing contains 58. Case MM-0059 is marked “time discrepancy”, not “building access”.'];
const legacyKeys:Partial<Record<StrangeArchiveKind,string>>={atlas:'curioid-atlas-claims-v1',minutes:'curioid-missing-minutes',doors:'curioid-unreturned-doors'};
const appIds:Record<StrangeArchiveKind,string>={atlas:'atlas-unclaimed',minutes:'missing-minutes',doors:'unreturned-doors',tomorrow:'unbuilt-tomorrow'};
const titles:Record<StrangeArchiveKind,string>={atlas:'Atlas of Unclaimed Names',minutes:'The Office of Missing Minutes',doors:'The Registry of Unreturned Doors',tomorrow:'Unbuilt Tomorrow'};
const summaries:Record<StrangeArchiveKind,string>={atlas:'A directory of places with names but no confirmed coordinates.',minutes:'A public records desk for time that appears to have gone missing.',doors:'A building directory that records rooms even when the building denies having them.',tomorrow:'A catalogue of prototypes, civic plans and domestic systems from futures that nearly arrived.'};
const namespaces:Record<StrangeArchiveKind,string>={atlas:'atlas-unclaimed/claims',minutes:'missing-minutes/cabinet',doors:'unreturned-doors/visits',tomorrow:'unbuilt-tomorrow/reading'};
function idFor(kind:StrangeArchiveKind,index:number):string{
 const n=String(index+1).padStart(3,'0');
 return kind==='atlas'?'atlas-place-'+n:kind==='minutes'?'missing-minute-'+n:kind==='doors'?'unreturned-door-'+n:'future-design-'+n;
}
function countFor(kind:StrangeArchiveKind):number{return kind==='atlas'?atlasRecords.length:kind==='minutes'?missingMinuteRecords.length:kind==='doors'?doorRegistry.length:futureRecords.length;}
const idsFor=(kind:StrangeArchiveKind)=>new Set(Array.from({length:countFor(kind)},(_,i)=>idFor(kind,i)));
function manifest(kind:StrangeArchiveKind):ExperienceManifest{
 const key=legacyKeys[kind];
 const capabilities:ExperienceManifest['capabilities']=key?['storage']:[];
 const presentations:ExperienceManifest['presentations']=['standalone'];
 return Object.freeze({
  id:appIds[kind],title:titles[kind],summary:summaries[kind],version:'2.1.0',coreApiVersion:'2.0',category:'stories',
  entry:appIds[kind],routeAliases:[appIds[kind],'original.html#curioid='+appIds[kind]],
  capabilities,presentations,
  storage:{owner:appIds[kind],namespace:namespaces[kind],schemaVersion:1,migrationIds:key?[key+'-migration']:[],
   ...(key?{legacySources:[{kind:'local-storage' as const,name:key,access:'read-only' as const,notes:'Validated numeric indices are imported only after explicit owner approval. The source key is never changed or deleted.'}]}:{})},
  nestedModeIds:[],
 });
}
export const STRANGE_ARCHIVE_MANIFESTS:Readonly<Record<StrangeArchiveKind,ExperienceManifest>>=Object.freeze({
 atlas:manifest('atlas'),minutes:manifest('minutes'),doors:manifest('doors'),tomorrow:manifest('tomorrow')
});
export interface ArchiveLegacyParse{readonly valid:boolean;readonly recordIds:readonly string[];readonly reason?:string;}
export function parseArchiveLegacyState(kind:Exclude<StrangeArchiveKind,'tomorrow'>,raw:string|null):ArchiveLegacyParse{
 if(raw===null)return{valid:true,recordIds:[]};
 let value:unknown;try{value=JSON.parse(raw);}catch{return{valid:false,recordIds:[],reason:'Saved data is not valid JSON.'};}
 const count=countFor(kind),min=kind==='minutes'?1:0,max=kind==='minutes'?count:count-1;
 if(!Array.isArray(value)||value.length>count||value.some(item=>!Number.isInteger(item)||item<min||item>max))
  return{valid:false,recordIds:[],reason:'Saved data contains an unsupported record index.'};
 return{valid:true,recordIds:[...new Set(value as number[])].map(item=>idFor(kind,kind==='minutes'?item-1:item))};
}
function parseStored(kind:StrangeArchiveKind,payload:JsonValue):string[]|null{
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
 const data=payload as {[key:string]:JsonValue},values=data.recordIds,allowed=idsFor(kind);
 if(data.version!==1||!Array.isArray(values)||values.length>allowed.size||values.some(v=>typeof v!=='string'||!allowed.has(v)))return null;
 return[...new Set(values as string[])];
}
function payload(recordIds:readonly string[],source='native-2.1'):JsonValue{return{version:1,recordIds:[...recordIds],source,savedAt:new Date().toISOString()};}
function migrationPayload(recordIds:readonly string[],sourceKey:string):JsonValue{return{version:1,recordIds:[...recordIds],source:sourceKey};}

function legacySnapshot(kind:Exclude<StrangeArchiveKind,'tomorrow'>,rawValue:string|null):JsonValue{
 const key=legacyKeys[kind];
 if(!key)throw new Error('This archive has no legacy save owner.');
 return{key,rawValue};
}
function createArchiveMigrationPlan(kind:Exclude<StrangeArchiveKind,'tomorrow'>,storage:AppStorage):OwnerMigrationPlan{
 const key=legacyKeys[kind];
 if(!key)throw new Error('This archive has no declared legacy source.');
 return{
  ownerAppId:STRANGE_ARCHIVE_MANIFESTS[kind].storage.owner,
  sourceId:`localStorage:${key}`,
  sourceSchemaVersion:1,
  destination:storage,
  destinationRecordId:'records',
  transformId:`${appIds[kind]}-saved-records.v1-to-v1`,
  transform(sourceSnapshot:JsonValue):JsonValue{
   if(!sourceSnapshot||typeof sourceSnapshot!=='object'||Array.isArray(sourceSnapshot))throw new TypeError(appTitleFor(kind)+' legacy snapshot must be an exact key/value object.');
   const source=sourceSnapshot as {[key:string]:JsonValue};
   if(source.key!==key||(source.rawValue!==null&&typeof source.rawValue!=='string'))throw new Error(appTitleFor(kind)+' legacy snapshot does not match the declared source key.');
   if(source.rawValue===null)throw new Error('There is no '+appTitleFor(kind)+' legacy save to import.');
   const parsed=parseArchiveLegacyState(kind,source.rawValue as string);
   if(!parsed.valid)throw new Error(parsed.reason||'The original saved list failed validation.');
   return migrationPayload(parsed.recordIds,key);
  },
  validate(destinationPayload:JsonValue):void{
   const ids=parseStored(kind,destinationPayload);
   if(!ids||!destinationPayload||typeof destinationPayload!=='object'||Array.isArray(destinationPayload)||
      (destinationPayload as {[key:string]:JsonValue}).source!==key){
    throw new Error(appTitleFor(kind)+' migration produced an invalid owner-scoped record.');
   }
  },
 };
}
function appTitleFor(kind:StrangeArchiveKind):string{return titles[kind];}
function node(tag:keyof HTMLElementTagNameMap,cls:string,value:string):HTMLElement{
 const result=document.createElement(tag);result.className=cls;result.textContent=value;return result;
}
function downloadText(filename:string,value:string):void{
 const href=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');
 a.href=href;a.download=filename;a.hidden=true;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(href),1000);
}
function recordsFor(kind:StrangeArchiveKind):readonly Row[]{return kind==='atlas'?atlasRecords:kind==='minutes'?missingMinuteRecords:kind==='doors'?doorRegistry:futureRecords;}
export function archiveRecordCount(kind:StrangeArchiveKind):number{return countFor(kind);}

export function createStrangeArchiveModule(kind:StrangeArchiveKind,storage:AppStorage,fieldNotes?:FieldNotesService):ExperienceModule{
 const appTitle=titles[kind];
 return{async mount(context:ExperienceContext){
  const root=context.root;
  const need=(selector:string)=>{const el=root.querySelector<HTMLElement>(selector);if(!el)throw new Error(appTitle+' is missing '+selector);return el;};
  const status=need('[data-archive-status]');
  const migrationPanel=document.createElement('section');
  migrationPanel.className='archive-migration';
  migrationPanel.dataset.archiveMigration='';
  migrationPanel.hidden=true;
  migrationPanel.setAttribute('aria-labelledby','archive-migration-title');
  const migrationTitle=node('p','archive-eyebrow','PREVIOUS RECORDS FOUND');
  migrationTitle.id='archive-migration-title';
  const migrationMessage=node('p','archive-migration-message','Choose whether to import your previous saved records or start a fresh collection.');
  migrationMessage.setAttribute('aria-live','polite');
  const migrationActions=document.createElement('div');
  migrationActions.className='archive-migration-actions';
  const migrationImportButton=document.createElement('button');
  migrationImportButton.type='button';
  migrationImportButton.className='archive-action';
  migrationImportButton.dataset.archiveMigrationImport='';
  migrationImportButton.textContent='Import previous records';
  const migrationFreshButton=document.createElement('button');
  migrationFreshButton.type='button';
  migrationFreshButton.className='archive-action secondary';
  migrationFreshButton.dataset.archiveMigrationFresh='';
  migrationFreshButton.textContent='Start fresh';
  migrationActions.append(migrationImportButton,migrationFreshButton);
  migrationPanel.append(migrationTitle,migrationMessage,migrationActions);
  if(kind!=='tomorrow')status.before(migrationPanel);
  const fieldNotesMigrationPanel=document.createElement('section');
  fieldNotesMigrationPanel.className='archive-migration';
  fieldNotesMigrationPanel.dataset.archiveFieldNotesMigration='';
  fieldNotesMigrationPanel.hidden=true;
  fieldNotesMigrationPanel.setAttribute('aria-labelledby','archive-field-notes-migration-title');
  const fieldNotesMigrationTitle=node('p','archive-eyebrow','FIELD NOTES / PREVIOUS NOTEBOOK FOUND');
  fieldNotesMigrationTitle.id='archive-field-notes-migration-title';
  const fieldNotesMigrationMessage=node('p','archive-migration-message','Choose whether to import the previous Field Notes notebook or start a fresh register.');
  fieldNotesMigrationMessage.setAttribute('aria-live','polite');
  const fieldNotesMigrationActions=document.createElement('div');
  fieldNotesMigrationActions.className='archive-migration-actions';
  const fieldNotesImportButton=document.createElement('button');
  fieldNotesImportButton.type='button';
  fieldNotesImportButton.className='archive-action';
  fieldNotesImportButton.dataset.archiveFieldNotesImport='';
  fieldNotesImportButton.textContent='Import previous Field Notes';
  const fieldNotesFreshButton=document.createElement('button');
  fieldNotesFreshButton.type='button';
  fieldNotesFreshButton.className='archive-action secondary';
  fieldNotesFreshButton.dataset.archiveFieldNotesFresh='';
  fieldNotesFreshButton.textContent='Start fresh';
  fieldNotesMigrationActions.append(fieldNotesImportButton,fieldNotesFreshButton);
  fieldNotesMigrationPanel.append(fieldNotesMigrationTitle,fieldNotesMigrationMessage,fieldNotesMigrationActions);
  if(kind==='minutes'&&fieldNotes)status.before(fieldNotesMigrationPanel);
  let savedIds:string[]=[],revision:string|null=null,recordSource='native-2.1',readOnly=false,saving=false,disposed=false,selected=0;
  let migrationPending=false,migrationPlan:OwnerMigrationPlan|null=null,migrationPreview:OwnerMigrationPreview|null=null;
  let fieldNotesSnapshot=fieldNotes?.snapshot()??null,roomFeedback='';
  const roomAvailable=()=>kind==='minutes'&&fieldNotesSnapshot?.available===true&&['curious','deep-explorer'].includes(fieldNotesSnapshot.mode)&&fieldNotesSnapshot.notes.some(note=>note.eventId==='registry:unclaimed-receipt:001');
  const minutesRows=():readonly MinuteRow[]=>roomAvailable()?[...missingMinuteRecords,room0059]:missingMinuteRecords;
  const setStatus=(message:string,tone:'normal'|'good'|'warning'='normal')=>{status.textContent=message;status.dataset.tone=tone;};
  const lock=(message:string)=>{readOnly=true;migrationPending=false;migrationPanel.hidden=true;migrationImportButton.disabled=true;migrationFreshButton.disabled=true;setStatus(message,'warning');};
  const has=(index:number)=>savedIds.includes(idFor(kind,index));
  const readLegacySource=():string|null=>{
   const key=legacyKeys[kind as Exclude<StrangeArchiveKind,'tomorrow'>];
   if(!key)throw new Error('This archive has no legacy save source.');
   return readLegacyLocalStorageKeys(window.localStorage,[key])[0]?.value??null;
  };
  const saveMigrationSafetySnapshot=async(snapshot:OwnerMigrationSafetySnapshot):Promise<void>=>{
   const id=`migration-safety-${snapshot.sourceSnapshotSha256.slice(0,12)}-${snapshot.destinationPayloadSha256.slice(0,12)}`;
   const json=JSON.parse(JSON.stringify(snapshot)) as JsonValue;
   const matches=(value:JsonValue):boolean=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return false;
    const saved=value as {[key:string]:JsonValue};
    return saved.format===snapshot.format&&saved.formatVersion===snapshot.formatVersion&&
     saved.ownerAppId===snapshot.ownerAppId&&saved.destinationNamespace===snapshot.destinationNamespace&&
     saved.destinationRecordId===snapshot.destinationRecordId&&
     saved.sourceSnapshotSha256===snapshot.sourceSnapshotSha256&&
     saved.destinationPayloadSha256===snapshot.destinationPayloadSha256&&
     JSON.stringify(saved.sourceSnapshot)===JSON.stringify(snapshot.sourceSnapshot)&&
     JSON.stringify(saved.previousDestinationRecord)===JSON.stringify(snapshot.previousDestinationRecord);
   };
   const inserted=await storage.compareAndPut(id,null,json);
   if(!inserted){const existing=await storage.getRecord(id);if(!existing||!matches(existing.payload))throw new Error('The '+appTitle+' safety snapshot already exists with different source or destination content.');}
   const readBack=await storage.getRecord(id);
   if(!readBack||readBack.ownerAppId!==appIds[kind]||readBack.namespace!==namespaces[kind]||readBack.schemaVersion!==1||!matches(readBack.payload)){
    throw new Error('The '+appTitle+' safety snapshot failed owner/schema/payload read-back.');
   }
  };
  const finishProfileSelection=(record:StoredRecord,ids:string[],source:string,message:string):void=>{
   savedIds=ids;revision=record.updatedAt;recordSource=source;readOnly=false;migrationPending=false;
   migrationPanel.hidden=true;migrationImportButton.disabled=false;migrationFreshButton.disabled=false;
   setStatus(message,'good');render();
  };
  const setMigrationFailure=(message:string,stale=false):void=>{
   readOnly=true;migrationPending=true;migrationImportButton.disabled=stale;
   migrationFreshButton.disabled=false;migrationPanel.hidden=false;
   setStatus(message,'warning');render();
  };
  const importLegacyRecords=async():Promise<void>=>{
   if(disposed||!migrationPending||!migrationPlan||!migrationPreview)return;
   migrationImportButton.disabled=true;migrationFreshButton.disabled=true;
   setStatus('Checking the original saved list and writing a recovery snapshot...','normal');
   try{
    const key=legacyKeys[kind as Exclude<StrangeArchiveKind,'tomorrow'>]!;
    const result=await executeOwnerMigration(migrationPlan,migrationPreview,{
     approved:true,
     readSourceSnapshot:async()=>legacySnapshot(kind as Exclude<StrangeArchiveKind,'tomorrow'>,readLegacySource()),
     persistSafetySnapshot:saveMigrationSafetySnapshot,
    });
    const ids=parseStored(kind,result.record.payload);
    if(!ids||(result.record.payload as {[key:string]:JsonValue}).source!==key){
     throw new Error('The imported '+appTitle+' records failed their owner-specific validator.');
    }
    finishProfileSelection(result.record,ids,key,'Previous records imported and verified. A same-owner rollback copy was saved; the original key is unchanged.');
   }catch(error){
    const message=error instanceof Error?error.message:'Unknown migration error.';
    const stale=/source changed after preview|source changed during migration verification|destination changed after preview/i.test(message);
    setMigrationFailure(stale
     ?'The original records or new profile changed after review. Reload to review current data, or start fresh; nothing was overwritten.'
     :'Import did not complete. The original saved list was left untouched. You can retry or start fresh. '+message,stale);
    console.error('[CURIOID] '+appTitle+' migration:',error);
   }
  };
  const startFreshRecords=async():Promise<void>=>{
   if(disposed||!migrationPending)return;
   migrationImportButton.disabled=true;migrationFreshButton.disabled=true;
   try{
    const created=await storage.compareAndPut('records',null,payload([],'2.1-fresh'));
    if(created){
     const readBack=await storage.getRecord('records');
     const ids=readBack?parseStored(kind,readBack.payload):null;
     if(!readBack||readBack.updatedAt!==created.updatedAt||readBack.ownerAppId!==appIds[kind]||
        readBack.namespace!==namespaces[kind]||readBack.schemaVersion!==1||!ids||
        (readBack.payload as {[key:string]:JsonValue}).source!=='2.1-fresh'){
      throw new Error('The fresh '+appTitle+' profile failed owner/schema/payload read-back.');
     }
     finishProfileSelection(readBack,ids,'2.1-fresh','A fresh collection is ready. The original saved list remains untouched.');
     return;
    }
    const concurrent=await storage.getRecord('records');
    const ids=concurrent?parseStored(kind,concurrent.payload):null;
    if(concurrent&&ids){
     const source=(concurrent.payload as {[key:string]:JsonValue}).source;
     finishProfileSelection(concurrent,ids,typeof source==='string'?source:'2.0-existing','A collection created in another tab was preserved and loaded.');
    }else if(concurrent)lock('A collection created in another tab is invalid. Its contents were preserved and no replacement was attempted.');
    else{migrationImportButton.disabled=false;migrationFreshButton.disabled=false;setStatus('A fresh collection could not be created. The original list remains untouched.','warning');}
   }catch(error){
    migrationImportButton.disabled=false;migrationFreshButton.disabled=false;
    setStatus('A fresh collection could not be created. The original saved list remains untouched. '+(error instanceof Error?error.message:'Unknown storage error.'),'warning');
   }
  };
  const init=async()=>{
   if(kind==='tomorrow')return;
   try{
    const current=await storage.getRecord('records');
    if(current){
     const ids=parseStored(kind,current.payload);
     if(!ids){lock('The saved '+appTitle+' record has an unknown format. It was left untouched and this archive is read-only.');return;}
     savedIds=ids;revision=current.updatedAt;
     const source=(current.payload as {[key:string]:JsonValue}).source;
     recordSource=typeof source==='string'?source:'2.0-existing';
     setStatus('Your saved records are ready in this browser.','good');return;
    }
    const source=readLegacySource();
    const parsed=parseArchiveLegacyState(kind,source);
    if(!parsed.valid){lock('The original saved list is malformed and has been left untouched. This archive is read-only until it is recovered.');return;}
    savedIds=[];
    if(source!==null){
     migrationPlan=createArchiveMigrationPlan(kind,storage);
     migrationPreview=await previewOwnerMigration(migrationPlan,legacySnapshot(kind,source));
     if(migrationPreview.destinationSnapshot){
      const ids=parseStored(kind,migrationPreview.destinationSnapshot.payload);
      if(ids){
       const marker=(migrationPreview.destinationSnapshot.payload as {[key:string]:JsonValue}).source;
       finishProfileSelection(migrationPreview.destinationSnapshot,ids,typeof marker==='string'?marker:'2.0-existing',
        'A collection created in another tab was preserved and loaded. The original saved list remains unchanged.');
      }else lock('A collection created in another tab is invalid. Its contents were preserved and no replacement was attempted.');
      migrationPlan=null;migrationPreview=null;return;
     }
     migrationPending=true;readOnly=true;
     migrationMessage.textContent=`A previous collection with ${parsed.recordIds.length} saved record${parsed.recordIds.length===1?'':'s'} was found. Choose whether to import it into CURIOID 2.1 or start fresh. The original key remains unchanged, and an owner-scoped rollback copy will be saved before import.`;
     migrationPanel.hidden=false;
     setStatus('Previous saved records found. Review the import choice before making changes.','normal');
    }else setStatus('Ready. Claims and visits stay on this device.','normal');
   }catch(error){
    lock('The archive opened in read-only mode because saved records could not be recovered. '+String((error as Error)?.message||error).slice(0,100));
    console.error('[CURIOID] '+appTitle+' storage:',error);
   }
  };
  const search=root.querySelector<HTMLInputElement>('[data-archive-search]');
  const filter=root.querySelector<HTMLSelectElement>('[data-archive-filter]');
  const list=root.querySelector<HTMLElement>('[data-archive-list]');
  const detail=root.querySelector<HTMLElement>('[data-archive-detail]');
  const count=root.querySelector<HTMLElement>('[data-archive-count]');
  const savedCount=root.querySelector<HTMLElement>('[data-archive-saved]');
  const rows=recordsFor(kind);
  if(kind!=='tomorrow'&&(!search||!list||!detail||!count||!savedCount))throw new Error(appTitle+' has an incomplete interface.');
  let filtered:number[]=futureRecords.map((_,i)=>i);
  const persist=async(next:string[])=>{
   if(readOnly||saving||migrationPending||disposed||kind==='tomorrow')return;
   saving=true;
   try{
    const result=await storage.compareAndPut('records',revision,payload(next,recordSource));
    if(!result){const current=await storage.getRecord('records'),latest=current?parseStored(kind,current.payload):null;
     if(current&&latest){savedIds=latest;revision=current.updatedAt;const marker=(current.payload as {[key:string]:JsonValue}).source;recordSource=typeof marker==='string'?marker:'2.0-existing';}
     lock('This archive changed in another tab. The newer record was preserved. Reload before editing.');
    }else{savedIds=next;revision=result.updatedAt;setStatus('Saved in this browser. The original record remains unchanged.','good');}
   }catch(error){lock('The change could not be saved. Existing records were left untouched. '+String((error as Error)?.message||error).slice(0,100));}
   finally{saving=false;render();}
  };
  migrationImportButton.addEventListener('click',()=>{void importLegacyRecords();},{signal:context.signal});
  migrationFreshButton.addEventListener('click',()=>{void startFreshRecords();},{signal:context.signal});
  const refreshFieldNotesMigrationPanel=():void=>{
   if(kind!=='minutes'||!fieldNotes)return;
   const pending=fieldNotesSnapshot?.migrationPending===true;
   fieldNotesMigrationPanel.hidden=!pending;
   fieldNotesMigrationMessage.textContent=fieldNotesSnapshot?.migrationMessage||
    'A previous Field Notes notebook was found. Import it or start fresh to make the optional Room 00-59 file available.';
   fieldNotesImportButton.disabled=!pending||fieldNotesSnapshot?.migrationImportBlocked===true;
   fieldNotesFreshButton.disabled=!pending;
  };
  fieldNotesImportButton.addEventListener('click',()=>{
   if(!fieldNotes||fieldNotesImportButton.disabled)return;
   fieldNotesImportButton.disabled=true;fieldNotesFreshButton.disabled=true;
   void fieldNotes.apiObject.importLegacy().then(result=>{
    fieldNotesSnapshot=fieldNotes!.snapshot();
    roomFeedback=result.ok?'Previous Field Notes imported and verified. The original source remains unchanged.':result.reason||'Field Notes could not be imported.';
    refreshFieldNotesMigrationPanel();render();
   });
  },{signal:context.signal});
  fieldNotesFreshButton.addEventListener('click',()=>{
   if(!fieldNotes||fieldNotesFreshButton.disabled)return;
   fieldNotesFreshButton.disabled=true;fieldNotesImportButton.disabled=true;
   void fieldNotes.apiObject.startFresh().then(result=>{
    fieldNotesSnapshot=fieldNotes!.snapshot();
    roomFeedback=result.ok?'A fresh Field Notes register is ready. The original source remains unchanged.':result.reason||'A fresh register could not be created.';
    refreshFieldNotesMigrationPanel();render();
   });
  },{signal:context.signal});
  const render=()=>{
   const active=document.activeElement instanceof HTMLElement?document.activeElement:null;
   const focusedRecord=active?.closest<HTMLElement>('[data-archive-index]');
   const focusedIndex=focusedRecord?.dataset.archiveIndex??null;
   const focusedAction=active?.closest<HTMLElement>('[data-archive-claim],[data-archive-open],[data-archive-field-note],[data-archive-copy]');
   const actionSelector=focusedAction?.hasAttribute('data-archive-claim')?'[data-archive-claim]':
    focusedAction?.hasAttribute('data-archive-open')?'[data-archive-open]':
    focusedAction?.hasAttribute('data-archive-field-note')?'[data-archive-field-note]':
    focusedAction?.hasAttribute('data-archive-copy')?'[data-archive-copy]':null;
   if(kind==='atlas')renderAtlas();
   else if(kind==='minutes')renderMinutes();
   else if(kind==='doors')renderDoors();
   else renderTomorrow();
   refreshFieldNotesMigrationPanel();
   if(focusedIndex!==null){
    const target=list?.querySelector<HTMLElement>('[data-archive-index="'+focusedIndex+'"]');
    (target??detail??list)?.focus({preventScroll:true});
   }else if(actionSelector){
    const target=detail?.querySelector<HTMLElement>(actionSelector);
    const focusTarget=target&&!target.matches(':disabled')?target:detail??list;
    focusTarget?.focus({preventScroll:true});
   }
  };
  const showEmpty=(target:HTMLElement,message:string)=>target.appendChild(node('p','archive-empty',message));
  function renderAtlas(){
   const query=search!.value.trim().toLowerCase(),mode=filter!.value;
   const matches=atlasRecords.map((record,index)=>({record,index})).filter(({record,index})=>
    (!query||record.join(' ').toLowerCase().includes(query))&&(mode==='all'||(mode==='claimed'?has(index):!has(index))));
   if(matches.length&&!matches.some(match=>match.index===selected))selected=matches[0]!.index;
   list!.replaceChildren();
   if(!matches.length){
    showEmpty(list!,'No places match this search.');
    detail!.replaceChildren(node('h2','archive-detail-title','No place selected'),node('p','archive-detail-copy','Try another search or change the claim filter.'));
    count!.textContent=atlasRecords.length+' PLACES';savedCount!.textContent=savedIds.length+' CLAIMED';return;
   }
   for(const {record,index} of matches){const button=document.createElement('button');button.type='button';button.className='archive-record';button.dataset.archiveIndex=String(index);button.setAttribute('aria-pressed',String(selected===index));
    button.append(node('span','archive-record-code',String(index+1).padStart(2,'0')+' / '+record[2]),node('strong','archive-record-title',record[0]),node('small','archive-record-state',has(index)?'CLAIMED BY YOU':'UNCLAIMED'));list!.appendChild(button);}
   const row=atlasRecords[selected]!;detail!.replaceChildren(node('p','archive-eyebrow','ATLAS ENTRY / '+String(selected+1).padStart(3,'0')),node('h2','archive-detail-title',row[0]),node('p','archive-detail-copy',row[1]),node('p','archive-region',row[2]),node('p','archive-detail-state',has(selected)?'This place is in your personal register.':'This place has not been claimed.'));
   const claim=document.createElement('button');claim.type='button';claim.className='archive-action';claim.dataset.archiveClaim='';claim.disabled=readOnly||saving;claim.textContent=has(selected)?'Release this claim':'Claim this place';
   const copy=document.createElement('button');copy.type='button';copy.className='archive-action secondary';copy.dataset.archiveCopy='';copy.textContent='Copy entry';detail!.append(claim,copy);
   count!.textContent=atlasRecords.length+' PLACES';savedCount!.textContent=savedIds.length+' CLAIMED';
  }
  function renderMinutes(){
   const available=minutesRows(),query=search!.value.trim().toLowerCase(),mode=filter!.value;
   if(selected>=available.length)selected=0;
   const matches=available.map((record,index)=>({record,index,caseId:index===24?59:index+1})).filter(({record})=>{
    const duration=record[1]!.toLowerCase(),value=parseFloat(duration),type=duration.includes('second')||value<5?'short':value<=15?'medium':'long';
    return(!query||record.join(' ').toLowerCase().includes(query))&&(mode==='all'||mode===type);
   });
   if(matches.length&&!matches.some(match=>match.index===selected))selected=matches[0]!.index;
   list!.replaceChildren();
   if(!matches.length){
    showEmpty(list!,'No cases match this search.');
    detail!.replaceChildren(node('h2','archive-detail-title','No case selected'),node('p','archive-detail-copy','Try another search or change the duration filter.'));
    count!.textContent='24 CASES';savedCount!.textContent=savedIds.length+' IN YOUR CABINET';return;
   }
   for(const {record,index,caseId} of matches){
    const unlisted=caseId===59,button=document.createElement('button');button.type='button';button.className='archive-record minute-record';button.dataset.archiveIndex=String(index);button.setAttribute('aria-pressed',String(selected===index));
    button.append(node('span','archive-record-code','MM-'+String(caseId).padStart(4,'0')+' / '+record[0]),node('strong','archive-record-title',record[2]),node('small','archive-record-state',unlisted?'UNLISTED / FIELD NOTES':record[1]+' · '+(has(index)?'CLAIMED':'OPEN')));list!.appendChild(button);
   }
   const isRoom=selected===24&&available.length===25,row=isRoom?room0059:missingMinuteRecords[selected]!;
   if(isRoom){
    const filed=fieldNotes?.apiObject.hasNote('registry:room-00-59:001')??false;
    detail!.replaceChildren(node('p','archive-eyebrow','CASE MM-0059 / '+row[0]),node('h2','archive-detail-title',row[2]),node('p','archive-minute-subject',row[3]),node('p','archive-detail-copy',row[4]),node('p','archive-detail-state','This is an unlisted story record. It is not part of the ordinary claimable case count.'));
    const action=document.createElement('button');action.type='button';action.className='archive-action';action.dataset.archiveFieldNote='';action.disabled=readOnly||saving||!fieldNotesSnapshot?.available||filed;action.textContent=filed?'Already filed in Field Notes':'File this clue in Field Notes';detail!.append(action);
    detail!.appendChild(node('p','archive-detail-state',roomFeedback|| (filed?'This clue is already in your notebook.':'The clue can be kept in Field Notes when the receipt has been found and discovery level is Curious or Deep Explorer.')));
   }else{
    detail!.replaceChildren(node('p','archive-eyebrow','CASE MM-'+String(selected+1).padStart(4,'0')+' / '+row[0]),node('h2','archive-detail-title',row[2]),node('p','archive-minute-subject',row[3]),node('p','archive-detail-copy',row[4]),node('p','archive-detail-state',has(selected)?'This record is in your personal cabinet.':'This case is unclaimed.'));
    const claim=document.createElement('button');claim.type='button';claim.className='archive-action';claim.dataset.archiveClaim='';claim.disabled=readOnly||saving;claim.textContent=has(selected)?'Return this record':'Claim this record';detail!.append(claim);
   }
   count!.textContent=(isRoom?'24 CASES + 1 UNLISTED':'24 CASES');savedCount!.textContent=savedIds.length+' IN YOUR CABINET';
  }
  function renderDoors(){
   const query=search!.value.trim().toLowerCase();
   const matches=doorRegistry.map((record,index)=>({record,index})).filter(({record})=>!query||record.join(' ').toLowerCase().includes(query));
   if(matches.length&&!matches.some(match=>match.index===selected))selected=matches[0]!.index;
   list!.replaceChildren();
   if(!matches.length){
    showEmpty(list!,'No doors match this search.');
    detail!.replaceChildren(node('h2','archive-detail-title','No door selected'),node('p','archive-detail-copy','Try another search to inspect a registered door.'));
    count!.textContent=doorRegistry.length+' DOORS';savedCount!.textContent=savedIds.length+' VISITED';return;
   }
   for(const {record,index} of matches){const button=document.createElement('button');button.type='button';button.className='archive-door-card';button.dataset.archiveIndex=String(index);button.setAttribute('aria-pressed',String(selected===index));
    button.append(node('span','archive-door-mark',record[0]),node('strong','archive-door-title',record[1]),node('small','archive-record-state',has(index)?'VISITED':'UNOPENED'));list!.appendChild(button);}
   const row=doorRegistry[selected]!;detail!.replaceChildren(node('p','archive-eyebrow','REGISTER '+row[0]),node('h2','archive-detail-title',row[1]),node('p','archive-detail-copy',row[2]),node('blockquote','archive-door-note',row[3]),node('p','archive-detail-state',has(selected)?'Entry confirmed on this device.':'This door has not been opened.'));
   const open=document.createElement('button');open.type='button';open.className='archive-action';open.dataset.archiveOpen='';open.disabled=readOnly||saving||has(selected);open.textContent=has(selected)?'Entry already recorded':'Open selected door';detail!.append(open);
   count!.textContent=doorRegistry.length+' DOORS';savedCount!.textContent=savedIds.length+' VISITED';
  }
  function renderTomorrow(){
   const row=futureRecords[filtered[selected]??0]!;
   root.querySelector<HTMLElement>('[data-tomorrow-index]')!.textContent=String((filtered[selected]??0)+1).padStart(2,'0')+' / 54';
   root.querySelector<HTMLElement>('[data-tomorrow-meta]')!.textContent=row[1]!;
   root.querySelector<HTMLElement>('[data-tomorrow-title]')!.textContent=row[0]!;
   root.querySelector<HTMLElement>('[data-tomorrow-copy]')!.textContent=row[2]!;
   root.querySelector<HTMLElement>('[data-tomorrow-note]')!.textContent=row[3]!;
   count!.textContent='54 PROPOSALS';savedCount!.textContent='NO SAVED STATE';
  }
  if(kind==='tomorrow'){
   const selector=root.querySelector<HTMLSelectElement>('[data-tomorrow-filter]');if(!selector)throw new Error('Unbuilt Tomorrow field filter is missing.');
   for(const category of [...new Set(futureRecords.map(record=>record[1]!.split(' · ')[1]??'Other'))]){
    const option=document.createElement('option');option.value=category;option.textContent=category;selector.appendChild(option);}
   selector.addEventListener('change',()=>{const category=selector.value;filtered=futureRecords.map((record,index)=>({record,index})).filter(({record})=>category==='all'||record[1]!.split(' · ')[1]===category).map(({index})=>index);selected=0;renderTomorrow();},{signal:context.signal});
   root.querySelector('[data-tomorrow-prev]')!.addEventListener('click',()=>{selected=(selected-1+filtered.length)%filtered.length;renderTomorrow();},{signal:context.signal});
   root.querySelector('[data-tomorrow-next]')!.addEventListener('click',()=>{selected=(selected+1)%filtered.length;renderTomorrow();},{signal:context.signal});
   root.querySelector('[data-tomorrow-random]')!.addEventListener('click',()=>{selected=Math.floor(Math.random()*filtered.length);renderTomorrow();},{signal:context.signal});
   renderTomorrow();
  }else{
   list!.addEventListener('click',event=>{const target=event.target;if(!(target instanceof Element))return;const button=target.closest<HTMLElement>('[data-archive-index]');if(button){const index=Number(button.dataset.archiveIndex),limit=kind==='minutes'?minutesRows().length:rows.length;if(Number.isInteger(index)&&index>=0&&index<limit){selected=index;roomFeedback='';render();}}},{signal:context.signal});
   search!.addEventListener('input',render,{signal:context.signal});filter?.addEventListener('change',render,{signal:context.signal});
   detail!.addEventListener('click',event=>{
    const target=event.target;if(!(target instanceof Element))return;
    if(target.closest('[data-archive-field-note]')&&kind==='minutes'&&selected===24&&fieldNotes){
     void fieldNotes.apiObject.file('registry:room-00-59:001',{explicit:true,sourceProjectId:'missing-minutes',trigger:'archive-opened'}).then(result=>{
      roomFeedback=result.ok?(result.duplicate?'Room 00-59 is already filed in Field Notes.':'Room 00-59 was filed in Field Notes.'):(result.reason||'This clue could not be filed.');
      fieldNotesSnapshot=fieldNotes.snapshot();render();
     });return;
    }
    if(kind==='minutes'&&selected===24)return;
    if(target.closest('[data-archive-claim]')){const id=idFor(kind,selected);void persist(has(selected)?savedIds.filter(item=>item!==id):[...savedIds,id]);return;}
    if(target.closest('[data-archive-open]'))void persist([...savedIds,idFor(kind,selected)]);
    if(target.closest('[data-archive-copy]')){const row=atlasRecords[selected]!,value=row[0]+' - '+row[1]+' ('+row[2]+')';
      if(navigator.clipboard?.writeText)void navigator.clipboard.writeText(value).then(()=>setStatus('Entry copied.','good')).catch(()=>setStatus('Clipboard access is unavailable in this browser.','warning'));
      else setStatus('Clipboard access is unavailable in this browser.','warning');}
   },{signal:context.signal});
   root.querySelector('[data-archive-random]')?.addEventListener('click',()=>{
    const available=kind==='minutes'?minutesRows():rows;
    const pool=kind==='atlas'?atlasRecords.map((_,index)=>index).filter(index=>!has(index)):available.map((_,index)=>index);
    const choices=pool.length?pool:available.map((_,index)=>index);selected=choices[Math.floor(Math.random()*choices.length)]??0;roomFeedback='';render();
   },{signal:context.signal});
   root.querySelector('[data-archive-export]')?.addEventListener('click',()=>{
    if(kind!=='atlas')return;
    const values=savedIds.map(id=>{const index=atlasRecords.findIndex((_,item)=>idFor('atlas',item)===id);const row=atlasRecords[index];return row?row.join(' - '):'';}).filter(Boolean);
    downloadText('curioid-atlas-claims.txt',values.join('\n')||'No places claimed yet.');setStatus('Your claimed list was exported.','good');
   },{signal:context.signal});
   await init();
   if(kind==='minutes'&&fieldNotes){
    const unsubscribe=fieldNotes.subscribe(snapshot=>{
     fieldNotesSnapshot=snapshot;
     if(!roomAvailable()&&selected===24)selected=0;
     render();
    });
    context.registerCleanup(unsubscribe,'Missing Minutes Field Notes subscription');
   }
   render();
  }
  return{async save(){},async dispose(){disposed=true;}};
 }};
}
