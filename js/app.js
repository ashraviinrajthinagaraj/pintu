import { CONFIG } from './config.js';
import { sayDuration, fmtClock, fmtDistance, fmtDuration, localeOf, sayDistance, setUnitLang } from './format.js';
import { bearing, clamp, haversine } from './geo.js';
import { Guidance } from './guidance.js';
import { LANGS, RTL, getLang, loadLang, setLang, t, tIn } from './i18n.js';
import { CATEGORY_ICONS, UI, doorSvg, laneIcon, turnIcon } from './icons.js';
import { describe, laneView, phrase, roadNames, speech } from './instructions.js';
import { LaneScene, NO_LANES } from './lanes.js';
import { Gps, SimulatedDrive } from './location.js';
import { MapView, loadMapLibre } from './map.js';
import { Motion, pointAt } from './motion.js';
import { findAlongRoute, placeOnRoute, thinAlong, overpass, overpassAlong } from './places.js';
import { hoursQuery, pickHours, atArrival, othersQuery, parseOthers, openOnes, parseHours, isOpenAt } from './hours.js';
import { noteFor, withNote } from './notes.js';
import { pickupDue, sendMessage, smsLink } from './message.js';
import { bendAhead, bendSeries, bendsOn } from './bends.js';
import { lowerLimitAhead, worthSaying } from './limit-ahead.js';
import { countriesAlong, countryAtS, countryNow, countryOf } from './world.js';
import { wayBack } from './back-to-route.js';
import { forgetIndex, indexArea, searchSaved } from './offline-search.js';
import { PRICE_SOURCES, pricesAt, pricesNear } from './pump-prices.js';
import { cameraLaw, lawfulCameras, shownCameras, toZones } from './camera-law.js';
import { FROM_M as FUEL_GAP_FROM_M, PAD_M as FUEL_PAD_M, fuelGaps, fuelOnRoute, fuelQuery, gapAhead, parseFuel } from './fuel-gaps.js';
import { pumpAdvice } from './pump-names.js';
import { alcoholFor, kitFor, roadLimitsFor, winterNow } from './road-rules.js';
import { payAhead } from './tolls-abroad.js';
import { advicePage, loadAdvice } from './travel-advice.js';
import { DUTY_PHONE, MISSIONS, embassyQuery, parseEmbassies } from './embassy.js';
import { parseQuakes, quakeNear, quakeUrl } from './quakes.js';
import { encode as encodePlus, isSaudiShort } from './pluscode.js';
import { localRidesFor, rideAppsFor, uberLink } from './rides-world.js';
import { DUST_BELT, dustOn, dustUrl } from './dust.js';
import { usAlerts, worldAlerts } from './alerts-world.js';
import { LEZ_COUNTRIES, LEZ_NEEDS, lezQuery, parseZones, platesOnRoute, zonesOnRoute as lezOnRoute } from './zones.js';
import { PRAYER_SHUT, calendarOf, hajjSeason, holyOnRoute, weekendOf } from './local-ways.js';
import { WrongWayWatch, againstTraffic, roadsAround, toSegment, tunnelsOn } from './roadlines.js';
import { QUIET_KINDS, QUIET_SHARE, TripCells, knownAt, knownShare, withTrip } from './familiar.js';
import { GLARE_SAY_M, betterLeave, glareAlong, glareMetres, sunPosition } from './glare.js';
import { descentAhead, descentsOn } from './hills.js';
import { PARK_S, compareParkRide, loadParkRide, parkRideOn, toAsk, verdict } from './parkride.js';
import { loadSightsData, sightsNear, stopsOnly, tourPlaces } from './sights-data.js';
import { timeDetours } from './detour.js';
import { keptCover, outsideStretches, samplePoints, sightsAbroad, tourAbroad } from './abroad.js';
import { farSide, findSides, sideAhead, sideAt } from './sides.js';
import { holidayAbroad, loadHolidaysAbroad } from './holidays-abroad.js';
import { KMH_PER_MPH, clockThere, countryAt, emergencyFor, limitsFor, offsetAt, usesMph, zoneFor } from './countries.js';
import { airAbroad, airPoints } from './air-abroad.js';
import { isChain } from './halal.js';
import { DETOURS, DETOUR_FIRST, FAR_M, SIGHTS_FROM_KM, articleUrl, detourAsk, detourFor, detourGroups, detourTimes, parseSights, pickSights, shortSummary, sightsQuery, summaryUrl, inBand } from './sights.js';
import { dayOf, dayOff, holidayName, holidayOnTrip, loadHolidays, noSchool, publicHoliday, schoolBreak } from './holidays.js';
import { fetchWash, isWet, washDay } from './wash.js';
import { fetchShade, shadeOf, shadiest, sunHigh, worthSwitching } from './shade.js';
import { ETS_MIN_M, lastHome, lateEvening, nightEnd, trainOption } from './rail.js';
import { PLUS_LINE, isPlusRoad, milestoneQuery, nearestMilestone, parseWorkshops, rankWorkshops, telOf, workshopQuery } from './breakdown.js';
import { QUIZ_LENGTH, SIGN_SVG, newQuiz, said as quizSaid } from './quiz.js';
import { TOUR_EVERY_MS, TOUR_FROM_M, TOUR_PAD_M, oneSentence, parseTour, tourNext, tourQuery, tourStops } from './tour.js';
import { diaryKept, diaryLines, forgetDiary, keepEntry } from './diary.js';
import { profileOf as roadProfile, profilePaths, worthAChart } from './profile.js';
import { facesSunset, leaveBy as sunsetLeaveBy, nextSunset, pickSunset } from './sunset.js';
import { facilityWords, fetchFacilities } from './rnr.js';
import { DARK_PLAN_M, DARK_SAY_M, NARROW_PLAN_M, fetchRoadways, inTheDark, isNarrow, isUnlit, jumaatWindow, marketsOnWay, mayMeetJumaat, mayMeetMarket, metresOf, mosquesAtPrayers, mosquesOn, stretchesOn, summarise } from './roadways.js';
import { fetchCorners } from './corners.js';
import { avoidPointsOf, cleanAvoid, pointsAlong, roadsOf, stillOn, withRoad, withoutRoad } from './avoid.js';
import { NAMES, PrayerTimes, closePrayer, fetchMonth, prayerDuringTrip } from './prayer.js';
import { RouteError, distanceAfter, fetchDriveTimes, fetchRoadDetails, fetchRoutes, fetchUnpaved, limitAt, roadOver, routeProviders, timeBetween } from './routing.js';
import { MAX_STOPS, suggestOrder } from './errands.js';
import { loadWildlife, zoneAhead, zonesOnRoute } from './wildlife.js';
import { CROSSINGS, crossingOf, fetchCameras as fetchCrossingCameras, throughFor } from './crossings.js';
import { ferryLegs, timetableSearch } from './ferries.js';
import { flyWay, rough, seaFeatures, seaCoords, seaWay } from './sea.js';
import { band as hazeBand, hazeAhead, hazeOn, loadHaze } from './haze.js';
import { grabLink } from './grab.js';
import { COUNTRIES, RULES, borderAhead, crossingsOn, openAt, opensNext } from './borders.js';
import { CHARACTER_IDS, characterAbout, characterName, characterTag, characterVoice, dress, pick, sample } from './characters.js';
import { plainSpeech } from './delivery.js';
import { DriveWatch, OVER_BY_KMH, RESTED_MS } from './drive-watch.js';
import { checkRouteWeather, routeSamples } from './weather.js';
import { alertDistance, cameraAhead, camerasOnRoute, fetchCameras } from './cameras.js';
import { PAD_M as AVG_PAD_M, averageAhead, averageOnRoute, averageQuery, averageSoFar, parseAverage } from './average-speed.js';
import { fetchTolls, tollAhead, tollsOnRoute } from './tolls.js';
import { QUICK_WAITS, SLOW_WAITS, alongRoute, fetchAlong, findAlong, restsOnRoute } from './along.js';
import { nextRest } from './rest-stop.js';
import { MARK_KINDS, fetchMarks, markCameras, markFeatures, marksBox, sendMark } from './marks.js';
import { StopWatch, lightsToAsk, rememberStop, settleSpot } from './stop-learn.js';
import { afterTolls, cleanBalance, tngCheck } from './tng.js';
import { CHOICES_MIN, parkingLeft, remindOff, remindOnServer, warnDue } from './parking-timer.js';
import { countLights, featureAhead, featuresOnRoute } from './road-features.js';
import { driverFare, fareAt, priceTolls, tollTotal } from './toll-fares.js';
import { vehiclePicture } from './car-art.js';
import { ALWAYS_SAY, JAM_SAY_M, TRAFFIC_EVERY_MS, delayAhead, fasterSaving, fetchTraffic, jamAhead, throughPoints } from './traffic.js';
import { evCar, fetchLimits, planCharging } from './tomtom.js';
import { canSaveMap, saveRouteMap } from './offline.js';
import { DAILY_CAP, usage } from './usage.js';
import { DriveLog, forgetDrive, lastDrive, recentErrors, rememberError, reportText, shareReport } from './report.js';
import { findParking } from './parking.js';
import { liveLots, withSpaces } from './carpark-live.js';
import { leaveBy } from './leaveby.js';
import { JUNCTION_RANGE, junctionFor, junctionSvg } from './junction.js';
import { kindLabel } from './kinds.js';
import { MAX_SHOWN, NEARBY_ORDER, findNearby, marketsTonight, pickIdeas, wideRadius } from './nearby.js';
import { bikesNear, mergeBikes } from './bikes.js';
import { parseLocationText, readResolved, resolveShortLink } from './links.js';
import { fetchShops, mallFor, searchShops } from './malls.js';
import { canBeInMall, loadMalls, mallAt, mallsNow, withMall } from './mall-data.js';
import { reversePlace, searchPlaces } from './search.js';
import { find, settle } from './find.js';
import { warmPlaces } from './place-index.js';
import { load, remove, save } from './store.js';
import { setNameLang } from './thai.js';
import { FLAG_BAR, WHATS_NEW, festivalOn, greetingAt, justUpdated, motifSvg, waitingFor } from './splash.js';
import {
  BADGES, STAMP_NEAR_M, emptyPass, eveningOf, gems, lawanOf, longestStreak, makanYear, newBadges, openSureness, passStats, roomPlaces, roomResult,
  saidPoints, shakeWatcher, spinPick, spinPool, stamp, streakOf, supperPicks, supperTime, topMove, topSet, weekdayNow,
} from './food.js';
import { DEFAULT_LOOKS, levelAfter, rangeLeft, rangeWarning, reserveKm, tripPlan } from './vehicle.js';
import { initVehicleUI } from './vehicle-ui.js';
import { GRADES, fetchFuelPrices, isStale, keptFuelPrices, priced } from './fuel-price.js';
import { canListen, listen, understand, understandAsk } from './voice-search.js';
import { askAi, worthAsking } from './ask-ai.js';
import { CrawlClock, forgetTrips, keptTrips, markLastTrip, monthSummary, recordTrip, tripMonths } from './trips.js';
import { DriveReport, MIN_KM as REPORT_MIN_KM, monthDriving } from './drive-report.js';
import { BUDI_GRADE, budiAfter, budiUsed, cleanBudi } from './budi.js';
import { careToShow, cleanCare, markSeen, odometerNow } from './car-care.js';
import { cleanRate, workCsv, workTotals, workTrips } from './worklog.js';
import { FramePace, frameDue, saverOn, watchBattery } from './battery.js';
import { REPORT_KINDS, REPORTS_EVERY_MS, fetchReports, justPassed, reportAhead, reportBox, reportsOnRoute, sendReport as sendRoadReport, voteReport } from './road-reports.js';
import { Convoy, TripShare, convoyOrder, watchTrip } from './together.js';
import { COMMUTE_DEFAULTS, DAY_ORDER, CommuteError, canNotify, commuteOff, commuteOn, commuteTest, pushSubscription } from './commute.js';
import { deviceCode, get, isCode, posOf, post, randomCode } from './hub.js';
import { inApp, nativePlugin } from './native.js';
import * as voice from './voice.js';
import { LABEL_BOX, clearOf, clearOfBoxes, labelSize, labelSpots, trafficBar, trafficGradient } from './route-labels.js';
import { loadStates, namesOf, shapesOf, stateAt, statesAlong, stretchIn } from './states.js';
import { schoolTime } from './school.js';
import { rideState } from './ride.js';
import { backupName, backupText, makeMove, MoveError, readCode, restoreBackup, showCode, takeMove } from './move.js';
import { LEAVE_LEAST_MS, leaveOff as leaveRemindOff, leaveOnServer, leaveRemindKept } from './leave-remind.js';
import { PACKING, ticksFor, withTick } from './packing.js';
import { LockTurns, roughMetres } from './lockturn.js';
import { PLATES, PLATES_SOURCE, platesFound, withPlate } from './plates.js';
import { halalFirst } from './halal.js';
import { phraseLang, phrasesFor } from './phrases.js';
import { JB_SENTRAL, KTMB_URL, SRT_URL, trainToThailand } from './trains.js';
import { MEET_ASKED, MEET_ENOUGH, MEET_MAX_M, MEET_MIN_S, dedupe, fairest, middles } from './halfway.js';
import { fetchFrame, RADAR_CREDIT, RADAR_EVERY_MS, RadarReader, radarTiles, rainOnRoute } from './radar.js';
import { carActive, carDistance as distanceOnCard, carSeenAt, carStep, HEARTBEAT_MS as CAR_BEAT_MS, onCarScreen, sendIcon, sendPlaces, sendResults, sendState, startCar } from './car.js';
import { fetchDepartures, isStop, REFRESH_MS as DEPS_REFRESH_MS, SHOWN as DEPS_SHOWN, stillToGo, whenLeaves } from './departures.js';
import { arrowFor, turnArrow } from './turn-arrow.js';
import { fuelFactor, thriftiest } from './eco.js';
import { calmest } from './calm.js';
import { nextBuses, normLine } from './nearbus.js';
import { ARRIVED_M, CLEAR_AHEAD_M, CLEAR_M, LEFT_M, LOOK_M, SOON_M, WATCH_MS, pickShelter, rainGone } from './shelter.js';
import { Dashcam, clipFiles, deleteClip, getClip, keepClip, listClips } from './dashcam.js';
import { LONG_KM, festivalNear, isRamadan, planDrive, prayersBetween, restOfStop } from './kampung.js';
import { DAY_S, planDays } from './roadtrip.js';
import { BUKIT_CHAGAR, FROM_2027, RTS_FROM, nearJb, sgCharges, sgTotal } from './sgcost.js';
import { WHY as FILL_WHY, fillAhead, lastStation } from './fillup.js';
import { CURRENCY, SYMBOL, fmtMoney, fmtMoneyExact, fmtRM, loadRates, loadWorldRates, roundUnit, toRinggit } from './fx.js';
import { ANSWER_S, CrashWatch, endGuard, followGuard, guardAlert, guardLink, guardOk, guardStatus, myGuard, startGuard, watchGuard } from './crash.js';
import { farAs, keepYears, mapOf, yearSummary, yearsToTell } from './wrapped.js';
import { HikeLog, climbLeft, darkness, downSeconds, heightAt, isDark, profileOf, profileShape, profileStats, sunTimes } from './hike.js';
import { fetchStorm, stormAdvice } from './storm.js';
import { HikeShare, backByFrom, followHike, suggestBackBy, watchHike } from './hikeshare.js';
import { Ground } from './terrain.js';
import { Compass, easeAngle, pointOf, pointing, turnTo } from './compass.js';
import { boxAround, cleanTrails, packRoute, unpackRoute } from './trails.js';
import { buildGpx, parseGpx, routeFromTrack } from './gpx.js';
import { barHeights, departures, leaveTimes, MIN_TRIP_S, quickest } from './leave-times.js';
import { cleanAreas, estimate as areaEstimate, removeArea, saveArea } from './areas.js';
import { fetchPhotos, photoKey, photoPage } from './photos.js';
import { exitKey, exitWords, fetchExits, pickExit } from './exits.js';
import { fetchDropOff } from './dropoff.js';
import { ROUGH_M, fetchTide, fetchWaves, isBeach, seaState, tideAt } from './marine.js';
import { lorryBan, monsoonIsland } from './seasons.js';
import { NOTE_KINDS, NOTE_LEAST, NOTE_URL, noteText, sendNote } from './osmnote.js';
import { JourneyError, journeyCoords, journeyFeatures, mergeTrips, planTrips, prepareTrips, summaryLegs } from './journeys.js';
import { LiveTransit, MIN_ZOOM as TRANSIT_MIN_ZOOM, lineFeatures, loadTransit, routeOf, stationFeatures, vehicleFeatures } from './transit.js';

const $ = (id) => document.getElementById(id);
// The characters' jokes and the human voices are in Malay and English only.
const castSpeaks = () => getLang() === 'ms' || getLang() === 'en';

const RECENT_LIMIT = 8;
const TRIP_MAX_AGE = 3 * 60 * 60 * 1000;
// Phones often stop reporting while parked at a light, so only a phone that was
// moving when the reports stopped is treated as having lost its signal quickly.
const NO_GPS_MOVING = 15000;
const NO_GPS_STILL = 60000;
const LANDSCAPE = '(orientation: landscape) and (max-height: 520px)';
const LANE_RANGE_HIGHWAY = 2000;
const LANE_RANGE_ROAD = 600;
const SPLASH_MAX_MS = 350;       // the opening screen gives way this long after the app's ready, map drawn or not
const SPLASH_WAIT_MS = 2200;     // still opening by then: it says what it's waiting for
const NEWS_MS = 12000;           // just updated: what's new, this long on the main screen
const LANE_CHUNK_M = 30000;
const LANE_FIRST_M = 6000;       // the first stretch small, so the lanes show soon after you set off
const LANE_RETRY_MS = 60000;
const LANE_RETRY_FIRST_MS = 8000;
const CAR_PX = 64;             // how long the car looks when the map is zoomed out
const CAR_LANE_M = 7.6;        // and in the lane view, where it's drawn to scale with the road
const START_NEAR_M = 300;      // this close to a chosen start, you're there
const SIM_SPEEDS = [1, 4, 10, 30];
const SIM_FAST = 10;           // from here it's too quick to talk over, or to read lanes
const SIM_LEAD_M = 150;        // jumping to a turn lands this far before it
const SIM_END_GAP_M = 60;      // a jump doesn't end the trip by itself
const CAR_KEEP_MS = 7 * 24 * 3600000;  // a car left longer than this is someone else's problem
const CAR_SAME_M = 300;                 // starting a drive this close to it means you're in it
const SAVED_FRESH_MS = 5 * 60000;  // a journey time this old is worth asking again
const SAVED_MOVED_M = 500;
const CAMERA_REFETCH_MS = 5 * 60000;
const MOMENT_KEEP_MS = 30000;   // a remark that can't be made by then isn't worth making
const TURNS_ONLY = new Set(['now', 'arrive', 'stop', 'repeat']);
const WEATHER_REFRESH_MS = 20 * 60000;
const RAIN_CHIP_M = 30000;     // far enough ahead to matter
const RAIN_SAY_M = 15000;
const HUD_CONTROLS_MS = 6000;
const HUD_BAR_M = 500;         // the bar fills over the last stretch before a turn
const HUD_INKS = ['white', 'green', 'blue', 'amber'];
const JAM_ICONS = { JAM: 'car', OTHER: 'car', ROAD_WORK: 'cone', ROAD_CLOSURE: 'closed', ACCIDENT: 'crash', FLOOD: 'waves', BREAKDOWN: 'hazard', HAZARD: 'hazard' };
const DRIVE_TIME_SAVE_MS = 30000;
const TRAFFIC_AGAIN_MS = 30000;      // after a new route, ask again this soon at the earliest

const S = {
  view: 'idle',
  overlay: null,
  fix: null,
  realFix: null,
  dest: null,
  start: null,
  stops: [],
  routes: [],
  selected: 0,
  routeState: 'idle',
  routeError: null,
  mode: load('mode', 'car'),
  avoidTolls: load('avoidTolls', false),
  settings: { lang: 'ms', theme: 'auto', muted: false, view3d: true, solat: true, simSpeed: 4, voiceLevel: 'full', voiceCharacter: 'standard', speedLimit: true, newDriver: false, crashDetect: true, dashcam: false, weather: true, radarMap: false, halal: false, halalPorkFree: false, hudMirror: true, hudInk: 'white', speedCameras: true, camerasMap: true, satellite: false, transit: false, hiking: false, backSeat: true, quietKnown: true, corners: true, tour: false, photos: true, aiSearch: true, litAtNight: true, wheelchair: false, roadWarnings: true, sayLights: false, traffic: true, trafficMap: true, offlineMap: true, dataSaverAbroad: true, keepDrive: true, keepTrips: true, saver: 'auto', name: '', commute: { ...COMMUTE_DEFAULTS }, ...load('settings', {}) },
  vehicles: load('vehicles', {}),
  looks: { ...DEFAULT_LOOKS, ...load('looks', {}) },
  scene: null,
  laneFetch: { routeId: null, until: 0, busy: false, retryAt: 0, failures: 0, counts: [] },
  route: null,
  guidance: null,
  sim: null,
  simStops: [],
  simPlan: null,
  simScrub: false,
  greeted: false,
  overSince: null,
  lastOverSaid: 0,
  weather: null,
  weatherSaid: null,
  arrivedAt: null,
  returnMode: null,
  mall: null,
  // The countries each route goes through (world.js).
  routeCountries: new Map(),
  following: true,
  followTimer: null,
  followPad: { top: 0, bottom: 0, left: 0, right: 0 },
  lastState: null,
  rerouting: false,
  rerouteFailed: false,
  lastReroute: 0,
  rerouteGap: 12000,
  lastFixAt: 0,
  wake: null,
  wakeWarned: false,
  hiddenAt: 0,
  endArmedTimer: null,
  searchCtrl: null,
  routeCtrl: null,
  stopsCtrl: null,
  searchTimer: null,
  wantCenter: false,
  fixWaiters: [],
  installEvent: null,
  startWhenRouted: false,
  stopCat: 'fuel',
  stopResults: [],
  drivenKm: 0,
  tripKm: 0,
  tripStart: 0,
  lastDrivenS: null,
  rangeSpoken: 0,
  cam: { zoom: 16, pitch: 0 },
  lastPose: null,
  lastCamera: null,
  lastFrameAt: 0,
  lastTrimAt: 0,
  lastTrimS: null,
  fuel: keptFuelPrices(),   // this week's official pump prices
  ear: null,                // voice search, while listening
  battery: null,
  saving: false,            // battery saver on right now
  crawl: null,
  month: null,              // which month the summary shows
  share: null,              // this trip, shared live with a link
  pendingShare: null,       // a share from before the app was closed, for the resumed trip
  convoy: Convoy.resume(),
  watching: null,           // someone else's trip, being followed
  together: null,           // which the sharing sheet is about: 'share' or 'convoy'
  roadReports: [],
  roadPlaced: [],
  roadSaid: new Set(),
  roadAsked: new Set(),
  roadAt: 0,
  asking: null,
  // Street photos of places, by where they are; the ones shown large.
  photos: new Map(),
  photoView: null,
  noPhotoKey: false,
  // Hiking: the hike so far, the height under you, and the terrain read for it.
  hike: null,
  hikeHeight: null,
  hikeReturnMode: null,
  ground: null,
};

const gps = new Gps(onGpsFix, onGpsError);
const motion = new Motion();
const prayers = new PrayerTimes({ onChange: renderPrayer });
let mapView;

const vehicleUI = initVehicleUI({
  getVehicle: () => vehicle(),
  getLook: () => S.looks[driveMode()],
  setLook: (look) => {
    S.looks[driveMode()] = look;
    save('looks', S.looks);
    S.lastPose = null;
  },
  setVehicle: (v) => {
    if (v) S.vehicles[driveMode()] = v;
    else delete S.vehicles[driveMode()];
    saveVehicles();
    renderAfterVehicleChange();
  },
  getMode: () => driveMode(),
  getFuel: () => S.fuel,
  onDone: () => history.back(),
});

function vehicle() { return S.vehicles[S.mode] || null; }
// With this week's pump price filled in when you haven't typed one.
function pricedVehicle() { return priced(vehicle(), S.fuel); }
// The vehicle in question, even while you're on foot.
// On foot, or on buses and trains: the car and its looks still belong to how you drive.
// On a bicycle too: no fuel, tolls, parking or speed cameras.
const onFoot = () => S.mode === 'walk' || S.mode === 'transit' || S.mode === 'bicycle';
function driveMode() { return onFoot() ? (S.returnMode || load('mode', 'car')) : S.mode; }
// New-driver mode, in a car or on a motorbike: calmer routes, directions sooner. See calm.js.
const newDriver = () => !!S.settings.newDriver && (S.mode === 'car' || S.mode === 'motorcycle');
function saveVehicles() { save('vehicles', S.vehicles); }

/* ---------- Words and icons ---------- */

function applyStaticText() {
  document.documentElement.lang = getLang();
  document.documentElement.dir = RTL.has(getLang()) ? 'rtl' : 'ltr';
  $('map').setAttribute('aria-label', t('mapLabel'));
  $('where-text').textContent = t('where');
  $('where-glyph').innerHTML = doorSvg('style="--knob:#00794A"');
  label($('btn-settings'), t('settings'), UI.settings);
  label($('btn-locate'), t('locate'), UI.locate);
  for (const id of ['search-back', 'preview-back', 'settings-back', 'vehicle-back', 'pick-back', 'summary-back']) label($(id), t('back'), UI.back);
  label($('where-mic'), t('micSearch'), UI.mic);
  renderMic();
  $('where-mic').hidden = !canListen();
  $('search-mic').hidden = !canListen();
  $('set-summary-title').textContent = t('setSummary');
  $('summary-text').textContent = t('summaryText');
  $('summary-open').textContent = t('summaryOpen');
  label($('wrapped-close'), t('back'), UI.close);
  $('wrapped-prev').setAttribute('aria-label', t('wrappedPrev'));
  $('wrapped-next').setAttribute('aria-label', t('wrappedNext'));
  $('keep-trips-label').textContent = t('keepTrips');
  $('summary-title').textContent = t('summaryTitle');
  label($('month-prev'), t('monthPrev'), UI.back);
  label($('month-next'), t('monthNext'), UI.back);
  $('month-days-label').textContent = t('monthDays');
  label($('btn-report'), t('roadTitle'), UI.hazard);
  label($('report-back'), t('back'), UI.close);
  label($('together-back'), t('back'), UI.close);
  label($('watch-back'), t('back'), UI.close);
  $('report-title').textContent = t('roadTitle');
  $('road-report-text').textContent = t('roadText');
  $('report-still').textContent = t('roadStill');
  $('report-gone').textContent = t('roadGone');
  $('name-title').textContent = t('nameTitle');
  $('name-text').textContent = t('nameText');
  $('name-input').placeholder = t('namePlaceholder');
  $('name-save').textContent = t('nameSave');
  $('name-cancel').textContent = t('back');
  $('join-name-label').textContent = t('nameTitle');
  $('join-name').placeholder = t('namePlaceholder');
  $('join-yes').textContent = t('convoyJoin');
  $('join-no').textContent = t('convoyNo');
  $('set-sharing-title').textContent = t('setSharing');
  $('sharing-text').textContent = t('sharingText');
  $('sharing-name').placeholder = t('namePlaceholder');
  $('sharing-name').value = S.settings.name || '';
  $('set-commute-title').textContent = t('setCommute');
  $('commute-text').textContent = t('commuteText');
  $('commute-on-label').textContent = t('commuteOn');
  $('commute-time-label').textContent = t('commuteTime');
  $('commute-days-label').textContent = t('commuteDays');
  $('commute-slow-label').textContent = t('commuteSlow');
  $('commute-test').textContent = t('commuteTest');
  renderCommute();
  renderShareBtn();
  $('set-saver-title').textContent = t('setSaver');
  $('saver-text').textContent = t('saverText');
  $('saver-auto').textContent = t('saverAuto');
  $('saver-on').textContent = t('saverOn');
  $('saver-off').textContent = t('saverOff');
  for (const id of ['stops-back', 'steps-back']) label($(id), t('back'), UI.close);
  setSearchPrompt();
  label($('swap-ends'), t('swapEnds'), UI.swap);
  $('to-mark').innerHTML = doorSvg('style="--knob:#18B070"');
  $('quick-here-icon').innerHTML = UI.locate;
  $('quick-here-label').textContent = t('myLocation');
  $('quick-map-icon').innerHTML = UI.pin;
  $('quick-map-label').textContent = t('pickOnMap');
  $('pick-hint').textContent = t('pickHint');
  $('pick-use').textContent = t('pickUse');
  $('steps-title').textContent = t('stepsTitle');
  $('sim-seek').setAttribute('aria-label', t('simSeek'));
  label($('sim-next'), t('simNext'), UI.skip);
  label($('sim-list'), t('simList'), UI.list);
  $('sim-speeds').setAttribute('aria-label', t('simSpeed'));
  renderEnds();
  renderSimPanel();
  $('search-tip').textContent = t('searchTip');
  $('recents-title').textContent = t('recents');
  $('recents-clear').textContent = t('clear');
  // Each way of travelling as a picture with its name under it: five fit across a phone.
  for (const [id, word, icon] of [['mode-car', 'car', 'car'], ['mode-moto', 'moto', 'moto'], ['mode-bike', 'bike', 'bike'], ['mode-walk', 'walk', 'walk'], ['mode-transit', 'modeTransit', 'bus']]) {
    const b = $(id);
    b.innerHTML = UI[icon];
    const name = document.createElement('span');
    name.textContent = t(word);
    b.append(name);
  }
  $('plan-climb-icon').innerHTML = UI.mountain;
  const whenKind = $('journey-when-kind');
  for (const o of whenKind.options) o.textContent = t({ now: 'journeyNow', leave: 'journeyLeave', arrive: 'journeyArrive' }[o.value]);
  $('journey-earlier').textContent = t('journeyEarlier');
  $('journey-later').textContent = t('journeyLater');
  $('journey-back').replaceChildren();
  $('journey-back').insertAdjacentHTML('afterbegin', UI.back);
  $('journey-back').append(t('journeyAll'));
  $('journey-credit-text').textContent = t('journeyCredit');
  $('avoid-tolls-label').textContent = t('avoidTolls');
  $('scenic-label').textContent = t('scenicLabel');
  $('add-stop-label').textContent = t('addStopShort');
  $('add-stop').setAttribute('aria-label', t('addStop'));
  $('add-stop-icon').innerHTML = UI.plus;
  $('plan-prayer-icon').innerHTML = UI.surau;
  $('plan-prayer-chev').innerHTML = UI.chevron;
  $('stops-title').textContent = t('addStop');
  $('stops-other').textContent = t('stopsOther');
  $('safety-title').textContent = t('safetyTitle');
  $('safety-text').textContent = t('safetyText');
  $('safety-ok').textContent = t('safetyOk');
  $('then-label').textContent = t('then');
  $('btn-end').textContent = t('end');
  $('speed-unit').textContent = t('speedUnit');
  label($('btn-recenter'), t('recenter'), UI.recenter);
  label($('btn-add-stop'), t('addStop'), UI.plus);
  $('arrival-title').textContent = t('arrived');
  $('arrival-done').textContent = t('done');
  $('resume-yes').textContent = t('resumeYes');
  $('resume-no').textContent = t('resumeNo');
  $('refill-yes').textContent = t('refillYes');
  $('refill-no').textContent = t('refillNo');
  $('map-retry').textContent = t('retry');
  $('settings-title').textContent = t('settingsTitle');
  $('set-vehicle-title').textContent = t('setVehicle');
  $('set-lang-title').textContent = t('setLang');
  $('set-home-title').textContent = t('setHome');
  $('home-note').textContent = t('homeNote');
  $('set-voice-title').textContent = t('setVoice');
  $('voice-test').textContent = t('voiceTest');
  $('voice-check').textContent = t('voiceCheck');
  $('voice-try-label').textContent = t('voiceTryLabel');
  for (const b of document.querySelectorAll('#voice-try button')) b.textContent = t(`voiceTry_${b.dataset.moment}`);
  $('voice-level-label').textContent = t('setVoiceLevel');
  $('voice-full').textContent = t('voiceFull');
  $('voice-turns').textContent = t('voiceTurns');
  $('voice-char-label').textContent = t('setVoiceChar');
  $('voice-char-note').textContent = t('voiceCharNote');
  $('car-pill-icon').innerHTML = UI.car;
  $('car-note-label').textContent = t('carNoteLabel');
  $('car-note').placeholder = t('carNotePlaceholder');
  $('arrival-car-note').placeholder = t('carNotePlaceholder');
  $('car-found').textContent = t('carFound');
  $('car-here').textContent = t('carHere');
  $('car-point').textContent = t('carPoint');
  label($('pointback-close'), t('back'), UI.close);
  $('pointback-track').textContent = t('pointTrack');
  $('pointback-straight').textContent = t('pointStraight');
  $('pointback-route').textContent = t('pointRoute');
  $('pointback-north').textContent = t('dirN').slice(0, 1).toUpperCase();
  $('pointback-arrow').innerHTML = POINT_ARROW;
  label($('car-back'), t('back'), UI.close);
  label($('placecard-back'), t('back'), UI.close);
  label($('explore-back'), t('back'), UI.close);
  $('placecard-go').textContent = t('goHere');
  $('placecard-share').textContent = t('sharePlace');
  $('placecard-fix').textContent = t('fixLink');
  $('lockturns-title').textContent = t('lockTurnsLabel');
  $('lockturns-text').textContent = t('lockTurnsText');
  $('lockturns-label').textContent = t('lockTurnsOn');
  $('set-backup-title').textContent = t('setBackup');
  $('backup-text').textContent = t('backupText');
  $('backup-save').textContent = t('backupSave');
  $('backup-load-text').textContent = t('backupLoad');
  $('contrast-label').textContent = t('contrastLabel');
  $('contrast-text').textContent = t('contrastText');
  $('passenger-label').textContent = t('passengerLabel');
  label($('btn-plates'), t('platesTitle'), UI.plateGame);
  label($('plates-back'), t('back'), UI.close);
  $('set-plates-title').textContent = t('setPlatesTitle');
  $('plates-open').textContent = t('platesOpen');
  label($('fix-back'), t('back'), UI.close);
  $('set-fix-title').textContent = t('fixTitle');
  $('fix-set-text').textContent = t('fixSetText');
  $('fix-set-btn').textContent = t('fixPick');
  $('explore-title').textContent = t('exploreTitle');
  $('explore-row').setAttribute('aria-label', t('exploreAria'));
  for (const b of document.querySelectorAll('.explore-chip')) {
    b.innerHTML = CATEGORY_ICONS[b.dataset.cat];
    b.append(t(`near_${b.dataset.cat}`));
  }
  renderCarPill();
  $('set-camera-title').textContent = t('setCamera');
  $('camera-text').textContent = t('cameraText');
  $('camera-on-label').textContent = t('cameraOn');
  $('set-road-title').textContent = t('roadFeaturesTitle');
  $('set-tng-title').textContent = t('setTng');
  $('set-budi-title').textContent = t('setBudi');
  $('budi-text').textContent = t('budiText');
  $('budi-limit-label').textContent = t('budiLimit');
  $('budi-actual-label').textContent = t('budiActual');
  $('budi-save').textContent = t('budiSave');
  $('set-care-title').textContent = t('careTitle');
  $('care-intro').textContent = t('careText');
  $('care-odo-label').textContent = t('careOdo');
  $('care-service-label').textContent = t('careService');
  $('care-tax-label').textContent = t('careRoadTax');
  $('care-ins-label').textContent = t('careInsurance');
  $('care-save').textContent = t('budiSave');
  $('set-work-title').textContent = t('workTitle');
  $('work-text').textContent = t('workText');
  $('work-rate-label').textContent = t('workRate');
  $('tng-text').textContent = t('tngText');
  $('tng-save').textContent = t('tngSave');
  $('sos-title').textContent = t('sosTitle');
  renderCallButtons();
  $('sos-where-label').textContent = t('sosWhere');
  $('sos-share').textContent = t('sosShare');
  $('sos-breakdown').textContent = t('sosBreakdown');
  $('sos-hosp-label').textContent = t('sosHospitals');
  $('road-text').textContent = t('roadFeaturesText');
  $('road-on-label').textContent = t('roadOn');
  $('lights-say-label').textContent = t('lightsSay');
  $('set-traffic-title').textContent = t('setTraffic');
  $('traffic-text').textContent = t('trafficText');
  $('traffic-on-label').textContent = t('trafficOn');
  $('traffic-map-on-label').textContent = t('trafficMapOn');
  $('set-report-title').textContent = t('setReport');
  $('report-text').textContent = t('reportText');
  $('report-note').placeholder = t('reportNote');
  $('report-drive-label').textContent = t('reportDrive');
  $('report-btn').textContent = t('reportBtn');
  $('keep-drive-label').textContent = t('keepDrive');
  $('set-offline-title').textContent = t('setOffline');
  $('offline-text').textContent = t('offlineText');
  $('offline-on-label').textContent = t('offlineOn');
  $('set-roam-title').textContent = t('roamTitle');
  $('roam-text').textContent = t('roamText');
  $('roam-on-label').textContent = t('roamOn');
  $('areas-title').textContent = t('areasTitle');
  $('areas-text').textContent = t('areasText');
  $('area-new').textContent = t('areaNew');
  label($('area-back'), t('back'), UI.back);
  $('area-hint').textContent = t('areaHint');
  $('area-save').textContent = t('areaSave');
  label($('btn-traffic'), t('trafficMapBtn'), UI.trafficLight);
  $('faster-yes').textContent = t('fasterYes');
  $('faster-no').textContent = t('fasterNo');
  $('camera-icon').innerHTML = UI.camera;
  $('set-saved-title').textContent = t('setSavedTitle');
  $('set-saved-text').textContent = t('setSavedText');
  $('saved-home-icon').innerHTML = UI.home;
  $('saved-work-icon').innerHTML = UI.work;
  $('plan-arrive-icon').innerHTML = UI.clock;
  $('plan-parking-icon').innerHTML = UI.parking;
  $('plan-best-icon').innerHTML = UI.clock;
  $('plan-best-title').textContent = t('bestTitle');
  $('plan-best-detail').textContent = t('bestDetail');
  $('plan-toll-icon').innerHTML = UI.toll;
  $('plan-other-icon').innerHTML = UI.route;
  $('plan-tng-icon').innerHTML = UI.card;
  $('sos-back').innerHTML = UI.back;
  $('bd-back').innerHTML = UI.back;
  $('bd-back').setAttribute('aria-label', t('back'));
  $('btn-sos').setAttribute('aria-label', t('sosBtn'));
  $('btn-sos-nav').setAttribute('aria-label', t('sosBtn'));
  $('plan-toll-chev').innerHTML = UI.chevron;
  label($('plan-parking-clear'), t('parkingRemove'), UI.close);
  renderSaved();
  $('set-dashcam-title').textContent = t('setDashcam');
  $('dashcam-text').textContent = t('dashcamText');
  $('dashcam-on-label').textContent = t('dashcamOn');
  label($('clips-back'), t('back'), UI.back);
  $('clips-title').textContent = t('clipsTitle');
  $('clips-note').textContent = t('clipsNote');
  $('btn-dashcam').setAttribute('aria-label', t('dashcamSave'));
  label($('kampung-back'), t('back'), UI.back);
  $('kampung-title').textContent = t('kampungTitle');
  $('kampung-when-label').textContent = t('kampungWhen');
  $('kampung-fast-label').textContent = t('kampungFast');
  $('kampung-check-title').textContent = t('kampungCheckTitle');
  $('trip-day-label').textContent = t('tripDayLabel');
  for (const o of $('trip-day').options) o.textContent = t('tripDayHours', { n: o.value });
  $('plan-kampung-icon').innerHTML = UI.home;
  $('plan-kampung-chev').innerHTML = UI.chevron;
  $('set-crash-title').textContent = t('setCrash');
  $('crash-set-text').textContent = t('crashSetText');
  $('crash-on-label').textContent = t('crashOn');
  $('guard-test').textContent = t('guardTest');
  $('crash-title').textContent = t('crashTitle');
  $('crash-ok').textContent = t('crashOk');
  $('crash-help').textContent = t('crashHelp');
  label($('gw-back'), t('back'), UI.close);
  $('gw-notify').textContent = t('gwNotify');
  renderCallButtons();
  $('gw-go').textContent = t('hwGo');
  $('sos-ok').textContent = t('sosOk');
  $('set-newdriver-title').textContent = t('setNewDriver');
  $('newdriver-text').textContent = t('newDriverText');
  $('newdriver-on-label').textContent = t('newDriverOn');
  $('set-limit-title').textContent = t('setLimit');
  $('limit-text').textContent = t('limitText');
  $('limit-on-label').textContent = t('limitOn');
  $('set-backseat-title').textContent = t('setBackSeat');
  $('set-simple-title').textContent = t('setSimple');
  $('set-lite-title').textContent = t('setLite');
  $('lite-text').textContent = t('liteText');
  $('lite-on-label').textContent = t('liteOn');
  $('set-known-title').textContent = t('setKnown');
  $('set-corners-title').textContent = t('setCorners');
  $('set-tour-title').textContent = t('setTour');
  $('tour-text').textContent = t('tourText');
  $('tour-label').textContent = t('tourOn');
  $('set-quiz-title').textContent = t('setQuiz');
  $('quiz-text').textContent = t('quizText');
  $('quiz-open').textContent = t('quizStart');
  $('quiz-title').textContent = t('quizTitle');
  $('quiz-back').innerHTML = UI.back;
  $('quiz-back').setAttribute('aria-label', t('back'));
  $('set-homeway-title').textContent = t('setHomeway');
  $('homeway-text').textContent = t('homewayText');
  $('homeway-open').textContent = t('homewayStart');
  $('homeway-title').textContent = t('setHomeway');
  $('homeway-back').innerHTML = UI.back;
  $('homeway-back').setAttribute('aria-label', t('back'));
  $('homeway-from-label').textContent = t('homewayFrom');
  $('homeway-from').placeholder = t('homewayFromHint');
  $('homeway-send').textContent = t('homewaySend');
  $('set-diary-title').textContent = t('setDiary');
  $('diary-text').textContent = t('diaryText');
  $('corners-text').textContent = t('cornersText');
  $('corners-label').textContent = t('cornersOn');
  $('quiet-known-text').textContent = t('knownSetText');
  $('quiet-known-label').textContent = t('knownOn');
  $('wrongway-ok').textContent = t('wrongOk');
  $('simple-text').textContent = t('simpleText');
  $('simple-on-label').textContent = t('simpleOn');
  $('set-safe-title').textContent = t('setSafe');
  $('safe-text').textContent = t('safeSetText');
  $('safe-name-label').textContent = t('safeNameLabel');
  $('safe-phone-label').textContent = t('safePhoneLabel');
  $('backseat-text').textContent = t('backSeatText');
  $('backseat-on-label').textContent = t('backSeatOn');
  $('set-photos-title').textContent = t('setPhotos');
  $('set-walking-title').textContent = t('setWalking');
  $('lit-text').textContent = t('litText');
  $('lit-on-label').textContent = t('litOn');
  $('wheelchair-text').textContent = t('wheelchairText');
  $('wheelchair-on-label').textContent = t('wheelchairOn');
  $('plan-lit-icon').innerHTML = UI.lamp;
  $('plan-wheel-icon').innerHTML = UI.wheelchair;
  $('photos-text').textContent = t('photosText');
  $('photos-on-label').textContent = t('photosOn');
  $('set-ai-title').textContent = t('setAiSearch');
  $('ai-text').textContent = t('aiSearchText');
  $('ai-on-label').textContent = t('aiSearchOn');
  label($('photoview-back'), t('back'), UI.close);
  label($('photoview-prev'), t('photoPrev'), UI.back);
  label($('photoview-next'), t('photoNext'), UI.chevron);
  $('plan-photos-chev').innerHTML = UI.chevron;
  $('set-weather-title').textContent = t('setWeather');
  $('weather-text').textContent = t('weatherText');
  $('weather-on-label').textContent = t('weatherOn');
  $('radar-map-on-label').textContent = t('radarMapOn');
  $('weather-radar-map-label').textContent = t('radarMapOn');
  label($('weather-back'), t('back'), UI.close);
  label($('camview-back'), t('back'), UI.close);
  label($('mall-back'), t('back'), UI.close);
  $('weather-title').textContent = t('weatherTitle');
  $('weather-note').textContent = t('weatherNote');
  $('weather-credit').textContent = `${t('weatherCredit')} `;
  $('weather-credit').insertAdjacentHTML('beforeend', `${RADAR_CREDIT}.`);
  $('weather-rivers').textContent = t('checkRivers');
  $('weather-rivers').href = CONFIG.weather.riversUrl;
  $('weather-roads').textContent = t('checkRoads');
  $('weather-roads').href = CONFIG.weather.roadsUrl;
  $('weather-pps').textContent = t('checkPps');
  $('weather-pps').href = getLang() === 'ms' ? CONFIG.weather.ppsUrl : CONFIG.weather.ppsUrlEn;
  $('plan-weather-icon').innerHTML = UI.rain;
  $('plan-weather-chev').innerHTML = UI.chevron;
  $('plan-warn-icon').innerHTML = UI.storm;
  $('plan-warn-chev').innerHTML = UI.chevron;
  label($('btn-cams'), t('camsMapBtn'), UI.camera);
  $('plan-mall-icon').innerHTML = UI.store;
  $('plan-mall-chev').innerHTML = UI.chevron;
  $('mall-map').textContent = t('mallMap');
  $('mall-list').textContent = t('mallList');
  $('mall-search').placeholder = t('mallSearch');
  $('mall-search').setAttribute('aria-label', t('mallSearch'));
  $('mall-note').textContent = t('mallNote');
  $('btn-hud').textContent = 'HUD';
  $('btn-hud').setAttribute('aria-label', t('hudOpen'));
  $('hm-unit').textContent = t('speedUnit');
  $('hm-tip').textContent = t('hudTip');
  $('hm-toll-word').textContent = t('hudToll');
  $('hm-toll-card').textContent = t('hudTollCard');
  $('hm-rest-word').textContent = t('hudRest');
  for (const el of document.querySelectorAll('#hudmode [data-icon]')) el.innerHTML = UI[el.dataset.icon];
  renderHudInk();
  $('hm-close').textContent = t('hudClose');
  renderHudMirror();
  $('arrival-walk').textContent = t('walkToDoor');
  $('arrival-fix').textContent = t('fixArrival');
  $('search-paste-icon').innerHTML = UI.paste;
  $('search-paste-label').textContent = t(S.backFromGoogle ? 'googleBack' : 'pasteLink');
  $('search-google-icon').innerHTML = UI.external;
  $('search-google-hint').textContent = t('googleHint');
  renderCharacters();
  $('set-look-title').textContent = t('setLook');
  $('look-map').textContent = t('lookMap');
  $('look-sat').textContent = t('lookSat');
  $('look-note').textContent = t('lookNote');
  label($('btn-sat'), t('satBtn'), UI.satellite);
  label($('btn-transit'), t('transitBtn'), UI.bus);
  label($('btn-trails'), t('hikeBtn'), UI.mountain);
  $('hud-height-icon').innerHTML = UI.mountain;
  $('hike-up-label').textContent = t('hikeUp');
  $('hike-down-label').textContent = t('hikeDown');
  $('hike-dist-label').textContent = t('hikeDist');
  $('hike-time-label').textContent = t('hikeTime');
  $('hike-back-icon').innerHTML = UI.turnBack;
  $('hike-back-label').textContent = t('hikeBack');
  $('hike-stop-icon').innerHTML = UI.flag;
  $('hike-stop-label').textContent = t('hikeStop');
  $('hike-ask-no').textContent = t('hikeAskNo');
  $('hike-ask-yes').textContent = t('hikeAskYes');
  $('hike-banner-icon').innerHTML = UI.mountain;
  $('hike-banner-text').textContent = t('hikeBanner');
  $('plan-dark-icon').innerHTML = UI.moon;
  $('plan-storm-icon').innerHTML = UI.storm;
  $('hike-storm-icon').innerHTML = UI.storm;
  $('plan-offline-icon').innerHTML = UI.download;
  $('trails-title').textContent = t('trailsTitle');
  $('gpx-open').textContent = t('gpxOpen');
  $('hike-gpx').textContent = t('gpxSave');
  $('hike-tell').textContent = t('hikeTell');
  $('hike-tell-text').textContent = t('hikeTellText');
  $('hike-backby-label').textContent = t('hikeBackBy');
  $('hike-tell-no').textContent = t('hikeTellNo');
  $('hike-shared-again').textContent = t('hikeShareAgain');
  $('hike-shared-change').textContent = t('hikeShareChange');
  label($('hw-back'), t('back'), UI.close);
  $('hw-notify').textContent = t('hwNotify');
  renderCallButtons();
  $('hw-go').textContent = t('hwGo');
  $('journey-ride').textContent = t('rideStart');
  $('journey-ride-note').textContent = t('rideNote');
  $('ride-end').textContent = t('rideEnd');
  $('set-theme-title').textContent = t('setTheme');
  $('theme-auto').textContent = t('themeAuto');
  $('theme-day').textContent = t('themeDay');
  $('theme-night').textContent = t('themeNight');
  $('set-solat-title').textContent = t('setSolat');
  $('solat-text').textContent = t('solatText');
  $('solat-on-label').textContent = t('solatOn');
  $('set-install-title').textContent = t('setInstall');
  $('set-move-title').textContent = t('setMove');
  $('move-text').textContent = t('moveText');
  $('move-make').textContent = t('moveMake');
  $('move-copy').textContent = t('moveCopy');
  $('move-enter-label').textContent = t('moveEnter');
  $('move-take').textContent = t('moveTake');
  $('set-move').hidden = !CONFIG.server;
  $('app-link').textContent = t('appBtn');
  $('app-note').textContent = t('appNote');
  $('install-btn').textContent = t('installBtn');
  $('set-privacy-title').textContent = t('setPrivacy');
  $('privacy-text').textContent = t('privacy');
  $('set-credits-title').textContent = t('setCredits');
  renderVersion();
  $('veh-body-label').textContent = t('vehShape');
  $('veh-color-label').textContent = t('vehColor');
  $('veh-preset-label').textContent = t('vehPreset');
  $('veh-name-label').textContent = t('vehName');
  $('veh-kind-label').textContent = t('vehKind');
  $('veh-kind-petrol').textContent = t('vehPetrol');
  $('veh-kind-diesel').textContent = t('vehDiesel');
  $('veh-kind-ev').textContent = t('vehEv');
  $('veh-note').textContent = t('vehNote');
  $('veh-save').textContent = t('vehSave');
  $('veh-remove').textContent = t('vehRemove');
  render3DButtons();
  renderSatButton();
  renderTransitBtn();
  renderHiking();
  renderMute();
  renderVoiceStatus();
  renderInstall();
  renderClock();
  renderPrayer();
  renderVehicleSummary();
  renderRangePill();
}

function label(btn, text, icon) {
  btn.innerHTML = icon;
  btn.setAttribute('aria-label', text);
  btn.title = text;
}

function renderMute() {
  renderCar();
  const m = S.settings.muted;
  label($('btn-mute'), t(m ? 'unmute' : 'mute'), m ? UI.soundOff : UI.sound);
  $('btn-mute').classList.toggle('is-off', m);
  $('btn-mute').setAttribute('aria-pressed', String(m));
}

// Photos from above for the map, through Pintu's server (TomTom's, from Maxar).
function setSatellite(on) {
  setSetting('satellite', !!on && !!CONFIG.server);
  mapView?.setSatellite(S.settings.satellite);
  renderSatButton();
  renderSegments();
  renderMapExtras();
}

function renderSatButton() {
  const b = $('btn-sat');
  b.hidden = !CONFIG.server;
  b.classList.toggle('is-on', !!S.settings.satellite);
  b.setAttribute('aria-pressed', String(!!S.settings.satellite));
}

function render3DButtons() {
  const on = S.settings.view3d;
  for (const id of ['btn-3d', 'btn-3d-idle']) {
    const b = $(id);
    b.textContent = on ? '3D' : '2D';
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-label', t(on ? 'threeDOn' : 'threeDOff'));
    b.title = b.getAttribute('aria-label');
  }
}

function renderVoiceStatus() {
  const status = voice.voiceStatus(getLang());
  const key = { exact: 'voiceExact', near: 'voiceNear', none: 'voiceNone' }[status] || 'voiceMissing';
  // Human voices and the characters' jokes are Malay and English only.
  const human = castSpeaks() ? voice.humanVoice() : 'off';
  const parts = !castSpeaks() ? [t(key)]
    : human === 'on' ? [t('voiceHuman')]
    : human === 'resting' ? [t('voiceHumanResting')]
    : human === 'refused' ? [t('voiceHumanRefused'), t(key)]
      : voice.humanVoicesOffered() ? [t('voiceHumanOff'), t(key)]
        : [t(key)];
  $('voice-status').textContent = parts.join(' ');
  const silent = human !== 'on' && key === 'voiceMissing';
  $('voice-test').hidden = silent;
  $('voice-try').hidden = silent || S.settings.voiceCharacter === 'standard' || !castSpeaks();
  $('voice-check').hidden = !voice.humanVoicesOffered() || !castSpeaks();
}

function renderInstall() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  $('install-text').textContent = t(standalone ? 'installDone' : ios ? 'installIos' : 'installAndroid');
  $('install-btn').hidden = standalone || !S.installEvent || inApp();
  // The Android app keeps guiding with the screen off, which a web page can't.
  const android = /android/i.test(navigator.userAgent);
  $('app-text').textContent = t(inApp() ? 'appIn' : 'appText');
  $('app-text').hidden = !android && !inApp();
  $('app-link').hidden = !android || inApp();
  $('app-note').hidden = !android || inApp();
  if (inApp()) $('install-text').textContent = '';
}

function renderSegments() {
  const set = (id, on) => $(id).setAttribute('aria-checked', String(on));
  set('mode-car', S.mode === 'car');
  set('mode-moto', S.mode === 'motorcycle');
  set('mode-bike', S.mode === 'bicycle');
  set('mode-walk', S.mode === 'walk');
  set('mode-transit', S.mode === 'transit');
  set('voice-full', S.settings.voiceLevel === 'full');
  set('voice-turns', S.settings.voiceLevel === 'turns');
  $('limit-on').checked = S.settings.speedLimit;
  $('newdriver-on').checked = !!S.settings.newDriver;
  $('crash-on').checked = S.settings.crashDetect !== false;
  $('dashcam-on').checked = !!S.settings.dashcam;
  $('camera-on').checked = S.settings.speedCameras;
  renderTngSetting();
  renderBudiSetting();
  renderCareSetting();
  if (document.activeElement !== $('work-rate')) $('work-rate').value = load('workRate', '') ?? '';
  $('road-on').checked = S.settings.roadWarnings;
  $('lights-say').checked = S.settings.sayLights;
  $('lights-say').disabled = !S.settings.roadWarnings;
  $('traffic-on').checked = S.settings.traffic;
  renderVersion();
  $('keep-drive').checked = S.settings.keepDrive;
  $('keep-trips').checked = S.settings.keepTrips;
  set('saver-auto', S.settings.saver === 'auto');
  set('saver-on', S.settings.saver === 'on');
  set('saver-off', S.settings.saver === 'off');
  renderSaverNow();
  renderFuelWeek();
  $('report-drive-row').hidden = !lastDrive();
  const used = usage();
  $('tomtom-use').textContent = t('tomtomUse', { today: used.today, month: used.month, cap: DAILY_CAP });
  $('offline-on').checked = S.settings.offlineMap;
  $('roam-on').checked = S.settings.dataSaverAbroad;
  renderHomeCountry();
  const kept = load('mapSaved', null);
  $('offline-last').hidden = !kept;
  if (kept) $('offline-last').textContent = t('offlineLast', { n: kept.tiles, mb: Math.max(1, Math.round(kept.bytes / 1e6)) });
  renderAreas();
  $('traffic-map-on').checked = S.settings.trafficMap;
  $('traffic-map-on').disabled = !S.settings.traffic;
  $('weather-on').checked = S.settings.weather;
  $('radar-map-on').checked = S.settings.radarMap;
  $('weather-radar-map').checked = S.settings.radarMap;
  $('backseat-on').checked = S.settings.backSeat;
  $('simple-on').checked = !!S.settings.simple;
  $('lite-on').checked = !!S.settings.lite;
  $('quiet-known-on').checked = !!S.settings.quietKnown;
  $('corners-on').checked = S.settings.corners !== false;
  $('tour-on').checked = !!S.settings.tour;
  renderQuizBest();
  renderDiary();
  $('safe-name').value = S.settings.safeName || '';
  $('safe-phone').value = S.settings.safePhone || '';
  $('photos-on').checked = S.settings.photos;
  $('ai-on').checked = S.settings.aiSearch;
  $('lit-on').checked = S.settings.litAtNight !== false;
  $('wheelchair-on').checked = !!S.settings.wheelchair;
  $('lockturns-on').checked = !!S.settings.lockTurns;
  $('contrast-on').checked = !!S.settings.contrast;
  for (const l of LANGS) set(`lang-${l}`, S.settings.lang === l);
  $('lang-note').textContent = t('langNote');
  $('lang-note').hidden = !t('langNote');
  set('look-map', !S.settings.satellite);
  set('look-sat', !!S.settings.satellite);
  set('theme-auto', S.settings.theme === 'auto');
  set('theme-day', S.settings.theme === 'day');
  set('theme-night', S.settings.theme === 'night');
  $('avoid-tolls').checked = S.avoidTolls;
  $('solat-on').checked = S.settings.solat;
  // Motorcycles don't pay tolls in Malaysia, so the switch means nothing for them.
  $('toll-wrap').hidden = S.mode !== 'car';
  $('scenic-wrap').hidden = S.mode !== 'car' && S.mode !== 'motorcycle';
  $('passenger-wrap').hidden = S.mode !== 'car';
  $('passenger-on').checked = !!S.passenger && S.mode === 'car';
  $('scenic-on').checked = !!S.scenic;
}

function renderClock() {
  $('hud-clock').textContent = fmtClock(new Date(), getLang());
  if (S.view === 'idle') renderSaved();
  if (hiking()) renderHiking();
  if (S.view === 'preview' && S.routes[S.selected]) renderPlanArrive(S.routes[S.selected]);
}

function renderVehicleSummary() {
  const v = vehicle();
  const name = v?.name || t('vehUnnamed');
  $('set-vehicle-text').textContent = !v ? t('vehNone')
    : v.range ? t('vehSummaryRange', { name, km: fmtDistance(v.range * 1000) }) : t('vehSummary', { name });
  $('set-vehicle-open').textContent = t(v ? 'vehOpenEdit' : 'vehOpenAdd');
}

let toastTimer;
function toast(text, ms = 3500, { top = false } = {}) {
  const el = $('toast');
  el.textContent = text;
  el.classList.toggle('toast-top', top);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/* ---------- Theme ---------- */

function currentTheme() {
  // On a car's screen, light or dark as the car has it.
  if (S.carTheme) return S.carTheme;
  if (S.settings.theme !== 'auto') return S.settings.theme;
  const d = new Date();
  const h = d.getHours() + d.getMinutes() / 60;
  return h >= CONFIG.nightStartsAt || h < CONFIG.nightEndsAt ? 'night' : 'day';
}

// Starker black and white, and a thicker route line.
function applyContrast() {
  const on = !!S.settings.contrast;
  if (on) document.documentElement.dataset.contrast = 'high';
  else delete document.documentElement.dataset.contrast;
  mapView?.setBold(on);
}

function applyTheme() {
  const theme = currentTheme();
  document.documentElement.dataset.theme = theme;
  mapView?.setTheme(theme);
}

/* ---------- Views ---------- */

// Sheets that open over the main screen, in place of its buttons.
const IDLE_SHEETS = new Set(['foodspin', 'foodroom', 'foodpass', 'explore', 'placecard', 'car', 'watch', 'hikewatch', 'guardwatch', 'sos', 'breakdown', 'quiz', 'homeway', 'fixmap', 'plates']);

function show(view) {
  if (view !== 'preview' && S.sightPinned) { mapView?.setPins([], () => {}); S.sightPinned = false; }
  S.view = view;
  render();
  mapView?.setDriving(view === 'nav' && S.settings.view3d && !onFoot());
  syncTrafficMap();
  syncTransit();
  renderShareBtn();
  renderConvoy();
  renderRainNear();
  $('btn-report').hidden = view !== 'nav' || !togetherReady() || onFoot();
}

/* ---------- Traffic on the map ---------- */

const trafficMapOn = () => !!(CONFIG.server && S.settings.traffic && S.settings.trafficMap);

function syncTrafficMap() {
  mapView?.setTraffic(trafficMapOn(), S.view === 'nav');
  const btn = $('btn-traffic');
  if (!btn) return;
  btn.hidden = !(CONFIG.server && S.settings.traffic);
  btn.setAttribute('aria-pressed', String(trafficMapOn()));
  btn.classList.toggle('is-on', trafficMapOn());
}

function toggleTrafficMap() {
  setSetting('trafficMap', !S.settings.trafficMap);
  $('traffic-map-on').checked = S.settings.trafficMap;
  syncTrafficMap();
  toast(t(S.settings.trafficMap ? 'trafficMapShown' : 'trafficMapHidden'));
}

/* ---------- Buses and trains ---------- */

// On the main map only: on the way somewhere, they'd be in the way.
const transitShown = () => !!S.settings.transit && S.view === 'idle';

/* ---------- Hiking ---------- */

// A walking mode made for hiking. The mountain button starts it: trails, peaks
// and the shape of the hills on the map, routes along trails timed by the
// slope, how high you are, and a record of the way you've come, with a way
// back to the start. It lasts until ended, through reloads, as hikes are long.
const hiking = () => !!S.settings.hiking;
// The arrow that points the way back: broad, so it reads at a glance outdoors.
const POINT_ARROW = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 84 88 50 70 16 88Z"/></svg>';
const metres = (m) => Math.round(m).toLocaleString(localeOf(getLang()));

function renderTrailsBtn() {
  const b = $('btn-trails');
  b.classList.toggle('is-on', hiking());
  b.setAttribute('aria-pressed', String(hiking()));
}

function toggleHiking() {
  if (!hiking()) { startHiking(); return; }
  // A hike with some way behind it is asked about first, as ending it clears the track.
  if ((S.hike?.dist || 0) >= 200) {
    $('hike-ask-text').textContent = t('hikeAsk', { dist: fmtDistance(S.hike.dist) });
    $('hike-ask').hidden = false;
    return;
  }
  stopHiking();
}

function startHiking() {
  setSetting('hiking', true);
  S.hikeReturnMode = onFoot() ? (S.returnMode || load('mode', 'car')) : S.mode;
  S.mode = 'walk';
  S.returnMode = null;
  S.carDirty = true;
  S.hike = new HikeLog();
  saveHike();
  if (S.fix) noteHike(S.fix);
  gps.start();
  mapView?.setHiking(true);
  showHikeTrack();
  toast(t('hikeOn'), 6000);
  renderHiking();
  renderSegments();
  renderRangePill();
  render();
  if (S.view === 'preview') loadRoutes();
}

function stopHiking() {
  const log = S.hike;
  $('hike-ask').hidden = true;
  $('hike-tell-card').hidden = true;
  S.hikeShare?.end();
  S.hikeShare = null;
  setSetting('hiking', false);
  S.mode = S.hikeReturnMode || load('mode', 'car');
  S.hikeReturnMode = null;
  S.carDirty = true;
  S.hike = null;
  S.hikeHeight = null;
  save('hike', null);
  mapView?.setHiking(false);
  mapView?.setHikeTrack([], null);
  toast(log && log.dist >= 200
    ? t('hikeDone', { dist: fmtDistance(log.dist), up: metres(log.up), time: fmtDuration(log.seconds(), getLang()) })
    : t('hikeOff'));
  renderHiking();
  renderSegments();
  renderRangePill();
  render();
  if (S.view === 'preview') loadRoutes();
}

const saveHike = () => save('hike', S.hike ? S.hike.toJSON() : null);
const showHikeTrack = () => mapView?.setHikeTrack(S.hike?.points || [], S.hike?.start || null);

// The ground's height under you: from the terrain tiles, or failing those (no
// signal), from the GPS, which is rougher.
async function heightHere(fix) {
  S.ground ||= new Ground();
  const m = await S.ground.heightAt(fix.lng, fix.lat).catch(() => null);
  if (m != null) return { m, source: 'dem' };
  if (Number.isFinite(fix.altitude) && (fix.altitudeAccuracy == null || fix.altitudeAccuracy < 60)) return { m: fix.altitude, source: 'gps' };
  return null;
}

// Each fix while hiking: the height, and a point on the way you've come.
async function noteHike(fix) {
  if (!hiking() || !S.hike) return;
  const height = await heightHere(fix);
  if (!hiking() || !S.hike) return;
  if (height) S.hikeHeight = height;
  checkHereStorm(fix);
  const moved = S.hike.add(fix, height);
  S.hikeShare?.update({ fix, points: S.hike.points });
  if (moved) {
    // Not stored at every step: often enough not to lose much.
    if (Date.now() - (S.hikeSavedAt || 0) > 15000) { S.hikeSavedAt = Date.now(); saveHike(); }
    showHikeTrack();
  }
  renderHiking();
}

function renderHiking() {
  renderTrailsBtn();
  const on = hiking();
  const h = S.hikeHeight?.m ?? S.hike?.height;
  const showHeight = on && h != null && S.view === 'idle';
  $('hud-height').hidden = !showHeight;
  if (showHeight) {
    $('hud-height-m').textContent = `${metres(h)} m`;
    $('hud-height').setAttribute('aria-label', t('hikeHeightAria', { m: metres(h) }));
  }
  $('explore-row').hidden = on;
  $('saved-row').hidden = on;
  if (on) $('car-pill').hidden = true;
  else renderCarPill();
  $('hike-panel').hidden = !on;
  if (!on) $('hike-ask').hidden = true;
  $('hike-banner').hidden = !on;
  $('mode-group').hidden = on;
  if (!on || !S.hike) return;
  const log = S.hike;
  $('hike-up').textContent = `${metres(log.up)} m`;
  $('hike-down').textContent = `${metres(log.down)} m`;
  $('hike-dist').textContent = fmtDistance(log.dist);
  $('hike-time').textContent = log.start ? fmtDuration(log.seconds(), getLang()) : '–';
  $('hike-back').disabled = !log.start;
  const share = S.hikeShare;
  $('hike-tell').hidden = !!share || !togetherReady();
  $('hike-shared').hidden = !share;
  if (share) {
    const late = Date.now() > share.backBy;
    const time = fmtClock(new Date(share.backBy), getLang());
    $('hike-shared-text').textContent = t(late ? 'hikeSharedLate' : 'hikeShared', { time });
    $('hike-shared').classList.toggle('is-late', late);
  }
  const storm = S.stormHere && S.stormHere > Date.now() - 3600000 ? S.stormHere : null;
  $('hike-storm').hidden = !storm;
  if (storm) $('hike-storm-text').textContent = t('hikeStorm', { storm: fmtClock(new Date(Math.max(storm, Date.now())), getLang()) });
}

/* ---------- A hike shared with someone at home ---------- */

// Someone you trust gets a link with where you were last seen and the time
// you'll be back by; if you're not, the server tells them (js/hikeshare.js).
function openHikeTell() {
  const now = Date.now();
  const share = S.hikeShare;
  const sun = S.fix ? sunTimes(now, S.fix.lat, S.fix.lng) : null;
  const at = new Date(share ? share.backBy : suggestBackBy(now, sun?.set));
  $('hike-backby').value = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  $('hike-tell-yes').textContent = t(share ? 'hikeTellSave' : 'hikeTellYes');
  $('hike-tell-card').hidden = false;
}

async function confirmHikeTell() {
  const now = Date.now();
  const backBy = backByFrom($('hike-backby').value, now);
  if (!backBy || backBy < now + 15 * 60e3) { toast(t('hikeBackByBad'), 5000); return; }
  const time = fmtClock(new Date(backBy), getLang());
  if (S.hikeShare) {
    const ok = await S.hikeShare.update({ fix: S.fix, points: S.hike?.points || [], backBy, force: true });
    if (!ok) { toast(t('hikeShareFailed'), 6000); return; }
    $('hike-tell-card').hidden = true;
    toast(t('hikeBackByMoved', { time }));
    renderHiking();
    return;
  }
  if (!S.fix) { toast(t('roadNoFix')); return; }
  try {
    S.hikeShare = await new HikeShare().start({ name: S.settings.name, fix: S.fix, backBy, points: S.hike?.points || [] });
  } catch {
    toast(t('hikeShareFailed'), 6000);
    return;
  }
  $('hike-tell-card').hidden = true;
  renderHiking();
  sendHikeLink(S.hikeShare);
}

const sendHikeLink = (share) => shareLink(share.link, t('hikeShareText', { time: fmtClock(new Date(share.backBy), getLang()) }), t('hikeShareTitle'));

// Following someone's hike: where they were last seen, the way they came, and
// whether they're back; and, if this phone allows, a word if they're not.
function openHikeWatch(id) {
  S.hikeWatch = { id, data: null, failures: 0, gone: false, fitted: false, timer: null };
  openOverlay('hikewatch');
  renderHikeWatch();
  pollHikeWatch();
}

async function pollHikeWatch() {
  const w = S.hikeWatch;
  if (!w) return;
  clearTimeout(w.timer);
  try {
    w.data = await watchHike(w.id);
    w.failures = 0;
  } catch (e) {
    if (e?.status === 404) w.gone = true;
    else w.failures++;
  }
  if (S.hikeWatch !== w) return;
  renderHikeWatch();
  if (!w.gone && !w.data?.ended) w.timer = setTimeout(pollHikeWatch, 30000);
}

function renderHikeWatch() {
  const w = S.hikeWatch;
  if (!w) return;
  const d = w.data;
  const lang = getLang();
  const name = d?.name || t('watchSomeone');
  const clock = (ms) => fmtClock(new Date(ms), lang);
  const late = !!d?.overdue;
  $('hw-title').textContent = w.gone ? t('hwGone') : t(d?.ended ? 'hwTitleBack' : late ? 'hwTitleLate' : 'hwTitle', { name });
  let status = '';
  if (d?.ended) status = t('hwEnded', { time: clock(d.ended) });
  else if (late) status = t('hwLate', { late: fmtDuration((d.now - d.backBy) / 1000, lang), time: clock(d.backBy) });
  else if (d) status = t('hwBackBy', { time: clock(d.backBy) });
  $('hw-status').textContent = status;
  $('hw-status').classList.toggle('is-late', late);
  $('hw-seen').textContent = w.failures ? t('watchFailed') : d && !d.ended ? t('hwSeen', { time: clock(d.at), ago: d.now - d.at < 60000 ? t('watchNow') : t('hwAgo', { time: fmtDuration((d.now - d.at) / 1000, lang) }) }) : '';
  const followed = load('hikesFollowed', []).includes(w.id);
  $('hw-notify').hidden = !d || !!d.ended || followed || !canNotify();
  $('hw-notified').hidden = !d || !!d.ended || !followed;
  if (d) $('hw-notified').textContent = t('hwNotified', { time: clock(d.backBy) });
  $('hw-call').hidden = !late;
  $('hw-go').hidden = !d?.pos || !!d.ended;
  if (!d || !mapView) return;
  mapView.setTrackShown(true);
  const track = Array.isArray(d.track) ? d.track : [];
  mapView.setHikeTrack(track, track[0] ? { lng: track[0][0], lat: track[0][1] } : null);
  mapView.setFriends(d.pos && !d.ended ? [{ id: 'hike', name, pos: d.pos, color: FRIEND_COLORS[1] }] : []);
  if (!w.fitted && d.pos) {
    w.fitted = true;
    const pts = [[d.pos.lng, d.pos.lat], ...track];
    mapView.fit([pts], { top: 120, bottom: $('hikewatch').offsetHeight + 40, left: 50, right: 50 });
  }
}

async function notifyHikeWatch() {
  const w = S.hikeWatch;
  if (!w?.data) return;
  try {
    if (!canNotify()) throw new Error('unsupported');
    const allowed = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (allowed !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.ready;
    const sub = await pushSubscription(reg);
    await followHike(w.id, sub, getLang());
    save('hikesFollowed', [w.id, ...load('hikesFollowed', []).filter((x) => x !== w.id)].slice(0, 20));
  } catch {
    toast(t('hwNotifyFailed'), 7000);
  }
  renderHikeWatch();
}

function goToHiker() {
  const d = S.hikeWatch?.data;
  if (!d?.pos) return;
  const place = { name: t('hwPlace', { name: d.name || t('watchSomeone') }), detail: '', lng: d.pos.lng, lat: d.pos.lat, country: '' };
  S.afterBack = () => goTo(place, { remember: false });
  history.back();
}

function closeHikeWatch() {
  if (!S.hikeWatch) return;
  clearTimeout(S.hikeWatch.timer);
  S.hikeWatch = null;
  mapView?.setTrackShown(false);
  if (!hiking()) mapView?.setHikeTrack([], null);
  else showHikeTrack();
  mapView?.setFriends(convoyFriends());
}

/* ---------- Hikes kept for no signal ---------- */

// A hike planned where there's signal, kept with the map, the shape of the
// hills and the route itself, so it opens and guides on the trail with none.
const savedTrails = () => cleanTrails(load('trails', []));

function renderPlanOffline(route) {
  const row = $('plan-offline');
  const shown = hiking() && !!route && !!mapView?.tileUrl();
  row.hidden = !shown;
  if (!shown) return;
  const found = route.trailId ? savedTrails().find((tr) => tr.id === route.trailId) : null;
  // A trail from a file is kept, but its map isn't until asked.
  const trail = found?.areaId ? found : null;
  const job = trail && S.areaJob?.id === trail.areaId ? S.areaJob : null;
  row.disabled = !!trail;
  row.classList.toggle('is-done', !!trail && !job);
  if (job) {
    $('plan-offline-title').textContent = t('hikeSaving');
    $('plan-offline-detail').textContent = t('areaProgress', { pct: job.total ? Math.floor((job.done / job.total) * 100) : 0 });
  } else if (trail) {
    const area = savedAreas().find((a) => a.id === trail.areaId);
    $('plan-offline-title').textContent = t('hikeSavedTitle');
    $('plan-offline-detail').textContent = area?.partial ? t('areaPartialShort', { mb: mb(area.bytes) }) : t('hikeSavedDetail');
  } else {
    $('plan-offline-title').textContent = t('hikeSave');
    $('plan-offline-detail').textContent = t('hikeSaveDetail', { mb: mb(areaEstimate(boxAround(route.coords), { terrain: true }).bytes) });
  }
}

async function downloadHike(route) {
  if (!route || S.areaJob || !S.dest) return;
  const had = route.trailId ? savedTrails().find((tr) => tr.id === route.trailId) : null;
  if (had?.areaId) return;
  const box = boxAround(route.coords);
  if (areaEstimate(box).tooBig) { toast(t('areaTooBig')); return; }
  const stamp = Date.now();
  const [lng, lat] = route.coords[0];
  const trail = had ? { ...had, areaId: `a${stamp}` } : {
    id: `t${stamp}`,
    at: stamp,
    to: { name: S.dest.name, lat: S.dest.lat, lng: S.dest.lng },
    from: { name: S.start?.name || t('hikeTrailhead'), lat, lng },
    route: packRoute(route),
    areaId: `a${stamp}`,
    source: 'saved',
  };
  save('trails', cleanTrails([trail, ...savedTrails().filter((tr) => tr.id !== trail.id)]));
  save('areas', [...savedAreas(), { id: trail.areaId, name: S.dest.name, box, tiles: 0, bytes: 0, at: stamp, terrain: true, trailId: trail.id }]);
  route.trailId = trail.id;
  // Under way before the row is drawn again, so it says so.
  const job = downloadArea(trail.areaId);
  renderPlanOffline(route);
  await job;
  if (S.view === 'preview') renderPlanOffline(S.routes[S.selected]);
}

function trailButton(trail) {
  const route = trail.route;
  const km = (route.distanceKm || 0) * 1000;
  const parts = [fmtDistance(km)];
  if (route.climb?.up >= 20) parts.push(t('trailUp', { up: metres(route.climb.up) }));
  parts.push(trail.source === 'gpx' && !trail.areaId
    ? t('trailFromFile')
    : t('trailSavedOn', { date: new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'short' }).format(new Date(trail.at)) }));
  return placeButton({ name: trail.to.name, detail: parts.join(' · ') }, () => openTrail(trail));
}

// A kept trail opens as it was planned, with no routing server needed: from
// where you are if that's the trailhead, or from the trailhead itself.
function openTrail(trail) {
  const route = unpackRoute(trail.route);
  if (!route) return;
  route.trailId = trail.id;
  gps.start();
  voice.unlockVoice();
  S.stops = [];
  const near = S.fix && haversine([S.fix.lng, S.fix.lat], route.coords[0]) <= 300;
  S.start = near ? null : { ...trail.from };
  S.fixedRoute = route;
  pushHistory('preview');
  openPreview({ name: trail.to.name, detail: '', lat: trail.to.lat, lng: trail.to.lng, country: '' });
}

// A trail from a GPX file (a friend's, or from a trail site), to follow. Kept
// with the saved trails; its map can then be saved for no signal like any hike.
async function importGpx(file) {
  $('gpx-file').value = '';
  if (!file) return;
  let parsed = null;
  try { parsed = parseGpx(await file.text()); } catch { /* unreadable */ }
  const route = parsed && routeFromTrack(parsed);
  if (!route) { toast(t('gpxBad'), 6000); return; }
  const [x0, y0] = route.coords[0], [x1, y1] = route.coords.at(-1);
  const trail = {
    id: `g${Date.now()}`,
    at: Date.now(),
    to: { name: parsed.name || file.name.replace(/\.gpx$/i, '') || t('gpxTrailName'), lat: y1, lng: x1 },
    from: { name: t('hikeTrailhead'), lat: y0, lng: x0 },
    route: packRoute(route),
    areaId: null,
    source: 'gpx',
  };
  save('trails', cleanTrails([trail, ...savedTrails()]));
  $('search-input').blur();
  show('idle');
  openTrail(trail);
}

// The hike so far as a GPX file, with the heights along it.
function exportHike() {
  const log = S.hike;
  if (!log?.points?.length) return;
  const at = log.start?.at || Date.now();
  const day = new Date(at);
  const name = t('gpxName', { date: new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'long', year: 'numeric' }).format(day) });
  const stamp = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  saveFile(`pintu-hike-${stamp}.gpx`, buildGpx({ name, at, points: log.points }), 'application/gpx+xml');
}

// The kept route, if it still fits: the same ends, on foot, with no stops added.
function fixedRouteFor(from) {
  const r = S.fixedRoute;
  if (!r) return null;
  const to = routeEnd();
  const fits = S.mode === 'walk' && !S.stops.length && !S.parkAt
    && haversine([from.lng, from.lat], r.coords[0]) <= 300
    && haversine([to.lng, to.lat], r.coords.at(-1)) <= 100;
  if (!fits) S.fixedRoute = null;
  return fits ? r : null;
}

/* ---------- Pointing the way back ---------- */

// An arrow by the compass, and how far: back to where the hike began (along the
// way you came, or straight), or to the car. For when the trail is lost, or the
// car park is a maze. Nothing is asked of anyone: it's the GPS and the compass.
function openPointBack(kind) {
  const place = kind === 'car' ? savedCar() : S.hike?.start;
  if (!place) return;
  const track = kind === 'start' ? S.hike?.points || [] : [];
  S.point = { kind, place, track, mode: track.length > 2 ? 'track' : 'straight', heading: null, compass: false, gpsHeading: null };
  openOverlay('pointback');
  S.compass ||= new Compass((h) => {
    if (!S.point) return;
    S.point.compass = true;
    S.point.heading = easeAngle(S.point.heading, h);
    requestPointBack();
  });
  // Asked from the tap, as an iPhone wants.
  S.compass.start().then(() => {
    // A phone with no compass simply never says which way it faces.
    setTimeout(() => { if (S.point && !S.point.compass) { S.point.compassAsked = true; renderPointBack(); } }, 1500);
  });
  gps.start();
  renderPointBack();
}

function closePointBack() {
  S.compass?.stop();
  S.point = null;
}

function requestPointBack() {
  if (S.pointFrame) return;
  S.pointFrame = requestAnimationFrame(() => { S.pointFrame = 0; renderPointBack(); });
}

function renderPointBack() {
  const v = S.point;
  if (!v || S.overlay !== 'pointback') return;
  $('pointback-title').textContent = t(v.kind === 'car' ? 'pointTitleCar' : 'hikeBack');
  $('pointback-modes').hidden = v.kind !== 'start' || v.track.length < 3;
  $('pointback-track').setAttribute('aria-checked', String(v.mode === 'track'));
  $('pointback-straight').setAttribute('aria-checked', String(v.mode === 'straight'));
  const fix = S.fix;
  const p = fix ? pointing([fix.lng, fix.lat], { place: v.place, track: v.track, mode: v.mode }) : null;
  const arrow = $('pointback-arrow'), ring = $('pointback-ring');
  arrow.hidden = !p || p.there;
  if (!p) {
    $('pointback-distance').textContent = '';
    $('pointback-how').textContent = '';
    $('pointback-note').textContent = t('pointNoFix');
    return;
  }
  // Walking along, the GPS knows which way you're going, if the compass can't say.
  if (Number.isFinite(fix.heading) && (fix.speed ?? 0) > 0.7) v.gpsHeading = fix.heading;
  const heading = v.compass ? v.heading : v.gpsHeading;
  const dir = t(`dir${pointOf(p.bearing)}`);
  $('pointback-distance').textContent = fmtDistance(p.distance);
  $('pointback-how').textContent = t(v.mode === 'track' && v.kind === 'start' ? 'pointHowTrack' : 'pointHowStraight');
  $('pointback-dial').setAttribute('aria-label', t('pointAria', { dir, distance: fmtDistance(p.distance) }));
  // The arrow turns to where you're going from where you face; with no way of
  // telling which way that is, north is at the top, as on a map.
  const turn = heading != null ? turnTo(heading, p.bearing) : p.bearing;
  arrow.style.transform = `rotate(${turn.toFixed(1)}deg)`;
  ring.style.transform = `rotate(${(heading != null ? -heading : 0).toFixed(1)}deg)`;
  arrow.classList.toggle('is-ahead', heading != null && Math.abs(turnTo(heading, p.bearing)) < 15);
  let note = '';
  if (p.there) note = t('pointThere');
  else if (p.toTrack) note = t('pointToTrack', { distance: fmtDistance(p.gap) });
  else if (v.compass) note = t('pointFlat');
  else if (v.gpsHeading != null) note = t('pointWalking');
  else if (v.compassAsked) note = t('pointNoCompass', { dir });
  $('pointback-note').textContent = note;
}

function pointBackRoute() {
  const v = S.point;
  if (!v) return;
  if (v.kind === 'car') {
    S.afterBack = () => walkToCar();
    history.back();
    return;
  }
  S.afterBack = () => hikeBack();
  history.back();
}

// Back to where the hike began, along the trails.
function hikeBack() {
  const start = S.hike?.start;
  if (!start) return;
  goTo({ name: t('hikeStartName'), detail: '', lng: start.lng, lat: start.lat, country: '' }, { remember: false });
}

// In the plan: the climb drawn, and whether you'd finish in the dark.
function renderPlanProfile(route) {
  const profile = hiking() ? profileOf(route) : null;
  $('plan-profile').hidden = !profile;
  if (!profile) return;
  const stats = profileStats(profile);
  $('plan-profile-title').textContent = t('profileTitle', { up: metres(stats.up), down: metres(stats.down) });
  $('plan-profile-detail').textContent = t('profileDetail', { top: metres(stats.top) });
  drawProfile($('plan-profile-chart'), profile, route.id, { w: 320, h: 72 });
}

function renderPlanDark(route) {
  const end = route?.coords?.at(-1);
  const dark = hiking() && end ? darkness(Date.now(), withTraffic(route), end[1], end[0]) : null;
  $('plan-dark').hidden = !dark;
  if (!dark) return;
  const clock = (ms) => fmtClock(new Date(ms), getLang());
  const key = { dark: 'darkNow', after: 'darkAfter', close: 'darkClose' }[dark.kind];
  $('plan-dark-title').textContent = t(key);
  $('plan-dark-detail').textContent = t(`${key}Detail`, { sunset: clock(dark.sun.set), sunrise: clock(dark.sun.rise), arrive: dark.end ? clock(dark.end) : '' });
}

// Over a land border: where, when it's open and whether you'd get there in
// time, what to bring, and what's different there. Singapore has its own.
function renderPlanBorder(route) {
  const row = $('plan-border');
  $('plan-train').hidden = true;
  if (!route || S.mode === 'transit') { row.hidden = true; return; }
  if (S.borders?.routeId !== route.id) {
    S.borders = { routeId: route.id, list: null };
    row.hidden = true;
    loadStates().then((states) => {
      if (S.borders?.routeId !== route.id) return;
      S.borders.list = crossingsOn(route, states);
      if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) { renderPlanBorder(route); renderPlanSg(route); renderPlanKampung(route); renderPlanRules(route); }
    }).catch(() => {});
    return;
  }
  const c = (S.borders.list || []).find((x) => x.into !== 'MY' && x.into !== 'SG');
  row.hidden = !c;
  if (!c) return;
  const lang = getLang();
  const clock = (ms) => fmtClock(new Date(ms), lang);
  const hour = (h) => (h === 24 ? t('borderMidnight') : fmtClock(new Date(2026, 0, 1, h), lang));
  const country = t(`country_${c.into}`);
  const arrive = Date.now() + (timeBetween(route, 0, c.s) + (route.traffic?.delay || 0) * (c.s / route.length)) * 1000;
  const open = openAt(c.border, arrive);
  row.classList.toggle('is-shut', open === false);
  $('plan-border-icon').innerHTML = UI.card;
  $('plan-border-title').textContent = t('borderTitle', { country, name: c.border.name });
  $('plan-border-detail').textContent = open === false
    ? t('borderShut', { arrive: clock(arrive), opens: clock(opensNext(c.border, arrive)) })
    : c.border.hours ? t('borderHours', { opens: hour(c.border.hours[0]), closes: hour(c.border.hours[1]), arrive: clock(arrive) }) : t('borderHoursUnknown');
  const info = COUNTRIES[c.into];
  const items = [...info.papers.map((k) => [t(`paper_${k}`), '']), ...info.notes.map((k) => [t(`borderNote_${k}`), 'is-note'])].map(([text, cls]) => {
    const li = document.createElement('li');
    li.textContent = text;
    if (cls) li.className = cls;
    return li;
  });
  $('plan-border-papers').replaceChildren(...items);
  $('plan-border-there').textContent = t('borderThere', { country, police: info.police, ambulance: info.ambulance });
  renderFill($('plan-border-fill'), route, c);
  renderFx($('plan-border-fx'), c.into);
  S.borderInto = c.into;
  renderPhrases(c.into);
  renderPlanTrain(c);
}

// Into Thailand from the north-west: the train, leaving the car at home. See trains.js.
function renderPlanTrain(c) {
  const row = $('plan-train');
  row.hidden = !withCar() || !trainToThailand(c);
  if (row.hidden) return;
  $('plan-train-icon').innerHTML = UI.train;
  $('plan-train-title').textContent = t('trainThTitle');
  $('plan-train-detail').textContent = t('trainThDetail');
  const ktmb = $('plan-train-ktmb');
  ktmb.href = KTMB_URL;
  ktmb.textContent = t('trainKtmb');
  const srt = $('plan-train-srt');
  srt.href = SRT_URL;
  srt.textContent = t('trainSrt');
}

// A few words for over there: Thai, or the Indonesian that isn't Malay. Heard
// in the phone's voice for that language, or shown to someone. See phrases.js.
function renderPhrases(country, at = 'plan-border') {
  const set = phrasesFor(country, getLang());
  const btn = $(`${at}-phrases-btn`);
  const box = $(`${at}-phrases`);
  btn.hidden = !set;
  const open = !!set && S.phrasesOpen === `${at}:${country}`;
  box.hidden = !open;
  if (!set) return;
  // Malaysia's neighbours have their own words; elsewhere, the language's.
  const own = t(`phrases_${country}`) !== `phrases_${country}`;
  const lang = phraseLang(country);
  const langName = own ? '' : (() => { try { return new Intl.DisplayNames([localeOf(getLang())], { type: 'language' }).of(lang) || lang; } catch { return lang; } })();
  btn.textContent = open ? t('phrasesHide') : own ? t(`phrases_${country}`) : t('phrasesIn', { language: langName });
  btn.setAttribute('aria-expanded', String(open));
  if (!open) return;
  const heard = voice.canSpeakIn(set.tag);
  $(`${at}-phrases-note`).textContent = [own ? t(`phrasesNote_${country}`) : t('phrasesNoteWorld'), t(heard ? 'phrasesTap' : 'phrasesShow')].join(' ');
  $(`${at}-phrase-list`).replaceChildren(...set.list.map((p) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'phrase';
    const words = document.createElement('span');
    words.className = 'phrase-words';
    const said = document.createElement('strong');
    said.lang = set.tag;
    said.textContent = p.text;
    words.append(said);
    for (const [cls, text] of [['phrase-say', p.say], ['phrase-mean', p.mean], ['phrase-hint', p.hint]]) {
      if (!text) continue;
      const s = document.createElement('span');
      s.className = cls;
      s.textContent = text;
      words.append(s);
    }
    b.append(words);
    if (heard) {
      const icon = document.createElement('span');
      icon.className = 'phrase-play';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = UI.sound;
      b.append(icon);
    }
    b.addEventListener('click', () => (heard ? voice.speakIn(p.text, set.tag) : toast(t('phrasesNoVoice'), 5000)));
    li.append(b);
    return li;
  }));
}

// The last petrol station before a border, found once for the route.
function fillFor(route, c) {
  if (S.fill?.routeId !== route.id) {
    S.fill = { routeId: route.id, stations: null };
    findAlongRoute(route, 'fuel', 0).then((stations) => {
      if (S.fill?.routeId !== route.id) return;
      S.fill.stations = stations;
      if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) { renderPlanBorder(route); renderPlanSg(route); }
    }).catch(() => { if (S.fill?.routeId === route.id) S.fill.stations = []; });
  }
  return S.fill.stations ? lastStation(S.fill.stations, c.s) : null;
}
function renderFill(el, route, c) {
  const why = FILL_WHY[c.into];
  el.hidden = !why;
  if (!why) return;
  const st = fillFor(route, c);
  el.textContent = [t(why), st ? t('fillAt', { name: st.name || t('shelterFuel'), km: fmtDistance(c.s - st.along) }) : ''].filter(Boolean).join(' ');
}
// What the money there is in ringgit, from Bank Negara's rates.
function renderFx(el, into) {
  const code = CURRENCY[into];
  el.hidden = true;
  if (!code) return;
  if (!S.fx) {
    S.fx = { state: 'loading' };
    loadRates().then((rates) => { S.fx = { state: 'ready', rates }; const r = S.routes[S.selected]; if (S.view === 'preview' && r) { renderPlanBorder(r); renderPlanSg(r); } })
      .catch(() => { S.fx = { state: 'error' }; });
    return;
  }
  const rates = S.fx.rates;
  if (!rates?.[code]) return;
  const unit = code === 'idr' ? 100000 : code === 'thb' ? 100 : 1;
  el.hidden = false;
  el.textContent = t('fxLine', { amount: `${SYMBOL[code]}${unit.toLocaleString('en-MY')}`, rm: `RM${(rates[code] * unit).toFixed(2)}`, date: rates.date });
}

// Into Singapore: what a Malaysian car pays that day, VEP and ERP, from the
// Autopass card. Its own car's rules, not gantry by gantry (sgcost.js).
function renderPlanSg(route) {
  const row = $('plan-sg');
  const c = route && S.borders?.routeId === route.id && !onFoot() ? (S.borders.list || []).find((x) => x.into === 'SG') : null;
  row.hidden = !c;
  if (!c) return;
  const lang = getLang();
  const at = Date.now() + timeBetween(route, 0, c.s) * 1000;
  const ch = sgCharges(at);
  const total = sgTotal(ch);
  const day = new Date(at).toDateString() === new Date().toDateString() ? t('sgToday') : new Date(at).toLocaleDateString(locale(), { weekday: 'long' });
  $('plan-sg-icon').innerHTML = UI.card;
  $('plan-sg-title').textContent = t('sgTitle', { day, total });
  const lines = [];
  if (ch.vep === 0) lines.push(t('sgVepFree'));
  else if (ch.eveningFree) lines.push(t('sgVepEvening', { vep: ch.vep }));
  else lines.push(t('sgVep', { vep: ch.vep }));
  lines.push(ch.erp === 0 ? t('sgErpFree') : t(ch.rules === 2026 ? 'sgErp' : 'sgErpObu', { erp: ch.erp }));
  if (ch.rules === 2026) lines.push(t('sgFreeDays'));
  if (ch.rules === 2026 && FROM_2027 - Date.now() < 120 * 86400e3) lines.push(t('sg2027'));
  lines.push(t('sgAutopass'));
  $('plan-sg-lines').replaceChildren(...lines.map((text) => h('li', '', text)));
  const rm = toRinggit(total, 'sgd', S.fx?.rates);
  if (rm != null) $('plan-sg-title').textContent = t('sgTitleRm', { day, total, rm: fmtRM(rm) });
  renderFill($('plan-sg-fill'), route, c);
  renderFx($('plan-sg-fx'), 'SG');
  // From JB: the train over the strait, leaving the car in Johor. The Shuttle
  // Tebrau from JB Sentral till the RTS Link from Bukit Chagar opens.
  const rail = nearJb(S.routeFrom) && withCar();
  const rts = Date.now() >= RTS_FROM;
  $('plan-sg-tebrau').hidden = !rail || rts;
  $('plan-sg-rts').hidden = !rail;
  $('plan-sg-rts-go').hidden = !rail;
  $('plan-sg-ktmb').hidden = !rail || rts;
  if (rail) {
    $('plan-sg-tebrau').textContent = t('tebrauNow');
    $('plan-sg-rts').textContent = t(rts ? 'rtsNow' : 'rtsSoon');
    $('plan-sg-rts-go').textContent = t(rts ? 'rtsGo' : 'tebrauGo');
    $('plan-sg-ktmb').href = KTMB_URL;
    $('plan-sg-ktmb').textContent = t('ktmbTickets');
  }
}

// To the station for the train over the strait (JB Sentral, or the RTS at
// Bukit Chagar once open): as the map has it, if it's found where it should be.
async function goRail() {
  const rts = Date.now() >= RTS_FROM;
  const known = rts ? BUKIT_CHAGAR : JB_SENTRAL;
  let place = { ...known, detail: 'Johor Bahru', country: 'MY' };
  try {
    const found = (await searchPlaces(rts ? 'RTS Bukit Chagar' : 'JB Sentral', { near: known })).find((p) => haversine([p.lng, p.lat], [known.lng, known.lat]) < 1500);
    if (found) place = found;
  } catch { /* the station's place as known */ }
  S.stops = [];
  openPreview(place);
}

// While driving: the border coming up, and the country you're in after it.
function watchBorders() {
  const route = S.route;
  if (!route) return;
  S.navBorders = { routeId: route.id, list: S.borders?.routeId === route.id ? S.borders.list : null, said: new Set() };
  if (S.navBorders.list) return;
  loadStates().then((states) => { if (S.navBorders?.routeId === route.id) S.navBorders.list = crossingsOn(route, states); }).catch(() => {});
}
// While driving: the last petrol station before a border, said once before it.
function sayFill(st) {
  if (S.settings.voiceLevel === 'off' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || !S.route || onFoot()) return;
  const list = S.navBorders?.routeId === S.route.id ? S.navBorders.list : null;
  if (!list?.length) return;
  if (S.navFill?.routeId !== S.route.id) {
    const route = S.route;
    S.navFill = { routeId: route.id, fills: null, said: false };
    findAlongRoute(route, 'fuel', 0).then((stations) => {
      if (S.navFill?.routeId !== route.id) return;
      S.navFill.fills = list.filter((c) => FILL_WHY[c.into]).map((c) => ({ ...c, station: lastStation(stations, c.s) }));
    }).catch(() => {});
    return;
  }
  const near = !S.navFill.said && fillAhead(S.navFill.fills, st.s);
  if (!near || st.distanceToNext < 400) return;
  S.navFill.said = true;
  const lang = getLang();
  speakText(t(`fillSay_${near.into}`, { name: near.station.name || t('shelterFuel'), distance: sayDistance(near.ahead, lang) }), { wait: voice.WAIT_TURN_MS });
}

/* ---------- Which country you're in ---------- */

// Asked at most every 3 km or 10 minutes, and only outside Malaysia, Singapore
// and Brunei does that mean asking the search server (see countries.js).
function noteCountry(fix) {
  if (S.countryAsking || !Number.isFinite(fix?.lng)) return;
  coverNow();
  const last = S.countryLook;
  if (last && haversine([last.lng, last.lat], [fix.lng, fix.lat]) < 3000 && Date.now() - last.t < 10 * 60000) return;
  S.countryAsking = true;
  S.countryLook = { lng: fix.lng, lat: fix.lat, t: Date.now() };
  // Not knowing is fine (asked again later); what's done with the answer isn't hidden.
  countryAt(fix.lng, fix.lat).catch(() => null).then((cc) => {
    S.countryAsking = false;
    if (!cc || cc === S.country) return;
    const was = S.country;
    S.country = cc;
    onCountry(was, cc);
  });
}

function onCountry(was, cc) {
  welcome(was, cc);
  renderCallButtons();
  if (!$('explore-halal').hidden) renderHalalBar('explore', S.exploreCat);
  if (S.overlay === 'sos') { renderSos(); if (S.fix) loadSosEmbassies(S.fix); }
  onRoaming();
}

// Who to call where you are: Malaysia's 999, or the number there (countries.js).
const emergencyNow = () => emergencyFor(S.country || 'MY');
function renderCallButtons() {
  const { call } = emergencyNow();
  for (const id of ['sos-call', 'hw-call', 'gw-call']) {
    const a = $(id);
    if (!a) continue;
    a.textContent = t('sosCallN', { n: call });
    a.href = `tel:${call}`;
  }
}
function emergencyLine() {
  const e = emergencyNow();
  if (!e.known) return t('sos112');
  const parts = [];
  if (e.police && e.police !== e.call) parts.push(t('sosPolice', { n: e.police }));
  if (e.ambulance && e.ambulance !== e.call) parts.push(t('sosAmbulance', { n: e.ambulance }));
  if (e.fire && e.fire !== e.call) parts.push(t('sosFire', { n: e.fire }));
  if (!parts.length) return '';
  return `${S.country && S.country !== homeCc() ? `${countryName(S.country)}: ` : ''}${parts.join(' · ')}`;
}

// Your own country (Settings): Malaysia unless you say otherwise. Money abroad
// is shown in its currency, clocks against its time, and it's where you're
// welcomed back to.
const homeCc = () => (/^[A-Z]{2}$/.test(S.settings.home || '') ? S.settings.home : 'MY');

// Every country by its name in your language, yours chosen.
function renderHomeCountry() {
  const sel = $('home-country');
  const lang = getLang();
  if (sel.dataset.lang !== lang) {
    const names = Object.keys(CURRENCY).map((cc) => [cc, countryName(cc)]).sort((a, b) => a[1].localeCompare(b[1], localeOf(lang)));
    sel.replaceChildren(...names.map(([cc, name]) => {
      const opt = document.createElement('option');
      opt.value = cc;
      opt.textContent = name;
      return opt;
    }));
    sel.dataset.lang = lang;
  }
  sel.value = homeCc();
  sel.setAttribute('aria-label', t('setHome'));
}

// A speed limit as the signs there give it: km/h, or mph in Britain and the US.
const shownLimit = (kmh) => (usesMph(S.country) ? Math.round(kmh / KMH_PER_MPH) : kmh);

// Abroad on the phone's data (roaming costs): Pintu asks for less. Traffic and
// rain are looked at a third as often, the satellite photos are put away, and
// the map isn't saved along the route by itself.
function roaming() {
  // Lite mode asks as little at home as Data Saver does abroad.
  if (S.settings.lite) return true;
  if (!S.settings.dataSaverAbroad || !S.country || S.country === homeCc()) return false;
  return navigator.connection?.type !== 'wifi';
}
function onRoaming() {
  if (roaming() && S.settings.satellite) {
    S.satBeforeRoaming = true;
    setSatellite(false);
    toast(t('roamSatOff'), 6000);
  } else if (!roaming() && S.satBeforeRoaming && S.country === homeCc()) {
    S.satBeforeRoaming = false;
    setSatellite(true);
  }
}

/* ---------- The Android app's own shortcuts ---------- */

// Holding Pintu's icon in the Android app: its shortcuts open pintu://go/home
// and the like (android-app/prepare.mjs), read here as the web app's ?go=home.
function watchAppLinks() {
  const App = inApp() ? nativePlugin('App') : null;
  if (!App) return;
  const open = (url) => {
    const m = /^pintu:\/\/go\/([a-z]+)$/.exec(String(url || ''));
    if (m) openIncoming(`?go=${m[1]}`);
  };
  App.getLaunchUrl?.().then((r) => open(r?.url)).catch(() => {});
  App.addListener?.('appUrlOpen', (e) => open(e?.url));
}

/* ---------- Over any border: welcome ---------- */

// Crossing into another country while driving (or coming home): what's
// different there, on a card for a while, and a word said where Malaysia's own
// border hasn't said it already (see sayBorder).
const WELCOME_MS = 25000;
const WELCOME_AGAIN_MS = 30 * 60000;   // along a border, back and forth: welcomed once
function welcome(was, cc) {
  if (S.view !== 'nav' || !was || S.sim?.factor >= SIM_FAST) return;
  S.welcomed ??= new Map();
  if (Date.now() - (S.welcomed.get(cc) || 0) < WELCOME_AGAIN_MS) return;
  S.welcomed.set(cc, Date.now());
  const home = cc === homeCc();
  const side = sideAt(S.route, S.lastState?.s ?? 0);
  const lines = home ? [sosLine(cc)] : [
    t(side === 'right' ? 'welcomeRight' : 'welcomeLeft'),
    clockLine(cc, S.fix?.lng),
    sosLine(cc),
    limitsLine(cc),
    moneyLine(cc),
    pumpLine(cc),
    ...lawLines(cc),
  ];
  const back = cc === 'MY' ? t('welcomeHome') : t('welcomeBack', { country: countryName(cc) });
  $('welcome-title').textContent = home ? back : t('welcomeTitle', { country: countryName(cc) });
  $('welcome-detail').textContent = lines.filter(Boolean).join(' ');
  $('welcome-ok').textContent = t('safetyOk');
  $('welcome').hidden = false;
  clearTimeout(S.welcomeTimer);
  S.welcomeTimer = setTimeout(() => { $('welcome').hidden = true; }, WELCOME_MS);
  // Malaysia's own checkpoints say their welcome as you reach them.
  const saidAtBorder = S.navBorders?.routeId === S.route?.id && [...(S.navBorders.said || [])].some((k) => k.endsWith(':now'));
  if (S.settings.voiceLevel === 'off' || saidAtBorder) return;
  const e = emergencyFor(cc);
  const backSay = cc === 'MY' ? t('welcomeHomeSay') : t('welcomeBackSay', { country: countryName(cc) });
  speakText(home ? backSay : t('welcomeSay', { country: countryName(cc), n: e.call }), { wait: voice.WAIT_TURN_MS });
}

/* ---------- Going abroad: what's different there ---------- */

// Malaysia, Singapore and Brunei (keptCover's test), once it's loaded: for
// telling at once whether a place is abroad.
function coverNow() {
  if (!S.cover && !S.coverAsked) {
    S.coverAsked = true;
    keptCover().then((c) => { S.cover = c; }).catch(() => { S.coverAsked = false; });
  }
  return S.cover || null;
}
const abroadAt = (lng, lat) => { const c = coverNow(); return !!c && !c.inside(lng, lat); };

// The clocks there against Malaysia's: "an hour behind Malaysia", or null.
function clockLine(cc, lng) {
  const zone = zoneFor(cc, lng);
  const there = zone && offsetAt(zone);
  const own = homeCc();
  const home = offsetAt(own === 'MY' ? 'Asia/Kuala_Lumpur' : zoneFor(own));
  if (there == null || home == null || there === home) return null;
  const diff = fmtDuration(Math.abs(there - home) * 60, getLang());
  if (own !== 'MY') return t(there < home ? 'countryBehindHome' : 'countryAheadHome', { diff, home: countryName(own) });
  return t(there < home ? 'countryBehind' : 'countryAhead', { diff });
}

// Money there against yours: Bank Negara's rate for ringgit where it publishes
// one ("฿100 = RM13.05 (Bank Negara, ...)"), and Frankfurter's for every other
// currency, and for anyone whose money isn't the ringgit ("₺100 = €2.71").
function moneyLine(cc) {
  const code = CURRENCY[cc];
  const own = CURRENCY[homeCc()] || 'myr';
  if (!code || code === own) return null;
  if (own === 'myr') {
    if (!S.fx) {
      S.fx = { state: 'loading' };
      loadRates().then((rates) => { S.fx = { state: 'ready', rates }; rerenderPlan(); }).catch(() => { S.fx = { state: 'error' }; rerenderPlan(); });
      return null;
    }
    const rate = S.fx.rates?.[code];
    if (rate) {
      const unit = roundUnit(rate);
      return t('fxLine', { amount: fmtMoney(unit, code, locale()), rm: `RM${(rate * unit).toFixed(2)}`, date: S.fx.rates.date });
    }
    if (S.fx.state === 'loading') return null;
  }
  if (S.fxWorld?.base !== own) {
    S.fxWorld = { base: own, state: 'loading' };
    loadWorldRates(own).then((rates) => { if (S.fxWorld?.base === own) S.fxWorld = { base: own, state: 'ready', rates }; rerenderPlan(); })
      .catch(() => { if (S.fxWorld?.base === own) S.fxWorld = { base: own, state: 'error' }; });
    return null;
  }
  const rate = S.fxWorld.rates?.[code];
  if (!rate) return null;
  const unit = roundUnit(rate);
  return t('fxLineWorld', { amount: fmtMoney(unit, code, locale()), home: fmtMoneyExact(rate * unit, own, locale()), date: S.fxWorld.rates.date });
}

// Who to call there.
function sosLine(cc) {
  const e = emergencyFor(cc);
  if (!e.known) return t('countrySos112');
  if (e.one) return t('countrySosOne', { n: e.one });
  return t('countrySos', { ambulance: e.ambulance, police: e.police, fire: e.fire });
}

// What your fuel is called at the pumps there (pump-names.js), and the one not
// to put in. `wrong` adds what a mistake costs.
function pumpLine(cc, { wrong = false } = {}) {
  const v = vehicle();
  if (v?.kind === 'ev' || S.mode === 'bicycle' || onFoot()) return null;
  const a = pumpAdvice(cc, v?.kind || 'petrol', v?.grade);
  if (!a) return null;
  const parts = [t(v ? (a.kind === 'diesel' ? 'pumpDiesel' : 'pumpPetrol') : 'pumpBoth', { yours: a.yours, other: a.other })];
  if (a.labelled) parts.push(t(a.kind === 'diesel' ? 'pumpLabelDiesel' : 'pumpLabelPetrol'));
  if (a.note) parts.push(t(`pumpNote_${a.note}`));
  if (wrong) parts.push(t('pumpWrong'));
  return parts.join(' ');
}

// The usual limits there, where a source lists them: checked by hand first
// (countries.js), then Wikipedia's table (road-rules.js), with what it has.
function limitsLine(cc) {
  const l = limitsFor(cc);
  if (l) return t('countryLimits', { town: l[0], out: l[1], fast: l[2], unit: usesMph(cc) ? 'mph' : t('kmhShort') });
  const w = roadLimitsFor(cc);
  if (!w || usesMph(cc)) return null;
  const parts = [['limTown', w[0]], ['limOut', w[1]], ['limFast', w[2]]].filter(([, v]) => v).map(([k, v]) => t(k, { v }));
  return parts.length ? t('countryLimitsSome', { list: parts.join(', '), unit: t('kmhShort') }) : null;
}

// The legal alcohol limit there.
function alcoholLine(cc) {
  const a = alcoholFor(cc);
  if (a == null) return null;
  if (a === 'banned') return t('alcoholBanned');
  if (a === '0') return t('alcoholZero');
  return t('alcoholLimit', { pct: a.replace(/^\./, '0.') });
}

// What must be in the car there.
function kitLine(cc) {
  const kit = kitFor(cc);
  return kit ? t('kitLine', { items: kit.map((k) => t(`kit_${k}`)).join(', ') }) : null;
}

// Winter tyres, in (or coming up to) the season there.
function winterLine(cc, ms = Date.now()) {
  const w = winterNow(cc, ms);
  if (!w) return null;
  const day = (md) => { const [m, d] = md.split('-').map(Number); return new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m - 1, d))); };
  return t(`winter_${w.when}`, w.from ? { from: day(w.from), to: day(w.to) } : {});
}

// On the plan for a drive that ends abroad (not over one of Malaysia's own
// borders, whose row says it all already): the time, the money, who to call,
// the usual limits, and a few words.
function renderPlanCountry(route) {
  const row = $('plan-country');
  const cc = S.dest?.country && /^[A-Z]{2}$/.test(S.dest.country) && S.dest.country !== homeCc() ? S.dest.country : null;
  const viaOwnBorder = cc && S.borders?.routeId === route?.id && (S.borders.list || []).some((x) => x.into === cc);
  if (!route || onFoot() || !cc || viaOwnBorder) { row.hidden = true; return; }
  row.hidden = false;
  S.planCountry = cc;
  $('plan-country-icon').innerHTML = UI.flag;
  $('plan-country-title').textContent = t('countryTitle', { country: countryName(cc) });
  $('plan-country-detail').textContent = [clockLine(cc, S.dest.lng), weekLine(cc), sosLine(cc), limitsLine(cc), pumpLine(cc, { wrong: true })].filter(Boolean).join(' ');
  const fx = moneyLine(cc);
  $('plan-country-fx').hidden = !fx;
  $('plan-country-fx').textContent = fx || '';
  renderAdvice(cc);
  // Getting around there: the ride apps, motorbike taxis and minibuses.
  const apps = rideAppsFor(cc);
  const local = localRidesFor(cc) || [];
  const rides = [apps ? t('ridesApps', { apps: apps.join(', ') }) : '', ...local.map((k) => t(`localRide_${k}`))].filter(Boolean).join(' ');
  $('plan-country-rides').hidden = !rides;
  $('plan-country-rides').textContent = rides;
  const uber = uberLink(S.dest, cc);
  $('plan-country-uber').hidden = !uber;
  if (uber) { $('plan-country-uber').href = uber; $('plan-country-uber').textContent = t('uberGo'); }
  renderPhrases(cc, 'plan-country');
}

// Its weekend where it isn't Saturday and Sunday, today in its own calendar,
// and shops shutting at prayer times (local-ways.js).
function weekLine(cc) {
  const lang = getLang();
  const parts = [];
  const days = weekendOf(cc);
  if (days) {
    const day = (d) => new Intl.DateTimeFormat(localeOf(lang), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + d)));
    parts.push(t(days.length === 1 ? 'weekendOne' : 'weekendTwo', { a: day(days[0]), b: day(days[1] ?? days[0]) }));
  }
  const cal = calendarOf(cc);
  if (cal) {
    try {
      const date = new Intl.DateTimeFormat(localeOf(lang), { calendar: cal, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
      parts.push(t('calendarToday', { date }));
    } catch { /* the phone doesn't have that calendar */ }
  }
  if (PRAYER_SHUT.has(cc)) parts.push(t('prayerShut'));
  return parts.join(' ') || null;
}

// The UK government's travel advice for there (travel-advice.js): how strongly
// it warns, when it changed, and a link to read it all.
function renderAdvice(cc) {
  const line = $('plan-country-advice');
  const link = $('plan-country-advice-link');
  const page = advicePage(cc);
  const got = S.advice?.cc === cc ? S.advice : null;
  if (page && !got) {
    S.advice = { cc, state: 'loading' };
    loadAdvice(cc).then((advice) => { S.advice = { cc, state: 'ready', advice }; }).catch(() => { S.advice = { cc, state: 'error' }; })
      .finally(() => { if (S.view === 'preview' && S.planCountry === cc) renderAdvice(cc); });
  }
  const advice = got?.advice;
  line.hidden = !advice;
  link.hidden = !page;
  if (page) { link.href = page; link.textContent = t('adviceRead'); }
  if (!advice) return;
  const date = new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${advice.updated}T00:00:00Z`));
  line.textContent = t('adviceLine', { level: t(`advice_${advice.level}`), date });
  line.classList.toggle('is-warn', advice.level !== 'none');
}

// What the law in a country changes for you, as lines: camera warnings
// (camera-law.js), what must be in the car, alcohol, winter tyres
// (road-rules.js), and with `limits` the usual speed limits.
function lawLines(cc, { limits = false, route = null } = {}) {
  const lines = [];
  // Makkah: who may go in, and the permit in the weeks of Hajj.
  if (route?.coords && holyOnRoute(route.coords).some((h) => h.cc === cc)) {
    lines.push(t('makkahWho'));
    if (hajjSeason()) lines.push(t('makkahHajj'));
  }
  // Low-emission zones and number-plate days on the way (zones.js), and
  // Italy's camera-watched town centres.
  if (route && !onFoot() && S.mode !== 'bicycle') {
    for (const { zone, s } of route.zones || []) {
      if (countryAtS(route.countries, s) !== cc) continue;
      lines.push(t('lezLine', { name: zone.name || t('lezUnnamed') }) + (LEZ_NEEDS[cc] ? ` ${t(`lezNeed_${LEZ_NEEDS[cc]}`)}` : ''));
    }
    for (const city of platesOnRoute(route)) if (city.cc === cc) lines.push(t(`plates_${city.rule}`, { city: city.name }));
    if (cc === 'IT') lines.push(t('ztlLine'));
  }
  const cams = cameraLaw(cc);
  if (cams && S.settings.speedCameras && !(cams === 'driver' && S.passenger)) lines.push(t(`camLaw_${cams}`));
  if (onFoot() || S.mode === 'transit') return lines;
  if (limits) lines.push(limitsLine(cc));
  if (S.mode !== 'bicycle') lines.push(alcoholLine(cc), S.mode === 'car' ? kitLine(cc) : null, winterLine(cc));
  return lines.filter(Boolean);
}

// The law in each country the route goes through, where it changes what
// Pintu does or what you need. The countries are found once per route.
function renderPlanLaws(route) {
  const row = $('plan-laws');
  if (!route || onFoot()) { row.hidden = true; return; }
  if (!route.countries) {
    row.hidden = true;
    routeCountries(route).then(() => {
      if (S.view !== 'preview' || S.routes[S.selected] !== route) return;
      renderPlanLaws(route);
      renderPlanTollsAbroad(route);
      renderPlanDust(route);
      renderPlanUnpaved(route);
      renderPlanAlerts(route);
    });
    return;
  }
  if (route.zones === undefined && !onFoot()) {
    route.zones = [];
    if (route.countries.some((c) => LEZ_COUNTRIES.has(c.cc)))
    overpassAlong(route, lezQuery, { padM: 300 }).then(({ elements }) => {
      route.zones = lezOnRoute(route, parseZones({ elements }));
      if (route.zones.length && S.view === 'preview' && S.routes[S.selected] === route) renderPlanLaws(route);
    }).catch(() => {});
  }
  const own = homeCc();
  const each = [...new Set(route.countries.map((c) => c.cc))]
    .map((cc) => [cc, lawLines(cc, { route, limits: cc !== own && !(!$('plan-country').hidden && S.planCountry === cc) })])
    .filter(([cc, lines]) => lines.length && (cc !== own || cameraLaw(cc)));
  row.hidden = !each.length;
  if (row.hidden) return;
  $('plan-laws-icon').innerHTML = UI.flag;
  $('plan-laws-title').textContent = t('lawsTitle');
  $('plan-laws-list').replaceChildren(...each.map(([cc, lines]) => {
    const li = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = `${countryName(cc)}: `;
    li.append(name, lines.join(' '));
    return li;
  }));
}

// Long stretches with no fuel station mapped (fuel-gaps.js), asked once per
// route for a long drive. Null while asking, or if part of the road couldn't
// be asked about: then nothing is said, rather than a gap that isn't one.
const needsFuel = () => (S.mode === 'car' || S.mode === 'motorcycle') && vehicle()?.kind !== 'ev';
function loadFuelGaps(route) {
  if (!route?.coords || route.length < FUEL_GAP_FROM_M || route.fuelGaps !== undefined || !needsFuel()) return Promise.resolve(route?.fuelGaps ?? null);
  route.fuelGaps = null;
  route.fuelGapsJob ||= overpassAlong(route, fuelQuery, { padM: FUEL_PAD_M }).then(({ elements, failed }) => {
    route.fuelGaps = failed ? null : fuelGaps(fuelOnRoute(route, parseFuel(elements)), route.length);
    return route.fuelGaps;
  }).catch(() => null);
  return route.fuelGapsJob;
}

const kmAlong = (m) => `${Math.round(m / 1000)} km`;
const gapText = (g) => {
  const km = kmAlong(g.toS - g.fromS);
  if (!g.after) return t('fuelGapStart', { km });
  const where = { km, name: g.after.name || t('fuelStation'), at: kmAlong(g.after.along) };
  return t(g.toEnd ? 'fuelGapEnd' : 'fuelGapAfter', where);
};

function renderPlanFuelGap(route) {
  const row = $('plan-fuelgap');
  const gaps = route && !onFoot() && needsFuel() ? route.fuelGaps : null;
  if (route && gaps === undefined && needsFuel() && route.length >= FUEL_GAP_FROM_M) {
    loadFuelGaps(route).then(() => { if (S.view === 'preview' && S.routes[S.selected] === route) renderPlanFuelGap(route); });
  }
  row.hidden = !gaps?.length;
  if (row.hidden) return;
  $('plan-fuelgap-icon').innerHTML = UI.fuel;
  const longest = Math.max(...gaps.map((g) => g.toS - g.fromS));
  $('plan-fuelgap-title').textContent = t('fuelGapTitle', { km: kmAlong(longest) });
  $('plan-fuelgap-list').replaceChildren(...gaps.slice(0, 4).map((g) => {
    const li = document.createElement('li');
    li.textContent = gapText(g);
    return li;
  }));
}

// On the drive: the last station before a long way without one, once each.
function sayFuelGap(st) {
  if (!needsFuel() || S.passenger) return;
  if (S.route.fuelGaps === undefined) loadFuelGaps(S.route);
  const near = gapAhead(S.route.fuelGaps, st.s);
  if (!near) return;
  const key = `gap:${S.route.id}:${Math.round(near.gap.fromS)}`;
  if (S.featuresSaid.has(key) || voice.busy()) return;
  S.featuresSaid.add(key);
  const km = kmAlong(near.gap.toS - near.gap.fromS);
  const words = near.gap.after
    ? t('fuelLastSay', { km, name: near.gap.after.name || t('fuelStation'), distance: sayDistance(Math.max(near.ahead, 50), getLang()) })
    : t('fuelNoneSay', { km });
  toast(words, 8000);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) speakText(words, { wait: voice.WAIT_NORMAL_MS });
}

// Tolls on the road abroad: how many, and how they're paid where the map
// says. Touch 'n Go is Malaysia's.
// And roads abroad you can't pay for at a booth (tolls-abroad.js): a vignette
// to buy before, or a toll taken electronically; with a way round the tolls.
function renderPlanTollsAbroad(route) {
  const row = $('plan-tollsabroad');
  const on = route && S.along?.state === 'ready' ? S.along.byRoute.get(route.id) : null;
  const plazas = (on?.plazas || []).filter((p) => abroadAt(p.lng, p.lat));
  const driving = S.mode === 'car' || S.mode === 'motorcycle';
  const ahead = route && driving ? payAhead((route.countries || []).map((c) => c.cc), { hasToll: route.hasToll, home: homeCc() }) : [];
  row.hidden = (!plazas.length && !ahead.length) || onFoot();
  if (row.hidden) return;
  $('plan-tollsabroad-icon').innerHTML = UI.toll;
  $('plan-tollsabroad-title').textContent = plazas.length ? t(plazas.length === 1 ? 'tollsAbroadOne' : 'tollsAbroadTitle', { n: plazas.length }) : t('tollsAbroadRoads');
  const ways = [...new Set(plazas.flatMap((p) => p.pay || []))].map((w) => t(`pay_${w}`)).filter((w) => !/^pay_/.test(w));
  const parts = [];
  if (ways.length) parts.push(t('tollsAbroadPay', { ways: ways.join(', ') }));
  if (plazas.some((p) => p.gantry)) parts.push(t('tollsAbroadGantry'));
  if (homeCc() === 'MY' && plazas.length) parts.push(t('tollsAbroadTng'));
  $('plan-tollsabroad-detail').textContent = parts.join(' ');
  const list = $('plan-tollsabroad-list');
  list.hidden = !ahead.length;
  list.replaceChildren(...ahead.map((a) => {
    const li = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = `${countryName(a.cc)}: `;
    li.append(name, t(a.kind === 'vignette' ? `vignette_${a.how}` : `noBooth_${a.how}`));
    return li;
  }));
  // A way round them: the same as the toll-free choice above.
  const avoid = $('plan-tollsabroad-avoid');
  avoid.hidden = !route.hasToll || S.avoidTolls || S.mode !== 'car';
  avoid.textContent = t('tollsAvoidGo');
}

/* ---------- The route's map, saved now ---------- */

// A long route's map, saved before you go (on Wi-Fi, say): for abroad, where
// it isn't saved by itself on the phone's data.
const SAVE_NOW_FROM_M = 50000;
function renderPlanSaveMap(route) {
  const row = $('plan-savemap');
  const show = route && !onFoot() && S.mode !== 'transit' && route.length >= SAVE_NOW_FROM_M && !!(mapView?.tileUrl() || CONFIG.poiTiles);
  row.hidden = !show;
  if (!show) return;
  $('plan-savemap-icon').innerHTML = UI.download;
  $('plan-savemap-title').textContent = t('saveNowTitle');
  const job = S.saveNow?.routeId === route.id ? S.saveNow : null;
  const go = $('plan-savemap-go');
  if (!job) {
    $('plan-savemap-detail').textContent = t('saveNowDetail');
    go.hidden = false;
    go.textContent = t('saveNowGo');
  } else if (job.done) {
    $('plan-savemap-detail').textContent = t(job.failed ? 'saveNowPart' : 'saveNowDone', { n: job.saved, mb: Math.max(1, Math.round(job.bytes / 1048576)) });
    go.hidden = !job.failed;
    go.textContent = t('saveNowGo');
  } else {
    $('plan-savemap-detail').textContent = t('saveNowBusy', { n: job.saved, of: job.of });
    go.hidden = true;
  }
}
function saveMapNow() {
  const route = S.routes[S.selected];
  const template = mapView?.tileUrl() || CONFIG.poiTiles;
  if (!route || !template) return;
  S.saveNowCtrl?.abort();
  const ctrl = new AbortController();
  S.saveNowCtrl = ctrl;
  const job = { routeId: route.id, saved: 0, of: 0, bytes: 0 };
  S.saveNow = job;
  renderPlanSaveMap(route);
  saveRouteMap(route, template, {
    signal: ctrl.signal,
    onTile: (r) => { Object.assign(job, r); if (S.view === 'preview') renderPlanSaveMap(S.routes[S.selected]); },
  }).then((r) => {
    Object.assign(job, { saved: r.saved, bytes: r.bytes, done: true, failed: r.stopped || r.saved < r.tiles });
    if (r.saved) save('mapSaved', { at: Date.now(), tiles: r.saved, bytes: r.bytes });
    if (S.view === 'preview') renderPlanSaveMap(S.routes[S.selected]);
  }).catch(() => {});
}

// Over a border where traffic keeps to the other side of the road (Laos,
// Cambodia, Myanmar; see sides.js): on the plan, worked out once per route.
function renderPlanSide(route) {
  const row = $('plan-side');
  if (!route || onFoot() || S.mode === 'transit') { row.hidden = true; return; }
  if (!route.sides) {
    row.hidden = true;
    if (!route.sidesAsked) {
      route.sidesAsked = true;
      findSides(route).then((spans) => {
        if (!spans || S.view !== 'preview' || S.routes[S.selected]?.id !== route.id) return;
        renderPlanSide(route);
        if (newDriver()) renderRoutes();
      });
    }
    return;
  }
  const right = route.sides.find((x) => x.side === 'right');
  row.hidden = !right;
  if (!right) return;
  $('plan-side-icon').innerHTML = UI.card;
  $('plan-side-title').textContent = t('sideRightTitle');
  const back = route.sides.find((x) => x.side === 'left' && x.from > right.from);
  $('plan-side-detail').textContent = [t('sideRightDetail', { at: fmtDistance(right.from) }), ...(back ? [t('sideBackLeft', { at: fmtDistance(back.from) })] : [])].join(' ');
}

// While driving: about 20 km before the side changes, and as it does.
function saySide(st) {
  if (S.settings.voiceLevel === 'off' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || !S.route || onFoot()) return;
  const route = S.route;
  if (!route.sides) { if (!route.sidesAsked) { route.sidesAsked = true; findSides(route).catch(() => {}); } return; }
  const near = sideAhead(route, st.s);
  if (!near || st.distanceToNext < 400) return;
  S.sideSaid ??= new Set();
  const key = `${route.id}:${near.change.s}:${near.kind}`;
  if (S.sideSaid.has(key)) return;
  S.sideSaid.add(key);
  const side = near.change.side === 'right' ? 'Right' : 'Left';
  const text = near.kind === 'before'
    ? t(`sideSay${side}Before`, { distance: sayDistance(near.ahead, getLang()) })
    : t(`sideSay${side}Now`);
  speakText(text, { wait: voice.WAIT_TURN_MS });
  toast(text, 8000);
}

function sayBorder(st) {
  if (S.settings.voiceLevel === 'off' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || !S.route) return;
  if (S.navBorders?.routeId !== S.route.id) { watchBorders(); return; }
  const near = borderAhead(S.navBorders.list, st.s);
  if (!near || st.distanceToNext < 400) return;
  const key = `${near.crossing.s}:${near.kind}`;
  if (S.navBorders.said.has(key)) return;
  S.navBorders.said.add(key);
  const lang = getLang();
  const { border, into } = near.crossing;
  const info = COUNTRIES[into];
  const country = t(`country_${into}`);
  const text = near.kind === 'before'
    ? t('borderSay', { country, name: border.name, distance: sayDistance(near.ahead, lang) })
    : `${t('borderWelcome', { country, police: info.police })}${RULES[into] ? ` ${t(`speedSay_${into}`)}` : ''}`;
  speakText(text, { wait: voice.WAIT_TURN_MS });
}

// A long drive: flying instead, when door to door it's clearly quicker.
const FLY_DRIVE_S = 8 * 3600;
function renderPlanFly(route) {
  const row = $('plan-fly');
  const end = routeEnd();
  if (!route || onFoot() || S.stops.length || withTraffic(route) < FLY_DRIVE_S || !end) { row.hidden = true; return; }
  if (S.planFly?.routeId !== route.id) {
    S.planFly = { routeId: route.id, fly: null };
    row.hidden = true;
    flyWay(S.routeFrom, end).then((fly) => {
      if (S.planFly?.routeId !== route.id) return;
      S.planFly.fly = fly;
      if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) renderPlanFly(route);
    });
    return;
  }
  const fly = S.planFly.fly;
  const drive = withTraffic(route);
  row.hidden = !fly || fly.door > drive * 0.75;
  if (row.hidden) return;
  const lang = getLang();
  $('plan-fly-icon').innerHTML = UI.plane;
  $('plan-fly-title').textContent = t('planFlyTitle', { from: fly.from.code, to: fly.to.code });
  $('plan-fly-detail').textContent = t('planFlyDetail', { door: fmtDuration(rough(fly.door), lang), drive: fmtDuration(rough(drive), lang) });
  $('plan-fly-go').textContent = t('seaDriveAirport', { code: fly.from.code });
  const find = $('plan-fly-find');
  find.href = fly.link;
  find.textContent = t('seaFlights');
}

// Haze: on an unhealthy day, the worst air along the way and where it ends,
// from DOE's readings as the user's IPU dashboard publishes them. Nothing said
// on a clear day, or when the readings are old or can't be had.
function hazeAdvice() {
  return driveMode() === 'car' && !onFoot() ? t('hazeCar') : t('hazeMask');
}
function renderPlanHaze(route) {
  const row = $('plan-haze');
  if (!route) { row.hidden = true; return; }
  if (S.haze?.routeId !== route.id) {
    S.haze = { routeId: route.id, state: 'loading' };
    row.hidden = true;
    airOn(route).then((stations) => {
      if (S.haze?.routeId !== route.id) return;
      S.haze = { routeId: route.id, state: 'ready', on: hazeOn(route, stations) };
      if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) renderPlanHaze(route);
    }).catch(() => { if (S.haze?.routeId === route.id) S.haze = { routeId: route.id, state: 'error' }; });
    return;
  }
  const on = S.haze.state === 'ready' ? S.haze.on : null;
  row.hidden = !on?.bad;
  if (!on?.bad) return;
  const lang = getLang();
  const worst = on.worst && on.worst.station.api >= (on.end?.api ?? 0) ? on.worst.station : on.end;
  const level = hazeBand(worst.api);
  row.classList.toggle('is-very', level === 'veryUnhealthy' || level === 'hazardous');
  $('plan-haze-icon').innerHTML = UI.haze;
  $('plan-haze-title').textContent = t(worst.abroad ? 'hazeTitleAbroad' : 'hazeTitle', { api: worst.api, band: t(`haze_${level}`), where: worst.name });
  const parts = [];
  if (on.inS != null && on.inS > 60) parts.push(t('hazeIn', { time: fmtDuration(on.inS, lang) }));
  if (on.end && on.end !== worst) parts.push(t('hazeEnd', { api: on.end.api, band: t(`haze_${hazeBand(on.end.api)}`) }));
  parts.push(hazeAdvice());
  $('plan-haze-detail').textContent = parts.join(' ');
  $('plan-haze-credit').textContent = t(worst.abroad ? 'hazeCreditAbroad' : 'hazeCredit', { clock: fmtClock(new Date(worst.at), lang) });
}

// The air along a route: Malaysia's stations, and beyond Malaysia, Singapore
// and Brunei, Open-Meteo's worked-out air at points along the road (air-abroad.js).
async function airOn(route) {
  const [home, away] = await Promise.allSettled([
    loadHaze(),
    keptCover().then((c) => airAbroad(airPoints(route, c), { name: (p) => (p.end ? S.dest?.name || t('hazeOnTheWay') : t('hazeOnTheWay')) })),
  ]);
  if (home.status === 'rejected' && away.status === 'rejected') throw home.reason;
  return [...(home.value || []), ...(away.value || [])];
}

// The air along the route you're on: what the preview found, or asked for now.
function watchHaze() {
  const route = S.route;
  if (!route) return;
  S.navHaze = { routeId: route.id, on: S.haze?.routeId === route.id && S.haze.state === 'ready' ? S.haze.on : null, said: new Set() };
  if (S.navHaze.on) return;
  airOn(route).then((stations) => { if (S.navHaze?.routeId === route.id) S.navHaze.on = hazeOn(route, stations); }).catch(() => {});
}

// While driving: unhealthy air coming up, said once for each place.
function sayHaze(st) {
  if (S.settings.voiceLevel !== 'full' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || !S.route) return;
  if (S.navHaze?.routeId !== S.route.id) { watchHaze(); return; }
  const near = hazeAhead(S.navHaze.on, st.s);
  if (!near || S.navHaze.said.has(near.station.id) || st.distanceToNext < 400) return;
  S.navHaze.said.add(near.station.id);
  const lang = getLang();
  speakText(t(near.station.abroad ? 'hazeSayAbroad' : 'hazeSay', { band: t(`haze_${hazeBand(near.station.api)}`).toLocaleLowerCase(lang), api: near.station.api, advice: hazeAdvice() }), { wait: voice.WAIT_TURN_MS });
}

// Thunderstorms: when the next is due where the hike goes highest, and so
// whether to go up at all, or when to start down.
function renderPlanStorm(route) {
  const row = $('plan-storm');
  if (!hiking() || !route) { row.hidden = true; return; }
  const had = S.storm?.routeId === route.id ? S.storm : null;
  if (!had) {
    S.storm = { routeId: route.id, state: 'loading' };
    row.hidden = true;
    const profile = profileOf(route);
    const top = profile ? pointAt(route, profileStats(profile).topAt) : route.coords.at(-1);
    fetchStorm(top[1], top[0]).then((stormAt) => {
      if (S.storm?.routeId !== route.id) return;
      S.storm = { routeId: route.id, state: 'ready', stormAt };
      if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) renderPlanStorm(route);
    }).catch(() => {
      // No forecast: nothing said, rather than a clear sky.
      if (S.storm?.routeId === route.id) S.storm = { routeId: route.id, state: 'error' };
    });
    return;
  }
  const profile = profileOf(route);
  const advice = had.state === 'ready'
    ? stormAdvice({ now: Date.now(), stormAt: had.stormAt, up: withTraffic(route), down: downSeconds(profile) ?? route.time })
    : null;
  row.hidden = !advice;
  if (!advice) return;
  const clock = (ms) => fmtClock(new Date(ms), getLang());
  const key = { before: 'stormBefore', turn: 'stormTurn', down: 'stormDown', after: 'stormAfter' }[advice.kind];
  const words = { storm: clock(advice.stormAt), leave: advice.leaveBy ? clock(advice.leaveBy) : '' };
  $('plan-storm-title').textContent = t(key, words);
  $('plan-storm-detail').textContent = t(`${key}Detail`, words);
  row.classList.toggle('is-danger', advice.kind !== 'after');
}

// While hiking, the next storm where you are, looked up now and then.
function checkHereStorm(fix) {
  if (!hiking() || !fix || Date.now() - (S.stormHereAt || 0) < 10 * 60000) return;
  S.stormHereAt = Date.now();
  fetchStorm(fix.lat, fix.lng).then((stormAt) => {
    S.stormHere = stormAt && stormAt - Date.now() < 6 * 3600000 ? stormAt : null;
    renderHiking();
  }).catch(() => { /* nothing said */ });
}

// A profile as a small picture: the ground under the line shaded, the top
// marked, and, on the way, how far along you are.
function drawProfile(box, profile, key, { w, h }) {
  if (box.dataset.key === `${key}|${w}`) return;
  box.dataset.key = `${key}|${w}`;
  const shape = profileShape(profile, w, h);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const el = (name, attrs) => {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const clip = `pc-${box.id}`;
  const done = el('clipPath', { id: clip });
  done.append(el('rect', { class: 'profile-done-box', x: 0, y: 0, width: 0, height: h }));
  svg.append(
    done,
    el('path', { class: 'profile-ground', d: shape.area }),
    el('path', { class: 'profile-ground profile-done', d: shape.area, 'clip-path': `url(#${clip})` }),
    el('path', { class: 'profile-line', d: shape.line, 'vector-effect': 'non-scaling-stroke' }),
    el('circle', { class: 'profile-here', cx: -10, cy: -10, r: 4, hidden: '' }),
  );
  const labels = document.createElement('div');
  labels.className = 'profile-labels';
  const hi = document.createElement('span');
  hi.textContent = `${metres(shape.hi)} m`;
  const lo = document.createElement('span');
  lo.textContent = `${metres(shape.lo)} m`;
  labels.append(hi, lo);
  box.replaceChildren(svg, labels);
  box._shape = shape;
}

// How far along the profile you are, shaded behind you.
function markProfile(box, s, height) {
  const shape = box._shape;
  if (!shape) return;
  const x = shape.x(s);
  box.querySelector('.profile-done-box')?.setAttribute('width', String(x));
  const dot = box.querySelector('.profile-here');
  if (!dot) return;
  dot.removeAttribute('hidden');
  dot.setAttribute('cx', String(x));
  dot.setAttribute('cy', String(shape.y(height)));
}

// While hiking somewhere: how high you are, the climbing left, and where you
// are on the climb.
function renderNavHeight(st) {
  const route = S.route;
  const profile = hiking() ? profileOf(route) : null;
  const on = hiking() && (profile || S.hikeHeight);
  $('nav-height').hidden = !on;
  $('nav-profile').hidden = !profile;
  if (!on) return;
  const s = st?.s ?? 0;
  const onRoute = st?.onRoute !== false;
  // On the route, its own heights, which don't jump about as the GPS's do.
  const h = profile && onRoute ? heightAt(profile, s) : S.hikeHeight?.m;
  $('nav-height-m').textContent = h != null ? `${metres(h)} m` : '–';
  const left = profile ? climbLeft(profile, s) : null;
  $('nav-height-left').textContent = left >= 5 ? t('heightLeft', { up: metres(left) }) : '';
  if (profile) {
    drawProfile($('nav-profile'), profile, route.id, { w: 320, h: 40 });
    markProfile($('nav-profile'), s, heightAt(profile, s));
  }
}

function renderTransitBtn() {
  const b = $('btn-transit');
  b.classList.toggle('is-on', !!S.settings.transit);
  b.setAttribute('aria-pressed', String(!!S.settings.transit));
}

function toggleTransit() {
  setSetting('transit', !S.settings.transit);
  renderTransitBtn();
  S.transitToldNone = false;
  if (!S.settings.transit) toast(t('transitOff'));
  else toast(t((mapView?.zoom() ?? 0) < TRANSIT_MIN_ZOOM ? 'transitOnZoom' : 'transitOn'), 6000);
  syncTransit();
}

function syncTransit() {
  const on = transitShown();
  if (on && !S.transit) { loadTransitData(); return; }
  if (S.transit) {
    mapView?.setTransit(on, mapView.transitData === S.transit.features ? null : S.transit.features);
    if (mapView) mapView.transitData = S.transit.features;
  }
  clearInterval(S.transitTimer);
  S.transitTimer = null;
  if (on && S.transit) {
    S.transitTimer = setInterval(transitTick, 2000);
    renderVehicles();
    transitTick();
  }
}

function loadTransitData() {
  if (S.transitLoading) return;
  S.transitLoading = true;
  loadTransit().then((data) => {
    S.transit = {
      data,
      features: { lines: lineFeatures(data), stations: stationFeatures(data) },
      live: new LiveTransit({ feeds: data.feeds, onUpdate: renderVehicles }),
    };
    syncTransit();
  }).catch(() => {
    if (transitShown()) toast(t('transitFailed'));
  }).finally(() => { S.transitLoading = false; });
}

function transitTick() {
  if (!transitShown() || document.hidden || !S.transit || !mapView) return;
  const box = mapView.viewBox(), zoom = mapView.zoom();
  // Somewhere with no live feed at all: said once.
  if (zoom >= TRANSIT_MIN_ZOOM && box && !S.transit.live.inView(box).length && !S.transitToldNone) {
    S.transitToldNone = true;
    toast(t('transitNone'));
  }
  S.transit.live.poll(box, zoom);
}

function renderVehicles() {
  if (!S.transit) return;
  // The bus layer on: every bus and train. Off, with a stop's board or a bus to
  // wait for: only the buses that one's about.
  const only = !transitShown() && S.stopBuses ? [...S.stopBuses.values()].map((x) => x.v) : null;
  mapView?.setVehiclesOnly(!!only);
  mapView?.setTransitVehicles(vehicleFeatures(only || S.transit.live.vehicles()));
  if (S.deps && S.overlay === 'placecard') drawDepartures();
  if (S.ride && S.overlay === 'ride') renderRide();
}

/* ---------- The real bus ---------- */

// The live feeds around a stop, asked for even with the bus layer off (as
// often as the portal allows, like the layer). Then the next bus of each line.
function busesFor(stop, lines) {
  if (!stop || !lines.length) return new Map();
  if (!S.transit) {
    loadTransitData();
    return new Map();
  }
  const box = [stop.lng - 0.1, stop.lat - 0.1, stop.lng + 0.1, stop.lat + 0.1];
  if (!document.hidden) S.transit.live.poll(box, 14);
  return nextBuses(stop, lines, S.transit.live.vehicles());
}

function setStopBuses(found) {
  const was = S.stopBuses;
  const key = (m) => [...(m?.values() || [])].map((x) => `${x.v.feed.id}:${x.v.id}:${x.v.at}`).join('|');
  S.stopBuses = found?.size ? found : null;
  if (key(was) !== key(S.stopBuses)) {
    const only = !transitShown() && S.stopBuses ? [...S.stopBuses.values()].map((x) => x.v) : null;
    mapView?.setVehiclesOnly(!!only);
    if (only || !transitShown()) mapView?.setTransitVehicles(vehicleFeatures(only || []));
  }
}

function clearStopBuses() {
  if (!S.stopBuses) return;
  S.stopBuses = null;
  mapView?.setVehiclesOnly(false);
  if (S.transit && transitShown()) mapView?.setTransitVehicles(vehicleFeatures(S.transit.live.vehicles()));
}

// "The real bus: 1.2 km away, about 5 min", or where it was if that's a while ago.
function busLine(found) {
  const distance = fmtDistance(found.road);
  if (found.here) return t('busHere');
  if (found.old) return t('busSeen', { distance, min: Math.round((Date.now() - found.v.at) / 60000) });
  return t('busAway', { distance, min: found.min });
}

// The stop and the bus, both on screen.
function showBus(stop, found) {
  if (!mapView || !found) return;
  const a = [stop.lng, stop.lat], b = [found.v.lng, found.v.lat];
  mapView.fit([[a, b]], { top: 110, bottom: (document.querySelector('.sheet:not([hidden])')?.offsetHeight || 300) + 30, left: 60, right: 60 });
}

// What a tapped bus or train is, and how fresh its position is.
function onTransitTap({ feed, id }) {
  const v = S.transit?.live.vehicles().find((x) => x.feed.id === feed && x.id === id);
  if (!v) return;
  const r = routeOf(v, v.feed);
  const train = v.feed.kind === 'train';
  const what = r.number ? t(train ? 'vehTrain' : 'vehBus', { number: r.number }) : t(train ? 'vehTrainNone' : 'vehBusNone');
  const secs = Math.max(0, Math.round((Date.now() - v.at) / 1000));
  const ago = secs < 90 ? t('vehAgoSec', { n: Math.max(5, Math.round(secs / 5) * 5) }) : t('vehAgoMin', { n: Math.round(secs / 60) });
  const name = r.name && r.name !== r.number ? r.name : '';
  toast(t(name ? 'vehSay' : 'vehSayNoName', { what, op: v.feed.name, name, ago }), 6000);
}

function render() {
  const { view, overlay } = S;
  $('idle').hidden = view !== 'idle' || IDLE_SHEETS.has(overlay) || overlay === 'area-pick' || overlay === 'photoview' || overlay === 'pointback';
  $('explore').hidden = overlay !== 'explore';
  $('placecard').hidden = overlay !== 'placecard';
  $('foodspin').hidden = overlay !== 'foodspin';
  $('foodroom').hidden = overlay !== 'foodroom';
  $('foodpass').hidden = overlay !== 'foodpass';
  $('car').hidden = overlay !== 'car';
  mapView?.setCarPin(view === 'idle' ? savedCar() : null);
  $('hud').hidden = view !== 'idle' || overlay === 'area-pick' || overlay === 'photoview' || overlay === 'pointback';
  $('scrim').hidden = !(view === 'idle' || view === 'nav');
  $('search').hidden = !((view === 'search' && overlay !== 'pickmap') || overlay === 'stopsearch' || overlay === 'endsearch');
  // The stops panel takes the same space, so there's no need to draw both.
  $('preview').hidden = view !== 'preview' || overlay === 'pickmap' || overlay === 'stops' || overlay === 'camview' || overlay === 'photoview' || overlay === 'ride';
  $('map-pick').hidden = overlay !== 'pickmap';
  $('area-pick').hidden = overlay !== 'area-pick';
  $('steps').hidden = overlay !== 'steps';
  $('weather').hidden = overlay !== 'weather';
  $('camview').hidden = overlay !== 'camview';
  $('photoview').hidden = overlay !== 'photoview';
  $('pointback').hidden = overlay !== 'pointback';
  $('ride').hidden = overlay !== 'ride';
  $('mall').hidden = overlay !== 'mall';
  $('hudmode').hidden = overlay !== 'hudmode';
  $('nav').hidden = view !== 'nav';
  $('arrival').hidden = view !== 'arrival' || overlay === 'pickmap' || overlay === 'fixmap';
  $('settings').hidden = overlay !== 'settings';
  $('sos').hidden = overlay !== 'sos';
  $('breakdown').hidden = overlay !== 'breakdown';
  $('fixmap').hidden = overlay !== 'fixmap';
  $('plates').hidden = overlay !== 'plates';
  $('quiz').hidden = overlay !== 'quiz';
  $('homeway').hidden = overlay !== 'homeway';
  $('vehicle').hidden = overlay !== 'vehicle';
  $('summary').hidden = overlay !== 'summary';
  $('wrapped').hidden = overlay !== 'wrapped';
  $('clips').hidden = overlay !== 'clips';
  $('kampung').hidden = overlay !== 'kampung';
  $('guardwatch').hidden = overlay !== 'guardwatch';
  $('crash').hidden = !S.crash;
  $('report-sheet').hidden = overlay !== 'roadreport';
  $('together').hidden = overlay !== 'together';
  $('convoy-join').hidden = overlay !== 'convoyjoin';
  $('name-sheet').hidden = overlay !== 'name';
  $('watch').hidden = overlay !== 'watch';
  $('hikewatch').hidden = overlay !== 'hikewatch';
  $('stops').hidden = overlay !== 'stops';
  renderHiking();
  renderMapExtras();
  observeBottom();
}

function pushHistory(view, extra = {}) { history.pushState({ view, ...extra }, ''); }
function replaceHistory(view, extra = {}) { history.replaceState({ view, ...extra }, ''); }

function openOverlay(name) {
  S.overlay = name;
  pushHistory(S.view, { overlay: name });
  render();
}

addEventListener('popstate', (e) => {
  const st = e.state || { view: 'idle' };
  if (S.view === 'nav' && st.view !== 'nav') {
    S.overlay = null;
    pushHistory('nav');
    render();
    toast(t('backBlocked'));
    return;
  }
  const was = S.overlay;
  S.overlay = st.overlay || null;
  cancelEar();
  if (was === 'watch' && S.overlay !== 'watch') closeWatch();
  if (was === 'hikewatch' && S.overlay !== 'hikewatch') closeHikeWatch();
  if (was === 'convoyjoin') S.joining = null;
  if (was === 'name' && S.overlay !== 'name' && !S.afterBack) S.afterName = null;
  if (was === 'vehicle' && S.overlay !== 'vehicle') vehicleUI.close();
  if (was === 'stops' && S.overlay !== 'stopsearch') closeStopsPanel();
  if (was === 'stopsearch' && !S.overlay) closeStopsPanel();
  if (was === 'endsearch' || was === 'stopsearch') S.searchFor = null;
  if (was === 'hudmode') leaveFullscreen();
  if (was === 'mall') S.mallCtrl?.abort();
  if (was === 'area-pick') { clearInterval(S.areaTimer); S.areaTimer = null; }
  if (was === 'photoview' && S.overlay !== 'photoview') S.photoView = null;
  if (was === 'wrapped' && S.overlay !== 'wrapped') S.wrapped = null;
  if (was === 'clips' && S.overlay !== 'clips') closeClipPlayer();
  if (was === 'guardwatch' && S.overlay !== 'guardwatch') closeGuardWatch();
  if (was === 'pointback' && S.overlay !== 'pointback') closePointBack();
  if (was === 'ride' && S.overlay !== 'ride') endRide();
  if (was === 'sos') S.sosCtrl?.abort();
  if (was === 'explore' && S.overlay !== 'explore' && !['placecard', 'foodspin', 'foodroom', 'foodpass'].includes(S.overlay)) closeExplore();
  if (was === 'foodroom' && S.overlay !== 'foodroom') { clearInterval(S.roomTimer); S.room = null; }
  if (was === 'foodspin' && S.overlay !== 'foodspin') clearTimeout(S.spin?.timer);
  if (S.overlay === 'explore' && ['placecard', 'foodpass', 'foodroom'].includes(was) && S.exploreCat === 'food') { renderFoodTools(); if (S.nearby?.length) renderNearby(exploreCenter()); }
  if (was === 'placecard' && S.overlay !== 'placecard' && S.view === 'idle') mapView?.setDestination(null);
  if (was === 'placecard' && S.overlay !== 'placecard') stopDepartures();
  if (st.view === 'idle' && (S.view === 'preview' || S.view === 'search')) leaveDestination();
  // History can point at a trip that has already ended.
  const stale = (st.view === 'nav' && S.view !== 'nav') || (st.view === 'arrival' && S.view !== 'arrival') || (st.view === 'preview' && !S.dest);
  show(stale ? 'idle' : st.view);
  // Choosing on the map moved it. Put the route back in view.
  if (was === 'pickmap' && S.overlay !== 'pickmap' && S.view === 'preview') fitRoutes();
  if (was === 'pickmap' && S.overlay !== 'pickmap') S.pickFor = null;
  if (S.afterBack) {
    const next = S.afterBack;
    S.afterBack = null;
    next();
  }
});

// Whatever covers the bottom of the map decides where the map's own controls sit.
const bottomObserver = 'ResizeObserver' in window ? new ResizeObserver(() => updateBottomInset()) : null;
// Sheets slide up a little as they open, so they're measured again once in place:
// otherwise the map's credits end up just under the sheet's top edge.
addEventListener('animationend', (e) => { if (e.target?.classList?.contains('sheet')) updateBottomInset(); });
function observeBottom() {
  if (bottomObserver) {
    bottomObserver.disconnect();
    for (const id of ['preview', 'nav-bar', 'where', 'saved-row', 'car-pill', 'stops', 'steps', 'weather', 'explore', 'placecard', 'car', 'watch', 'hikewatch', 'guardwatch', 'hike-panel']) bottomObserver.observe($(id));
  }
  updateBottomInset();
}

function bottomElement() {
  if (S.overlay === 'stops') return $('stops');
  if (IDLE_SHEETS.has(S.overlay)) return $(S.overlay);
  if (S.overlay === 'steps') return $('steps');
  if (S.overlay === 'weather') return $('weather');
  if (S.overlay === 'ride') return $('ride');
  if (S.overlay === 'pickmap' || S.overlay === 'hudmode' || S.overlay === 'area-pick' || S.overlay === 'photoview' || S.overlay === 'pointback') return null;
  if (S.view === 'preview') return $('preview');
  if (S.view === 'nav') return $('nav-bar');
  if (S.view === 'idle' && hiking()) return $('hike-panel');
  if (S.view === 'idle') return savedCar() ? $('car-pill') : $('saved-row');
  return null;
}

function updateBottomInset() {
  const el = bottomElement();
  const landscape = matchMedia(LANDSCAPE).matches;
  let inset = 0;
  if (el && (!landscape || S.view === 'idle')) inset = Math.max(0, innerHeight - el.getBoundingClientRect().top);
  if (landscape && S.view !== 'idle') inset = 0;
  document.documentElement.style.setProperty('--bottom-inset', `${inset}px`);
  S.followPad = followPadding(inset, landscape);
  return inset;
}

function mapPadding() {
  if (S.carInsets) {
    const c = S.carInsets;
    return { top: c.top + 30, bottom: c.bottom + 30, left: c.left + 30, right: c.right + 30 };
  }
  const landscape = matchMedia(LANDSCAPE).matches;
  const pad = { top: 70, bottom: 40, left: 40, right: 40 };
  if (S.view === 'preview') {
    // In landscape the map's credits sit 66 px up on the right: route labels go above them.
    if (landscape) { pad.left = $('preview').offsetWidth + 30; pad.bottom = 92; }
    else pad.bottom = updateBottomInset() + 30;
    // Clear of the camera switch in the top corner, which may come once the cameras are found.
    if (S.settings.speedCameras && !onFoot()) pad.right = 92;
  }
  return pad;
}

function followPadding(inset, landscape) {
  const h = innerHeight;
  // On a car's screen: low in the part the car's cards leave clear, the road ahead above.
  if (S.carInsets) {
    const c = S.carInsets;
    const clear = Math.max(0, h - c.top - c.bottom);
    return { top: c.top + clear * 0.42, bottom: c.bottom, left: c.left, right: c.right };
  }
  if (landscape) return { top: h * 0.3, bottom: 0, left: Math.min(innerWidth * 0.5, 390), right: 0 };
  // Puts you in the lower part of the screen with the road ahead in view.
  return { top: h * 0.46, bottom: inset, left: 0, right: 0 };
}

/* ---------- Location ---------- */

function onGpsFix(fix) {
  S.lastFixAt = Date.now();
  if (S.settings.solat) prayers.update(fix.lat, fix.lng);
  if (!S.sim) receiveFix(fix);
  else S.realFix = fix;
}

function onGpsError(err) {
  if (err.code === 1) {
    S.gpsDenied = true;
    gps.stop();
    flushFixWaiters(null);
    if (S.view === 'nav') renderChips();
    else if (S.view !== 'preview') toast(t('gpsDenied'), 6000);
  }
}

function receiveFix(fix) {
  S.gpsDenied = false;
  S.fix = fix;
  if (!S.sim && Date.now() - (S.lastAtSaved || 0) > 60000) {
    S.lastAtSaved = Date.now();
    save('lastAt', { lng: +fix.lng.toFixed(4), lat: +fix.lat.toFixed(4) });
  }
  noteCountry(fix);
  if (!S.rainNear && S.view === 'idle') renderRainNear();
  // When the fix was taken, which is a little before it got here.
  const takenAt = performance.now() - (fix.lag || 0);
  if (S.view === 'nav' && !S.sim) S.driveLog?.add(fix);
  if (S.view === 'nav' && S.guidance) {
    onNavFix(fix, takenAt);
  } else {
    motion.offRoute(fix.lng, fix.lat, fix.heading, fix.motionSpeed ?? fix.speed ?? 0, takenAt);
  }
  if (S.wantCenter) {
    S.wantCenter = false;
    mapView?.centerOn(fix.lng, fix.lat);
  }
  if (S.view === 'preview' && S.start) renderActions();
  if (S.view === 'idle' && !hiking()) { refreshSavedEtas(); renderCarPill(); }
  // Out in the evening: the last train home, looked at now and then.
  if (S.view === 'idle' && !S.sim && Date.now() - (S.lastTrainLook || 0) > 5 * 60000) { S.lastTrainLook = Date.now(); checkLastTrain(); }
  if (hiking() && !S.sim) noteHike(fix);
  if (S.overlay === 'pointback') renderPointBack();
  if (S.overlay === 'ride') renderRide();
  flushFixWaiters(fix);
}

function flushFixWaiters(fix) {
  const waiters = S.fixWaiters;
  S.fixWaiters = [];
  for (const w of waiters) w(fix);
}

function waitForFix(ms = 15000) {
  if (S.fix && Date.now() - S.lastFixAt < 60000) return Promise.resolve(S.fix);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(S.fix), ms);
    S.fixWaiters.push((f) => { clearTimeout(timer); resolve(f); });
  });
}

async function startGpsIfAllowed() {
  try {
    const p = await navigator.permissions.query({ name: 'geolocation' });
    if (p.state === 'granted') { S.wantCenter = true; gps.start(); }
  } catch { /* the phone will ask when it's first needed */ }
}

/* ---------- The arrow and the camera: one frame at a time ---------- */

function frame(now) {
  requestAnimationFrame(frame);
  // Battery saver draws thirty frames a second instead of sixty.
  // Driving, a phone that can't keep up is given thirty steady frames a second.
  if (S.view === 'nav' && S.pace && !S.saving) S.pace.note(now - (S.lastRafAt || now));
  S.lastRafAt = now;
  if (!frameDue(now, S.lastFrameAt, S.saving || !!(S.view === 'nav' && S.pace?.slow))) return;
  const dt = Math.min(0.25, (now - S.lastFrameAt) / 1000);
  S.lastFrameAt = now;
  const pose = motion.frame(now);
  if (!pose || !mapView) return;

  // In the lane view, the car sits in its lane and turns into lane changes.
  const scene = S.view === 'nav' && S.settings.view3d && S.scene?.active ? S.scene : null;
  let { lng, lat, heading } = pose;
  if (scene && pose.s != null) {
    const off = scene.lateralAt(pose.s);
    const r = ((heading ?? 0) * Math.PI) / 180;
    lng += (Math.cos(r) * off) / (111320 * Math.cos((lat * Math.PI) / 180));
    lat -= (Math.sin(r) * off) / 110540;
    heading = (heading ?? 0) + scene.yawAt(pose.s);
  }

  const last = S.lastPose;
  const changed = !last || Math.abs(last.lng - lng) > 1e-7 || Math.abs(last.lat - lat) > 1e-7
    || (heading != null && Math.abs((last.heading ?? 0) - heading) > 0.05);
  if (changed) {
    mapView.setPuck(lng, lat, heading);
    S.lastPose = { lng, lat, heading };
  }
  let camMoved = false;
  if (S.view === 'nav') camMoved = navFrame({ ...pose, lng, lat, heading }, now, dt, changed, !!scene);
  if (changed || camMoved || S.carDirty) updateCar(lng, lat, heading);
  if (now - (S.carSentAt || 0) > 500) { S.carSentAt = now; renderCar(); }
}

function updateCar(lng, lat, heading) {
  S.carDirty = false;
  if (onFoot()) {
    mapView.setCarOn(false);
    return;
  }
  const look = S.looks[S.mode];
  const lane = S.cam.lane || 0;
  const lanePx = CAR_LANE_M / mapView.metresPerPixel(lat);
  mapView.setCarOn(S.settings.view3d);
  mapView.setCar({
    lng, lat, heading, body: look.body, color: look.color,
    theme: currentTheme(),
    lengthPx: CAR_PX + (lanePx - CAR_PX) * lane,
  });
}

function navFrame(pose, now, dt, moved, inLanes) {
  // Further out the faster a simulated drive goes, so the map can keep up.
  const speedUp = S.sim ? Math.max(0, Math.log2(S.sim.factor / 4)) * 0.65 : 0;
  // A paused simulated car is still on that road, so the view holds still.
  const speedNow = S.sim ? S.sim.roadSpeed : S.fix?.speed;
  const walking = onFoot();
  const targetZoom = walking ? 18.4 : inLanes ? laneZoom(speedNow) : zoomForSpeed(speedNow) - speedUp;
  // The lane view a little steeper than the ordinary 3D view, not so steep that
  // the road runs off towards the horizon: all of that has to be drawn too.
  const targetPitch = !S.settings.view3d ? 0 : walking ? 45 : inLanes ? 63 : 60;
  const ease = 1 - Math.exp(-dt * (inLanes ? 1.4 : 1.1));
  const before = { ...S.cam };
  S.cam.zoom += (targetZoom - S.cam.zoom) * ease;
  S.cam.pitch += (targetPitch - S.cam.pitch) * (1 - Math.exp(-dt * 3));
  S.cam.lane = (S.cam.lane || 0) + ((inLanes ? 1 : 0) - (S.cam.lane || 0)) * ease;
  const camMoved = Math.abs(before.zoom - S.cam.zoom) > 0.001 || Math.abs(before.pitch - S.cam.pitch) > 0.02;

  // Further down the screen in the lane view, with more road ahead.
  const pad = { ...S.followPad, top: S.followPad.top + (innerHeight * 0.14) * S.cam.lane };
  if (S.following && (moved || camMoved || S.poseStale)) {
    S.poseStale = false;
    mapView.pose(pose.lng, pose.lat, pose.heading, S.cam.zoom, S.cam.pitch, pad);
  }

  // The line behind you and the progress bar don't need sixty updates a second.
  if (pose.s != null && S.route && now - S.lastTrimAt > 250) {
    S.lastTrimAt = now;
    if (S.lastTrimS == null || Math.abs(pose.s - S.lastTrimS) > 6) {
      S.lastTrimS = pose.s;
      // The lane view has its own line on the road; the ordinary one starts past it.
      const trimFrom = inLanes && S.scene ? Math.max(pose.s, S.scene.trimS) : pose.s;
      mapView.setRemaining(S.route, trimFrom);
      setStripProgress($('nav-strip'), pose.s / S.route.length);
      if (S.sim) $('sim-seek').setAttribute('aria-valuenow', String(Math.round((pose.s / S.route.length) * 100)));
    }
  }
  return camMoved;
}

function laneZoom(speed) {
  const v = speed ?? 0;
  if (v < 12) return 20.1;
  if (v < 22) return 19.7;
  return 19.3;
}

/* ---------- The lane view ---------- */

function startScene(route) {
  S.scene = new LaneScene(route);
  const f = { routeId: route.id, until: 0, busy: false, retryAt: 0, failures: 0, counts: [], limits: [] };
  S.laneFetch = f;
  mapView?.setLanes(NO_LANES);
  // The first stretch, asked for while the route was being looked at: there
  // already, or on its way.
  const ahead = route.roadAhead;
  if (!ahead) return;
  f.busy = true;
  ahead.then((got) => {
    if (S.laneFetch !== f || !got) return;
    takeRoadDetails(f, got, got.until);
  }).finally(() => { f.busy = false; });
}

// Lanes and speed limits for the start of a route, asked for as soon as it's
// shown, so they're there when you set off.
function prefetchRoadDetails(route) {
  if (!route?.coords || route.roadAhead || onFoot() || S.mode === 'transit' || !(S.settings.view3d || S.settings.speedLimit)) return;
  const until = Math.min(route.length, LANE_FIRST_M);
  route.roadAhead = fetchRoadDetails(route, 0, until, { mode: S.mode })
    .then((got) => ({ ...got, until }))
    .catch(() => { route.roadAhead = null; return null; });
}

function takeRoadDetails(f, { counts, limits }, until) {
  f.counts.push(...counts);
  f.limits.push(...limits);
  f.until = until;
  f.failures = 0;
  S.scene?.setCounts(f.counts);
  if (S.lastState && S.fix) {
    updateScene(S.lastState, S.fix);
    renderSpeed(S.fix, S.lastState);
    if (S.overlay === 'hudmode') renderHud(S.lastState, S.fix);
  }
}

// Lane counts and speed limits come a stretch at a time, as the road ahead needs them.
async function loadRoadDetails(s) {
  const f = S.laneFetch;
  const route = S.route;
  if (!route || onFoot() || !(S.settings.view3d || S.settings.speedLimit)) return;
  if (f.busy || f.failures >= 3 || Date.now() < f.retryAt) return;
  if (s < f.until - 3000 || f.until >= route.length) return;
  f.busy = true;
  const from = Math.max(0, Math.max(s, f.until) - 50);
  // A small first stretch, answered sooner; then longer ones, well ahead.
  const to = Math.min(route.length, from + (f.until === 0 ? LANE_FIRST_M : LANE_CHUNK_M));
  try {
    const got = await fetchRoadDetails(route, from, to, { mode: S.mode });
    if (S.laneFetch !== f || !S.scene) return;
    takeRoadDetails(f, got, to);
  } catch {
    f.failures++;
    // Tried again soon at first: without the first stretch there are no lanes at all.
    f.retryAt = Date.now() + (f.until === 0 ? LANE_RETRY_FIRST_MS : LANE_RETRY_MS);
  } finally {
    f.busy = false;
  }
}

function updateScene(st, fix) {
  const scene = S.scene;
  if (!scene) return;
  const tooQuick = S.simScrub || (S.sim && S.sim.factor >= SIM_FAST);
  if (!tooQuick) loadRoadDetails(st.s);
  if (!S.settings.view3d || !st.onRoute || tooQuick || onFoot()) {
    if (scene.active) {
      scene.active = false;
      scene.builtAt = null;
      scene.keys = [];
      mapView?.setLanes(NO_LANES);
      S.lastTrimS = null;
    }
    return;
  }
  const wasActive = scene.active;
  if (scene.update(st.s, fix.speed)) {
    mapView?.setLanes(scene.features);
    S.lastTrimS = null;
  }
  if (scene.active && !wasActive && S.overlay !== 'hudmode' && !load('laneNoteSeen', false)) {
    save('laneNoteSeen', true);
    // Up high, so it never covers the car or the lanes it's talking about.
    toast(t('laneNote'), 7000, { top: true });
  }
}

function zoomForSpeed(speed) {
  const v = speed ?? 0;
  if (v < 8) return 17.2;
  if (v < 16) return 16.4;
  if (v < 25) return 15.4;
  return 14.6;
}

function toggle3D() {
  const on = !S.settings.view3d;
  setSetting('view3d', on);
  render3DButtons();
  mapView?.setView3D(on);
  mapView?.setDriving(S.view === 'nav' && on && !onFoot());
  mapView?.setCarOn(on);
  mapView?.setJunctionRoads(S.view === 'nav' && !onFoot() && (on || !!S.settings.satellite));
  S.carDirty = true;
  if (S.view === 'idle') mapView?.tilt(on, S.fix ? [S.fix.lng, S.fix.lat] : null);
  S.poseStale = true;
}

/* ---------- Search ---------- */

// The malls' outlines, for a shop or restaurant found inside one to be called
// by it ("Oriental Kopi @ IOI City Mall"): asked for as soon as they might be wanted.
const wantMalls = () => { loadMalls().catch(() => {}); warmPlaces(S.fix); };

function openSearch() {
  gps.start();
  wantMalls();
  S.searchFor = 'destination';
  pushHistory('search');
  show('search');
  resetSearch();
}

function openStopSearch() {
  wantMalls();
  S.searchFor = 'stop';
  openOverlay('stopsearch');
  resetSearch();
}

// Changing either end of a planned trip.
function openEndSearch(end) {
  S.searchFor = end;
  openOverlay('endsearch');
  resetSearch();
}

function setSearchPrompt() {
  const text = t({ start: 'startSearch', home: 'savedSearchHome', work: 'savedSearchWork' }[S.searchFor] || 'searchPlaceholder');
  $('search-input').placeholder = text;
  $('search-input').setAttribute('aria-label', text);
}

function resetSearch() {
  setSearchPrompt();
  S.backFromGoogle = false;
  $('search-input').value = '';
  renderSearch([]);
  $('search-status').textContent = '';
  $('search-input').focus();
}

function placeButton(place, onPick) {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'place';
  const strong = document.createElement('strong');
  strong.dir = 'auto';
  strong.textContent = place.name;
  btn.append(strong);
  if (place.detail) {
    const span = document.createElement('span');
    span.dir = 'auto';
    span.textContent = place.detail;
    btn.append(span);
  }
  // How far, to tell one branch from another.
  const far = carFar(place);
  if (far) btn.append(Object.assign(document.createElement('span'), { className: 'place-far', textContent: far }));
  btn.addEventListener('click', () => onPick(place));
  li.append(btn);
  return li;
}

// The rows for these places, leaving alone those already there and unchanged:
// more answers come in while a finger may be on one of them.
function keepRows(list, places, pick) {
  const old = list.rowsPick === pick && list.rowsLang === getLang() ? new Map([...list.children].map((li) => [li.dataset.key, li])) : new Map();
  const far = (p) => carFar(p);
  const rows = places.map((p) => {
    const key = [p.name, p.detail, p.lng, p.lat, far(p)].join('|');
    const li = old.get(key) || placeButton(p, pick);
    old.delete(key);
    li.dataset.key = key;
    return li;
  });
  [...list.children].forEach((li) => { if (!rows.includes(li)) li.remove(); });
  rows.forEach((li, i) => { if (list.children[i] !== li) list.insertBefore(li, list.children[i] || null); });
  list.rowsPick = pick;
  list.rowsLang = getLang();
}

function renderSearch(results) {
  S.lastResults = results;
  const pick = { stop: chooseStopFromSearch, start: chooseStartFromSearch, to: chooseToFromSearch, home: chooseSavedFromSearch, work: chooseSavedFromSearch }[S.searchFor] || chooseFromSearch;
  keepRows($('search-results'), results, pick);
  const empty = !$('search-input').value.trim();
  const recents = load('recents', []);
  $('recents-wrap').hidden = !empty || !recents.length;
  $('recents').replaceChildren(...recents.map((p) => placeButton(p, pick)));
  const trailsShown = empty && hiking() && pick === chooseFromSearch;
  const trails = trailsShown ? savedTrails() : [];
  $('trails-wrap').hidden = !trailsShown;
  $('trails-list').hidden = !trails.length;
  $('trails-list').replaceChildren(...trails.map(trailButton));
  const choosingSpot = S.searchFor === 'start' || savingPlace();
  $('search-tip').hidden = !empty || choosingSpot;
  // Just back from looking on Google Maps: the link is likely on the clipboard.
  $('search-paste').hidden = !navigator.clipboard?.readText || (!S.backFromGoogle && (!empty || savingPlace()));
  $('search-paste-label').textContent = t(S.backFromGoogle ? 'googleBack' : 'pasteLink');
  renderGoogleRow();
  renderAskRow();
  $('search-quick').hidden = !empty || !choosingSpot;
}

/* ---------- Search like you talk ---------- */

// "nasi lemak dekat KLCC yang buka sekarang": understood (see voice-search.js),
// and offered at the top of the results as what it is.
function askText(ask) {
  const what = ask.term || t(`askKind_${ask.category}`);
  const bits = [ask.halal && ask.category === 'food' ? `${what} ${t('askHalal')}` : what];
  bits.push(ask.where === 'place' ? t('askNear', { place: ask.place }) : ask.where === 'route' && tripRoute() ? t('askRoute') : t('askHere'));
  if (ask.open) bits.push(t('askOpen'));
  return bits.join(' · ');
}

function renderAskRow() {
  const row = $('search-ask');
  const forPlace = S.searchFor === 'destination' || !S.searchFor;
  const q = $('search-input').value.trim();
  // The phone's own understanding first; else what the server made of the same words.
  const ai = S.aiAsk?.q === q ? S.aiAsk : null;
  const ask = forPlace ? (understandAsk(q) || ai?.found || null) : null;
  S.searchAsk = ask;
  const thinking = forPlace && !ask && ai?.state === 'asking';
  row.hidden = !ask && !thinking;
  row.classList.toggle('is-thinking', thinking);
  row.disabled = thinking;
  if (thinking) {
    $('search-ask-icon').innerHTML = UI.sparkle;
    $('search-ask-label').textContent = t('askThinking');
    return;
  }
  if (!ask) return;
  $('search-ask-icon').innerHTML = ask.kind === 'search' ? UI.sparkle : CATEGORY_ICONS[ask.category] || UI.pin;
  $('search-ask-label').textContent = ask.kind === 'search' ? t('askSearchFor', { q: ask.query }) : t('askRow', { what: askText(ask) });
}

// Words the phone's own lists didn't follow: the server asked what they mean (see
// ask-ai.js), once the typing has paused, unless that's turned off.
const AI_PAUSE_MS = 800;
function maybeAskAi(q) {
  clearTimeout(S.aiTimer);
  S.aiCtrl?.abort();
  const forPlace = S.searchFor === 'destination' || !S.searchFor;
  if (!forPlace || !CONFIG.server || !S.settings.aiSearch || navigator.onLine === false || understandAsk(q) || !worthAsking(q)) return;
  if (S.aiAsk?.q === q) return;
  S.aiTimer = setTimeout(async () => {
    const ctrl = new AbortController();
    S.aiCtrl = ctrl;
    S.aiAsk = { q, state: 'asking' };
    renderAskRow();
    const found = await askAi(q, getLang(), { signal: ctrl.signal });
    if (ctrl.signal.aborted || S.aiAsk?.q !== q) return;
    // A name that's just what was typed adds nothing.
    const useful = found && !(found.kind === 'search' && found.query.toLowerCase() === q.toLowerCase());
    S.aiAsk = { q, state: 'done', found: useful ? found : null };
    renderAskRow();
  }, AI_PAUSE_MS);
}

async function runAsk(ask) {
  if (!ask) return;
  const status = $('search-status');
  // A particular place, by the name the server picked out of the words.
  if (ask.kind === 'search') {
    $('search-input').value = ask.query;
    S.aiAsk = { q: ask.query, state: 'done', found: null };
    onSearchInput();
    return;
  }
  // Kinds only found along a route (R&Rs, surau, open all night), with none: searched for by name.
  if (!NEARBY_ORDER.includes(ask.category) && !(ask.where === 'route' && tripRoute())) {
    $('search-input').value = t(CATEGORY_LABELS[ask.category] || 'search');
    onSearchInput();
    return;
  }
  // On the way: the stops along the route, when there's a route.
  if (ask.where === 'route' && tripRoute() && CATEGORY_ORDER.includes(ask.category)) {
    S.afterBack = () => openStops(ask.category);
    history.back();
    return;
  }
  let center = null, place = '';
  if (ask.where === 'place') {
    status.textContent = t('searching');
    const found = await searchPlaces(ask.place, { near: S.fix }).catch(() => []);
    const first = found[0];
    if (!first) { status.textContent = t('askNotFound', { place: ask.place }); return; }
    center = { lng: first.lng, lat: first.lat };
    place = first.name || ask.place;
    status.textContent = '';
  }
  if (ask.halal && ask.category === 'food' && !S.settings.halal) setSetting('halal', true);
  $('search-input').blur();
  S.afterBack = () => openExplore(ask.category, { term: ask.term, open: ask.open, center, place });
  history.back();
}

// Google Maps finds places the open map data doesn't. Its results can't be shown
// on Pintu's map (Google's terms allow them only on a Google map), so the search
// opens there, and the place comes back by Share → Pintu, or a copied link pasted
// here: both of which Pintu already reads.
const GOOGLE_BACK_MS = 15 * 60e3;
const googleMapsUrl = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

function renderGoogleRow() {
  const q = $('search-input').value.trim();
  const row = $('search-google');
  const show = q.length >= 2 && !parseLocationText(q);
  row.hidden = !show;
  if (!show) return;
  row.href = googleMapsUrl(q);
  $('search-google-label').textContent = t('googleSearch', { q: q.length > 40 ? `${q.slice(0, 39)}…` : q });
}

// What's in the box, unless `raw` gives what was pasted with its lines still in
// it: a box keeps only one line, and the first is often the place's name.
function onSearchInput(raw) {
  const q = (typeof raw === 'string' ? raw : $('search-input').value).trim();
  clearTimeout(S.searchTimer);
  S.searchCtrl?.abort();
  if (q.length < 2) {
    $('search-status').textContent = '';
    renderSearch([]);
    return;
  }
  const shared = parseLocationText(q);
  if (shared) {
    openShared(shared);
    return;
  }
  $('search-status').textContent = t('searching');
  renderAskRow();
  maybeAskAi(q);
  runSearch(q);
}

// A link or coordinates someone sent, ready to go to.
async function openShared(shared) {
  const status = $('search-status');
  const ctrl = new AbortController();
  S.searchCtrl = ctrl;
  let found = shared;
  if (found.kind === 'short') {
    if (!CONFIG.server) {
      status.textContent = t('linkNeedsServer');
      renderSearch([]);
      return;
    }
    status.textContent = t('linkOpening');
    renderSearch([]);
    try {
      found = readResolved(await resolveShortLink(found.url, { signal: ctrl.signal }), found.name);
    } catch {
      if (ctrl.signal.aborted) return;
      // The link couldn't be followed, but the place's name came with it.
      if (found.name) {
        status.textContent = t('searching');
        runSearch(found.name);
        return;
      }
      status.textContent = t('linkFailed');
      return;
    }
    if (ctrl.signal.aborted) return;
  }
  if (found.kind === 'place') {
    status.textContent = '';
    renderSearch([found.place]);
  } else if (found.kind === 'search') {
    status.textContent = t('searching');
    runSearch(found.query, { near: found.near });
  } else if (found.kind === 'blocked') {
    status.textContent = t('linkBlocked');
    renderSearch([]);
  } else {
    status.textContent = t('linkUnknown');
    renderSearch([]);
  }
}

async function pasteLink() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) throw new Error('nothing to paste');
    S.backFromGoogle = false;
    S.googleAt = 0;
    $('search-input').value = oneLine(text);
    onSearchInput(text);
  } catch {
    toast(t('pasteFailed'), 5000);
    $('search-input').focus();
  }
}

// Arriving with a link: shared to Pintu from another app, or opened from a message.
function openIncoming(search = location.search) {
  const q = new URLSearchParams(search);
  // A shortcut on the home screen: hold Pintu's icon.
  // Someone's live trip, or an invitation to drive together.
  const watch = q.get('watch');
  const convoy = q.get('convoy');
  const hike = q.get('hike');
  const guard = q.get('guard');
  if (isCode(guard, 10)) {
    history.replaceState(history.state, '', location.pathname);
    if (togetherReady()) openGuardWatch(guard);
    return;
  }
  if (isCode(hike, 10)) {
    history.replaceState(history.state, '', location.pathname);
    if (togetherReady()) openHikeWatch(hike);
    return;
  }
  if (isCode(watch, 10) || isCode(convoy, 10)) {
    history.replaceState(history.state, '', location.pathname);
    if (!togetherReady()) return;
    if (watch) openWatch(watch);
    else offerConvoy(convoy);
    return;
  }
  const makan = q.get('makan');
  if (isCode(makan, 6)) {
    history.replaceState(history.state, '', location.pathname);
    if (togetherReady()) openRoom(makan);
    return;
  }
  const go = q.get('go');
  if (go) {
    history.replaceState(history.state, '', location.pathname);
    if (go === 'home' || go === 'work') goSaved(go);
    else if (go === 'car') openCar();
    else if (go === 'search') openSearch();
    else if (NEARBY_ORDER.includes(go)) openExplore(go);
    return;
  }
  const text = q.get('to') || [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join('\n');
  if (!text) return;
  history.replaceState(history.state, '', location.pathname);
  const shared = parseLocationText(text);
  if (shared?.kind === 'place') {
    if (q.get('name')) {
      shared.place.name = q.get('name');
      shared.place.unnamed = false;
    }
    gps.start();
    pushHistory('preview');
    S.stops = [];
    openPreview(shared.place);
    return;
  }
  openSearch();
  $('search-input').value = oneLine(text);
  onSearchInput(text);
}

const oneLine = (text) => text.split('\n').map((s) => s.trim()).filter(Boolean).join(' ');

// Looked for around you, or around `near` when a shared link says roughly where.
async function runSearch(q, { near = null } = {}) {
  const ctrl = new AbortController();
  S.searchCtrl = ctrl;
  const around = near || S.fix;
  // A Saudi national short address: only Saudi Post can place it, so it's
  // opened in Google Maps.
  if (isSaudiShort(q)) {
    const a = document.createElement('a');
    a.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.trim().toUpperCase())}`;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = t('saudiShortOpen', { code: q.trim().toUpperCase() });
    $('search-status').replaceChildren(t('saudiShort'), ' ', a);
    renderSearch([]);
    return;
  }
  // Shown as each answers: what's on the phone at once, the slowest last.
  let shownAt = 0, shown = [];
  const on = (list, { done }) => {
    if (ctrl.signal.aborted) return;
    if (!list.length && !done) return;
    const next = settle(shown, list, shownAt ? performance.now() - shownAt : 0);
    if (!shownAt && next.length) shownAt = performance.now();
    shown = next;
    $('search-status').textContent = next.length ? '' : t('noResults', { q });
    renderSearch(next);
  };
  try {
    const kept = [...Object.values(savedPlaces()), ...load('recents', [])].filter((p) => p && Number.isFinite(p.lat));
    const results = await find(q, { near: around || mapView?.centre?.() || load('lastAt', null), signal: ctrl.signal, kept, on, server: CONFIG.server });
    if (!results.length && !ctrl.signal.aborted && navigator.onLine === false) throw new Error('no signal');
  } catch {
    if (ctrl.signal.aborted) return;
    // No signal: what the areas saved for it have by that name.
    const kept = await offlineResults(q, around).catch(() => []);
    if (ctrl.signal.aborted) return;
    $('search-status').textContent = kept.length ? t('searchOffline') : t('searchFailed');
    renderSearch(kept);
  }
}

async function offlineResults(q, around) {
  const areas = savedAreas().filter((a) => a.tiles > 0);
  if (!areas.length) return [];
  const hits = await searchSaved(q, areas, { near: around ? { lng: around.lng, lat: around.lat } : null });
  const lang = getLang();
  return hits.map((h) => ({
    name: h.name, detail: [h.kind === 'street' ? t('offlineStreet') : kindLabel(h.kind, lang), h.area].filter(Boolean).join(', '),
    lng: h.lng, lat: h.lat, country: '', kind: [h.kind], offline: true,
  }));
}

function addRecent(place) {
  const { name, detail, lng, lat, country, town } = place;
  const key = (p) => `${p.name}|${p.lng.toFixed(4)}|${p.lat.toFixed(4)}`;
  const rest = load('recents', []).filter((p) => key(p) !== key(place));
  save('recents', [{ name, detail, lng, lat, country, ...(town ? { town } : {}) }, ...rest].slice(0, RECENT_LIMIT));
}

// Like a map app: the map flies to the place and shows it first, with the way to
// go there. Back comes back to the list, to look at another.
function chooseFromSearch(place) {
  $('search-input').blur();
  if (!place.unnamed) addRecent(place);
  show('idle');
  showPlace(place, { from: 'search' });
}

function chooseSavedFromSearch(place) {
  $('search-input').blur();
  const kind = S.searchFor;
  S.afterBack = () => setSaved(kind, place);
  history.back();
}

function chooseStopFromSearch(place) {
  $('search-input').blur();
  addRecent(place);
  history.go(-2);
  addStop({ ...place, category: null });
}

function chooseStartFromSearch(place) {
  $('search-input').blur();
  addRecent(place);
  history.back();
  setStart(place);
}

function chooseToFromSearch(place) {
  $('search-input').blur();
  addRecent(place);
  history.back();
  openPreview(place);
}

/* ---------- Where the trip starts ---------- */

// null means from wherever you are.
function setStart(place) {
  S.start = place;
  mapView?.setStart(place);
  mapView?.clearRoutes();
  renderEnds();
  loadRoutes();
}

function renderEnds() {
  const name = S.start ? S.start.name : t('myLocation');
  $('from-name').textContent = name;
  $('from-row').classList.toggle('is-custom', !!S.start);
  $('from-row').setAttribute('aria-label', t('fromAria', { place: name }));
  if (S.dest) $('to-row').setAttribute('aria-label', t('toAria', { place: S.dest.name }));
}

// You chose somewhere to start from, and aren't there. Driving this route isn't
// possible yet, so what's on offer is looking at it, or going there first.
function awayFromStart() {
  if (!S.start) return false;
  return !S.fix || haversine([S.fix.lng, S.fix.lat], [S.start.lng, S.start.lat]) > START_NEAR_M;
}

function renderActions() {
  const away = awayFromStart();
  const ready = S.routeState === 'ready' && S.routes.length > 0;
  $('start').textContent = t(away ? 'previewDrive' : 'start');
  // Across the sea, the first part of the way: to the ferry, or the airport.
  const first = seaFirst();
  if (first) $('start').textContent = seaGoText(first);
  $('try-sim').textContent = t(away ? 'driveToStart' : 'tryIt');
  // Going there first needs to know where you are.
  $('try-sim').hidden = !ready || (away && !S.fix);
  $('route-note').textContent = t(away ? 'startElsewhere' : 'routeNote');
  // Traffic is nothing to someone on foot.
  $('route-note').hidden = !ready || (!away && onFoot());
}

function swapEnds() {
  const here = S.fix;
  if (!S.start && !here) {
    toast(t(S.gpsDenied ? 'gpsDenied' : 'gpsNone'), 6000);
    return;
  }
  const newDest = S.start || { name: t('myLocation'), detail: '', lng: here.lng, lat: here.lat, country: '', isHere: true };
  S.start = S.dest.isHere ? null : S.dest;
  S.stops.reverse();
  mapView?.setStart(S.start);
  openPreview(newDest);
}

// The chosen start becomes the first stop on a trip from where you really are.
function driveViaStart() {
  const p = S.start;
  S.stops.unshift({ id: 'start', name: p.name, detail: p.detail || '', lat: p.lat, lng: p.lng, category: null, along: 0 });
  S.start = null;
  mapView?.setStart(null);
  mapView?.setStopPins(stopPins());
  mapView?.clearRoutes();
  renderEnds();
  loadRoutes();
}

/* ---------- Saving an area's map ---------- */

const savedAreas = () => cleanAreas(load('areas', []));
const mb = (bytes) => Math.max(1, Math.round(bytes / 1e6));

// The part of the map inside the frame, [west, south, east, north].
function areaInFrame() {
  const r = $('area-frame').getBoundingClientRect();
  return mapView?.boxBetween([[r.left, r.top], [r.right, r.bottom]]) || null;
}

function renderAreaPick() {
  const box = areaInFrame();
  const est = box ? areaEstimate(box) : null;
  S.areaBox = box;
  $('area-size').textContent = !est ? '' : est.tooBig ? t('areaTooBig') : t('areaSize', { mb: mb(est.bytes) });
  $('area-save').disabled = !est || est.tooBig;
}

function openAreaPick() {
  openOverlay('area-pick');
  mapView?.level();
  const at = S.fix;
  if (at) mapView?.lookDownAt(at.lng, at.lat);
  clearInterval(S.areaTimer);
  // Said again as the map moves under the frame.
  S.areaTimer = setInterval(renderAreaPick, 400);
  setTimeout(renderAreaPick, 50);
}

async function useAreaPick() {
  renderAreaPick();
  const box = S.areaBox;
  if (!box || areaEstimate(box).tooBig) return;
  clearInterval(S.areaTimer);
  S.areaTimer = null;
  history.back();
  const n = savedAreas().length + 1;
  const area = { id: String(Date.now()), name: t('areaNameless', { n }), box, tiles: 0, bytes: 0, at: Date.now() };
  save('areas', [...savedAreas(), area]);
  // Named after the place in the middle of it, when that can be found.
  reversePlace((box[0] + box[2]) / 2, (box[1] + box[3]) / 2).then((place) => {
    const name = place?.name;
    if (!name) return;
    save('areas', savedAreas().map((a) => (a.id === area.id ? { ...a, name } : a)));
    renderAreas();
  }).catch(() => {});
  downloadArea(area.id);
}

async function downloadArea(id) {
  const area = savedAreas().find((a) => a.id === id);
  const template = mapView?.tileUrl();
  if (!area || !template || S.areaJob) return;
  // Asked once: the phone may then keep these even when it's short of room.
  navigator.storage?.persist?.().catch(() => {});
  const ctrl = new AbortController();
  S.areaJob = { id, done: 0, total: 0, ctrl };
  toast(t('areaSaving'));
  renderAreas();
  try {
    const got = await saveArea(area.box, template, {
      signal: ctrl.signal,
      terrain: !!area.terrain,
      onProgress: ({ done, total }) => {
        S.areaJob = { ...S.areaJob, done, total };
        if (S.overlay === 'settings') renderAreas();
        if (S.view === 'preview') renderPlanOffline(S.routes[S.selected]);
      },
    });
    const partial = got.stopped || got.failed > 0;
    save('areas', savedAreas().map((a) => (a.id === id ? { ...a, tiles: got.saved, bytes: got.bytes, at: Date.now(), partial } : a)));
    const name = savedAreas().find((a) => a.id === id)?.name || '';
    toast(t(partial ? 'areaPartial' : 'areaSaved', { name, mb: mb(got.bytes) }), 6000);
    // Its names listed now, for searching it with no signal.
    const saved = savedAreas().find((a) => a.id === id);
    if (saved) indexArea(saved).catch(() => {});
  } catch {
    toast(t('areaFailed'));
  } finally {
    S.areaJob = null;
    renderAreas();
  }
}

async function forgetArea(id) {
  const all = savedAreas();
  const area = all.find((a) => a.id === id);
  if (!area) return;
  if (S.areaJob?.id === id) S.areaJob.ctrl.abort();
  const rest = all.filter((a) => a.id !== id);
  save('areas', rest);
  // A saved hike's route goes with its map.
  if (area.trailId) save('trails', savedTrails().filter((tr) => tr.id !== area.trailId));
  renderAreas();
  try { await removeArea(area, rest); await forgetIndex(area); } catch { /* the store tidies itself in time */ }
  toast(t('areaRemoved', { name: area.name }));
}

function renderAreas() {
  const list = $('areas-list');
  const areas = savedAreas();
  list.hidden = !areas.length;
  $('area-new').disabled = !!S.areaJob;
  list.replaceChildren(...areas.map((a) => {
    const li = document.createElement('li');
    const main = document.createElement('div');
    main.className = 'area-main';
    const name = document.createElement('strong');
    name.textContent = a.name;
    const detail = document.createElement('span');
    const job = S.areaJob?.id === a.id ? S.areaJob : null;
    detail.textContent = job
      ? t('areaProgress', { pct: job.total ? Math.floor((job.done / job.total) * 100) : 0 })
      : `${t(a.partial ? 'areaPartialShort' : 'areaKept', { mb: mb(a.bytes) })} · ${new Intl.DateTimeFormat(localeOf(getLang()), { day: 'numeric', month: 'short' }).format(new Date(a.at))}`;
    main.append(name, detail);
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'icon-btn';
    again.disabled = !!S.areaJob;
    label(again, t('areaRefresh', { name: a.name }), UI.refresh);
    again.addEventListener('click', () => downloadArea(a.id));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn';
    label(del, t('areaRemove', { name: a.name }), UI.trash);
    del.addEventListener('click', () => forgetArea(a.id));
    li.append(main, again, del);
    return li;
  }));
}

/* ---------- The map is wrong here ---------- */

// A note for OpenStreetMap's mappers, left where the map is wrong (see osmnote.js).
function openFixMap(at) {
  S.mapNote = { at, kind: null, sending: false, sent: null, error: '' };
  $('fix-note').value = '';
  renderFixMap();
  openOverlay('fixmap');
  reversePlace(at.lng, at.lat).then((named) => {
    if (S.mapNote?.at !== at || !named?.name) return;
    at.name = named.name;
    renderFixMap();
  }).catch(() => {});
}

function renderFixMap() {
  const f = S.mapNote;
  if (!f) return;
  $('fix-title').textContent = t('fixTitle');
  const coords = `${f.at.lat.toFixed(5)}, ${f.at.lng.toFixed(5)}`;
  $('fix-where').textContent = t('fixWhere', { where: f.at.name ? `${f.at.name} (${coords})` : coords });
  $('fix-text').textContent = t('fixText');
  $('fix-note').placeholder = t('fixNote');
  $('fix-kinds').replaceChildren(...NOTE_KINDS.map((kind) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fix-kind';
    b.setAttribute('aria-pressed', String(f.kind === kind));
    b.textContent = t(`fixKind_${kind}`);
    b.addEventListener('click', () => { f.kind = f.kind === kind ? null : kind; f.error = ''; renderFixMap(); });
    return b;
  }));
  const status = $('fix-status');
  status.hidden = !(f.sending || f.sent || f.error);
  status.textContent = f.sending ? t('fixSending') : f.sent ? t('fixSent', { id: f.sent }) : f.error;
  status.classList.toggle('is-error', !!f.error);
  $('fix-see').hidden = !f.sent;
  if (f.sent) {
    $('fix-see').href = NOTE_URL + f.sent;
    $('fix-see').textContent = t('fixSee');
  }
  $('fix-send').textContent = t('fixSend');
  $('fix-send').hidden = !!f.sent;
  $('fix-send').disabled = f.sending;
  $('fix-note').disabled = !!f.sent;
}

async function sendFix() {
  const f = S.mapNote;
  if (!f || f.sending || f.sent) return;
  const text = $('fix-note').value.trim();
  if (text.length < NOTE_LEAST) {
    f.error = t('fixShort');
    renderFixMap();
    $('fix-note').focus();
    return;
  }
  const kind = f.kind || 'other';
  const words = { [kind]: t(`fixKind_${kind}`) };
  const english = { [kind]: tIn('en', `fixKind_${kind}`) };
  f.sending = true;
  f.error = '';
  renderFixMap();
  try {
    f.sent = await sendNote({ lng: f.at.lng, lat: f.at.lat, text: noteText({ kind, text, words, english }) });
  } catch (e) {
    f.error = t('fixFailed', { why: e?.status ? e.message : t('fixOffline') });
  }
  f.sending = false;
  if (S.mapNote === f) renderFixMap();
}

// Where it's wrong, chosen on the map: from settings, or after a drive.
function openFixPick(at) {
  S.pickFor = 'fixmap';
  $('pick-hint').textContent = t('pickHintFix');
  openOverlay('pickmap');
  mapView?.level();
  const near = at || S.fix;
  if (near) mapView?.lookDownAt(near.lng, near.lat);
}

function openMapPick() {
  S.pickFor = null;
  // The search box is still focused, and the phone's keyboard would cover the map.
  $('search-input').blur();
  const at = S.start || S.fix || S.dest;
  $('pick-hint').textContent = t(savingPlace() ? 'pickHintSaved' : 'pickHint', { name: t(S.searchFor === 'work' ? 'work' : 'home').toLowerCase() });
  openOverlay('pickmap');
  mapView?.level();
  if (at) mapView?.lookDownAt(at.lng, at.lat);
}

async function useMapPick() {
  const box = $('pick-pin').getBoundingClientRect();
  const where = mapView?.placeAt(box.left + box.width / 2, box.top + box.height / 2);
  if (!where) return;
  if (S.pickFor === 'fixmap') {
    S.pickFor = null;
    S.afterBack = () => openFixMap({ lng: where.lng, lat: where.lat, name: '' });
    history.back();
    return;
  }
  const place = { name: `${where.lat.toFixed(5)}, ${where.lng.toFixed(5)}`, detail: '', lng: where.lng, lat: where.lat, country: '' };
  if (savingPlace()) {
    const kind = S.searchFor;
    S.afterBack = () => setSaved(kind, { ...place, name: t(kind), detail: '' });
    history.go(-2);
    return;
  }
  // Back past both the map and the search that led to it.
  history.go(-2);
  setStart(place);
  try {
    const named = await reversePlace(where.lng, where.lat);
    if (named && S.start === place) {
      // Its name, but the exact spot you chose.
      place.name = named.name;
      place.detail = named.detail;
      renderEnds();
      addRecent(place);
    }
  } catch { /* the coordinates still work */ }
}

function fitRoutes() {
  const other = otherChoice(S.routes[S.selected]);
  if (S.routes.length) mapView?.fit([...S.routes.map((r) => r.coords), ...(other ? [other.route.coords] : [])], mapPadding());
}

/* ---------- Route preview ---------- */

function openPreview(place, { keepParking = false } = {}) {
  if (!keepParking) S.parkAt = null;
  S.parkingOpen = false;
  S.tollOpen = false;
  S.alongPick = null;
  if (S.dest !== place) S.passenger = false;
  S.dest = place;
  S.routes = [];
  S.selected = 0;
  if (!S.stops.some((st) => st.charge)) S.evPlan = null;
  mapView?.setDestination(place);
  mapView?.clearRoutes();
  mapView?.setStopPins(stopPins());
  $('dest-name').textContent = place.name;
  $('dest-detail').textContent = place.detail || '';
  $('dest-detail').hidden = !place.detail;
  renderEnds();
  show('preview');
  renderSegments();
  loadRoutes();
  loadParking(place);
  loadDropOff(place);
  if (place.unnamed) nameDestination(place);
}

// Where the drive itself ends: a car park, if one was chosen, or the destination.
function routeEnd() { return S.parkAt || S.dest; }
function stopPins() { return S.parkAt ? [...S.stops, { ...S.parkAt, category: S.parkAt.dropOff ? 'dropoff' : 'parking' }] : S.stops; }

// All we have is a position. The search service can usually put a name to it.
async function nameDestination(place) {
  try {
    const named = await reversePlace(place.lng, place.lat);
    if (!named || S.dest !== place) return;
    S.dest = named;
    $('dest-name').textContent = named.name;
    $('dest-detail').textContent = named.detail || '';
    $('dest-detail').hidden = !named.detail;
    renderEnds();
    addRecent(named);
    renderPlanMall();
  } catch { /* the coordinates still work */ }
}

function leaveDestination() {
  S.routeCtrl?.abort();
  S.marks = null;
  S.otherCtrl?.abort();
  S.otherWay = null;
  S.alongCtrl?.abort();
  clearTimeout(S.alongTimer);
  S.along = null;
  S.dest = null;
  S.start = null;
  S.routes = [];
  S.stops = [];
  S.parkAt = null;
  mapView?.setStart(null);
  mapView?.setDestination(null);
  mapView?.setStopPins([]);
  mapView?.clearRoutes();
  S.journey = null;
  S.sea = null;
  mapView?.setJourney(null);
  renderRoutes();
}

async function onLongPress(lngLat) {
  if (S.view !== 'idle') return;
  const place = {
    name: `${lngLat.lat.toFixed(5)}, ${lngLat.lng.toFixed(5)}`,
    detail: '',
    lng: lngLat.lng,
    lat: lngLat.lat,
    country: '',
    unnamed: true,
  };
  gps.start();
  pushHistory('preview');
  S.stops = [];
  openPreview(place);
}

async function loadRoutes() {
  S.routeCtrl?.abort();
  const ctrl = new AbortController();
  S.routeCtrl = ctrl;
  S.routes = [];
  S.routeState = 'locating';
  S.routeError = null;
  S.journey = null;
  mapView?.setJourney(null);
  if (S.mode === 'transit') mapView?.clearRoutes();
  renderRoutes();

  gps.start();
  const from = S.start || await waitForFix();
  if (ctrl.signal.aborted) return;
  S.routeFrom = from;
  if (!from) {
    S.routeState = 'error';
    S.routeError = S.gpsDenied ? 'gpsDenied' : 'gpsNone';
    renderRoutes();
    return;
  }

  S.sea = null;
  S.routeState = 'loading';
  S.routeProgress = null;
  renderRoutes();
  if (S.mode === 'transit') {
    loadJourneys(from, ctrl);
    return;
  }
  try {
    const fixed = fixedRouteFor(from);
    const routes = fixed ? [fixed] : await fetchRoutes({
      from, to: routeEnd(), stops: S.stops, mode: S.mode, avoidTolls: S.avoidTolls, alternates: 2, signal: ctrl.signal, hiking: hiking(), ...walkOptions(from), calm: newDriver(), exclude: avoidPoints(), scenic: S.scenic,
      // Too long to work out in one go: in pieces, said as they come.
      onProgress: (n, of) => {
        if (ctrl.signal.aborted || S.routeState !== 'loading') return;
        S.routeProgress = { n, of };
        renderRoutes();
      },
    });
    if (ctrl.signal.aborted) return;
    S.routes = routes;
    // A new driver starts on the calmest, when it's clearly calmer and not much slower.
    S.selected = newDriver() ? calmest(routes)?.index ?? 0 : 0;
    S.routePicked = false;
    save('lastProvider', routes[0]?.provider || '');
    S.routeState = 'ready';
    stopsAlong(routes[S.selected]);
    renderRoutes();
    prefetchRoadDetails(routes[S.selected]);
    loadRouteTraffic(routes);
    checkStopOrder();
    checkCrossings(routes);
    if (S.startWhenRouted) {
      S.startWhenRouted = false;
      S.route = routes[S.selected];
      startGuidance({ simulate: false });
      return;
    }
    S.previewMoved = false;
    mapView?.revealRoute(routes, S.selected);
    mapView?.fit(routes.map((r) => r.coords), mapPadding());
  } catch (err) {
    if (ctrl.signal.aborted || err.code === 'cancelled') return;
    S.startWhenRouted = false;
    // No road goes there: across the sea, by the ferries that sail, or none.
    if ((err.code === 'no_route' || err.code === 'too_far') && await trySea(from, ctrl, { far: err.code === 'too_far' })) return;
    if (ctrl.signal.aborted) return;
    S.routeState = 'error';
    S.routeError = routeErrorKey(err);
    renderRoutes();
  }
}

// The way across the sea, when no road or car ferry goes: shown in place of
// routes, if there's anything to say. True when shown.
async function trySea(from, ctrl, { far = false } = {}) {
  const end = routeEnd();
  if (!end || hiking() || S.stops.length) return false;
  const sea = await seaWay(from, end, { far });
  if (ctrl.signal.aborted || !sea) return false;
  S.sea = sea;
  S.routeState = 'sea';
  mapView?.clearRoutes();
  mapView?.setJourney(seaFeatures(sea));
  renderRoutes();
  mapView?.fit([sea.legs ? seaCoords(sea) : [[from.lng, from.lat], [end.lng, end.lat]]], mapPadding());
  return true;
}

/* ---------- On the bus or the train: when to get off ---------- */

// The trip chosen, followed: by the GPS where there is one, by the timetable
// in the tunnels where there isn't. A buzz and a word when your stop is next.
function startRide() {
  const trip = S.journey?.trips[S.journey.pick];
  if (!trip) return;
  voice.unlockVoice();
  S.ride = { trip, done: new Set(), said: new Set(), timer: null };
  trip.legs.forEach((_, i) => exitAfter(trip, i));
  gps.start();
  S.wantCenter = true;
  openOverlay('ride');
  acquireWake();
  S.ride.timer = setInterval(renderRide, 5000);
  renderRide();
}

function endRide() {
  if (!S.ride) return;
  clearInterval(S.ride.timer);
  S.ride = null;
  clearStopBuses();
  if (S.view !== 'nav') releaseWake();
}

function renderRide() {
  const r = S.ride;
  if (!r || S.overlay !== 'ride') return;
  const now = Date.now();
  const st = rideState(r.trip, now, S.fix, r.done);
  const clock = (ms) => fmtClock(new Date(ms), getLang());
  const box = $('ride');
  box.classList.toggle('is-now', st.phase === 'getoff');
  const chip = $('ride-chip');
  chip.replaceChildren(...(st.leg ? [rideChip(st.leg)] : []));
  if (st.phase !== 'waiting') clearStopBuses();
  if (st.phase === 'done') {
    $('ride-title').textContent = t('rideDone', { dest: routeEnd()?.name || '' });
    $('ride-detail').textContent = '';
    return;
  }
  const leg = st.leg;
  const stop = leg.to.name || '';
  if (st.phase === 'waiting') {
    $('ride-title').textContent = t('rideWait', { name: leg.name || t(`journeyKind_${leg.kind}`), stop: leg.from.name || '' });
    let detail = t('rideWaitDetail', { clock: clock(leg.start), toward: leg.toward || stop });
    // Waiting for a bus: where it really is.
    const from = leg.from && Number.isFinite(leg.from.lat) ? { lat: leg.from.lat, lng: leg.from.lng ?? leg.from.lon } : null;
    const buses = leg.kind === 'bus' && from && Number.isFinite(from.lng) ? busesFor(from, [leg.name]) : new Map();
    setStopBuses(buses);
    const found = buses.get(normLine(leg.name));
    if (found) detail += ` ${busLine(found)}.`;
    $('ride-detail').textContent = detail;
  } else if (st.phase === 'riding') {
    $('ride-title').textContent = t('rideOn', { stop });
    $('ride-detail').textContent = st.stopsLeft > 1 ? t('rideOnDetail', { n: st.stopsLeft, clock: clock(leg.end) }) : t('rideOnDetailOne', { clock: clock(leg.end) });
  } else {
    $('ride-title').textContent = t('rideGetOff', { stop });
    const exit = exitAfter(r.trip, st.index);
    const then = st.next ? t('rideThen', { name: st.next.name || t(`journeyKind_${st.next.kind}`) }) : clock(leg.end);
    $('ride-detail').textContent = exit ? `${exit} ${then}` : then;
    // Once for each ride: a buzz, and a word.
    if (!r.said.has(st.index)) {
      r.said.add(st.index);
      try { navigator.vibrate?.([400, 150, 400, 150, 700]); } catch { /* no buzz */ }
      speakText(exit ? `${t('rideSay', { stop })} ${exit}` : t('rideSay', { stop }));
    }
  }
}

/* ---------- By bus, train and on foot ---------- */

// When to go: now, leaving at a time, or arriving by one.
S.journeyWhen = { kind: 'now', at: null };

const localInput = (ms) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

function setJourneyWhen() {
  const kind = $('journey-when-kind').value;
  const input = $('journey-when-time');
  if (kind === 'now') S.journeyWhen = { kind, at: null };
  else {
    // A time not chosen yet: the next five minutes, as a start.
    let at = Date.parse(input.value);
    if (!Number.isFinite(at) || S.journeyWhen.kind === 'now') {
      at = Math.ceil((Date.now() + 60000) / 300000) * 300000;
      input.value = localInput(at);
    }
    S.journeyWhen = { kind, at };
  }
  if (S.mode === 'transit' && S.view === 'preview') loadRoutes();
  else renderJourney();
}

const journeyEnds = () => ({ from: S.start ? S.start.name : t('myLocation'), to: routeEnd()?.name || '' });

async function loadJourneys(from, ctrl, { cursor = null, dir = null } = {}) {
  const to = routeEnd();
  const when = S.journeyWhen;
  try {
    const json = await planTrips({
      server: CONFIG.server, from, to, when: when.kind === 'now' ? null : when.at, arriveBy: when.kind === 'arrive',
      cursor, lang: getLang(), version: CONFIG.version, signal: ctrl.signal, wheelchair: !!S.settings.wheelchair,
    });
    if (ctrl.signal.aborted) return;
    const got = prepareTrips(json, journeyEnds());
    const before = dir && S.journey ? S.journey : null;
    // Nothing by bus or train: across the sea, perhaps.
    if (!before && !got.trips.length && await trySea(from, ctrl)) return;
    if (ctrl.signal.aborted) return;
    S.journey = before ? {
      ...before,
      trips: mergeTrips(before.trips, got.trips),
      earlier: dir === 'earlier' ? got.earlier : before.earlier,
      later: dir === 'later' ? got.later : before.later,
      busy: null,
    } : { ...got, pick: 0, open: false, busy: null };
    if (!before) S.journey.pick = 0;
    else if (before.trips[before.pick]) S.journey.pick = S.journey.trips.findIndex((x) => x.key === before.trips[before.pick].key);
    S.routeState = 'ready';
    renderRoutes();
    if (!before) showJourneyOnMap({ fit: true });
  } catch (err) {
    if (ctrl.signal.aborted || err?.name === 'AbortError') return;
    if (dir && S.journey) {
      S.journey.busy = null;
      renderJourney();
      toast(t(err instanceof JourneyError && err.code === 'busy' ? 'journeyBusy' : 'journeyFailed'));
      return;
    }
    if (!(err instanceof JourneyError && err.code === 'busy') && err?.code !== 'offline' && await trySea(from, ctrl)) return;
    if (ctrl.signal.aborted) return;
    S.routeState = 'error';
    S.routeError = err instanceof JourneyError && err.code === 'busy' ? 'journeyBusy' : err?.code === 'offline' ? 'errOffline' : 'journeyFailed';
    renderRoutes();
  }
}

function moreJourneys(dir) {
  const j = S.journey;
  if (!j?.[dir] || j.busy || !S.routeFrom) return;
  S.routeCtrl?.abort();
  const ctrl = new AbortController();
  S.routeCtrl = ctrl;
  j.busy = dir;
  renderJourney();
  loadJourneys(S.routeFrom, ctrl, { cursor: j[dir], dir });
}

function showJourneyOnMap({ fit = false } = {}) {
  const trip = S.journey?.trips[S.journey.pick];
  mapView?.setJourney(trip ? journeyFeatures(trip) : null);
  if (trip && fit) {
    S.previewMoved = false;
    const coords = journeyCoords(trip);
    if (coords.length > 1) mapView?.fit([coords], mapPadding());
  }
}

function openJourneyTrip(i) {
  const j = S.journey;
  if (!j) return;
  if (i == null) j.open = false;
  else {
    j.pick = i;
    j.open = true;
  }
  renderJourney();
  showJourneyOnMap({ fit: i != null });
  $('preview').scrollTop = 0;
}

const journeyClock = (ms) => (Number.isFinite(ms) ? fmtClock(new Date(ms), getLang()) : '');
const KIND_ICONS = { bus: 'bus', train: 'train', metro: 'train', tram: 'train', ferry: 'boat', plane: 'plane', cable: 'train', other: 'bus' };

// A ride as a little sign in its line's colour: "[bus] N54".
function rideChip(leg) {
  const chip = document.createElement('span');
  chip.className = 'ride-chip';
  const icon = document.createElement('span');
  icon.className = 'ride-icon';
  icon.innerHTML = UI[KIND_ICONS[leg.kind]] || UI.bus;
  chip.append(icon);
  if (leg.name) {
    const name = document.createElement('span');
    name.className = 'ride-name';
    name.textContent = leg.name;
    name.style.background = leg.colour;
    name.style.color = leg.text;
    chip.append(name);
  } else {
    icon.style.color = leg.colour;
  }
  chip.setAttribute('aria-label', `${t(`journeyKind_${leg.kind}`)} ${leg.name}`.trim());
  return chip;
}

function walkChip(leg) {
  const chip = document.createElement('span');
  chip.className = 'ride-chip ride-walk';
  chip.innerHTML = UI.walk;
  const min = document.createElement('sub');
  min.textContent = String(Math.max(1, Math.round(leg.seconds / 60)));
  chip.append(min);
  chip.setAttribute('aria-label', t('journeyWalk', { time: fmtDuration(leg.seconds, getLang()) }));
  return chip;
}

// Running late, on time, or cancelled: only said when it's known.
function liveNote(leg) {
  if (!leg) return null;
  const el = document.createElement('span');
  if (leg.cancelled) {
    el.className = 'journey-live is-late';
    el.textContent = t('journeyCancelled');
  } else if (leg.late != null && leg.late >= 60) {
    el.className = 'journey-live is-late';
    el.textContent = t('journeyLate', { time: fmtDuration(leg.late, getLang()) });
  } else if (leg.live) {
    el.className = 'journey-live is-on-time';
    el.textContent = t('journeyOnTime');
  } else return null;
  return el;
}

function journeyCard(trip, i) {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'route-opt journey-opt';
  btn.setAttribute('role', 'radio');
  btn.setAttribute('aria-checked', String(i === S.journey.pick));
  const times = document.createElement('span');
  times.className = 'journey-times';
  times.textContent = `${journeyClock(trip.start)} – ${journeyClock(trip.end)}`;
  const dur = document.createElement('span');
  dur.className = 'route-time journey-dur';
  dur.textContent = fmtDuration(trip.seconds, getLang());
  const chips = document.createElement('span');
  chips.className = 'journey-chips';
  summaryLegs(trip).forEach((leg, n) => {
    if (n) {
      const sep = document.createElement('span');
      sep.className = 'ride-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '›';
      chips.append(sep);
    }
    chips.append(leg.kind === 'walk' ? walkChip(leg) : rideChip(leg));
  });
  const sub = document.createElement('span');
  sub.className = 'route-via journey-sub';
  const first = trip.first;
  sub.textContent = first ? t('journeyFrom', { place: first.from.name, clock: journeyClock(first.start) }) : '';
  const note = liveNote(first);
  if (note) sub.append(' ', note);
  btn.append(dur, times, chips, sub);
  btn.addEventListener('click', () => openJourneyTrip(i));
  li.append(btn);
  return li;
}

// One trip, step by step: each walk, and each ride from where you get on to
// where you get off.
function journeySteps(trip) {
  const lang = getLang();
  const items = [];
  trip.legs.forEach((leg, n) => {
    const li = document.createElement('li');
    li.className = `journey-step step-${leg.kind === 'walk' ? 'walk' : 'ride'}`;
    li.style.setProperty('--ride', leg.colour);
    const time = document.createElement('span');
    time.className = 'step-time';
    time.textContent = journeyClock(leg.start);
    const body = document.createElement('div');
    body.className = 'step-body';
    if (leg.kind === 'walk') {
      // A walk to the last place is to where you're going; one of no length is just a change.
      if (leg.seconds < 30 && n && n < trip.legs.length - 1) return;
      const p = document.createElement('p');
      p.textContent = t('journeyWalkTo', { time: fmtDuration(leg.seconds, lang), dist: fmtDistance(leg.metres), place: leg.to.name });
      body.append(p);
    } else {
      const head = document.createElement('p');
      head.className = 'step-head';
      head.append(rideChip(leg), ' ');
      const what = document.createElement('strong');
      what.textContent = leg.long && leg.long !== leg.name ? leg.long : t(`journeyKind_${leg.kind}`);
      head.append(what);
      if (leg.toward) {
        const toward = document.createElement('span');
        toward.className = 'step-toward';
        toward.textContent = t('journeyToward', { place: leg.toward });
        head.append(' ', toward);
      }
      const board = document.createElement('p');
      board.textContent = leg.stay ? t('journeyStay', { name: leg.name }) : t('journeyBoard', { place: leg.from.name });
      if (leg.from.track) {
        const track = document.createElement('span');
        track.className = 'step-track';
        track.textContent = t('journeyTrack', { n: leg.from.track });
        board.append(' ', track);
      }
      const note = liveNote(leg);
      if (note) board.append(' ', note);
      const ride = document.createElement('p');
      ride.className = 'step-stops';
      const rideTime = fmtDuration(leg.seconds, lang);
      ride.textContent = leg.stops.length ? t('journeyStops', { n: leg.stops.length + 1, time: rideTime }) : t('journeyStopsNone', { time: rideTime });
      const off = document.createElement('p');
      off.textContent = t('journeyAlight', { place: leg.to.name });
      const offTime = document.createElement('span');
      offTime.className = 'step-off-time';
      offTime.textContent = journeyClock(leg.end);
      off.prepend(offTime, ' ');
      body.append(head, board, ride, off);
      // Off a train underground or up on a viaduct: which way out.
      const exit = exitAfter(trip, n);
      if (exit) {
        const way = document.createElement('p');
        way.className = 'step-exit';
        way.textContent = exit;
        body.append(way);
      }
    }
    li.append(time, body);
    items.push(li);
  });
  // Where you end up, and when.
  const end = document.createElement('li');
  end.className = 'journey-step step-end';
  const time = document.createElement('span');
  time.className = 'step-time';
  time.textContent = journeyClock(trip.end);
  const body = document.createElement('div');
  body.className = 'step-body';
  const p = document.createElement('p');
  const strong = document.createElement('strong');
  strong.textContent = routeEnd()?.name || '';
  p.append(strong);
  body.append(p);
  end.append(time, body);
  items.push(end);
  return items;
}

// Which way out of the station after a train, when its exits are mapped.
const RAIL_KINDS = new Set(['train', 'metro', 'tram']);
function exitAfter(trip, i) {
  const leg = trip.legs[i], next = trip.legs[i + 1];
  if (!leg || !RAIL_KINDS.has(leg.kind) || next?.kind !== 'walk' || next.coords.length < 2) return '';
  const at = leg.to;
  if (!Number.isFinite(at.lat) || !Number.isFinite(at.lng)) return '';
  S.exits ??= new Map();
  const key = exitKey(at);
  if (!S.exits.has(key)) {
    S.exits.set(key, null);
    fetchExits(at).then((list) => {
      S.exits.set(key, list);
      if (S.view === 'preview' && S.mode === 'transit') renderJourney();
    }).catch(() => {});
    return '';
  }
  const list = S.exits.get(key);
  return list?.length ? exitWords(pickExit(list, next.coords), t) : '';
}

function renderJourney() {
  const on = S.mode === 'transit' && !seaShown();
  $('preview').classList.toggle('is-transit', on);
  $('journey').hidden = !on;
  if (!on) return;
  const kind = S.journeyWhen.kind;
  $('journey-when-kind').value = kind;
  $('journey-when-time').hidden = kind === 'now';
  if (kind !== 'now' && S.journeyWhen.at && document.activeElement !== $('journey-when-time')) $('journey-when-time').value = localInput(S.journeyWhen.at);
  const j = S.routeState === 'ready' ? S.journey : null;
  const trips = j?.trips || [];
  const open = !!(j?.open && trips[j.pick]);
  const note = $('journey-note');
  const notes = [];
  if (j && !trips.length) notes.push(t('journeyNone'));
  if (j && S.stops.length) notes.push(t('journeyStopsIgnored'));
  // Walking there might be quickest of all.
  if (j?.walk && !open) notes.push(t('journeyWalkOnly', { time: fmtDuration(j.walk.seconds, getLang()) }));
  note.textContent = notes.join(' ');
  note.hidden = !notes.length;
  $('journey-list').hidden = open;
  $('journey-list').setAttribute('role', 'radiogroup');
  $('journey-list').replaceChildren(...(open ? [] : trips.map(journeyCard)));
  $('journey-earlier').hidden = open || !j?.earlier || !trips.length;
  $('journey-later').hidden = open || !j?.later || !trips.length;
  $('journey-earlier').disabled = !!j?.busy;
  $('journey-later').disabled = !!j?.busy;
  $('journey-detail').hidden = !open;
  if (open) {
    const trip = trips[j.pick];
    const changes = trip.transfers ? t('journeyChanges', { n: trip.transfers }) : t('journeyChangesNone');
    $('journey-head').textContent = `${journeyClock(trip.start)} – ${journeyClock(trip.end)} · ${fmtDuration(trip.seconds, getLang())} · ${changes}`;
    $('journey-steps').replaceChildren(...journeySteps(trip));
    $('journey-ride').hidden = !trip.legs.some((l) => l.kind !== 'walk');
    $('journey-ride-note').hidden = $('journey-ride').hidden;
  }
}

/* ---------- Traffic for each route choice ---------- */

const withTraffic = (r) => r.time + (r.traffic?.delay || 0);

// A route with the traffic lights known along it, for working out its fuel.
const withLights = (r) => ({ ...r, lights: !onFoot() && alongOf(r) ? countLights(alongOf(r).features) : 0 });
// How much more or less fuel this route takes than the car's figure says for its length.
const fuelOf = (r) => (onFoot() ? 1 : fuelFactor(withLights(r), vehicle(), driveMode()));

function fastestNow(routes) {
  let best = 0;
  routes.forEach((r, i) => { if (withTraffic(r) < withTraffic(routes[best])) best = i; });
  return best;
}

function loadRouteTraffic(routes) {
  S.optionTrafficCtrl?.abort();
  if (!CONFIG.server || !S.settings.traffic || onFoot() || S.noTrafficKey) return;
  const ctrl = new AbortController();
  S.optionTrafficCtrl = ctrl;
  const each = (r) => fetchTraffic(r, 0, { signal: ctrl.signal }).then((tr) => { r.traffic = tr; }).catch((e) => {
    // The server has no TomTom key: no point asking again this time round.
    if (e?.kind === 'no key') S.noTrafficKey = true;
  });
  Promise.all(routes.map(each)).then(() => {
    if (ctrl.signal.aborted || S.routes !== routes || S.view !== 'preview') return;
    // Unless you've already picked one, the quickest right now is chosen for you;
    // for a new driver, the calmest that isn't much slower in this traffic.
    const best = newDriver() ? calmest(routes, withTraffic).index : fastestNow(routes);
    if (!S.routePicked && best !== S.selected && (newDriver() || withTraffic(routes[S.selected]) - withTraffic(routes[best]) >= 120)) {
      S.selected = best;
      mapView?.showRoutes(routes, best);
    }
    renderRoutes();
  });
}

function routeErrorKey(err) {
  return { offline: 'errOffline', busy: 'errBusy', no_route: 'errNoRoute', too_far: 'errTooFar' }[err.code] || 'errOffline';
}

function renderRoutes() {
  const status = $('route-status');
  status.classList.toggle('is-error', S.routeState === 'error');
  status.replaceChildren();
  if (S.routeState === 'locating') status.textContent = t('findingYou');
  if (S.routeState === 'loading') status.textContent = S.routeProgress ? t('findingLong', S.routeProgress) : t('findingRoutes');
  if (S.routeState === 'error') {
    const msg = document.createElement('p');
    msg.textContent = t(S.routeError);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'link-btn';
    retry.textContent = t('retry');
    retry.addEventListener('click', loadRoutes);
    status.append(msg, retry);
    // Without your location, a route can still start from somewhere you choose.
    if (S.routeError === 'gpsDenied' || S.routeError === 'gpsNone') {
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'link-btn';
      choose.textContent = t('chooseStart');
      choose.addEventListener('click', () => openEndSearch('start'));
      status.append(choose);
    }
  }

  const list = $('route-list');
  list.setAttribute('role', 'radiogroup');
  const pv = onFoot() ? null : pricedVehicle();
  const eco = onFoot() ? null : thriftiest(S.routes.map(withLights), vehicle(), driveMode(), withTraffic);
  const calm = newDriver() ? calmest(S.routes, withTraffic) : null;
  list.replaceChildren(...S.routes.map((r, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-opt';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(i === S.selected));
    const time = document.createElement('span');
    time.className = 'route-time';
    time.textContent = fmtDuration(withTraffic(r), getLang());
    const dist = document.createElement('span');
    dist.className = 'route-dist';
    dist.textContent = fmtDistance(r.distanceKm * 1000);
    btn.append(time, dist);
    // When you'd get there, and the main roads on the way.
    const via = document.createElement('span');
    via.className = 'route-via';
    const clock = arriveClock(withTraffic(r) + stayTotal());
    via.textContent = r.via.length ? t('arriveVia', { clock, road: r.via.join(', ') }) : t('arriveOnly', { clock });
    btn.append(via);
    // Too far for the routing server in one go: worked out in parts and joined.
    if (r.pieces > 1) {
      const note = document.createElement('span');
      note.className = 'route-via route-pieces';
      note.textContent = t('routePieces', { n: r.pieces });
      btn.append(note);
    }
    // Where the traffic is, along the whole way.
    if (r.traffic) {
      const bar = document.createElement('span');
      bar.className = 'route-bar';
      bar.setAttribute('aria-hidden', 'true');
      bar.style.background = trafficGradient(trafficBar(r.length, r.traffic), TRAFFIC_BAR);
      btn.append(bar);
    }
    const tags = document.createElement('span');
    tags.className = 'route-tags';
    // Motorcycles don't pay tolls in Malaysia, so the tag would only mislead.
    if (r.hasToll && S.mode !== 'motorcycle') tags.append(tag(tollTag(r)));
    if (r.hasFerry) tags.append(tag(t('ferry')));
    if (S.scenic && (S.mode === 'car' || S.mode === 'motorcycle')) tags.append(tag(t('tagScenic'), 'tag-clear'));
    const shades = S.mode === 'walk' && S.shade?.ready && S.shade.key === S.routes.map((x) => x.id).join(',') ? S.shade.list : null;
    if (shades && S.routes.length > 1 && shadiest(S.routes, shades) === i && shades[i].metres >= 100) tags.append(tag(t('tagShade'), 'tag-clear'));
    const cost = pv ? tripPlan(pv, r.distanceKm, fuelOf(r))?.cost : null;
    if (cost != null) tags.append(tag(t(pv.kind === 'ev' ? 'costEv' : 'costFuel', { cost: money(cost) }), 'tag-cost'));
    const lights = !onFoot() && alongOf(r) ? countLights(alongOf(r).features) : 0;
    if (lights) tags.append(tag(t('lightsCount', { n: lights }), 'tag-cost'));
    const cams = !onFoot() && S.settings.speedCameras ? alongOf(r)?.cameras.length || 0 : 0;
    if (cams) tags.append(tag(cams === 1 ? t('camerasOne') : t('camerasCount', { n: cams }), 'tag-cam'));
    if (r.traffic) {
      const slow = r.traffic.delay >= 120;
      tags.append(tag(slow ? t('trafficDelayTag', { time: fmtDuration(r.traffic.delay, getLang()) }) : t('trafficClearTag'), slow ? 'tag-slow' : 'tag-clear'));
    }
    // The one that uses least fuel, and how much less than the quickest.
    if (eco && i === eco.index) {
      const word = vehicle()?.kind === 'ev' ? 'ecoEv' : 'ecoFuel';
      const pct = Math.round(eco.share * 100);
      const leaf = tag(pct >= 1 ? t(`${word}Less`, { pct }) : t(word), 'tag-eco');
      leaf.insertAdjacentHTML('afterbegin', UI.leaf);
      tags.append(leaf);
    }
    // The quickest of the routes on offer: "now" once the traffic on each is known.
    if (S.routes.length > 1 && i === fastestNow(S.routes)) {
      tags.append(tag(t(S.routes.every((x) => x.traffic) ? 'fastestNow' : 'fastest'), 'tag-best'));
    }
    // New to driving: the turns across the traffic on each, and the calmest.
    if (calm) {
      if (!calm.quickest && i === calm.index) tags.append(tag(t('calmer'), 'tag-calm'));
      tags.append(tag(hardTag(calm.hard[i], (r.sides || []).some((x) => x.side === 'right')), 'tag-cost'));
    }
    btn.append(tags);
    btn.addEventListener('click', () => selectRoute(i));
    li.append(btn);
    return li;
  }));

  const ready = S.routeState === 'ready' && S.routes.length > 0;
  if (ready) { loadAlong(); loadOtherWay(); }
  $('start').disabled = !ready && !seaFirst();
  $('add-stop').disabled = !ready;
  renderActions();
  renderPlan();
  renderSea();
  renderJourney();
  renderMapExtras();
  updateBottomInset();
}

// Where traffic keeps right, it's the left turns that cross it (see sides.js).
function hardTag({ right, left = 0, uturn }, rightHand = false) {
  if (!right && !left && !uturn) return t(rightHand ? 'hardNoneLeft' : 'hardNone');
  const parts = [];
  if (right) parts.push(right === 1 ? t('hardRightOne') : t('hardRight', { n: right }));
  if (left) parts.push(left === 1 ? t('hardLeftOne') : t('hardLeft', { n: left }));
  if (uturn) parts.push(uturn === 1 ? t('hardUturnOne') : t('hardUturn', { n: uturn }));
  return parts.join(', ');
}

function tag(text, kind = '') {
  const el = document.createElement('span');
  el.className = kind ? `tag ${kind}` : 'tag';
  el.textContent = text;
  return el;
}

function selectRoute(i) {
  if (!S.routes[i]) return;
  S.selected = i;
  S.routePicked = true;
  renderRoutes();
  mapView?.showRoutes(S.routes, i);
  prefetchRoadDetails(S.routes[i]);
}

// The clock time you'd arrive, leaving now.
// When you'd get there, on the clocks there: "3:30 pm Thailand time" where
// they're not the same as this phone's.
function arriveClock(seconds, place = S.dest) {
  const at = new Date(Date.now() + seconds * 1000);
  const there = clockThere(place, at.getTime());
  const day = (d) => d.toLocaleDateString('en-CA', there ? { timeZone: there.zone } : {});
  const later = day(at) !== day(new Date());
  return `${fmtClock(at, getLang(), there?.zone)}${later ? ` ${t('tomorrow')}` : ''}${there ? ` ${t('timeThere', { country: countryName(place.country) })}` : ''}`;
}

const TRAFFIC_BAR = { clear: '#2E9E5B', slow: '#F5A524', jam: '#D93025' };

/* ---------- On the map while choosing: labels, cameras, warnings ---------- */

// The other way (with or without tolls) only when it is a real choice.
function otherChoice(route) {
  const other = S.otherWay;
  if (other?.state !== 'ready' || S.mode !== 'car' || !route) return null;
  const differs = other.free ? !other.route.hasToll && route.hasToll : other.route.hasToll;
  return differs ? other : null;
}

function takeOtherWay() {
  const box = $('avoid-tolls');
  box.checked = !!S.otherWay?.free;
  box.dispatchEvent(new Event('change'));
}

// "RM27.10", "Tol" or "Tiada tol" beside a route on the map.
function mapTollNote(route, tolls) {
  if (S.mode !== 'car') return '';
  if (!route.hasToll) return t('noTolls');
  const sum = tolls ? tollTotal(tolls) : null;
  if (sum?.total != null) return `RM${money(sum.total)}${sum.unknown ? '+' : ''}`;
  return t('tollStill');
}

// Pixels a metre will be once these lines are fitted to the map, as fitRoutes does.
function fittedScale(lines) {
  let w = Infinity, e = -Infinity, so = Infinity, n = -Infinity;
  for (const c of lines) for (const [lng, lat] of c) {
    if (lng < w) w = lng;
    if (lng > e) e = lng;
    if (lat < so) so = lat;
    if (lat > n) n = lat;
  }
  if (!Number.isFinite(w)) return null;
  const pad = mapPadding();
  const k = Math.cos((((so + n) / 2) * Math.PI) / 180);
  const across = Math.max(1, (e - w) * k * 111320), down = Math.max(1, (n - so) * 111320);
  const room = [Math.max(80, innerWidth - pad.left - pad.right), Math.max(80, innerHeight - pad.top - pad.bottom)];
  return Math.min(room[0] / across, room[1] / down);
}

function renderMapLabels() {
  const ready = S.view === 'preview' && !S.overlay && S.routeState === 'ready' && S.routes.length > 0;
  if (!ready) {
    mapView.setRouteLabels([]);
    mapView.setOtherWay(null);
    return;
  }
  const lang = getLang();
  const other = otherChoice(S.routes[S.selected]);
  const lines = [...S.routes.map((r) => r.coords), ...(other ? [other.route.coords] : [])];
  const key = [...S.routes.map((r) => r.id), other ? other.route.id : ''].join(',');
  const words = [
    ...S.routes.map((r) => ({ time: fmtDuration(withTraffic(r), lang), note: mapTollNote(r, alongOf(r)?.tolls) })),
    ...(other ? [{ time: fmtDuration(other.route.time, lang), note: mapTollNote(other.route, other.tolls) }] : []),
  ];
  // Placed again when the routes change, or the words make a label much wider.
  const sizes = words.map((w) => labelSize(w.time, w.note));
  const sizeKey = sizes.map((z) => Math.round(z.w / 16)).join(',');
  if (S.labelSpots?.key !== key || S.labelSpots.sizeKey !== sizeKey) {
    S.labelSpots = { key, sizeKey, spots: labelSpots(lines, { pxPerM: fittedScale(lines), sizes }) };
  }
  const spots = S.labelSpots.spots;
  const labels = S.routes.map((r, i) => ({
    key: r.id,
    index: i,
    lng: spots[i][0],
    lat: spots[i][1],
    ...words[i],
    selected: i === S.selected,
  }));
  if (other) {
    const at = spots[S.routes.length];
    labels.push({ key: 'other', other: true, lng: at[0], lat: at[1], ...words[S.routes.length], selected: false });
  }
  mapView.setRouteLabels(labels, (l) => (l.other ? takeOtherWay() : selectRoute(l.index)));
  mapView.setOtherWay(other ? other.route.coords : null);
}

// Speed cameras on the map: on the chosen route while choosing, and on the way while driving.
function renderMapCameras() {
  if (!mapView) return;
  const on = S.settings.speedCameras && S.settings.camerasMap && !onFoot();
  let list = [];
  if (on && S.view === 'preview' && !S.overlay) list = alongOf(S.routes[S.selected] || {})?.cameras || [];
  if (on && S.view === 'nav') list = S.cameras || [];
  const key = list.map((c) => c.id ?? `${c.lng},${c.lat}`).join('|');
  if (key === S.camerasKey) return;
  S.camerasKey = key;
  mapView.setCameras(list);
}

function renderMapTools() {
  const route = S.routes[S.selected];
  const cams = route && !onFoot() && S.settings.speedCameras ? alongOf(route)?.cameras.length || 0 : 0;
  $('map-tools').hidden = !(S.view === 'preview' && !S.overlay && S.routeState === 'ready' && cams > 0);
  const btn = $('btn-cams');
  btn.setAttribute('aria-pressed', String(!!S.settings.camerasMap));
  btn.classList.toggle('is-on', !!S.settings.camerasMap);
}

function toggleMapCameras() {
  setSetting('camerasMap', !S.settings.camerasMap);
  renderMapTools();
  renderMapCameras();
  toast(t(S.settings.camerasMap ? 'camsShown' : 'camsHidden'));
}

// The states under an official warning that the chosen route goes through, lit
// up, and a storm where the route goes into the first of them.
function renderMapWarnings() {
  const route = S.routes[S.selected];
  const w = S.weather;
  const names = S.view === 'preview' && !S.overlay && route && w?.routeId === route.id && w.entries && !w.pending
    ? [...new Set((w.warnings || []).flatMap((x) => x.states))].filter((n) => w.entries.some((e) => e.name === n))
    : [];
  // The storm goes on the first warned stretch, clear of where you start and of the labels.
  const stretch = names.length ? stretchIn(w.entries, names, route.length) : null;
  const along = stretch ? Array.from({ length: 9 }, (_, i) => pointAt(route, stretch.from + ((stretch.to - stretch.from) * (i + 1)) / 10)) : [];
  const into = stretch ? clearOfLabels(along) : null;
  const key = names.length ? `${route.id}|${names.join(',')}|${getLang()}|${S.labelSpots?.key || ''}` : '';
  if (key === S.warnMapKey) return;
  S.warnMapKey = key;
  if (!names.length) { mapView.setWarnings([], null); return; }
  const warn = mainWarning(w.warnings);
  const label = warn ? t('warnOnRoute', { title: warnTitle(warn) }) : '';
  loadStates().then((states) => {
    if (S.warnMapKey !== key) return;
    mapView.setWarnings(shapesOf(states, names), into ? { lng: into[0], lat: into[1], label } : null);
  }).catch(() => { /* the card still says it */ });
}

// Of points along the route, one that no label covers: worked out on the screen
// when the map can say where things are, or by distance when it can't.
function clearOfLabels(points) {
  const spots = (S.labelSpots?.spots || []).filter(Boolean);
  const px = points.map(([lng, lat]) => mapView.screenPoint(lng, lat));
  const boxes = spots.map(([lng, lat]) => mapView.screenPoint(lng, lat));
  if (px.some((p) => !p) || boxes.some((b) => !b)) return clearOf(points, spots);
  const i = clearOfBoxes(px, boxes.map(([x, y]) => [x - LABEL_BOX.left, y - LABEL_BOX.up, x + LABEL_BOX.right, y + LABEL_BOX.down]));
  return points[i];
}

function renderMapExtras() {
  if (!mapView) return;
  mapView.setJunctionRoads(S.view === 'nav' && !onFoot() && (!!S.settings.view3d || !!S.settings.satellite));
  if (S.view !== 'nav') renderTurnArrow(null);
  if (S.view !== 'nav') renderRoadSigns({ onRoute: false });
  renderMapLabels();
  renderMapCameras();
  renderMapTools();
  renderMapWarnings();
}

/* ---------- The plan: stops, fuel, prayer ---------- */

const refillWord = (kind) => t(kind === 'ev' ? 'refillEv' : 'refillFuel');
const kmText = (km) => fmtDistance(Math.max(0, km) * 1000);
const amountText = (n) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));
const money = (n) => n.toFixed(2);
const locale = () => localeOf(getLang());
const dateText = (iso) => (iso ? new Date(`${iso}T12:00:00+08:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) : '');
const categoryName = (c) => ({ fuel: 'nameFuel', ev: 'nameEv', rest: 'nameRest', surau: 'nameSurau', food: 'nameFood', drivethru: 'nameDriveThru', night: 'nameNight' }[c]);

function renderPlan() {
  const route = S.routes[S.selected];
  const ready = S.routeState === 'ready' && route;
  $('plan').hidden = !ready;
  $('preview-strip').hidden = !ready;
  if (!ready) return;

  $('plan-stops').replaceChildren(...S.stops.map((stop, i) => {
    const row = document.createElement('div');
    row.className = 'stop-row';
    const icon = document.createElement('span');
    icon.className = 'plan-icon';
    icon.innerHTML = CATEGORY_ICONS[stop.category] || UI.plus;
    const main = document.createElement('div');
    main.className = 'plan-main';
    const name = document.createElement('strong');
    name.textContent = stop.name;
    main.append(name);
    if (stop.charge) {
      const more = document.createElement('span');
      const c = stop.charge;
      more.textContent = t('evStopDetail', { time: c.minutes ? fmtDuration(c.minutes * 60, getLang()) : '?', to: c.to ?? '?', arrive: c.arrive ?? '?' });
      main.append(more);
    }
    // A day out: when you'd get there, and how long you'll stay.
    const when = dayPlan(route)?.stops[i];
    if (when) {
      const line = document.createElement('span');
      line.className = `stop-when${when.shut ? ' is-shut' : ''}`;
      const lang = getLang();
      line.textContent = when.stay ? t('stopWhenStay', { arrive: fmtClock(new Date(when.arrive), lang), leave: fmtClock(new Date(when.leave), lang) }) : t('stopWhen', { arrive: fmtClock(new Date(when.arrive), lang) });
      if (when.shut) line.textContent += ` · ${t('dayShut')}`;
      main.append(line);
    }
    if (!stop.charge) main.append(staySelect(stop));
    // Picking someone up here: their number, to tell them when you're close.
    if (stop.phone != null) {
      const phone = document.createElement('input');
      phone.type = 'tel';
      phone.className = 'text-input stop-phone';
      phone.value = stop.phone;
      phone.placeholder = t('pickupPhone');
      phone.setAttribute('aria-label', t('pickupPhoneAria', { name: stop.name }));
      phone.autocomplete = 'tel';
      phone.addEventListener('change', () => setStopPhone(stop, phone.value));
      main.append(phone);
    }
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'icon-btn stop-remove';
    label(removeBtn, t('removeStop', { name: stop.name }), UI.close);
    removeBtn.addEventListener('click', () => {
      S.stops.splice(i, 1);
      if (!S.stops.some((st) => st.charge)) S.evPlan = null;
      mapView?.setStopPins(stopPins());
      loadRoutes();
    });
    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'icon-btn stop-pickup';
    pickBtn.setAttribute('aria-pressed', String(stop.phone != null));
    label(pickBtn, t('pickupToggle', { name: stop.name }), UI.phone);
    pickBtn.addEventListener('click', () => {
      if (stop.phone != null) delete stop.phone;
      else stop.phone = '';
      renderPlan();
      if (stop.phone != null) setTimeout(() => $('plan-stops').querySelectorAll('.stop-phone')[S.stops.filter((x) => x.phone != null).indexOf(stop)]?.focus(), 0);
    });
    row.append(icon, main, pickBtn, removeBtn);
    return row;
  }));

  renderPlanDay(route);
  renderPlanShade(route);
  renderPlanDriveProfile(route);
  renderPlanWild(route);
  renderPlanSun(route);
  renderPlanBorder(route);
  renderPlanSide(route);
  renderPlanCountry(route);
  renderPlanLaws(route);
  renderPlanFuelGap(route);
  renderPlanTollsAbroad(route);
  renderPlanSaveMap(route);
  renderPlanSg(route);
  renderPlanFly(route);
  renderPlanFerry(route);
  renderPlanTide(route);
  renderPlanLorry();
  renderPlanPack();
  renderPlanCross();
  renderPlanOrder();
  renderPlanNote();
  renderPlanHoliday(route);
  renderPlanOpen(route);
  renderPlanPnr(route);
  renderPlanMeet(route);
  renderPlanAlong(route);
  renderPlanSights(route);
  renderPlanFuel(route);
  renderPlanToll(route);
  renderPlanTng(route);
  renderPlanOtherWay(route);
  renderPlanClimb(route);
  renderPlanHill(route);
  renderPlanBends(route);
  renderPlanUnlit(route);
  renderPlanNarrow(route);
  renderPlanJumaat(route);
  renderPlanMarket(route);
  renderPlanEts(route);
  renderPlanRules(route);
  renderPlanAvoid(route);
  renderPlanKnown(route);
  renderPlanWalk(route);
  renderPlanProfile(route);
  renderPlanDark(route);
  renderPlanStorm(route);
  renderPlanHaze(route);
  renderPlanOffline(route);
  renderPlanArrive(route);
  renderPlanBest(route);
  renderPlanKampung(route);
  renderPlanConvoy();
  renderPlanParking();
  renderPlanDropOff();
  renderPlanPhotos();
  renderPlanWeather(route);
  renderPlanMall();
  renderPlanPrayer(route);
  renderStrip($('preview-strip'), route, 0, false);
  // A line with nothing on it but the destination says nothing.
  $('preview-strip').hidden = !$('preview-strip').querySelector('.mark:not(.mark-end)');
}

function renderPlanFuel(route) {
  const v = pricedVehicle();
  const row = $('plan-fuel');
  row.hidden = onFoot();
  const look = S.looks[driveMode()] || DEFAULT_LOOKS.car;
  const lookKey = `${look.body}|${look.color}`;
  if ($('plan-car-pic').dataset.look !== lookKey) {
    $('plan-car-pic').dataset.look = lookKey;
    $('plan-car-pic').innerHTML = vehiclePicture(look);
  }
  $('plan-car-name').textContent = v?.name || t(S.mode === 'motorcycle' ? 'motoYours' : 'carYours');
  $('plan-fuel-edit').textContent = t(v ? 'vehEditBtn' : 'vehAddBtn');
  $('plan-level-row').hidden = !v?.range;
  $('plan-charge').hidden = true;
  $('plan-fuel-price').hidden = true;
  $('plan-car-gauges').hidden = true;
  row.classList.remove('is-short', 'is-tight');
  if (!v) {
    $('plan-fuel-title').textContent = t('vehAdd');
    $('plan-fuel-detail').textContent = t('vehAddDetail');
    return;
  }
  const plan = tripPlan(v, route.distanceKm, fuelOf(route));
  const refill = refillWord(v.kind);
  if (plan.used != null) {
    $('plan-fuel-title').textContent = plan.cost != null
      ? t('planUsedCost', { amount: amountText(plan.used), unit: plan.unit, cost: money(plan.cost) })
      : t('planUsed', { amount: amountText(plan.used), unit: plan.unit });
    // Where the price came from, when it wasn't typed in.
    if (plan.cost != null && v.priceFrom === 'official') {
      $('plan-fuel-price').hidden = false;
      $('plan-fuel-price').textContent = t(isStale(S.fuel) ? 'fuelPriceOld' : 'fuelPriceOfficial', { grade: t(`grade_${v.grade}`), price: money(v.price), date: dateText(S.fuel.date) });
    }
  } else {
    $('plan-fuel-title').textContent = t('planRangeNow', { km: kmText(plan.rangeNow) });
  }
  // Subsidised petrol: say so when this trip takes the month near its limit.
  $('plan-budi').hidden = true;
  if (v.grade === BUDI_GRADE && plan.used > 0 && plan.unit === 'L') {
    const after = budiAfter(budiUsed(keptTrips(), load('budi', null)), plan.used);
    if (after.near) {
      $('plan-budi').hidden = false;
      $('plan-budi').classList.toggle('is-over', after.over);
      $('plan-budi').textContent = t('budiPlan', { litres: amountText(after.litres), limit: after.limit });
    }
  }
  // How full the tank or battery will be on arrival, and how far it goes now.
  if (v.range && plan.rangeAtEnd != null) {
    const pct = Math.max(0, Math.round((plan.rangeAtEnd / v.range) * 100));
    $('plan-car-gauges').hidden = false;
    $('plan-car-arrive-fill').style.transform = `scaleX(${Math.min(1, pct / 100)})`;
    $('plan-car-arrive-text').textContent = t(v.kind === 'ev' ? 'carArriveEv' : 'carArrive', { pct });
    $('plan-car-range').textContent = t('carRange', { km: kmText(plan.rangeNow) });
  }
  let detail;
  if (plan.status === 'enough') detail = t('planEnough', { km: kmText(plan.rangeAtEnd) });
  else if (plan.status === 'tight') {
    detail = plan.refillWithinKm > 1 ? t('planTight', { refill, km: kmText(plan.refillWithinKm) }) : t('planTightNow', { refill });
  } else if (plan.status === 'short') {
    detail = plan.refillWithinKm > 1 ? t('planShort', { refill, km: kmText(plan.refillWithinKm) }) : t('planShortNow', { refill });
  } else detail = t('planNoRange', { refill });
  // An electric car on a trip it can't make in one go: TomTom can say where to charge.
  const charging = S.stops.some((st) => st.charge);
  if (charging && S.evPlan) {
    detail = t('evArrive', { pct: S.evPlan.arrive ?? '?', time: fmtDuration(S.evPlan.charging * 60, getLang()) });
  }
  const canPlan = v.kind === 'ev' && !!CONFIG.server && !!evCar(v) && !charging && (plan.status === 'short' || plan.status === 'tight');
  $('plan-charge').hidden = !canPlan;
  $('plan-charge').textContent = t(S.evPlanning ? 'evPlanning' : 'evPlan');
  $('plan-charge').disabled = !!S.evPlanning;
  $('plan-fuel-detail').textContent = detail;
  row.classList.toggle('is-short', !charging && plan.status === 'short');
  row.classList.toggle('is-tight', !charging && plan.status === 'tight');
  $('plan-level').value = String(v.level);
  $('plan-level-value').textContent = `${v.level}%`;
}

/* ---------- Tolls, R&Rs and cameras along each route ---------- */

const ALONG_RAIL_MAX = 40;
const ALONG_WAIT_MS = 500;
const ALONG_SLOW_MS = 8000;      // still looking after this long: say the map server is slow
const SHOW_LOADING_KM = 30;

// One request for every route on offer, a moment after they arrive.
function loadAlong() {
  if (S.view !== 'preview') return;
  const routes = onFoot() ? [] : S.routes.slice(0, 3);
  const opts = {
    tolls: S.mode !== 'motorcycle' && routes.some((r) => r.hasToll),
    cameras: !!S.settings.speedCameras,
    rests: true,
  };
  const key = `${routes.map((r) => r.id).join(',')}|${opts.tolls}|${opts.cameras}`;
  if (S.along?.key === key) return;
  S.alongCtrl?.abort();
  clearTimeout(S.alongTimer);
  if (!routes.length) { S.along = null; return; }
  const ctrl = new AbortController();
  S.alongCtrl = ctrl;
  S.along = { key, state: 'loading', byRoute: new Map() };
  S.alongPick = null;
  S.alongTimer = setTimeout(() => {
    const marks = togetherReady() ? fetchMarks(marksBox(routes), { signal: ctrl.signal }).catch(() => []) : Promise.resolve([]);
    // Taking a while: the map's servers are busy, and it's worth saying so.
    setTimeout(() => {
      if (S.along?.key !== key || S.along.state !== 'loading') return;
      S.along.slow = true;
      if (S.view === 'preview') renderRoutes();
    }, ALONG_SLOW_MS);
    // First what matters before setting off: tolls, cameras and R&Rs. Lights,
    // bumps and crossings, which are many more, are asked for after.
    Promise.all([findAlong(routes, { signal: ctrl.signal, waits: QUICK_WAITS, ...opts }), marks, ...routes.map(routeCountries)]).then(([found, fixes]) => {
      if (S.along?.key !== key) return;
      S.marks = fixes;
      const fixed = { ...found, features: [], cameras: shownCameras(lawful(markCameras(found.cameras, fixes))) };
      const byRoute = new Map(routes.map((r) => {
        const on = alongRoute(r, fixed);
        return [r.id, { ...on, plazas: on.tolls, tolls: priceTolls(r, on.tolls, S.driverFares) }];
      }));
      S.along = { key, state: 'ready', byRoute, found: { ...found, features: [] }, features: 'loading' };
      askDriverFares(routes, key);
      loadAlongFeatures(routes, key, ctrl);
    }).catch(() => {
      if (S.along?.key === key && !ctrl.signal.aborted) S.along = { key, state: 'error', byRoute: new Map() };
    }).finally(() => {
      if (S.along?.key === key && S.view === 'preview') renderRoutes();
    });
  }, ALONG_WAIT_MS);
}

// Lights, bumps and railway crossings along each route, once the tolls are in.
function loadAlongFeatures(routes, key, ctrl) {
  fetchAlong(routes, { signal: ctrl.signal, waits: SLOW_WAITS, tolls: false, cameras: false, rests: false, features: true })
    .then((got) => {
      if (S.along?.key !== key) return;
      S.along.found = { ...S.along.found, features: got.features };
      const feats = markFeatures(got.features, S.marks || []);
      for (const r of routes) {
        const on = S.along.byRoute.get(r.id);
        if (on) on.features = featuresOnRoute(r, feats);
      }
      S.along.features = 'ready';
    })
    .catch(() => { if (S.along?.key === key) S.along.features = 'error'; })
    .finally(() => { if (S.along?.key === key && S.view === 'preview') renderRoutes(); });
}

// What Pintu's drivers paid at plazas with no announced fare, asked once per plaza.
async function askDriverFares(routes, key) {
  if (!CONFIG.server) return;
  S.driverFares ||= {};
  S.faresAsked ||= new Set();
  const ids = [];
  for (const r of routes) {
    for (const toll of S.along.byRoute.get(r.id)?.tolls || []) {
      if (toll.fare == null && !S.faresAsked.has(toll.id)) ids.push(toll.id);
    }
  }
  const want = [...new Set(ids)].slice(0, 80);
  if (!want.length) return;
  for (const id of want) S.faresAsked.add(id);
  let got;
  try { got = await get(`/fares?ids=${encodeURIComponent(want.join(','))}`); } catch { return; }
  Object.assign(S.driverFares, got?.fares || {});
  if (S.along?.key !== key || S.along.state !== 'ready') return;
  for (const r of routes) {
    const on = S.along.byRoute.get(r.id);
    if (on) on.tolls = priceTolls(r, on.plazas, S.driverFares);
  }
  if (S.view === 'preview') renderRoutes();
}

function retryAlong() {
  if (S.along) S.along.key = '';
  loadAlong();
  renderRoutes();
}

const alongOf = (route) => (S.along?.state === 'ready' ? S.along.byRoute.get(route.id) || null : null);

// The toll tag on a route option: its price when the plazas are known.
function tollTag(route) {
  const on = alongOf(route);
  const sum = on ? tollTotal(on.tolls) : null;
  if (sum?.total != null) return t(sum.unknown ? 'tollRmSome' : 'tollRm', { total: money(sum.total) });
  return route.tollKm >= 1 ? t('tollKm', { km: kmText(route.tollKm) }) : t('tollStill');
}

function renderPlanToll(route) {
  const wrap = $('plan-toll-wrap');
  const state = S.along?.state;
  const on = alongOf(route);
  const tolls = on?.tolls || [];
  const show = S.mode === 'car' && (route.hasToll || tolls.length > 0) && !!state;
  wrap.hidden = !show;
  if (!show) return;
  const sum = tollTotal(tolls);
  const title = $('plan-toll-title');
  const detail = $('plan-toll-detail');
  const canOpen = state === 'ready' && tolls.length > 0;
  if (state === 'loading') {
    title.textContent = t('tollCardTitle');
    detail.textContent = t(S.along.slow ? 'tollCardSlow' : 'tollCardLoading');
  } else if (state === 'error') {
    title.textContent = t('tollCardTitle');
    detail.textContent = t('tollCardFailed');
  } else if (!tolls.length) {
    title.textContent = t('tollCardRoad');
    detail.textContent = t('tollCardUnmapped');
  } else {
    title.textContent = sum.total == null ? t('tollCardNone', { n: sum.plazas })
      : t(sum.unknown ? 'tollCardSome' : 'tollCardAll', { total: money(sum.total) });
    const parts = [t('tollPlazaCount', { n: sum.plazas })];
    if (sum.roads.length) parts.push(t('tollFareFrom', { roads: sum.roads.join(', ') }));
    if (sum.byDrivers) parts.push(t('tollDriversCount', { n: sum.byDrivers }));
    parts.push(sum.priced ? (sum.unknown ? t('tollUnknownSome', { n: sum.unknown }) : '') : t('tollUnknownAll'));
    detail.textContent = parts.filter(Boolean).join(' · ');
  }
  const open = canOpen && !!S.tollOpen;
  $('plan-toll').setAttribute('aria-expanded', String(open));
  $('plan-toll').classList.toggle('is-open', open);
  $('plan-toll-chev').hidden = !canOpen;
  const list = $('toll-list');
  list.hidden = !open;
  if (!open) return;
  list.replaceChildren(...tolls.map((toll) => {
    const li = document.createElement('li');
    const km = document.createElement('span');
    km.className = 'toll-km';
    km.textContent = kmText(toll.along / 1000);
    const name = document.createElement('span');
    name.className = 'toll-name';
    const strong = document.createElement('strong');
    strong.textContent = toll.name || t(toll.gantry ? 'tollGantry' : 'tollPlazaUnnamed');
    name.append(strong);
    if (toll.road || toll.byDrivers) {
      const road = document.createElement('span');
      road.textContent = toll.road || t('tollByDrivers');
      name.append(road);
    }
    const fare = document.createElement('span');
    fare.className = toll.fare == null ? 'toll-fare is-unknown' : 'toll-fare';
    fare.textContent = toll.fare == null ? t('tollFareUnknown') : `RM${money(toll.fare)}`;
    li.append(km, name, fare);
    return li;
  }));
}

// The same trip the other way about tolls: what avoiding them costs in time,
// or what using them saves.
function loadOtherWay() {
  if (S.view !== 'preview' || S.mode !== 'car' || !S.routes.length || !S.routeFrom) return;
  const wantFree = !S.avoidTolls;
  const key = `${S.routes.map((r) => r.id).join(',')}|${wantFree}`;
  if (S.otherWay?.key === key) return;
  S.otherCtrl?.abort();
  if (wantFree && !S.routes.some((r) => r.hasToll)) { S.otherWay = null; return; }
  const ctrl = new AbortController();
  S.otherCtrl = ctrl;
  S.otherWay = { key, state: 'loading', free: wantFree };
  const finish = (next) => { if (S.otherWay?.key === key) S.otherWay = next; };
  // Only the free route servers: a comparison isn't worth TomTom's allowance.
  const providers = routeProviders().filter((p) => !p.plain);
  fetchRoutes({ from: S.routeFrom, to: routeEnd(), stops: S.stops, mode: S.mode, avoidTolls: wantFree, alternates: 0, id: 'pintu-compare', signal: ctrl.signal, calm: newDriver(), exclude: avoidPoints(), scenic: S.scenic }, { providers })
    .then(async ([route]) => {
      if (!route) throw new Error('no route');
      let tolls = null;
      if (!wantFree && route.hasToll) {
        const found = await findAlong([route], { signal: ctrl.signal, tolls: true, cameras: false, rests: false }).catch(() => null);
        tolls = found ? priceTolls(route, alongRoute(route, found).tolls) : null;
      }
      finish({ key, state: 'ready', free: wantFree, route, tolls });
    })
    .catch(() => { if (!ctrl.signal.aborted) finish({ key, state: 'error', free: wantFree }); })
    .finally(() => {
      if (S.otherWay?.key !== key || S.view !== 'preview') return;
      renderRoutes();
      // Its label is worth seeing too, unless you've moved the map yourself.
      if (otherChoice(S.routes[S.selected]) && !S.previewMoved && !S.overlay) fitRoutes();
    });
}

// "RM4.10", "at least RM4.10", or nothing when no fare is known.
function tollMoney(tolls) {
  const sum = tolls ? tollTotal(tolls) : null;
  if (sum?.total == null) return null;
  return sum.unknown ? t('otherAtLeast', { total: money(sum.total) }) : `RM${money(sum.total)}`;
}

/* ---------- Ferries ---------- */

// The route counts the time on the water, not the wait for the next sailing.
function renderPlanFerry(route) {
  const legs = ferryLegs(route);
  $('plan-ferry').hidden = !legs.length;
  if (!legs.length) return;
  const lang = getLang();
  $('plan-ferry-icon').innerHTML = turnIcon({ type: 28 });
  const names = legs.map((l) => t('ferryLeg', { name: l.name || t('ferry'), time: fmtDuration(l.seconds, lang) })).join(', ');
  $('plan-ferry-title').textContent = names;
  const detail = [t('ferryWait')];
  // The sea while you're on it, and the monsoon at the islands.
  const ends = legs.map((l) => { const [lng, lat] = pointAt(route, Math.min(route.length, l.at + l.km * 1000)); return { lng, lat }; });
  const island = monsoonIsland(ends, Date.now());
  if (island) detail.push(t('monsoonIsland', { name: island }));
  const waves = legs.map((l) => routeSea(route, l)).filter((h) => h != null);
  if (waves.length) {
    const h = Math.max(...waves);
    detail.push(seaWords(h, 'seaWaves'), t('marineCredit'));
  }
  $('plan-ferry-detail').textContent = detail.join(' ');
  const link = $('plan-ferry-times');
  link.href = timetableSearch(legs[0].name, t('ferryTimesWords'));
  link.textContent = t('ferryTimes');
}

// How high the waves are, in words: "Laut: ombak hingga 1,8 m, sederhana."
function seaWords(h, key) {
  const state = seaState(h);
  const words = t(key, { h: h.toLocaleString(localeOf(getLang()), { maximumFractionDigits: 1, minimumFractionDigits: 1 }), state: t(`sea_${state}`) });
  return h >= ROUGH_M ? `${words} ${t('seaRough')}` : words;
}

// The waves on a ferry crossing of the route, while you'd be on it: metres, or
// null while it's asked for (the plan is drawn again when it's known).
function routeSea(route, leg) {
  S.seaAsk ??= new Map();
  const key = `${route.id}:${Math.round(leg.at)}`;
  const known = S.seaAsk.get(key);
  if (known) return known.h ?? null;
  S.seaAsk.set(key, { h: null });
  const s = Math.min(route.length, leg.at + (leg.km * 1000) / 2);
  const [lng, lat] = pointAt(route, s);
  const start = Date.now() + timeBetween(route, 0, leg.at) * 1000;
  fetchWaves([{ lng, lat }], start, start + leg.seconds * 1000).then(([h]) => {
    S.seaAsk.set(key, { h });
    if (h != null && S.view === 'preview' && S.routes[S.selected] === route) renderPlanFerry(route);
  }).catch(() => {});
  return null;
}

// The waves over the next 12 hours on a crossing to somewhere no road goes.
function crossingSea(from, to) {
  S.seaAsk ??= new Map();
  const mid = { lng: (from.lng + to.lng) / 2, lat: (from.lat + to.lat) / 2 };
  const key = `${mid.lng.toFixed(3)},${mid.lat.toFixed(3)}`;
  const known = S.seaAsk.get(key);
  if (known) return known.h ?? null;
  S.seaAsk.set(key, { h: null });
  const now = Date.now();
  fetchWaves([mid], now, now + 12 * 3600e3).then(([h]) => {
    S.seaAsk.set(key, { h });
    if (h != null && seaShown()) renderSea();
  }).catch(() => {});
  return null;
}

// Going to a beach: whether the tide's in or out when you get there, and its turns.
function renderPlanTide(route) {
  const row = $('plan-tide');
  const dest = S.dest;
  const beach = !!route && isBeach(dest);
  if (!beach) { row.hidden = true; return; }
  const key = `${dest.lng.toFixed(3)},${dest.lat.toFixed(3)}`;
  if (S.tide?.key !== key) {
    S.tide = { key, turns: null };
    fetchTide(dest).then((turns) => {
      if (S.tide?.key !== key) return;
      S.tide.turns = turns;
      if (S.view === 'preview' && S.routes[S.selected]) renderPlanTide(S.routes[S.selected]);
    }).catch(() => {});
  }
  const turns = S.tide.turns;
  const arrive = Date.now() + (withTraffic(route) + stayTotal()) * 1000;
  const way = turns ? tideAt(turns, arrive) : null;
  row.hidden = !way;
  if (!way) return;
  const lang = getLang();
  $('plan-tide-icon').innerHTML = UI.waves;
  $('plan-tide-title').textContent = t(way === 'rising' ? 'tideRising' : 'tideFalling');
  const next = turns.filter((x) => x.at > arrive - 3 * 3600e3 && x.at < arrive + 24 * 3600e3).slice(0, 4);
  const said = next.map((x) => t(x.kind === 'high' ? 'tideHigh' : 'tideLow', { clock: fmtClock(new Date(x.at), lang) }));
  const list = said.join(' · ');
  $('plan-tide-detail').textContent = `${list.charAt(0).toLocaleUpperCase(localeOf(lang))}${list.slice(1)}. ${t('tideNote')}`;
}

// A festival's days with goods lorries kept off the roads.
function renderPlanLorry() {
  const row = $('plan-lorry');
  const ban = withCar() ? lorryBan(Date.now()) : null;
  row.hidden = !ban;
  if (!ban) return;
  $('plan-lorry-icon').innerHTML = UI.lorry;
  $('plan-lorry-title').textContent = t('lorryTitle', { fest: t(`fest_${ban.festival}`) });
  $('plan-lorry-detail').textContent = t('lorryDetail');
  $('plan-lorry-src').href = ban.source;
  $('plan-lorry-src').textContent = t('lorrySource');
}

/* ---------- Johor–Singapore crossings ---------- */

const CROSS_JAM_S = 5 * 60;      // a delay worth naming
const CAMERAS_FRESH_MS = 90e3;   // photos are asked for again after this

// The trip over each crossing, when it goes between Johor and Singapore.
/* ---------- Across the sea ---------- */

// A distance worth giving for a guess: to the kilometre, or ten.
const roughKm = (km) => fmtDistance((km < 20 ? Math.max(1, Math.round(km)) : Math.round(km / 10) * 10) * 1000);

// Grab for a ride on, where Grab runs: a link that opens it with the drop-off,
// and the place's name copied in case it isn't filled in.
function setGrab(a, place) {
  const href = place && Number.isFinite(place.lat) ? grabLink(place) : null;
  a.hidden = !href;
  if (!href) return false;
  a.href = href;
  a.textContent = t('grabTo');
  a.dataset.name = place.name || '';
  return true;
}
function grabButton(place) {
  const a = document.createElement('a');
  a.className = 'link-btn grab-btn';
  return setGrab(a, place) ? a : null;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a.grab-btn');
  if (!a) return;
  const name = a.dataset.name;
  if (name) navigator.clipboard?.writeText(name).catch(() => {});
  toast(t('grabCopied'));
});

// Somewhere no road goes: the way by the ferries that sail there, leg by leg,
// or that none does and the airport instead. See sea.js.
const seaShown = () => S.routeState === 'sea' && !!S.sea;
const withCar = () => S.mode === 'car' || S.mode === 'motorcycle';

// Where the first part of the way goes: the first ferry's terminal, or with
// no ferry the airport. Null when you're there already.
function seaFirst() {
  if (!seaShown()) return null;
  const sea = S.sea;
  if (sea.legs) {
    const leg = sea.legs[0];
    return leg.kind === 'road' && !leg.last ? { terminal: leg.to } : null;
  }
  return sea.fly ? { airport: sea.fly.from } : null;
}
function seaGoText(first) {
  if (first.airport) return t(withCar() ? 'seaDriveAirport' : 'seaGoAirport', { code: first.airport.code });
  return t(withCar() ? 'seaDrive' : 'seaGo', { to: first.terminal.short || t('seaTheFerry') });
}

// Off to the first part: a route there, as to anywhere.
function seaGo(first) {
  const p = first.airport || first.terminal;
  const place = first.airport
    ? { name: `${p.name} (${p.code})`, detail: '', lng: p.lng, lat: p.lat, country: '' }
    : { name: p.name || t('seaTheFerry'), detail: t('seaFerryFor', { to: S.dest?.name || '' }), lng: p.lng, lat: p.lat, country: p.country };
  S.stops = [];
  openPreview(place);
}

function renderSea() {
  const sea = seaShown() ? S.sea : null;
  $('sea').hidden = !sea;
  if (!sea) return;
  const lang = getLang();
  const dest = routeEnd();
  $('sea-head').textContent = t(sea.legs ? 'seaHead' : sea.far ? 'flyHead' : 'seaNone', { to: dest.name });
  $('sea-sum').textContent = sea.legs ? t('seaSum', { time: fmtDuration(rough(sea.s), lang) }) : t(sea.gap, { time: fmtDuration(rough(sea.round || 0), lang) });

  const step = (cls, icon, parts) => {
    const li = document.createElement('li');
    li.className = `sea-step ${cls}`;
    const ic = document.createElement('span');
    ic.className = 'sea-icon';
    ic.innerHTML = icon;
    const body = document.createElement('div');
    body.className = 'step-body';
    body.append(...parts);
    li.append(ic, body);
    return li;
  };
  const line = (tagName, text, cls = '') => {
    const el = document.createElement(tagName);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const items = (sea.legs || []).map((l) => {
    if (l.kind === 'road') {
      const name = l.last ? dest.name : l.to.name || t('seaTheFerry');
      const title = !l.car ? t('seaRide', { to: name }) : withCar() ? t('seaDrive', { to: name }) : t('seaGo', { to: name });
      const parts = [line('strong', title), line('p', t('seaAbout', { km: roughKm(l.km), time: fmtDuration(rough(l.s), lang) }))];
      // Without the car: Grab for this bit, where Grab runs.
      const grab = !l.car && grabButton(l.last ? { ...dest } : { lng: l.to.lng, lat: l.to.lat, name: l.to.name });
      if (grab) parts.push(grab);
      return step('step-walk', l.car ? (S.mode === 'motorcycle' ? UI.moto : withCar() ? UI.car : UI.walk) : UI.bus, parts);
    }
    const f = l.ferry;
    const title = l.from.short && l.to.short ? t('seaCross', { from: l.from.short, to: l.to.short }) : f.name ? t('seaCrossNamed', { name: f.name }) : t('seaCrossAny');
    const time = t(f.mins != null ? 'seaOnWater' : 'seaOnWaterGuess', { time: fmtDuration(f.mins != null ? l.s : rough(l.s), lang) });
    const parts = [
      line('strong', title),
      line('p', [time, f.often ? t(`seaOften_${f.often}`) : ''].filter(Boolean).join(' · ')),
    ];
    const at = l.from.short || t('seaTheTerminal');
    if (f.cars === true && withCar()) parts.push(line('p', t('seaCars')));
    if (l.park) parts.push(line('p', t('seaPark', { at }), 'sea-flag'));
    if (l.ask) parts.push(line('p', t('seaAsk', { at }), 'sea-flag'));
    if (l.abroad) parts.push(line('p', t('seaPassport'), 'sea-flag'));
    const island = monsoonIsland([l.from, l.to], Date.now());
    if (island) parts.push(line('p', t('monsoonIsland', { name: island }), 'sea-flag'));
    const h = Number.isFinite(l.from.lng) && Number.isFinite(l.to.lng) ? crossingSea(l.from, l.to) : null;
    if (h != null) parts.push(line('p', `${seaWords(h, 'seaWavesSoon')} ${t('marineCredit')}`, h >= ROUGH_M ? 'sea-flag' : ''));
    // From the map, not checked by anyone: said so.
    if (!f.checked) parts.push(line('p', t('seaUnchecked'), 'sea-flag'));
    const times = document.createElement('a');
    times.className = 'link-btn';
    times.target = '_blank';
    times.rel = 'noopener';
    times.href = f.link || timetableSearch(f.name || [l.from.short, l.to.short].filter(Boolean).join(' – '), t('ferryTimesWords'));
    times.textContent = f.link ? t('seaTimesAt', { site: new URL(f.link).hostname.replace(/^www\./, '') }) : t('ferryTimes');
    parts.push(times);
    return step('sea-ferry', UI.boat, parts);
  });
  if (sea.legs) items.push(step('step-end', UI.flag, [line('strong', dest.name)]));
  $('sea-legs').replaceChildren(...items);
  $('sea-legs').hidden = !items.length;

  const note = $('sea-note');
  note.hidden = !sea.note;
  if (sea.note) note.textContent = t(sea.note);

  // Flying: where no ferry goes, the first thing to do; else, the quicker way.
  const fly = sea.fly;
  $('sea-fly').hidden = !fly;
  $('sea-fly-go').hidden = !fly || !sea.legs;
  $('sea-fly-grab').hidden = true;
  if (fly) {
    $('sea-fly-icon').innerHTML = UI.plane;
    $('sea-fly-title').textContent = t(sea.legs ? 'seaOrFly' : 'seaFly', { from: fly.from.code, to: fly.to.code });
    $('sea-fly-detail').textContent = t('flyDetail', { from: fly.from.name, to: fly.to.name, air: fmtDuration(rough(fly.air), lang), door: fmtDuration(rough(fly.door), lang) });
    $('sea-fly-last').textContent = t('flyLast', { km: roughKm(fly.last.km), to: dest.name });
    const find = $('sea-fly-find');
    find.href = fly.link;
    find.textContent = t('seaFlights');
    $('sea-fly-go').textContent = t(withCar() ? 'seaDriveAirport' : 'seaGoAirport', { code: fly.from.code });
    setGrab($('sea-fly-grab'), { ...dest });
  }
  $('sea-check').textContent = sea.legs ? t('seaCheck') : '';
}

async function checkCrossings(routes) {
  // With stops, which crossing comes where is the route's own business.
  const found = onFoot() || S.stops.length ? null : crossingOf(routes[0]);
  if (!found) { S.cross = null; renderPlanCross(); return; }
  const p = (x) => `${x.lat.toFixed(4)},${x.lng.toFixed(4)}`;
  const key = [p(S.routeFrom), ...S.stops.map(p), p(routeEnd()), S.mode, S.avoidTolls ? 'free' : ''].join('|');
  if (S.cross?.key === key) { renderPlanCross(); return; }
  S.crossCtrl?.abort();
  const ctrl = new AbortController();
  S.crossCtrl = ctrl;
  const cross = { key, intoSg: found.intoSg, list: CROSSINGS.map((c) => ({ c, state: 'loading' })) };
  S.cross = cross;
  renderPlanCross();
  loadCrossCameras();
  for (const item of cross.list) {
    try {
      // A route already offered may go this way; otherwise, one through the bridge.
      let route = routes.find((r) => crossingOf(r)?.crossing.id === item.c.id);
      if (!route) {
        const got = await fetchRoutes({
          from: S.routeFrom, to: routeEnd(), stops: S.stops, through: [throughFor(item.c, found.intoSg)],
          mode: S.mode, avoidTolls: S.avoidTolls, alternates: 0, id: 'pintu-crossing', signal: ctrl.signal, calm: newDriver(), exclude: avoidPoints(), scenic: S.scenic,
        });
        route = got[0];
        if (crossingOf(route)?.crossing.id !== item.c.id) route = null;
      }
      if (ctrl.signal.aborted) return;
      if (route && !route.traffic && CONFIG.server && S.settings.traffic && !S.noTrafficKey) {
        route.traffic = await fetchTraffic(route, 0, { signal: ctrl.signal }).catch(() => null);
      }
      if (ctrl.signal.aborted) return;
      Object.assign(item, route ? { state: 'ready', route } : { state: 'none' });
    } catch {
      if (ctrl.signal.aborted) return;
      item.state = 'none';
    }
    if (S.cross === cross) renderPlanCross();
  }
}

function loadCrossCameras(force = false) {
  if (!force && S.crossCamsAt && Date.now() - S.crossCamsAt < CAMERAS_FRESH_MS) return;
  S.crossCamsAt = Date.now();
  fetchCrossingCameras().then((cams) => {
    S.crossCams = cams;
    renderPlanCross();
    if (S.overlay === 'camview') renderCamView();
  }).catch(() => { S.crossCamsAt = 0; });
}

function camThumb(id, onOpen) {
  const cam = S.crossCams?.get(id);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cross-thumb';
  btn.addEventListener('click', onOpen);
  if (cam) {
    const img = document.createElement('img');
    img.src = cam.image;
    img.alt = t(`cam_${id}`);
    img.loading = 'lazy';
    img.decoding = 'async';
    const when = document.createElement('span');
    when.textContent = cam.at ? fmtClock(new Date(cam.at), getLang()) : '';
    btn.append(img, when);
  }
  btn.setAttribute('aria-label', t('crossPhotos', { name: t(`cross_${id === '2701' || id === '2702' ? 'causeway' : 'second-link'}`) }));
  return btn;
}

function renderPlanCross() {
  const box = $('plan-cross');
  const cross = S.cross;
  const show = S.view === 'preview' && !!cross && S.routeState === 'ready';
  box.hidden = !show;
  if (!show) return;
  const lang = getLang();
  $('plan-cross-title').textContent = t(cross.intoSg ? 'crossTitleIn' : 'crossTitleOut');
  const ready = cross.list.filter((x) => x.state === 'ready');
  const quickest = ready.length > 1 ? ready.reduce((a, b) => (withTraffic(b.route) < withTraffic(a.route) ? b : a)) : null;
  $('plan-cross-status').textContent = cross.list.some((x) => x.state === 'loading') ? t('crossFinding') : '';
  const chosen = S.routes[S.selected];
  $('cross-list').replaceChildren(...cross.list.map((item) => {
    const li = document.createElement('li');
    li.append(camThumb(item.c.cameras[0], () => openCamView(item.c)));
    const main = document.createElement('div');
    main.className = 'cross-main';
    const name = document.createElement('strong');
    name.textContent = t(`cross_${item.c.id}`);
    const detail = document.createElement('span');
    if (item.state === 'loading') detail.textContent = t('crossFinding');
    else if (item.state === 'none') detail.textContent = t('crossNone');
    else {
      const delay = item.route.traffic?.delay || 0;
      detail.textContent = delay >= CROSS_JAM_S
        ? t('crossJam', { time: fmtDuration(withTraffic(item.route), lang), delay: fmtDuration(delay, lang) })
        : fmtDuration(withTraffic(item.route), lang);
      if (item === quickest) {
        const q = document.createElement('span');
        q.className = 'is-quick';
        q.textContent = t('crossQuickest');
        main.append(name, detail, q);
      }
    }
    if (!main.childNodes.length) main.append(name, detail);
    li.append(main);
    if (item.state === 'ready' && item.route === chosen) {
      const tag = document.createElement('span');
      tag.className = 'cross-this';
      tag.textContent = t('crossThis');
      li.append(tag);
    } else if (item.state === 'ready') {
      const use = document.createElement('button');
      use.type = 'button';
      use.className = 'link-btn';
      use.textContent = t('crossUse');
      use.addEventListener('click', () => useCrossing(item));
      li.append(use);
    } else {
      li.append(document.createElement('span'));
    }
    return li;
  }));
  $('cross-credit').textContent = t('crossCredit');
}

// Take the trip over this crossing: one of the routes offered, or added to them.
function useCrossing(item) {
  let i = S.routes.indexOf(item.route);
  if (i < 0) {
    S.routes = [...S.routes, item.route];
    i = S.routes.length - 1;
  }
  selectRoute(i);
  mapView?.fit(S.routes.map((r) => r.coords), mapPadding());
}

function openCamView(crossing) {
  S.camView = crossing;
  loadCrossCameras(true);
  openOverlay('camview');
  renderCamView();
}

function renderCamView() {
  const c = S.camView;
  if (!c) return;
  const lang = getLang();
  $('camview-title').textContent = t(`cross_${c.id}`);
  $('camview-detail').textContent = t('camviewDetail');
  $('camview-photos').replaceChildren(...c.cameras.map((id) => {
    const cam = S.crossCams?.get(id);
    const fig = document.createElement('figure');
    const img = document.createElement('img');
    img.alt = t(`cam_${id}`);
    if (cam) img.src = cam.image;
    const cap = document.createElement('figcaption');
    cap.textContent = cam?.at ? t('camAt', { name: t(`cam_${id}`), time: fmtClock(new Date(cam.at), lang) }) : t(`cam_${id}`);
    fig.append(img, cap);
    return fig;
  }));
  $('camview-credit').textContent = t('crossCredit');
}

/* ---------- Sharp bends ---------- */

// Tight bends on hill and kampung roads, slower than the road: in the plan,
// and said 250 m before each series. See bends.js.
const bendsShown = () => ['car', 'motorcycle', 'bicycle'].includes(S.mode);
const bendsOf = (route) => (route && bendsShown() ? (route.bendSeries ??= bendSeries(bendsOn(route))) : []);

function renderPlanBends(route) {
  const row = $('plan-bends');
  const series = bendsOf(route);
  const all = series.flatMap((g) => g.bends);
  const slowest = all.reduce((m, b) => Math.min(m, b.speed), Infinity);
  row.hidden = !(all.length >= 3 || slowest <= 30);
  if (row.hidden) return;
  const roads = new Map();
  for (const b of all) if (b.road) roads.set(b.road, (roads.get(b.road) || 0) + 1);
  const road = [...roads.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  $('plan-bends-icon').innerHTML = UI.bendLeft;
  $('plan-bends-title').textContent = t(all.length > 1 ? 'bendsTitle' : 'bendsTitleOne', { n: all.length });
  $('plan-bends-detail').textContent = t(road ? 'bendsDetail' : 'bendsDetailNoRoad', { road, speed: slowest });
}

function renderBendAhead(st, fix) {
  const near = bendAhead(bendsOf(S.route), st.s);
  if (!near) return false;
  const { series, ahead } = near;
  // Already slow enough: nothing to say.
  const kmh = (fix.speed ?? 0) * 3.6;
  if (kmh > 0 && kmh <= series.speed + 5) return false;
  const box = $('road-alert');
  const first = series.bends[0];
  S.roadNear = null;
  box.hidden = false;
  box.dataset.kind = 'bend';
  $('road-alert-icon').innerHTML = first.side === 'right' ? UI.bendRight : UI.bendLeft;
  $('road-alert-distance').textContent = ahead > 0 ? fmtDistance(Math.max(ahead, 10)) : t('bendSpeed', { speed: series.speed });
  box.setAttribute('aria-label', t('roadAria_bend', { distance: fmtDistance(Math.max(ahead, 10)), speed: series.speed }));
  const key = `bend:${S.route.id}:${Math.round(series.from)}`;
  if (S.featuresSaid.has(key)) return true;
  if (!st.prompts.length && voice.busy()) return true;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) {
    const what = series.bends.length > 1 ? 'roadSay_bends' : `roadSay_bend_${first.side}`;
    speakText(t(what, { speed: series.speed }), { wait: voice.WAIT_TURN_MS });
  }
  return true;
}

/* ---------- The wrong way ---------- */

// Going against the traffic on a one-way main road or ramp, from the map's own
// roads: only off the route (on it, the route is the right way), sure after a
// few readings, then said loud even when muted. See roadlines.js.
async function checkWrongWay(st, fix) {
  if (S.sim || onFoot() || S.mode === 'bicycle' || st.onRoute) { if (S.wrongWay) clearWrongWay(); return; }
  const speed = fix.speed ?? 0;
  if (speed < 4 || !Number.isFinite(fix.heading) || (fix.accuracy ?? 0) > 20) return;
  S.wrongWatch ??= new WrongWayWatch();
  let roads;
  try { roads = await roadsAround(fix.lng, fix.lat, { tileUrl: mapView?.tileUrl() }); } catch { return; }
  const against = againstTraffic(roads, [fix.lng, fix.lat], fix.heading);
  if (S.wrongWatch.push({ against, lng: fix.lng, lat: fix.lat })) {
    S.wrongWay = true;
    $('wrongway').hidden = false;
    $('wrongway-title').textContent = t('wrongTitle');
    $('wrongway-detail').textContent = t('wrongDetail');
    voice.speak(t('wrongSay'), { evenIfMuted: true, wait: voice.WAIT_TURN_MS });
    navigator.vibrate?.([400, 200, 400]);
  } else if (!against && S.wrongWay) clearWrongWay();
}

function clearWrongWay() {
  S.wrongWay = false;
  $('wrongway').hidden = true;
}

/* ---------- A passenger ---------- */

// Nearly there, once: a buzz and a word, on a ride of more than a few kilometres.
function passengerNear(st) {
  if (S.passengerSaid || !S.dest || S.route.length < 3000) return;
  const left = timeLeft(st);
  if (st.remainingDistance > 2000 && left > 4 * 60) return;
  S.passengerSaid = true;
  try { navigator.vibrate?.([300, 120, 300]); } catch { /* no buzz */ }
  speakText(t('passengerNear', { place: S.dest.name, min: Math.max(1, Math.round(left / 60)) }), { passenger: true, wait: voice.WAIT_NORMAL_MS });
}

// Spot the state plates: a game for whoever isn't driving.
function openPlates() {
  renderPlates();
  openOverlay('plates');
}

function renderPlates() {
  const found = platesFound(load('plates', null));
  $('plates-title').textContent = t('platesTitle');
  $('plates-text').textContent = t('platesText');
  $('plates-count').textContent = found.length === PLATES.length ? t('platesAll') : t('platesCount', { n: found.length, all: PLATES.length });
  $('plates-reset').textContent = t('platesReset');
  $('plates-src').textContent = t('platesSource');
  $('plates-src').href = PLATES_SOURCE;
  $('plates-grid').replaceChildren(...PLATES.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'plate-spot';
    b.setAttribute('aria-pressed', String(found.includes(p.id)));
    const letters = document.createElement('strong');
    letters.textContent = p.letters;
    const name = document.createElement('span');
    name.textContent = p.name;
    b.append(letters, name);
    b.addEventListener('click', () => {
      save('plates', withPlate(load('plates', null), p.id));
      renderPlates();
    });
    return b;
  }));
}

/* ---------- The next turn on the lock screen ---------- */

function lockTurns() {
  S.lockTurns ??= new LockTurns({ reg: workerReady(), app: nativePlugin('LocalNotifications') });
  return S.lockTurns;
}

function showLockTurn(st, d) {
  if (!S.settings.lockTurns || S.sim) return;
  const title = d.road ? `${d.action}: ${d.road}` : d.action;
  const body = t('lockTurnsBody', { distance: fmtDistance(roughMetres(st.distanceToNext)), clock: fmtClock(new Date(Date.now() + timeLeft(st) * 1000), getLang()) });
  lockTurns().show({ title, body });
}

async function setLockTurns(on) {
  setSetting('lockTurns', on);
  if (!on) { S.lockTurns?.clear(); return; }
  const app = nativePlugin('LocalNotifications');
  try {
    if (app) await app.requestPermissions?.();
    else if (typeof Notification !== 'undefined' && Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error('denied');
  } catch {
    setSetting('lockTurns', false);
    $('lockturns-on').checked = false;
    toast(t('notifyDenied'), 5000);
  }
}

/* ---------- Lights on ---------- */

// A word to put the headlights on: as the sun goes down, before a tunnel by
// day, and with the rain (said with it, in sayWeather).
async function checkLights(st, fix) {
  if (!S.settings.roadWarnings || S.settings.voiceLevel !== 'full' || onFoot() || S.mode === 'bicycle' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  S.lightsSaid ??= new Set();
  const now = Date.now();
  const sun = sunPosition(now, fix.lat, fix.lng).elevation;
  const before = S.lastSunUp;
  S.lastSunUp = sun;
  // A motorbike's lights are on all the time; a car's go on as it gets dark.
  if (S.mode !== 'motorcycle' && !S.lightsSaid.has('dusk') && ((before != null && before > 0 && sun <= 0) || (before == null && sun <= 0 && sun > -6))) S.lightsDue = true;
  // Said when nothing else is being said.
  if (S.lightsDue) {
    if (!st.prompts.length && voice.busy()) return;
    S.lightsDue = false;
    S.lightsSaid.add('dusk');
    speakText(t('lightsDusk'), { wait: voice.WAIT_NORMAL_MS });
    return;
  }
  if (!S.route || !st.onRoute) return;
  // A car in a long tunnel: the air from outside is the traffic's fumes, so
  // it's kept out, by night too, and let back in after.
  const car = S.mode !== 'motorcycle';
  const day = sun > 0;
  if (!day && !car) return;
  if (airBackIn(st)) return;
  // Tunnels in the next kilometre and a half, from the map's roads; looked for
  // again every half kilometre.
  const tileUrl = mapView?.tileUrl();
  if (tileUrl && (!S.tunnelLook || Math.abs(st.s - S.tunnelLook.s) > 500 || S.tunnelLook.route !== S.route.id)) {
    const look = { s: st.s, route: S.route.id, list: S.tunnelLook?.route === S.route.id ? S.tunnelLook.list : [] };
    S.tunnelLook = look;
    const route = S.route;
    const points = [300, 800, 1300].map((d) => pointAt(route, Math.min(route.length, st.s + d)));
    Promise.all(points.map(([lng, lat]) => roadsAround(lng, lat, { tileUrl, margin: 200 }).catch(() => [])))
      .then((all) => {
        const found = tunnelsOn(route, all.flat(), st.s, st.s + 1500);
        look.list = [...look.list.filter((x) => !found.some((y) => Math.abs(y.from - x.from) < 60)), ...found];
      });
  }
  const tunnel = S.tunnelLook?.list.find((x) => x.from > st.s && x.from - st.s <= 300);
  if (!tunnel) return;
  const long = car && tunnel.to - tunnel.from >= AIR_TUNNEL_M;
  if (!day && !long) return;
  const key = `tunnel:${S.route.id}:${Math.round(tunnel.from / 50)}`;
  if (S.lightsSaid.has(key) || (!st.prompts.length && voice.busy())) return;
  S.lightsSaid.add(key);
  if (long) S.airIn = { route: S.route.id, from: tunnel.from };
  const words = long ? (day ? 'airTunnel' : 'airTunnelNight') : 'lightsTunnel';
  speakText(t(tunnel.name ? `${words}Name` : words, { name: tunnel.name }), { wait: voice.WAIT_NORMAL_MS });
}

const AIR_TUNNEL_M = 400;   // a tunnel this long or longer: the air kept out

// Where a tunnel ends, from the pieces of it found so far (each look finds what's
// in the next 1.5 km), or null while its end is still further than was looked.
function tunnelEnd(look, from) {
  let end = null;
  for (const x of [...look.list].sort((a, b) => a.from - b.from)) {
    if (end == null) { if (Math.abs(x.from - from) < 60) end = x.to; continue; }
    if (x.from <= end + 60) end = Math.max(end, x.to);
  }
  return end != null && end + 60 < look.s + 1500 ? end : null;
}

// Out of the tunnel the air was kept out of: let back in (unless it's hazy).
// True when that's been said, or is waiting to be.
function airBackIn(st) {
  const air = S.airIn;
  if (!air) return false;
  const look = S.tunnelLook;
  if (air.route !== S.route.id || look?.route !== air.route || st.s > air.from + 8000) { S.airIn = null; return false; }
  const end = tunnelEnd(look, air.from);
  if (end == null || st.s < end + 150) return false;
  if (!st.prompts.length && voice.busy()) return true;
  S.airIn = null;
  if (S.navHaze?.on?.bad) return false;
  speakText(t('airAfter'), { wait: voice.WAIT_NORMAL_MS });
  return true;
}

/* ---------- Roads you know ---------- */

// See familiar.js. Each real drive notes the roads it went along; on a drive
// mostly along roads you've driven three times, turns there go unsaid.
const knownRoads = () => (S.knownCache ??= load('known', {}));

function noteKnown(st, fix) {
  if (S.sim || onFoot() || !S.settings.keepTrips) return;
  S.tripCells ??= new TripCells();
  const heading = st.onRoute ? bearing(pointAt(S.route, Math.max(0, st.s - 30)), pointAt(S.route, st.s)) : fix.heading;
  S.tripCells.add(fix.lng, fix.lat, heading);
}

function keepKnown() {
  const cells = S.tripCells;
  S.tripCells = null;
  S.quietCache = null;
  if (!cells || cells.keys.size < 5) return;
  const known = withTrip(load('known', {}), cells.keys);
  save('known', known);
  S.knownCache = known;
}

// Quiet on this route? Most of it known, the setting on, and not turned off for this drive.
function quietRoute(route) {
  if (!route || !S.settings.quietKnown || onFoot() || S.mode === 'transit') return false;
  if (S.quietCache?.id !== route.id) S.quietCache = { id: route.id, share: knownShare(knownRoads(), route) };
  return S.quietCache.share >= QUIET_SHARE;
}

function quietHere(prompt) {
  if (S.quietOff || !QUIET_KINDS.has(prompt.kind) || !quietRoute(S.route)) return false;
  const m = S.route.maneuvers[prompt.index];
  return !!m && knownAt(knownRoads(), S.route, m.beginDist ?? 0);
}

function renderPlanKnown(route) {
  const row = $('plan-known');
  const quiet = quietRoute(route);
  row.hidden = !quiet;
  if (!quiet) return;
  $('plan-known-icon').innerHTML = UI.soundOff;
  $('plan-known-title').textContent = t('knownTitle');
  $('plan-known-detail').textContent = t(S.quietOff ? 'knownTalk' : 'knownDetail');
  $('plan-known-go').textContent = t(S.quietOff ? 'knownQuiet' : 'knownLoud');
}

/* ---------- Drive or take the ETS ---------- */

// A long drive: the train too, door to door, leaving about when you would
// (see rail.js). Asked once per trip.
function etsFor(route) {
  if (!route || !CONFIG.server || !S.dest || !S.routeFrom || !(S.mode === 'car' || S.mode === 'motorcycle') || route.length < ETS_MIN_M) return null;
  const key = `${S.routeFrom.lat.toFixed(3)},${S.routeFrom.lng.toFixed(3)}>${S.dest.lat.toFixed(3)},${S.dest.lng.toFixed(3)}`;
  if (S.ets?.key === key) return S.ets.ready ? S.ets.option : null;
  const mine = { key, ready: false };
  S.ets = mine;
  const { leave } = tripTimes(route);
  planTrips({ server: CONFIG.server, from: S.routeFrom, to: S.dest, when: Math.max(Date.now(), leave), lang: getLang(), version: CONFIG.version })
    .then((json) => {
      mine.option = trainOption(prepareTrips(json, { from: t('myLocation'), to: S.dest.name }).trips, leave);
      mine.ready = true;
      const r = S.routes[S.selected];
      if (S.ets === mine && S.view === 'preview' && r) renderPlanEts(r);
    })
    .catch(() => { if (S.ets === mine) { mine.ready = true; mine.option = null; } });
  return null;
}

function renderPlanEts(route) {
  const row = $('plan-ets');
  const opt = etsFor(route);
  row.hidden = !opt;
  if (!opt) return;
  const lang = getLang();
  const { trip, train } = opt;
  const drive = withTraffic(route);
  const door = trip.seconds;
  $('plan-ets-icon').innerHTML = UI.train;
  $('plan-ets-title').textContent = t('etsTitle', { time: fmtDuration(door, lang) });
  const said = t('etsDetail', { train: train.name || 'ETS', station: train.from.name, clock: fmtClock(new Date(train.start), lang), arrive: fmtClock(new Date(trip.end), lang), drive: fmtDuration(drive, lang) });
  const versus = door <= drive ? t('etsQuicker') : t('etsSlower', { time: fmtDuration(door - drive, lang) });
  $('plan-ets-detail').textContent = `${said} ${versus}`;
  $('plan-ets-credit').textContent = t('etsSource');
  $('plan-ets-go').textContent = t('etsSee');
  $('plan-ets-tickets').textContent = t('etsTickets');
  $('plan-ets-tickets').href = KTMB_URL;
}

/* ---------- The last train home ---------- */

// Out in the evening, far from home, with buses and trains on: the last way
// home tonight, and when it leaves. Asked at most every half hour.
const LAST_ASK_MS = 30 * 60000;
async function checkLastTrain() {
  const home = savedPlaces().home;
  const now = Date.now();
  const fix = S.fix;
  if (!home || !fix || !CONFIG.server || !lateEvening(now) || S.view !== 'idle') return;
  if (!S.settings.transit && load('mode', 'car') !== 'transit') return;
  if (haversine([fix.lng, fix.lat], [home.lng, home.lat]) < 3000) return;
  if (now - (load('lastTrainSeen', 0) || 0) < 3 * 3600e3) return;
  if (S.lastTrain && now - S.lastTrain.at < LAST_ASK_MS) { renderLastTrain(); return; }
  try {
    const json = await planTrips({ server: CONFIG.server, from: fix, to: home, when: nightEnd(now), arriveBy: true, lang: getLang(), version: CONFIG.version });
    S.lastTrain = { at: now, trip: lastHome(prepareTrips(json, { from: t('myLocation'), to: home.name || t('home') }).trips, now) };
  } catch {
    return;
  }
  renderLastTrain();
}

function renderLastTrain() {
  const note = $('last-note');
  const trip = S.lastTrain?.trip;
  note.hidden = !S.lastTrain || S.view !== 'idle';
  if (note.hidden) return;
  const lang = getLang();
  if (trip) {
    const ride = trip.first;
    $('last-text').textContent = t('lastTrainNote', { kind: t(`lastKind_${['train', 'metro', 'bus'].includes(ride?.kind) ? ride.kind : 'other'}`), stop: ride?.from.name || '', clock: fmtClock(new Date(ride?.start || trip.start), lang) });
  } else $('last-text').textContent = t('lastTrainNone');
  $('last-see').hidden = !trip;
  $('last-see').textContent = t('lastTrainSee');
  $('last-ok').textContent = t('careOk');
}

function seeLastTrain() {
  const home = savedPlaces().home;
  if (!home) return;
  save('lastTrainSeen', Date.now());
  $('last-note').hidden = true;
  S.mode = 'transit';
  save('mode', 'transit');
  goSaved('home');
}

/* ---------- Broken down ---------- */

// Where you are, said the way the highway's patrol or a tow truck needs it;
// who to call; what to do while you wait; the nearest workshops. See breakdown.js.
function openBreakdown() {
  gps.start();
  openOverlay('breakdown');
  renderBreakdown();
  loadBreakdown();
}

// The road you're on: from the route you're driving, or the map's own roads.
function roadHere() {
  const st = S.lastState;
  if (S.route && st?.onRoute) {
    const ms = S.route.maneuvers;
    let m = ms[0];
    for (const x of ms) if ((x.beginDist ?? 0) <= st.s) m = x;
    const names = [...(m?.street_names || []), ...(m?.begin_street_names || [])];
    const { name, ref } = roadNames(m || {});
    return { label: [ref, name].filter(Boolean).join(' ') || '', names };
  }
  return S.bdRoad || { label: '', names: [] };
}

function renderBreakdown() {
  const fix = S.fix;
  const lang = getLang();
  $('bd-title').textContent = t('bdTitle');
  $('bd-where-label').textContent = t('bdWhereLabel');
  const road = roadHere();
  const heading = fix?.heading ?? S.lastState?.heading;
  const dir = Number.isFinite(heading) ? t(`dir${pointOf(heading)}`) : '';
  $('bd-road').textContent = road.label ? (dir ? t('bdRoadDir', { road: road.label, dir }) : road.label) : '';
  $('bd-road').hidden = !road.label;
  const km = S.bdMilestone;
  $('bd-km').textContent = km ? t('bdKm', { km: km.km.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 }) }) : t('bdKmLook');
  $('bd-coords').textContent = fix ? `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}` : t('sosNoFix');
  const where = [road.label, km ? t('bdKm', { km: km.km.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 }) }) : ''].filter(Boolean).join(', ');
  renderSms($('bd-sms'), fix, where ? t('bdSmsText', { where }) : t('bdSmsHere'));
  const plus = isPlusRoad(road.names.length ? road.names : [road.label]);
  const call = $('bd-call');
  call.hidden = !plus;
  if (plus) {
    call.href = `tel:${PLUS_LINE.tel}`;
    call.textContent = t('bdCallPlus', { number: PLUS_LINE.shown });
  }
  $('bd-call-note').textContent = t(plus ? 'bdPlusNote' : 'bdOtherNote');
  $('bd-steps').replaceChildren(...['bdStep1', 'bdStep2', 'bdStep3', 'bdStep4'].map((k) => {
    const li = document.createElement('li');
    li.textContent = t(k);
    return li;
  }));
  $('bd-shops-label').textContent = t('bdShops');
}

async function loadBreakdown() {
  S.bdCtrl?.abort();
  const ctrl = new AbortController();
  S.bdCtrl = ctrl;
  const status = $('bd-shops-status');
  const list = $('bd-shops');
  const at = S.fix || await waitForFix();
  if (ctrl.signal.aborted || S.overlay !== 'breakdown') return;
  if (!at) { status.textContent = t('sosNoFix'); return; }
  status.textContent = t('bdShopsLooking');
  // Off a route: the road from the map's own names.
  if (!(S.route && S.lastState?.onRoute)) {
    roadsAround(at.lng, at.lat, { tileUrl: mapView?.tileUrl(), margin: 60, layer: 'transportation_name' }).then((roads) => {
      const near = nearestRoad(roads, at);
      if (near) { S.bdRoad = { label: [near.ref, near.name].filter(Boolean).join(' '), names: [near.name, near.ref].filter(Boolean) }; renderBreakdown(); }
    }).catch(() => {});
  }
  overpass(milestoneQuery(at), { signal: ctrl.signal }).then((json) => {
    S.bdMilestone = json ? nearestMilestone(json, at) : null;
    if (S.overlay === 'breakdown') renderBreakdown();
  }).catch(() => {});
  let shops = [];
  try {
    const json = await overpass(workshopQuery(at), { signal: ctrl.signal });
    const openNow = (w) => { const o = openLine(w.hours, Date.now(), w); return o ? o.kind !== 'shut' : null; };
    shops = json ? rankWorkshops(parseWorkshops(json), at, openNow) : [];
  } catch { shops = []; }
  if (ctrl.signal.aborted || S.overlay !== 'breakdown') return;
  status.textContent = shops.length ? '' : t('bdShopsNone');
  const lang = getLang();
  list.replaceChildren(...shops.map((w) => {
    const li = document.createElement('li');
    const main = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = w.name || t('unnamed_workshop');
    const line = document.createElement('span');
    line.textContent = [fmtDistance(w.distance), kindLabel(w.kind, lang), openLine(w.hours, Date.now(), w)?.text].filter(Boolean).join(' · ');
    main.append(name, line);
    li.append(main);
    if (w.phone) {
      const a = document.createElement('a');
      a.className = 'link-btn';
      a.href = `tel:${telOf(w.phone)}`;
      a.textContent = t('bdCall');
      li.append(a);
    }
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'link-btn';
    go.textContent = t('bdGo');
    go.addEventListener('click', () => {
      const place = { name: w.name || t('unnamed_workshop'), detail: '', lng: w.lng, lat: w.lat, country: '' };
      S.afterBack = () => {
        if (S.view === 'nav') endTrip();
        goTo(place);
      };
      history.go(-2);
    });
    li.append(go);
    return li;
  }));
}

// The nearest named road in the map's tiles: { name, ref } or null.
function nearestRoad(roads, at) {
  let best = null, bestD = 80;
  for (const r of roads) {
    if (!r.name && !r.ref) continue;
    for (const line of r.lines) for (let i = 1; i < line.length; i++) {
      const d = toSegment([at.lng, at.lat], line[i - 1], line[i]);
      if (d < bestD) { bestD = d; best = r; }
    }
  }
  return best;
}

/* ---------- Road rules over the border ---------- */

// Into Thailand or Singapore: the road rules that differ there (see borders.js).
function renderPlanRules(route) {
  const row = $('plan-rules');
  const c = route && !onFoot() && S.borders?.routeId === route.id ? (S.borders.list || []).find((x) => RULES[x.into]) : null;
  row.hidden = !c;
  if (!c) return;
  $('plan-rules-icon').innerHTML = UI.card;
  $('plan-rules-title').textContent = t('rulesTitle', { country: t(`country_${c.into}`) });
  $('plan-rules-list').replaceChildren(...RULES[c.into].list.map((k) => {
    const li = document.createElement('li');
    li.textContent = t(`rule_${k}`);
    return li;
  }));
  $('plan-rules-credit').textContent = t(`rulesSource_${c.into}`);
}

/* ---------- Tour guide ---------- */

// On a longer drive, with the setting on: the towns and places with a
// Wikipedia article in the language spoken, said as you pass, now and then.
function loadTour(route) {
  if (!S.settings.tour || !route?.coords || onFoot() || S.mode === 'transit' || route.length < TOUR_FROM_M || route.tourAsked) return;
  route.tourAsked = true;
  // From the places kept with the app; asked of the map servers only if that can't
  // be had. Beyond Malaysia, Singapore and Brunei: Wikipedia's own places by the road.
  const lang = getLang();
  const kept = loadSightsData()
    .then((all) => sightsNear(route, tourPlaces(all), TOUR_PAD_M + 2000))
    .catch(() => overpassAlong(route, tourQuery, { padM: TOUR_PAD_M }).then(({ elements, failed, asked }) => {
      if (failed === asked) throw new Error('no answer');
      return parseTour({ elements });
    }));
  const away = keptCover().then(async (covered) => {
    const stretches = outsideStretches(route, covered, TOUR_PAD_M);
    // Those in Malaysia are kept already.
    return stretches.length ? (await tourAbroad(samplePoints(stretches), lang)).filter((p) => !covered.inside(p.lng, p.lat)) : [];
  });
  Promise.allSettled([kept, away]).then(([k, a]) => {
    if (k.status === 'rejected' && !a.value?.length) { route.tourAsked = false; return; }
    route.tourStops = tourStops(route, [...(k.value || []), ...(a.value || [])], lang);
  });
}

async function sayTour(st) {
  if (!S.settings.tour || S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST) || S.tourBusy) return;
  const stops = S.route?.tourStops;
  if (!stops?.length || Date.now() - (S.tourAt || 0) < TOUR_EVERY_MS || voice.busy() || st.distanceToNext < 1500) return;
  S.tourTold ??= new Set();
  const next = tourNext(stops, st.s, S.tourTold);
  if (!next) return;
  S.tourTold.add(next.id);
  S.tourBusy = true;
  try {
    const res = await fetch(summaryUrl(next.wiki));
    const text = res.ok ? oneSentence(await res.json()) : '';
    if (!text || S.view !== 'nav') return;
    S.tourAt = Date.now();
    (S.tourNames ??= []).push(next.name);
    const key = next.side === 'left' ? 'tourSayLeft' : next.side === 'right' ? 'tourSayRight' : 'tourSayHere';
    speakText(t(key, { name: next.name, text }), { wait: voice.WAIT_NORMAL_MS });
    toast(t('tourCredit', { name: next.name }), 6000);
  } catch { /* nothing said */ } finally {
    S.tourBusy = false;
  }
}

/* ---------- The road sign quiz ---------- */

// Ten questions at a time (see quiz.js), the best score kept.
function renderQuizBest() {
  const best = load('quizBest', null);
  $('quiz-best').hidden = best == null;
  if (best != null) $('quiz-best').textContent = t('quizBest', { n: best });
}

function openQuiz() {
  S.quiz = { list: newQuiz(), i: 0, right: 0, answered: false };
  openOverlay('quiz');
  renderQuiz();
}

function renderQuiz() {
  const q = S.quiz;
  if (!q) return;
  const lang = getLang();
  const done = q.i >= q.list.length;
  $('quiz-count').textContent = done ? '' : t('quizCount', { n: q.i + 1, of: q.list.length });
  const next = $('quiz-next');
  if (done) {
    $('quiz-sign').hidden = true;
    $('quiz-q').textContent = t('quizDone', { n: q.right, of: q.list.length });
    $('quiz-options').replaceChildren();
    $('quiz-after').hidden = true;
    next.hidden = false;
    next.textContent = t('quizAgain');
    return;
  }
  const item = q.list[q.i];
  $('quiz-sign').hidden = !item.sign;
  $('quiz-sign').innerHTML = item.sign ? SIGN_SVG[item.sign] : '';
  $('quiz-q').textContent = quizSaid(item.text, lang);
  $('quiz-options').replaceChildren(...item.options.map((o, k) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = quizSaid(o, lang);
    b.disabled = q.answered;
    if (q.answered && k === item.answer) b.classList.add('is-right');
    if (q.answered && k === q.picked && k !== item.answer) b.classList.add('is-wrong');
    b.addEventListener('click', () => answerQuiz(k));
    li.append(b);
    return li;
  }));
  $('quiz-after').hidden = !q.answered;
  if (q.answered) {
    $('quiz-verdict').textContent = q.picked === item.answer ? t('quizRight') : t('quizWrong', { answer: quizSaid(item.options[item.answer], lang) });
    $('quiz-why').textContent = quizSaid(item.why, lang);
    $('quiz-src').textContent = t('quizSource', { name: item.source.name });
    $('quiz-src').href = item.source.url;
  }
  next.hidden = !q.answered;
  next.textContent = t('quizNext');
}

function answerQuiz(k) {
  const q = S.quiz;
  if (!q || q.answered) return;
  q.answered = true;
  q.picked = k;
  if (k === q.list[q.i].answer) q.right++;
  renderQuiz();
  $('quiz-verdict').focus?.();
}

function nextQuiz() {
  const q = S.quiz;
  if (!q) return;
  if (q.i >= q.list.length) { S.quiz = { list: newQuiz(), i: 0, right: 0, answered: false }; renderQuiz(); return; }
  q.i++;
  q.answered = false;
  q.picked = null;
  if (q.i >= q.list.length) {
    const best = load('quizBest', null);
    if (best == null || q.right > best) save('quizBest', Math.min(QUIZ_LENGTH, q.right));
    renderQuizBest();
  }
  renderQuiz();
}

/* ---------- Directions to your house ---------- */

// For visitors: from a place they know to your door, each turn with what's at
// its corner, and your own note about the place; sent as a message.
function openHomeway() {
  const home = savedPlaces().home;
  if (!home) { toast(t('homewayNoHome')); return; }
  openOverlay('homeway');
  $('homeway-from').value = '';
  $('homeway-results').replaceChildren();
  $('homeway-status').textContent = '';
  $('homeway-out').hidden = true;
}

async function findHomewayFrom() {
  const q = $('homeway-from').value.trim();
  const list = $('homeway-results');
  if (q.length < 3) { list.replaceChildren(); return; }
  const home = savedPlaces().home;
  const found = await searchPlaces(q, { near: home }).catch(() => []);
  if ($('homeway-from').value.trim() !== q) return;
  list.replaceChildren(...found.slice(0, 5).map((p) => placeButton(p, () => buildHomeway(p))));
}

async function buildHomeway(from) {
  const home = savedPlaces().home;
  $('homeway-results').replaceChildren();
  $('homeway-from').value = from.name;
  const status = $('homeway-status');
  status.textContent = t('homewayWorking');
  $('homeway-out').hidden = true;
  let route;
  try {
    [route] = await fetchRoutes({ from, to: home, mode: 'car', avoidTolls: false, exclude: avoidPoints() });
    const corners = await fetchCorners(route).catch(() => new Map());
    for (const [i, name] of corners) if (route.maneuvers[i]) route.maneuvers[i].landmark = name;
  } catch {
    status.textContent = t('homewayFailed');
    return;
  }
  status.textContent = '';
  const lang = getLang();
  const ms = route.maneuvers;
  const steps = [];
  ms.forEach((m, i) => {
    if (i === 0 || [4, 5, 6].includes(m.type)) return;
    const len = (ms[i + 1]?.beginDist ?? route.length) - (m.beginDist ?? 0);
    steps.push(`${phrase(m, lang)} (${fmtDistance(len)})`);
  });
  const first = ms[0];
  const start = first ? `${phrase(first, lang)} (${fmtDistance((ms[1]?.beginDist ?? route.length) - (first.beginDist ?? 0))})` : '';
  const end = ms.at(-1);
  const last = end?.type === 6 ? t('homewayEndLeft') : end?.type === 5 ? t('homewayEndRight') : t('homewayEnd');
  const note = noteFor(notesKept(), home);
  S.homeway = { from, lines: [start, ...steps, last].filter(Boolean), note: note?.text || '', home };
  $('homeway-head').textContent = t('homewayHead', { from: from.name });
  $('homeway-steps').replaceChildren(...S.homeway.lines.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  $('homeway-note').textContent = S.homeway.note;
  $('homeway-note').hidden = !S.homeway.note;
  $('homeway-out').hidden = false;
}

async function sendHomeway() {
  const h = S.homeway;
  if (!h) return;
  const url = `https://www.google.com/maps/search/?api=1&query=${h.home.lat.toFixed(6)},${h.home.lng.toFixed(6)}`;
  const text = [t('homewayHead', { from: h.from.name }), ...h.lines.map((l, i) => `${i + 1}. ${l}`), h.note, t('homewayMap', { url })].filter(Boolean).join('\n');
  const how = await sendMessage({ text });
  if (how === 'copy') toast(t('safeCopied'));
}

/* ---------- The road trip diary ---------- */

function renderDiary() {
  const list = diaryKept().slice().reverse();
  const lang = getLang();
  const fmt = {
    t,
    date: (ms) => new Date(ms).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' }),
    clock: (ms) => fmtClock(new Date(ms), lang),
    distance: fmtDistance,
    duration: (s) => fmtDuration(s, lang),
  };
  if (!list.length) {
    const li = document.createElement('li');
    li.className = 'tip';
    li.textContent = t('diaryNone');
    $('diary-list').replaceChildren(li);
    return;
  }
  $('diary-list').replaceChildren(...list.map((e) => {
    const lines = diaryLines(e, fmt);
    const li = document.createElement('li');
    const d = document.createElement('details');
    const sum = document.createElement('summary');
    sum.textContent = lines[0];
    d.append(sum, ...lines.slice(1).map((l) => { const p = document.createElement('p'); p.textContent = l; return p; }));
    const actions = document.createElement('div');
    actions.className = 'diary-actions';
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'link-btn';
    share.textContent = t('diaryShare');
    share.addEventListener('click', () => sendMessage({ text: lines.join('\n') }));
    const forget = document.createElement('button');
    forget.type = 'button';
    forget.className = 'link-btn';
    forget.textContent = t('diaryForget');
    forget.addEventListener('click', () => { forgetDiary(e.at); renderDiary(); });
    actions.append(share, forget);
    d.append(actions);
    li.append(d);
    return li;
  }));
}

/* ---------- How the road rises and falls ---------- */

function renderPlanDriveProfile(route) {
  const row = $('drive-profile');
  const p = route && !onFoot() ? roadProfile(route) : null;
  row.hidden = !worthAChart(p);
  if (row.hidden) return;
  const paths = profilePaths(p);
  $('drive-profile-icon').innerHTML = UI.mountain;
  $('drive-profile-title').textContent = t('driveProfileTitle', { high: p.high });
  $('drive-profile-area').setAttribute('d', paths.area);
  $('drive-profile-line').setAttribute('d', paths.line);
  $('drive-profile-chart').setAttribute('aria-label', t('driveProfileAria'));
  $('drive-profile-detail').textContent = t('driveProfileDetail', { up: p.up, down: p.down, km: fmtDistance(p.highS) });
}

/* ---------- What an R&R has ---------- */

function renderRestHas(pick) {
  const line = $('along-card-has');
  if (pick.type !== 'rnr') { line.hidden = true; return; }
  const words = { fuel: t('rnrFuel'), food: t('rnrFood'), surau: t('rnrSurau'), toilets: t('rnrToilets'), ev: t('rnrEv'), atm: t('rnrAtm') };
  const show = (has) => {
    if (S.alongPick !== pick.id) return;
    const list = facilityWords(has, words);
    line.textContent = list.length ? t('rnrHas', { list: list.join(', ') }) : t('rnrHasNone');
    line.hidden = false;
  };
  line.hidden = true;
  fetchFacilities(pick).then(show).catch(() => {});
}

/* ---------- Sunset spots ---------- */

// When the sun goes down where you are, how the sky looks then, and for the
// nearest spots, when to leave to be there before it goes.
async function sunsetFor(center, places, signal) {
  const now = Date.now();
  const sunset = nextSunset(now, center);
  const tomorrow = sunset && new Date(sunset + 8 * 3600e3).getUTCDate() !== new Date(now + 8 * 3600e3).getUTCDate();
  const top = places.slice(0, 8);
  const [times, sky] = await Promise.all([
    fetchDriveTimes([center], { targets: top, signal, mode: S.mode === 'motorcycle' ? 'motorcycle' : 'car' }).then((rows) => rows[0]).catch(() => null),
    cloudAt(center, sunset).catch(() => null),
  ]);
  return { sunset, tomorrow, sky, times: new Map(top.map((p, i) => [p.id, times?.[i] ?? null])) };
}

// The forecast's cloud at the hour the sun goes down: 'clear', 'partly' or 'cloudy'.
async function cloudAt(center, ms) {
  if (!S.settings.weather || !ms) return null;
  const q = new URLSearchParams({ latitude: center.lat.toFixed(2), longitude: center.lng.toFixed(2), hourly: 'cloud_cover', forecast_days: '2', timeformat: 'unixtime' });
  const res = await fetch(`${CONFIG.weather.forecastUrl}?${q}`);
  if (!res.ok) return null;
  const json = await res.json();
  const times = json?.hourly?.time || [];
  const i = times.findIndex((x) => Math.abs(x * 1000 - ms) <= 1800e3);
  const c = i >= 0 ? json.hourly.cloud_cover?.[i] : null;
  if (!Number.isFinite(c)) return null;
  return c < 25 ? 'clear' : c < 70 ? 'partly' : 'cloudy';
}

/* ---------- A day out ---------- */

// How long you'll stay at each stop (none by default; a charge takes its own
// time), and so when you'd get to each and leave it, and to the end.
const STAYS = [0, 15, 30, 45, 60, 90, 120, 180, 240];
const stayOf = (stop) => (stop.charge ? stop.charge.minutes || 0 : stop.stay || 0);
const stayTotal = () => S.stops.reduce((sum, st) => sum + stayOf(st), 0) * 60;

function staySelect(stop) {
  const sel = document.createElement('select');
  sel.className = 'stop-stay';
  sel.setAttribute('aria-label', t('stayAria', { name: stop.name }));
  const lang = getLang();
  for (const m of STAYS) {
    const o = document.createElement('option');
    o.value = String(m);
    o.textContent = m ? t('stayFor', { time: fmtDuration(m * 60, lang) }) : t('stayQuick');
    sel.append(o);
  }
  sel.value = String(stop.stay || 0);
  sel.addEventListener('change', () => {
    stop.stay = Number(sel.value) || 0;
    renderPlan();
    renderRoutes();
  });
  return sel;
}

// { leave, stops: [{ arrive, leave, stay, shut }], arrive } in ms, or null.
function dayPlan(route) {
  if (!route || !S.stops.length) return null;
  const ends = (route.maneuvers || []).filter((m) => m.isStop).map((m) => m.beginDist);
  if (ends.length !== S.stops.length) return null;
  const k = route.time > 0 ? withTraffic(route) / route.time : 1;
  const { leave } = tripTimes(route);
  let waited = 0;
  const stops = S.stops.map((stop, i) => {
    const arrive = leave + (timeBetween(route, 0, ends[i]) * k + waited) * 1000;
    const stay = stayOf(stop) * 60;
    waited += stay;
    const info = stop.hours ? { hours: parseHours(stop.hours) } : hoursOf(stop);
    const at = info?.hours ? atArrival(info.hours, arrive, holidayThere(stop)) : null;
    return { arrive, leave: arrive + stay * 1000, stay, shut: at?.state === 'shut' };
  });
  return { leave, stops, arrive: leave + (withTraffic(route) + waited) * 1000, stays: waited };
}

function renderPlanDay(route) {
  const row = $('plan-day');
  const plan = dayPlan(route);
  row.hidden = !plan || !plan.stays;
  if (row.hidden) return;
  const lang = getLang();
  const clock = (ms) => fmtClock(new Date(ms), lang);
  $('plan-day-icon').innerHTML = UI.clock;
  $('plan-day-title').textContent = t('dayTitle');
  const items = [t('dayLeave', { clock: clock(plan.leave) })];
  const shut = [];
  S.stops.forEach((stop, i) => {
    const w = plan.stops[i];
    items.push(w.stay ? t('dayAt', { name: stop.name, from: clock(w.arrive), to: clock(w.leave) }) : t('dayAtQuick', { name: stop.name, from: clock(w.arrive) }));
    shut.push(w.shut);
  });
  items.push(t('dayEnd', { name: S.dest?.name || '', clock: clock(plan.arrive) }));
  shut.push(false);
  $('plan-day-list').replaceChildren(...items.map((text, i) => {
    const li = document.createElement('li');
    li.textContent = i > 0 && shut[i - 1] ? `${text} · ${t('dayShut')}` : text;
    if (i > 0 && shut[i - 1]) li.className = 'is-shut';
    return li;
  }));
  $('plan-day-detail').textContent = t('dayTotal', { time: fmtDuration((plan.arrive - plan.leave) / 1000, lang), stay: fmtDuration(plan.stays, lang) });
}

/* ---------- Shady walks ---------- */

// On foot with the sun high: how much of each way shown is in shade (see shade.js).
function shadeWanted() {
  const from = S.routeFrom || S.fix;
  return S.mode === 'walk' && !hiking() && !!from && sunHigh(Date.now(), from.lat, from.lng);
}

function shadesFor(routes) {
  if (!shadeWanted() || !routes.length) return null;
  const key = routes.map((r) => r.id).join(',');
  if (S.shade?.key === key) return S.shade.ready ? S.shade.list : null;
  const mine = { key, ready: false };
  S.shade = mine;
  fetchShade(routes).then((data) => {
    mine.list = routes.map((r) => shadeOf(r, data));
    mine.ready = true;
    if (S.shade === mine && S.view === 'preview') { renderRoutes(); renderPlanShade(S.routes[S.selected]); }
  }).catch(() => { if (S.shade === mine) S.shade = null; });
  return null;
}

function renderPlanShade(route) {
  const row = $('plan-shade');
  const shades = route ? shadesFor(S.routes) : null;
  const i = shades ? S.routes.indexOf(route) : -1;
  const mine = i >= 0 ? shades[i] : null;
  row.hidden = !mine;
  if (!mine) return;
  const lang = getLang();
  $('plan-shade-icon').innerHTML = UI.tree;
  $('plan-shade-title').textContent = mine.metres < 20 ? t('shadeNone', { total: fmtDistance(route.length) }) : t('shadeTitle', { shaded: fmtDistance(mine.metres), total: fmtDistance(route.length) });
  const better = worthSwitching(S.routes, shades, i);
  const go = $('plan-shade-go');
  go.hidden = better < 0;
  if (better >= 0) {
    const more = Math.max(60, withTraffic(S.routes[better]) - withTraffic(route));
    $('plan-shade-detail').textContent = `${t('shadeDetail')} ${t('shadeBetter', { shaded: fmtDistance(shades[better].metres), more: fmtDuration(more, lang) })}`;
    go.textContent = t('shadeUse');
    go.onclick = () => selectRoute(better);
  } else $('plan-shade-detail').textContent = t('shadeDetail');
}

/* ---------- Unlit and narrow roads, and Friday prayers ---------- */

// What the roads along a route are like, from OpenStreetMap (see roadways.js):
// asked once per route, driving.
const roadwaysWanted = () => !!S.settings.roadWarnings && (S.mode === 'car' || S.mode === 'motorcycle');

// Zohor on the day of `ms`: JAKIM's time for where the phone is, or, without
// it, a few minutes after the sun is highest (near enough to say when the
// roads round a mosque are busy).
function zohorOn(ms, at = S.fix || S.routeFrom) {
  const data = prayers.data;
  const d = new Date(ms);
  const day = data && data.year === d.getFullYear() && data.month === d.getMonth() + 1 ? data.days[d.getDate()] : null;
  if (day?.dhuhr) return day.dhuhr;
  const sun = at ? sunTimes(ms, at.lat, at.lng) : null;
  return sun ? sun.noon + 3 * 60000 : NaN;
}

function roadwaysFor(route) {
  if (!route?.coords || !roadwaysWanted()) return null;
  S.roadwaysBy ??= new Map();
  const had = S.roadwaysBy.get(route.id);
  if (had) return had.ready ? had : null;
  const entry = { ready: false };
  S.roadwaysBy.set(route.id, entry);
  while (S.roadwaysBy.size > 8) S.roadwaysBy.delete(S.roadwaysBy.keys().next().value);
  const { leave, arrive } = tripTimes(route);
  const mosques = mayMeetJumaat(leave, arrive, (ms) => zohorOn(ms));
  const markets = mayMeetMarket(leave, arrive);
  fetchRoadways(route, { mosques, markets }).then(({ roads, mosques: list, markets: stalls }) => {
    Object.assign(entry, {
      ready: true,
      unlit: stretchesOn(route, roads, isUnlit, { least: 200 }),
      narrow: stretchesOn(route, roads, isNarrow, { least: 60 }),
      mosques: mosquesOn(route, list),
      markets: stalls,
    });
    if (S.view === 'preview' && S.routes[S.selected]?.id === route.id) {
      renderPlanUnlit(route);
      renderPlanNarrow(route);
      renderPlanJumaat(route);
      renderPlanMarket(route);
    }
  }).catch(() => { S.roadwaysBy.delete(route.id); });
  return null;
}

function renderPlanUnlit(route) {
  const row = $('plan-unlit');
  const r = roadwaysFor(route);
  const dark = r ? inTheDark(route, r.unlit, tripTimes(route).leave) : [];
  const metres = metresOf(dark);
  row.hidden = metres < DARK_PLAN_M;
  if (row.hidden) return;
  const sum = summarise(route, dark);
  const clock = fmtClock(new Date(dark[0].at), getLang());
  $('plan-unlit-icon').innerHTML = UI.unlit;
  $('plan-unlit-title').textContent = t('unlitTitle', { km: fmtDistance(metres) });
  $('plan-unlit-detail').textContent = `${t(sum.road ? 'unlitDetail' : 'unlitDetailNoRoad', { road: sum.road, clock })} ${t('unlitTip')}`;
  $('plan-unlit-credit').textContent = t('osmOnly');
}

function renderPlanNarrow(route) {
  const row = $('plan-narrow');
  const list = S.mode === 'car' ? roadwaysFor(route)?.narrow || [] : [];
  const metres = metresOf(list);
  row.hidden = metres < NARROW_PLAN_M;
  if (row.hidden) return;
  const sum = summarise(route, list);
  $('plan-narrow-icon').innerHTML = UI.narrow;
  $('plan-narrow-title').textContent = t('narrowTitle', { km: fmtDistance(metres) });
  $('plan-narrow-detail').textContent = t(sum.road ? 'narrowDetail' : 'narrowDetailNoRoad', { road: sum.road });
  $('plan-narrow-credit').textContent = t('osmOnly');
}

function renderPlanJumaat(route) {
  const row = $('plan-jumaat');
  const r = roadwaysFor(route);
  const list = r?.mosques?.length ? mosquesAtPrayers(route, r.mosques, tripTimes(route).leave, (ms) => zohorOn(ms)) : [];
  row.hidden = !list.length;
  if (!list.length) return;
  const lang = getLang();
  const first = list[0];
  const clock = fmtClock(new Date(first.at), lang);
  const said = list.length > 1 ? t('jumaatDetail', { n: list.length, clock }) : t('jumaatDetailOne', { name: first.name || t('jumaatMosque'), clock });
  const quiet = jumaatWindow(zohorOn(first.at)).to;
  $('plan-jumaat-icon').innerHTML = UI.mosque;
  $('plan-jumaat-title').textContent = t('jumaatTitle');
  $('plan-jumaat-detail').textContent = `${said} ${t('jumaatAfter', { clock: fmtClock(new Date(quiet), lang) })}`;
}

// A pasar malam on the road while it's on: the road may be part closed, and slow.
function renderPlanMarket(route) {
  const row = $('plan-market');
  const r = roadwaysFor(route);
  const openAt = (hours, ms) => { const h = parseHours(hours); return !!h && isOpenAt(h, ms); };
  const list = r?.markets?.length ? marketsOnWay(route, r.markets, tripTimes(route).leave, openAt) : [];
  row.hidden = !list.length;
  if (!list.length) return;
  const first = list[0];
  const clock = fmtClock(new Date(first.at), getLang());
  $('plan-market-icon').innerHTML = UI.market;
  $('plan-market-title').textContent = t('marketOnWay', { name: first.name || t('unnamed_market') });
  $('plan-market-detail').textContent = t(first.road ? 'marketOnWayDetail' : 'marketOnWayDetailNoRoad', { road: first.road, clock });
}

const NARROW_WARN_M = 300;

// Coming up to a narrow road in a car: shown from 300 m before until you're on it.
function renderNarrowAhead(st) {
  if (S.mode !== 'car') return false;
  const next = roadwaysFor(S.route)?.narrow?.find((x) => x.to >= st.s && x.to - x.from >= 100);
  if (!next) return false;
  const ahead = next.from - st.s;
  if (ahead > NARROW_WARN_M || ahead < -50) return false;
  const box = $('road-alert');
  S.roadNear = null;
  box.hidden = false;
  box.dataset.kind = 'narrow';
  $('road-alert-icon').innerHTML = UI.narrow;
  const distance = fmtDistance(Math.max(ahead, 10));
  $('road-alert-distance').textContent = distance;
  box.setAttribute('aria-label', t('roadAria_narrow', { distance }));
  const key = `narrow:${S.route.id}:${Math.round(next.from)}`;
  if (S.featuresSaid.has(key)) return true;
  if (!st.prompts.length && voice.busy()) return true;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) speakText(t('roadSay_narrow'), { wait: voice.WAIT_TURN_MS });
  return true;
}

// A long unlit stretch coming up, when it's dark now: said once.
function sayUnlit(st, fix) {
  if (!S.settings.roadWarnings || S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST) || !roadwaysWanted()) return;
  const r = roadwaysFor(S.route);
  const next = r?.unlit?.find((x) => x.to - x.from >= DARK_SAY_M && x.to > st.s && x.from - st.s <= 300 && st.s - x.from <= 200);
  if (!next || sunPosition(Date.now(), fix.lat, fix.lng).elevation >= -4) return;
  const key = `unlit:${S.route.id}:${Math.round(next.from)}`;
  if (S.featuresSaid.has(key) || voice.busy()) return;
  S.featuresSaid.add(key);
  speakText(t('unlitSay', { length: sayDistance(next.to - Math.max(st.s, next.from), getLang()) }), { wait: voice.WAIT_NORMAL_MS });
}

// A mosque coming up while Friday prayers are on: said once each, three at most.
function sayJumaat(st) {
  if (!S.settings.roadWarnings || S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const r = roadwaysFor(S.route);
  if (!r?.mosques?.length) return;
  const now = Date.now();
  const w = jumaatWindow(zohorOn(now));
  if (!(now >= w.from && now <= w.to) || new Date(now + 8 * 3600e3).getUTCDay() !== 5) return;
  const next = r.mosques.find((m) => m.along - st.s > 0 && m.along - st.s <= 400);
  if (!next) return;
  S.jumaatSaid ??= new Set();
  if (S.jumaatSaid.has(next.id) || S.jumaatSaid.size >= 3 || voice.busy()) return;
  S.jumaatSaid.add(next.id);
  speakText(t('jumaatSay'), { wait: voice.WAIT_NORMAL_MS });
}

/* ---------- Landmarks at the turns ---------- */

// "Belok kiri di Petronas": what's at each corner, found as you set off (see
// corners.js) and said with the turn.
function loadCorners(route) {
  if (!S.settings.corners || !route?.maneuvers || onFoot() || S.mode === 'transit' || route.cornersAsked) return;
  route.cornersAsked = true;
  fetchCorners(route).then((found) => {
    if (!S.settings.corners) return;
    for (const [i, name] of found) if (route.maneuvers[i]) route.maneuvers[i].landmark = name;
  }).catch(() => { route.cornersAsked = false; });
}

function setCorners(on) {
  setSetting('corners', on);
  if (!on) for (const m of S.route?.maneuvers || []) delete m.landmark;
  else if (S.route && S.view === 'nav') { S.route.cornersAsked = false; loadCorners(S.route); }
}

/* ---------- Roads to avoid ---------- */

// Kept on the phone; left out of every route, driving (see avoid.js).
const avoidList = () => cleanAvoid(load('avoid', []));
const avoidPoints = () => (S.mode === 'car' || S.mode === 'motorcycle' ? avoidPointsOf(avoidList()) : []);

function renderPlanAvoid(route) {
  const row = $('plan-avoid');
  const shown = !!route && (S.mode === 'car' || S.mode === 'motorcycle');
  row.hidden = !shown;
  if (!shown) return;
  const list = avoidList();
  $('plan-avoid-icon').innerHTML = UI.avoid;
  $('plan-avoid-title').textContent = t('avoidTitle');
  $('plan-avoid-title').hidden = !list.length;
  const failed = route.avoidFailed ? stillOn(route, list) : [];
  $('plan-avoid-detail').textContent = failed.length ? t('avoidFailed', { names: failed.join(', ') }) : '';
  $('plan-avoid-detail').hidden = !failed.length;
  const chip = (text, label, onClick, cls = '') => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.textContent = text;
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    li.append(b);
    return li;
  };
  $('plan-avoid-list').replaceChildren(...list.map((r) => chip(r.name, t('avoidRemove', { name: r.name }), () => unAvoid(r.name), 'avoid-kept')));
  $('plan-avoid-list').hidden = !list.length;
  const picking = !!S.avoidPicking;
  $('plan-avoid-pick').hidden = !picking;
  if (picking) {
    const roads = roadsOf(route).filter((r) => !list.some((x) => x.name === r.name)).slice(0, 8);
    $('plan-avoid-pick-text').textContent = t(roads.length ? 'avoidPick' : 'avoidNone');
    $('plan-avoid-roads').replaceChildren(...roads.map((r) => chip(r.name, '', () => avoidRoad(route, r.name))));
  }
  $('plan-avoid-go').textContent = t(picking ? 'avoidClose' : 'avoidAdd');
}

function avoidRoad(route, name) {
  const points = pointsAlong(route, name);
  S.avoidPicking = false;
  if (!points.length) { renderPlanAvoid(route); return; }
  save('avoid', withRoad(load('avoid', []), name, points));
  toast(t('avoidKept', { name }));
  loadRoutes();
}

function unAvoid(name) {
  save('avoid', withoutRoad(load('avoid', []), name));
  toast(t('avoidRemoved', { name }));
  loadRoutes();
}

/* ---------- Long, steep ways down ---------- */

// Genting, Cameron Highlands, Fraser's Hill: where a long way down starts, to
// go down in a low gear rather than on the brakes. See hills.js.
const hillsShown = () => !onFoot() && S.mode !== 'transit';
const hillsOn = (route) => (route && hillsShown() ? (route.hills ??= descentsOn(route)) : []);
const hillTip = () => ({ motorcycle: 'hillTipMoto', bicycle: 'hillTipBike' }[S.mode] || 'hillTipCar');

function renderPlanHill(route) {
  const row = $('plan-hill');
  const list = hillsOn(route);
  row.hidden = !list.length;
  if (!list.length) return;
  $('plan-hill-icon').innerHTML = UI.descent;
  $('plan-hill-title').textContent = t(list.length > 1 ? 'hillTitleMany' : 'hillTitle', { n: list.length });
  const stretches = list.slice(0, 3).map((d) => t(d.road ? 'hillStretch' : 'hillStretchNoRoad', {
    road: d.road, at: fmtDistance(d.from), drop: metres(d.drop), km: fmtDistance(d.to - d.from), grade: Math.round(d.grade * 100),
  }));
  $('plan-hill-detail').textContent = `${stretches.join('; ')}. ${t(hillTip())}`;
}

// The way down coming up, when nothing nearer needs the space.
function renderHillAhead(st) {
  const near = descentAhead(hillsOn(S.route), st.s);
  if (!near) return false;
  const { hill, ahead } = near;
  const box = $('road-alert');
  const lang = getLang();
  S.roadNear = null;
  box.hidden = false;
  box.dataset.kind = 'hill';
  $('road-alert-icon').innerHTML = UI.descent;
  const distance = fmtDistance(Math.max(ahead > 0 ? ahead : hill.to - st.s, 10));
  $('road-alert-distance').textContent = ahead > 0 ? distance : t('wildLeft', { distance });
  box.setAttribute('aria-label', t('roadAria_hill', { distance: fmtDistance(Math.max(ahead, 10)), length: fmtDistance(hill.to - hill.from) }));
  const key = `hill:${S.route.id}:${Math.round(hill.from)}`;
  if (S.featuresSaid.has(key)) return true;
  if (!st.prompts.length && voice.busy()) return true;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) {
    speakText(t(S.mode === 'bicycle' ? 'roadSay_hillBike' : 'roadSay_hill', { length: sayDistance(hill.to - Math.max(st.s, hill.from), lang) }), { wait: voice.WAIT_TURN_MS });
  }
  return true;
}

/* ---------- The sun in your eyes ---------- */

// Stretches where the sun is low and straight ahead when you'd be driving
// them, worked out from where the sun is in the sky. See glare.js.
const sunShown = () => !onFoot() && S.mode !== 'transit';
const slowness = (route) => (route.time > 0 ? withTraffic(route) / route.time : 1);

function sunPlan(route) {
  const { leave } = tripTimes(route);
  const key = `${route.id}|${Math.floor(leave / 60000)}|${route.traffic?.delay || 0}`;
  if (S.sunPlan?.key !== key) {
    const slow = slowness(route);
    const list = glareAlong(route, leave, { slow });
    S.sunPlan = { key, list, better: glareMetres(list) >= GLARE_SAY_M ? betterLeave(route, leave, { slow }) : null };
  }
  return S.sunPlan;
}

function renderPlanSun(route) {
  const row = $('plan-sun');
  const plan = route && sunShown() ? sunPlan(route) : null;
  const metres = plan ? glareMetres(plan.list) : 0;
  row.hidden = metres < GLARE_SAY_M;
  if (row.hidden) return;
  const lang = getLang();
  const longest = plan.list.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const said = t(longest.road ? 'sunDetail' : 'sunDetailNoRoad', { km: fmtDistance(metres), road: longest.road, clock: fmtClock(new Date(plan.list[0].start), lang) });
  const b = plan.better;
  const then = b ? t(b.metres >= 1000 ? 'sunEarlier' : 'sunEarlierNone', { clock: fmtClock(new Date(b.at), lang), km: fmtDistance(b.metres) }) : t('sunTip');
  $('plan-sun-icon').innerHTML = UI.sun;
  $('plan-sun-title').textContent = t('sunTitle');
  $('plan-sun-detail').textContent = `${said} ${then}`;
}

// While driving: the stretches from where the sun is now, worked out again
// each minute, as if you'd left just when it gets you here now.
function sunStretches(st) {
  const now = Date.now();
  const had = S.sunDrive;
  if (had?.routeId === S.route.id && now - had.at < 60000) return had.list;
  const leave = now - timeBetween(S.route, 0, st.s) * 1000;
  S.sunDrive = { routeId: S.route.id, at: now, list: glareAlong(S.route, leave) };
  return S.sunDrive.list;
}

const SUN_WARN_M = 1000;

// The low sun coming up, or just begun, when nothing nearer needs the space.
function renderSunAhead(st) {
  if (!S.route || !sunShown()) return false;
  const g = sunStretches(st).find((x) => x.to > st.s && x.to - x.from >= GLARE_SAY_M);
  if (!g || g.from - st.s > SUN_WARN_M || st.s - g.from > SUN_WARN_M) return false;
  const box = $('road-alert');
  const ahead = g.from - st.s;
  const left = g.to - Math.max(st.s, g.from);
  const lang = getLang();
  S.roadNear = null;
  box.hidden = false;
  box.dataset.kind = 'sun';
  $('road-alert-icon').innerHTML = UI.sun;
  const distance = fmtDistance(Math.max(ahead > 0 ? ahead : left, 10));
  $('road-alert-distance').textContent = ahead > 0 ? distance : t('wildLeft', { distance });
  box.setAttribute('aria-label', t('roadAria_sun', { distance: fmtDistance(Math.max(ahead, 10)), length: fmtDistance(left) }));
  const key = `sun:${S.route.id}:${Math.round(g.from)}`;
  if (S.featuresSaid.has(key)) return true;
  if (!st.prompts.length && voice.busy()) return true;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) {
    speakText(t('roadSay_sun', { length: sayDistance(left, lang) }), { wait: voice.WAIT_TURN_MS });
  }
  return true;
}

/* ---------- Roads where wild elephants cross ---------- */

// The stretches of a route along one, worked out once the roads are known.
function wildOn(route) {
  if (!route || !S.wildlife) return [];
  route.wild ??= zonesOnRoute(route, S.wildlife);
  return route.wild;
}

function loadWild() {
  loadWildlife().then((zones) => {
    S.wildlife = zones;
    if (S.view === 'preview') renderPlan();
  }).catch(() => { /* nothing known, nothing said */ });
}

function renderPlanWild(route) {
  const row = $('plan-wild');
  const on = onFoot() ? [] : wildOn(route);
  row.hidden = !on.length;
  if (!on.length) return;
  $('plan-wild-icon').innerHTML = UI.elephant;
  $('plan-wild-title').textContent = t('wildTitle');
  const names = on.map((z) => t('wildStretch', { name: z.name, km: fmtDistance(z.toS - z.fromS) })).join(', ');
  $('plan-wild-detail').textContent = t('wildDetail', { names });
}

// While driving: the stretch coming up, or the one you're in, when nothing
// nearer (a light, a bump, a crossing) needs the space.
function renderWildAhead(st, fix) {
  const box = $('road-alert');
  const near = zoneAhead(wildOn(S.route), st.s, fix.speed ?? 0);
  if (!near) return false;
  const { zone, ahead, left } = near;
  S.roadNear = null;
  const lang = getLang();
  box.hidden = false;
  box.dataset.kind = zone.animal;
  $('road-alert-icon').innerHTML = UI.elephant;
  const distance = fmtDistance(Math.max(ahead > 0 ? ahead : left, 10));
  $('road-alert-distance').textContent = ahead > 0 ? distance : t('wildLeft', { distance });
  box.setAttribute('aria-label', ahead > 0 ? t('roadAria_elephant', { distance }) : t('wildAriaIn', { distance }));
  const key = `wild:${zone.id}:${Math.round(zone.fromS)}`;
  if (S.featuresSaid.has(key)) return true;
  if (!st.prompts.length && voice.busy()) return true;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) {
    speakText(ahead > 0 ? t('roadSay_elephant', { distance: sayDistance(ahead, lang) }) : t('wildSayIn'), { wait: voice.WAIT_TURN_MS });
  }
  return true;
}

/* ---------- The best order for several stops ---------- */

// Each stop's distance along the route as now planned, so a stop added later
// goes in its place among them.
function stopsAlong(route) {
  const at = route?.maneuvers?.filter((m) => m.isStop).map((m) => m.beginDist) || [];
  if (at.length === S.stops.length) S.stops.forEach((st, i) => { st.along = at[i]; });
}

// The stops you chose yourself, two to eight of them, with nothing planned for
// you among them (charging stops have their own order).
function errandsKey() {
  if (onFoot() || !S.routeFrom || S.stops.some((st) => st.charge)) return null;
  if (S.stops.length < 2 || S.stops.length > MAX_STOPS) return null;
  const end = routeEnd();
  const p = (x) => `${x.lat.toFixed(5)},${x.lng.toFixed(5)}`;
  return [p(S.routeFrom), ...S.stops.map(p), p(end), S.mode, S.avoidTolls ? 'free' : ''].join('|');
}

async function checkStopOrder() {
  const key = errandsKey();
  if (!key || S.order?.key === key) { renderPlanOrder(); return; }
  S.orderCtrl?.abort();
  const ctrl = new AbortController();
  S.orderCtrl = ctrl;
  S.order = { key, pending: true };
  try {
    const times = await fetchDriveTimes([S.routeFrom, ...S.stops, routeEnd()], { signal: ctrl.signal, mode: S.mode, avoidTolls: S.avoidTolls });
    if (ctrl.signal.aborted || S.order?.key !== key) return;
    S.order = { key, ...(suggestOrder(times) || {}) };
  } catch {
    if (ctrl.signal.aborted) return;
    S.order = { key };
  }
  renderPlanOrder();
}

function renderPlanOrder() {
  const row = $('plan-order');
  const o = S.order;
  const show = S.view === 'preview' && !!o?.order && o.key === errandsKey();
  row.hidden = !show;
  if (!show) return;
  $('plan-order-icon').innerHTML = UI.swap;
  $('plan-order-title').textContent = t('orderTitle', { time: fmtDuration(Math.round(o.saving / 60) * 60, getLang()) });
  $('plan-order-detail').textContent = t('orderDetail', { order: o.order.map((i) => S.stops[i]?.name || '?').join(' → ') });
  $('plan-order-go').textContent = t('orderGo');
}

function useStopOrder() {
  const o = S.order;
  if (!o?.order || o.key !== errandsKey()) return;
  S.stops = o.order.map((i) => S.stops[i]);
  S.order = null;
  mapView?.setStopPins(stopPins());
  loadRoutes();
}

function renderPlanOtherWay(route) {
  const row = $('plan-other');
  // Avoiding tolls may still use one; with tolls may be the same road. Neither is a choice.
  const other = otherChoice(route);
  row.hidden = !other;
  if (!other) return;
  const lang = getLang();
  const dt = Math.round((other.route.time - route.time) / 60);
  const time = fmtDuration(Math.abs(dt) * 60, lang);
  const sameTime = Math.abs(dt) < 1;
  const dkm = other.route.distanceKm - route.distanceKm;
  const parts = [];
  if (other.free) {
    $('plan-other-title').textContent = sameTime ? t('otherFreeSame') : t(dt > 0 ? 'otherFreeSlower' : 'otherFreeFaster', { time });
    const on = alongOf(route);
    const saved = on ? tollMoney(on.tolls) : null;
    if (saved) parts.push(t('otherSaves', { amount: saved }));
    else if (on?.tolls.length) parts.push(t('otherSkips', { n: on.tolls.length }));
    $('plan-other-go').textContent = t('otherUseFree');
  } else {
    $('plan-other-title').textContent = sameTime ? t('otherTollSame') : t(dt < 0 ? 'otherTollFaster' : 'otherTollSlower', { time });
    const cost = tollMoney(other.tolls);
    if (cost) parts.push(t('otherCosts', { amount: cost }));
    $('plan-other-go').textContent = t('otherUseToll');
  }
  if (Math.abs(dkm) >= 1) parts.push(t(dkm > 0 ? 'otherFurther' : 'otherShorter', { km: kmText(Math.abs(dkm)) }));
  $('plan-other-detail').textContent = parts.join(' · ');
}

// What goes on the rail: every R&R, and cameras too while there's room.
function railItems(on) {
  const rests = on.rests.map((r) => ({ ...r, type: r.kind }));
  let cameras = on.cameras.map((c) => ({ ...c, type: 'camera' }));
  const room = ALONG_RAIL_MAX - rests.length;
  if (cameras.length > room) {
    const step = cameras.length / Math.max(1, room);
    cameras = room > 0 ? Array.from({ length: room }, (_, i) => cameras[Math.floor(i * step)]) : [];
  }
  return [...rests, ...cameras].sort((a, b) => a.along - b.along);
}

const railName = (item) => {
  if (item.type === 'camera') return item.limit ? t('alongCameraLimit', { limit: shownLimit(item.limit) }) : t('alongCamera');
  return item.name || t(item.type === 'rnr' ? 'nameRest' : 'nameLayby');
};
const railIcon = (item) => (item.type === 'camera' ? UI.camera : item.type === 'rnr' ? UI.coffee : UI.rest);

function renderPlanAlong(route) {
  const wrap = $('plan-along');
  const state = S.along?.state;
  const on = alongOf(route);
  const items = on ? railItems(on) : [];
  const loadingLong = state === 'loading' && route.distanceKm >= SHOW_LOADING_KM;
  wrap.hidden = onFoot() || !(items.length || loadingLong);
  if (wrap.hidden) return;
  $('plan-along-title').textContent = t('alongTitle');
  $('plan-along-status').textContent = state === 'loading' ? t('alongLoading') : '';
  const pick = items.find((x) => x.id === S.alongPick) || null;
  const rail = $('along-rail');
  const key = JSON.stringify([route.id, getLang(), items.map((x) => x.id), pick?.id]);
  if (rail.dataset.key !== key) {
    rail.dataset.key = key;
    rail.replaceChildren(...items.map((item) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `along-stop along-${item.type}`;
      btn.setAttribute('aria-pressed', String(item === pick));
      const sign = document.createElement('span');
      sign.className = 'along-sign';
      sign.innerHTML = railIcon(item);
      const km = document.createElement('span');
      km.className = 'along-km';
      km.textContent = kmText(item.along / 1000);
      const name = document.createElement('span');
      name.className = 'along-name';
      name.textContent = railName(item);
      btn.append(sign, km, name);
      btn.addEventListener('click', () => {
        S.alongPick = S.alongPick === item.id ? null : item.id;
        renderPlanAlong(S.routes[S.selected]);
      });
      li.append(btn);
      return li;
    }));
  }
  const card = $('along-card');
  card.hidden = !pick;
  if (!pick) return;
  renderRestHas(pick);
  const clock = fmtClock(new Date(Date.now() + timeBetween(route, 0, pick.along) * 1000), getLang());
  const icon = $('along-card-icon');
  icon.className = `along-sign along-${pick.type}`;
  icon.innerHTML = railIcon(pick);
  $('along-card-name').textContent = railName(pick);
  $('along-card-when').textContent = t('alongReach', { clock, km: kmText(pick.along / 1000) });
  const add = $('along-card-add');
  add.hidden = pick.type === 'camera';
  add.textContent = t('alongAddStop');
  add.onclick = () => {
    S.alongPick = null;
    addStop({ id: pick.id, name: railName(pick), lat: pick.lat, lng: pick.lng, category: 'rest' });
    toast(t('stopAdded'));
  };
}

/* ---------- Charging stops for an electric car ---------- */

const chargeStop = (c) => ({
  name: c.name || t('evStopName'),
  lng: c.lng,
  lat: c.lat,
  category: 'ev',
  charge: { minutes: c.minutes, to: c.to, arrive: c.arrive },
});

async function planChargingStops() {
  const car = evCar(vehicle());
  const from = S.start || S.fix;
  if (!car || !from || S.evPlanning) return;
  S.evPlanning = true;
  renderPlanFuel(S.routes[S.selected]);
  try {
    const own = S.stops.filter((st) => !st.charge);
    const res = await planCharging({ from, to: routeEnd(), stops: own, car, avoidTolls: S.avoidTolls });
    if (S.view !== 'preview') return;
    if (!res.stops?.length) {
      toast(t('evNoneNeeded', { pct: res.arrive ?? '?' }));
      return;
    }
    // Each charger goes before whichever of your own stops comes next.
    const next = [];
    own.forEach((st, i) => {
      next.push(...res.stops.filter((c) => c.before === i).map(chargeStop), st);
    });
    next.push(...res.stops.filter((c) => c.before >= own.length).map(chargeStop));
    S.stops = next;
    S.evPlan = { arrive: res.arrive, charging: res.charging || 0 };
    mapView?.setStopPins(stopPins());
    toast(t('evPlanned', { n: res.stops.length }));
    loadRoutes();
  } catch (e) {
    toast(t(e?.kind === 'no way to charge' ? 'evNoWay' : 'evFailed'));
  } finally {
    S.evPlanning = false;
    if (S.view === 'preview' && S.routes[S.selected]) renderPlanFuel(S.routes[S.selected]);
  }
}

/* ---------- Leaving on time ---------- */

// When to leave, from how traffic usually is at that hour, as TomTom knows it.
function askLeave(route, arrive, key) {
  clearTimeout(S.leaveTimer);
  S.leaveAsk = { key, leave: null };
  S.leaveTimer = setTimeout(() => {
    fetchTraffic(route, 0, { arriveAt: arrive }).then((tr) => {
      if (S.leaveAsk?.key !== key || !tr.leave || Number.isNaN(tr.leave.getTime())) return;
      S.leaveAsk.leave = tr.leave;
      if (S.view === 'preview' && S.routes[S.selected] === route) renderPlanArrive(route);
    }).catch(() => { /* the plain estimate stands */ });
  }, 700);
}

function renderPlanArrive(route) {
  const lang = getLang();
  const time = $('plan-arrive-time').value;
  const now = Date.now();
  const plan = route ? leaveBy(now, time, withTraffic(route)) : null;
  let usual = false;
  if (plan && CONFIG.server && S.settings.traffic && !onFoot()) {
    const key = `${route.id}|${time}|${plan.arrive.getTime()}`;
    const known = S.leaveAsk?.key === key ? S.leaveAsk.leave : null;
    if (known) {
      const travel = (plan.arrive.getTime() - known.getTime()) / 1000;
      Object.assign(plan, { leave: known, late: known.getTime() < now, lateBy: Math.max(0, (now - known.getTime()) / 1000), arriveIfNow: new Date(now + travel * 1000) });
      usual = true;
    } else if (S.leaveAsk?.key !== key) {
      askLeave(route, plan.arrive, key);
    }
  }
  const clock = (date, tomorrow) => `${fmtClock(date, lang)}${tomorrow ? ` ${t('tomorrow')}` : ''}`;
  if (!plan) {
    $('plan-arrive-title').textContent = t('arriveTitle');
    $('plan-arrive-detail').textContent = t('arriveHint');
  } else if (plan.late) {
    $('plan-arrive-title').textContent = t('leaveLate', { time: fmtDuration(plan.lateBy, lang) });
    $('plan-arrive-detail').textContent = t('leaveLateDetail', { clock: fmtClock(plan.arriveIfNow, lang) });
  } else {
    $('plan-arrive-title').textContent = t('leaveBy', { clock: clock(plan.leave, plan.leave.getDate() !== new Date().getDate()) });
    $('plan-arrive-detail').textContent = t(usual ? 'leaveByUsual' : 'leaveByDetail', { clock: clock(plan.arrive, plan.tomorrow) });
  }
  $('plan-arrive').classList.toggle('is-late', !!plan?.late);
  renderLeaveRemind(plan);
}

// A notification when it's time to leave, from Pintu's hub (the phone can be closed).
function renderLeaveRemind(plan) {
  const kept = leaveRemindKept();
  const can = !!CONFIG.server && !inApp() && canNotify() && !onFoot();
  const offer = can && !!plan && !plan.late && plan.leave.getTime() - Date.now() > LEAVE_LEAST_MS;
  S.leavePlan = offer ? plan : null;
  $('plan-leave-wrap').hidden = !(kept || offer);
  const btn = $('plan-leave-remind');
  btn.dataset.on = kept ? '1' : '';
  btn.textContent = kept ? t('leaveRemindOff', { clock: fmtClock(new Date(kept.leave), getLang()) }) : t('leaveRemind');
}

async function toggleLeaveRemind() {
  const btn = $('plan-leave-remind');
  if (btn.dataset.on) {
    await leaveRemindOff();
    renderPlanArrive(S.routes[S.selected]);
    return;
  }
  const plan = S.leavePlan;
  if (!plan) return;
  btn.disabled = true;
  try {
    await leaveOnServer(plan.leave.getTime(), plan.arrive.getTime(), getLang(), await workerReady());
    toast(t('leaveRemindDone', { clock: fmtClock(plan.leave, getLang()) }), 5000);
  } catch (e) {
    toast(t(e?.kind === 'denied' ? 'notifyDenied' : 'leaveRemindFailed'), 5000);
  }
  btn.disabled = false;
  renderPlanArrive(S.routes[S.selected]);
}

// What to take on a hike, or to a beach: ticked off, and kept for the day.
function packKind() {
  if (hiking()) return 'hike';
  return isBeach(S.dest) ? 'beach' : null;
}

function renderPlanPack() {
  const kind = packKind();
  $('plan-pack-wrap').hidden = !kind;
  if (!kind) return;
  const items = PACKING[kind];
  const ticks = ticksFor(load('packCheck', null), kind);
  $('plan-pack-icon').innerHTML = UI.pack;
  $('plan-pack-title').textContent = t(`packTitle_${kind}`);
  $('plan-pack-detail').textContent = t('packCount', { n: ticks.length, all: items.length });
  $('plan-pack').setAttribute('aria-expanded', String(!!S.packOpen));
  const list = $('pack-list');
  list.hidden = !S.packOpen;
  if (!S.packOpen) return;
  list.replaceChildren(...items.map((item) => {
    const li = document.createElement('li');
    const box = document.createElement('label');
    box.className = 'kampung-tick';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = ticks.includes(item);
    input.addEventListener('change', () => {
      save('packCheck', withTick(load('packCheck', null), kind, item, input.checked));
      $('plan-pack-detail').textContent = t('packCount', { n: ticksFor(load('packCheck', null), kind).length, all: items.length });
    });
    const words = document.createElement('span');
    words.textContent = t(`pack_${kind}_${item}`);
    box.append(input, words);
    li.append(box);
    return li;
  }));
}

/* ---------- Hills, on a bicycle or on foot ---------- */

function renderPlanClimb(route) {
  const climb = route?.climb;
  // While hiking, the climb is drawn instead.
  const shown = (S.mode === 'bicycle' || S.mode === 'walk') && climb?.up >= 20 && !(hiking() && profileOf(route));
  $('plan-climb').hidden = !shown;
  if (!shown) return;
  $('plan-climb-title').textContent = t('climbTitle', { up: Math.round(climb.up), down: Math.round(climb.down) });
  // Over 30 m a kilometre, on average, is a hard ride.
  const steep = climb.up / Math.max(route.distanceKm, 0.5) >= 30;
  $('plan-climb-detail').textContent = t(steep ? 'climbSteep' : 'climbEasy');
}

/* ---------- Walking: lit streets at night, and in a wheelchair ---------- */

// On foot (not hiking): no steps for a wheelchair, and lit streets after dark.
function walkOptions(from) {
  if (S.mode !== 'walk' || hiking()) return {};
  return {
    wheelchair: !!S.settings.wheelchair,
    lit: S.settings.litAtNight !== false && !!from && isDark(Date.now(), from.lat, from.lng),
  };
}

function renderPlanWalk(route) {
  $('plan-lit').hidden = !route?.lit;
  if (route?.lit) {
    $('plan-lit-title').textContent = t('planLit');
    $('plan-lit-detail').textContent = t('planLitDetail');
  }
  $('plan-wheel').hidden = !route?.wheelchair;
  if (route?.wheelchair) {
    $('plan-wheel-title').textContent = t('planWheel');
    $('plan-wheel-detail').textContent = t('planWheelDetail');
  }
}

/* ---------- The best time to leave ---------- */

// Only for a drive long enough for the hour to matter, with traffic to ask.
const bestShown = (route) => !!route && !onFoot() && !!CONFIG.server && S.settings.traffic && !S.noTrafficKey && withTraffic(route) >= MIN_TRIP_S;

function askBest(route, day) {
  const key = `${route.id}|${day}|${new Date().toDateString()}`;
  if (S.best?.key === key && S.best.state !== 'error') return;
  S.bestCtrl?.abort();
  const ctrl = new AbortController();
  S.bestCtrl = ctrl;
  const times = departures(Date.now(), day);
  S.best = { key, state: 'loading', results: times.map((at) => ({ at, seconds: null })) };
  leaveTimes(times, async (at) => (await fetchTraffic(route, 0, { departAt: at, signal: ctrl.signal })).travel, { signal: ctrl.signal })
    .then((results) => { if (S.best?.key === key) S.best = { key, state: 'ready', results }; })
    .catch((err) => {
      if (ctrl.signal.aborted || S.best?.key !== key) return;
      S.best = { key, state: 'error', results: [], why: err?.kind === 'daily limit' ? 'bestLimit' : 'bestFailed' };
    })
    .finally(() => { if (S.view === 'preview' && S.routes[S.selected] === route) renderPlanBest(route); });
}

const dayName = (day) => {
  if (day === 0) return t('bestToday');
  if (day === 1) return t('bestTomorrow');
  const d = new Date();
  d.setDate(d.getDate() + day);
  return new Intl.DateTimeFormat(localeOf(getLang()), { weekday: 'long' }).format(d);
};
// "3:10" for a bar too narrow for "3 j 10 min".
const hoursMinutes = (s) => { const m = Math.round(s / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

function renderPlanBest(route) {
  const wrap = $('plan-best-wrap');
  const shown = bestShown(route);
  wrap.hidden = !shown;
  if (!shown) return;
  const open = !!S.bestOpen;
  $('plan-best').setAttribute('aria-expanded', String(open));
  $('best-panel').hidden = !open;
  if (!open) return;
  const day = S.bestDay ?? 0;
  for (const d of [0, 1, 2]) {
    const b = $(`best-day-${d}`);
    b.textContent = dayName(d);
    b.setAttribute('aria-checked', String(d === day));
  }
  askBest(route, day);
  const best = S.best;
  const lang = getLang();
  const status = $('best-status');
  status.hidden = best.state === 'ready';
  status.textContent = best.state === 'loading' ? t('bestLoading') : best.state === 'error' ? t(best.why) : '';
  const results = best.state === 'ready' ? best.results : [];
  const top = quickest(results);
  const heights = barHeights(results);
  const pick = S.bestPick ?? top?.index ?? null;
  $('best-chart').replaceChildren(...results.map((r, i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `best-bar${top && i === top.index ? ' is-best' : ''}${r.seconds == null ? ' is-none' : ''}`;
    btn.setAttribute('aria-pressed', String(i === pick));
    btn.disabled = r.seconds == null;
    const value = document.createElement('span');
    value.className = 'best-value';
    value.textContent = r.seconds == null ? '–' : hoursMinutes(r.seconds);
    const bar = document.createElement('span');
    bar.className = 'best-fill';
    bar.style.height = `${Math.round(heights[i] * 100)}%`;
    const hour = document.createElement('span');
    hour.className = 'best-hour';
    hour.textContent = fmtClock(r.at, lang).replace(':00', '');
    btn.append(value, bar, hour);
    btn.setAttribute('aria-label', r.seconds == null ? fmtClock(r.at, lang) : t('bestBar', { leave: fmtClock(r.at, lang), time: fmtDuration(r.seconds, lang) }));
    btn.addEventListener('click', () => { S.bestPick = i; renderPlanBest(route); });
    li.append(btn);
    return li;
  }));
  const chosen = pick != null ? results[pick] : null;
  const line = $('best-pick');
  line.hidden = !chosen?.seconds;
  if (chosen?.seconds) {
    const arrive = new Date(chosen.at.getTime() + chosen.seconds * 1000);
    const parts = [t('bestPick', { leave: fmtClock(chosen.at, lang), time: fmtDuration(chosen.seconds, lang), arrive: fmtClock(arrive, lang) })];
    // How much the quickest hour saves against the slowest, when it's worth saying.
    if (top && pick === top.index && top.spread >= 600) parts.push(t('bestSaves', { time: fmtDuration(top.spread, lang) }));
    line.textContent = parts.join(' ');
  }
}

/* ---------- Parking at the destination ---------- */

function loadParking(place) {
  S.parkingCtrl?.abort();
  S.parking = null;
  if (onFoot() || !place) return;
  const key = `${place.lng.toFixed(5)},${place.lat.toFixed(5)},${S.mode}`;
  const ctrl = new AbortController();
  S.parkingCtrl = ctrl;
  S.parking = { key, state: 'loading', list: [] };
  // And how many spaces each has free now, where that's published (Singapore, ParkAPI's cities).
  const live = S.mode === 'car' ? liveLots(place, { signal: ctrl.signal }).catch(() => null) : Promise.resolve(null);
  findParking(place, { mode: S.mode, signal: ctrl.signal, tileUrl: mapView?.tileUrl() }).catch(async (err) => {
    if ((await live)?.lots?.length) return [];
    throw err;
  }).then(async (found) => {
    const counted = await live;
    if (S.parking?.key !== key) return;
    S.parking = { key, state: 'ready', list: counted ? withSpaces(found, counted.lots, place) : found, source: counted?.source || '' };
  }).catch(() => {
    if (S.parking?.key === key) S.parking = { key, state: 'error', list: [] };
  }).finally(() => {
    if (S.view === 'preview') renderPlanParking();
  });
}

function renderPlanParking() {
  const wrap = $('plan-parking-wrap');
  const found = S.parking;
  const park = S.parkAt;
  const show = !onFoot() && !!S.dest && !park?.dropOff && (!!park || found?.state === 'loading' || (found?.state === 'ready' && found.list.length > 0));
  wrap.hidden = !show;
  if (!show) return;
  const list = $('parking-list');
  $('plan-parking-clear').hidden = !park;
  if (park) {
    const walk = haversine([park.lng, park.lat], [S.dest.lng, S.dest.lat]);
    $('plan-parking-title').textContent = t('parkingChosen', { name: park.name || t('parkingUnnamed') });
    $('plan-parking-detail').textContent = t('parkingWalk', { distance: fmtDistance(walk) });
  } else if (found.state === 'loading') {
    $('plan-parking-title').textContent = t('parkingTitle');
    $('plan-parking-detail').textContent = t('parkingFinding');
  } else {
    const n = found.list.length;
    const distance = fmtDistance(found.list[0].distance);
    $('plan-parking-title').textContent = t('parkingTitle');
    $('plan-parking-detail').textContent = n === 1 ? t('parkingOne', { distance }) : t('parkingCount', { n, distance });
  }
  const open = !!S.parkingOpen && found?.state === 'ready' && found.list.length > 0;
  $('plan-parking').setAttribute('aria-expanded', String(open));
  list.hidden = !open;
  if (!open) return;
  list.replaceChildren(...found.list.map((p) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    const name = document.createElement('strong');
    name.textContent = p.name || t('parkingUnnamed');
    const far = document.createElement('span');
    const spaces = p.shut ? t('parkingShut') : Number.isFinite(p.free) ? (Number.isFinite(p.total) ? t('parkingSpaces', { n: p.free, of: p.total }) : t('parkingSpacesSome', { n: p.free })) : '';
    far.textContent = [t('parkingFrom', { distance: fmtDistance(p.distance) }), spaces].filter(Boolean).join(' · ');
    btn.append(name, far);
    btn.addEventListener('click', () => chooseParking(p));
    li.append(btn);
    return li;
  }), ...(found.source && found.list.some((p) => Number.isFinite(p.free)) ? [creditItem(t('parkingLiveFrom', { source: found.source }))] : []));
}

function creditItem(text) {
  const li = document.createElement('li');
  li.className = 'plan-credit';
  li.textContent = text;
  return li;
}

function chooseParking(p) {
  S.parkAt = { name: p.name || t('parkingUnnamed'), detail: '', lng: p.lng, lat: p.lat, country: S.dest?.country || '' };
  S.parkingOpen = false;
  mapView?.setStopPins(stopPins());
  loadRoutes();
}

function clearParking() {
  S.parkAt = null;
  S.parkingOpen = false;
  mapView?.setStopPins(stopPins());
  loadRoutes();
}

/* ---------- Just dropping someone off ---------- */

// A big place's own way in for a car, when it's mapped: the drop-off lane, or
// the main entrance. Going there instead of to the middle of the place.
function loadDropOff(place) {
  S.dropCtrl?.abort();
  S.dropOff = null;
  if (!place || place.unnamed || place.isCar || !Number.isFinite(place.lat)) return;
  const key = `${place.lng.toFixed(5)},${place.lat.toFixed(5)}`;
  const ctrl = new AbortController();
  S.dropCtrl = ctrl;
  S.dropOff = { key, pick: null };
  fetchDropOff(place, { signal: ctrl.signal }).then((pick) => {
    if (S.dropOff?.key !== key) return;
    S.dropOff = { key, pick };
    if (S.view === 'preview') renderPlanDropOff();
  }).catch(() => {});
}

function renderPlanDropOff() {
  const row = $('plan-drop');
  const chosen = S.parkAt?.dropOff ? S.parkAt : null;
  const pick = S.dropOff?.pick;
  const show = (S.mode === 'car' || S.mode === 'motorcycle') && !!S.dest && (!!chosen || (!!pick && !S.parkAt));
  row.hidden = !show;
  if (!show) return;
  $('plan-drop-icon').innerHTML = UI.dropOff;
  const what = (kind) => t(kind === 'kiss' ? 'dropKiss' : 'dropMain');
  if (chosen) {
    $('plan-drop-title').textContent = t(chosen.dropKind === 'kiss' ? 'dropToKiss' : 'dropToMain') + (chosen.dropName ? `: ${chosen.dropName}` : '');
    $('plan-drop-detail').textContent = t('dropAway', { distance: fmtDistance(haversine([chosen.lng, chosen.lat], [S.dest.lng, S.dest.lat])), place: S.dest.name });
    $('plan-drop-go').textContent = t('dropUndo');
  } else {
    $('plan-drop-title').textContent = t('dropTitle');
    $('plan-drop-detail').textContent = t('dropFound', { what: what(pick.kind) + (pick.name ? ` (${pick.name})` : ''), distance: fmtDistance(pick.distance) });
    $('plan-drop-go').textContent = t('dropGo');
  }
}

function toggleDropOff() {
  if (S.parkAt?.dropOff) {
    clearParking();
    return;
  }
  const pick = S.dropOff?.pick;
  if (!pick || !S.dest) return;
  const name = t(pick.kind === 'kiss' ? 'dropKiss' : 'dropMain');
  S.parkAt = { name: pick.name ? `${name}: ${pick.name}` : name, detail: '', lng: pick.lng, lat: pick.lat, country: S.dest.country || '', dropOff: true, dropKind: pick.kind, dropName: pick.name };
  S.parkingOpen = false;
  mapView?.setStopPins(stopPins());
  loadRoutes();
}

/* ---------- Where's my car ---------- */

function savedCar() {
  const car = load('car', null);
  return car && Date.now() - car.at < CAR_KEEP_MS ? car : null;
}

function saveCar(spot, name = '') {
  if (load('car', null)?.paidUntil) remindOff();
  save('car', { lng: spot.lng, lat: spot.lat, at: Date.now(), name, note: '' });
  renderCarPill();
}

function setCarNote(note) {
  const car = savedCar();
  if (car) save('car', { ...car, note: note.trim().slice(0, 60) });
  renderCarPill();
}

function forgetCar() {
  if (load('car', null)?.paidUntil) remindOff();
  remove('car');
  mapView?.setCarPin(null);
  renderCarPill();
}

function carClock(car) {
  const lang = getLang();
  const at = new Date(car.at);
  const clock = fmtClock(at, lang);
  if (at.toDateString() === new Date().toDateString()) return clock;
  return `${clock}, ${at.toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' })}`;
}

const carDistance = (car) => (S.fix ? haversine([S.fix.lng, S.fix.lat], [car.lng, car.lat]) : null);

function renderCarPill() {
  const car = savedCar();
  $('car-pill').hidden = !car;
  if (!car) return;
  const far = carDistance(car);
  const parts = [];
  if (far != null && far >= 30) parts.push(fmtDistance(far));
  const left = parkingLeft(car);
  if (left > 0) parts.push(t('carPaidPill', { clock: fmtClock(new Date(car.paidUntil), getLang()) }));
  else parts.push(car.note || t('carParkedAt', { clock: carClock(car) }));
  $('car-pill-title').textContent = t('yourCar');
  $('car-pill-detail').textContent = parts.join(' · ');
  $('car-pill').setAttribute('aria-label', `${t('yourCar')}. ${parts.join(', ')}`);
}

function renderCarSheet() {
  const car = savedCar();
  $('car-title').textContent = car ? t('yourCar') : t('carSaveTitle');
  if (car) {
    const far = carDistance(car);
    $('car-detail').textContent = [
      car.name ? t('carNear', { place: car.name }) : '',
      t('carParkedAt', { clock: carClock(car) }),
      far != null && far >= 30 ? t('carAway', { distance: fmtDistance(far) }) : '',
    ].filter(Boolean).join('. ');
  } else {
    $('car-detail').textContent = t('carSaveText');
  }
  $('car-note-wrap').hidden = !car;
  $('car-note').value = car?.note || '';
  $('car-go').textContent = car ? t('carWalk') : t('carSaveHere');
  $('car-here').hidden = !car || !S.fix;
  $('car-found').hidden = !car;
  renderCarPaid(car);
}

function openCar() {
  renderCarSheet();
  openOverlay('car');
}

function saveCarHere() {
  if (!S.fix) {
    toast(t(S.gpsDenied ? 'gpsDenied' : 'gpsNone'), 6000);
    return;
  }
  const note = savedCar()?.note || '';
  saveCar(S.fix);
  if (note) setCarNote(note);
  mapView?.setCarPin(savedCar());
  renderCarSheet();
  toast(t('carSaved'));
}

function walkToCar() {
  const car = savedCar();
  if (!car) return;
  S.afterBack = () => {
    S.returnMode = onFoot() ? (S.returnMode || load('mode', 'car')) : S.mode;
    S.mode = 'walk';
    S.carDirty = true;
    goTo({ name: t('yourCar'), detail: car.note || '', lng: car.lng, lat: car.lat, country: '', isCar: true }, { remember: false });
  };
  history.back();
}

/* ---------- Places on the map, and nearby ---------- */

// Straight to the route preview for a place.
function goTo(place, { remember = true } = {}) {
  gps.start();
  voice.unlockVoice();
  if (remember) addRecent(place);
  S.stops = [];
  S.start = null;
  S.fixedRoute = null;
  pushHistory('preview');
  openPreview(place);
}

// A place tapped on the map is shown as one found by searching: its card, and
// the map flown to it, close up, or for a town or a country, to see it whole.
function onPlaceTap(place) {
  if (S.view !== 'idle' || (S.overlay && S.overlay !== 'placecard')) return;
  const tapped = { name: place.name, detail: kindLabel(place.kind, getLang()), lng: place.lng, lat: place.lat, country: '', ...(place.kind ? { kind: place.kind } : {}) };
  showPlace(FOOD_KINDS.has(place.kind) && place.name ? { ...tapped, food: { key: placeKey(place), id: '', hours: '', cuisine: '', kind: place.kind, halal: null } } : tapped, { zoom: place.zoom });
}

// A place to look at before deciding: its card, its pin, and, unless it was
// tapped where it already is on the map, the map flown there.
function showPlace(place, { from = 'map', fly = true, zoom = null } = {}) {
  // How far back the main screen is: past the search too, if it came from one.
  // A card already open keeps its own.
  if (S.overlay !== 'placecard') S.tappedBack = from === 'search' || from === 'explore' ? 2 : 1;
  S.tapped = place;
  fillPlaceCard(place);
  mapView?.setDestination(place);
  if (S.overlay !== 'placecard') openOverlay('placecard');
  if (fly) {
    S.wantCenter = false;
    flyToCard(place, zoom);
  }
  if (place.unnamed) nameTapped(place);
}

function fillPlaceCard(place) {
  const far = S.fix ? haversine([S.fix.lng, S.fix.lat], [place.lng, place.lat]) : null;
  $('placecard-name').textContent = place.name;
  $('placecard-detail').textContent = [place.detail, far != null ? t('placeAway', { distance: fmtDistance(far) }) : ''].filter(Boolean).join(' · ');
  renderPlacePhotos();
  renderPlaceDepartures();
  renderPlaceFood();
  renderPlaceFuel();
}

/* ---------- A fuel station: queues and none to sell, as drivers say ---------- */

const isFuelStation = (p) => p?.category === 'fuel' || (Array.isArray(p?.kind) ? p.kind.includes('fuel') : p?.kind === 'fuel');

// What others have reported here in the last hours (the same reports as on the
// road, kept on the server), and two buttons to say so yourself.
function renderPlaceFuel() {
  const place = S.tapped;
  const box = $('placecard-fuel');
  const fuel = isFuelStation(place);
  box.hidden = !fuel || !CONFIG.server;
  if (!fuel) return;
  // Shown, even without the server, when the country says what this one charges.
  renderPlacePrices(place);
  $('placecard-fuel-say').hidden = !CONFIG.server;
  $('placecard-fuel-said').hidden = true;
  if (!CONFIG.server) return;
  $('placecard-fuel-queue').textContent = t('fuelSayQueue');
  $('placecard-fuel-none').textContent = t('fuelSayNone');
  const said = $('placecard-fuel-said');
  said.hidden = true;
  const d = 0.0015;
  const bbox = [place.lng - d, place.lat - d, place.lng + d, place.lat + d].map((v) => v.toFixed(4)).join(',');
  fetchReports(bbox).then((found) => {
    if (S.tapped !== place) return;
    const here = found.filter((r) => (r.kind === 'fuelQueue' || r.kind === 'noFuel') && haversine([r.lng, r.lat], [place.lng, place.lat]) < 120);
    const latest = (kind) => here.filter((r) => r.kind === kind).sort((a, b) => b.at - a.at)[0];
    const lines = [['noFuel', 'fuelSaidNone'], ['fuelQueue', 'fuelSaidQueue']].map(([kind, key]) => {
      const r = latest(kind);
      return r ? t(key, { ago: fmtDuration(Math.max(60, (Date.now() - r.at) / 1000), getLang()) }) : '';
    }).filter(Boolean);
    said.hidden = !lines.length;
    said.textContent = lines.join(' ');
  }).catch(() => {});
}

// What the station charges, where the country publishes it (France, Austria):
// "Gazole €2.125 · SP95-E10 €1.865 (prix-carburants.gouv.fr, changed 3 hours ago)".
function renderPlacePrices(place) {
  const box = $('placecard-fuel-prices');
  box.hidden = true;
  countryOf(place.lng, place.lat).then(async (cc) => {
    if (!PRICE_SOURCES[cc] || S.tapped !== place) return;
    const st = pricesAt(await pricesNear(cc, place, { km: 2 }), place);
    if (!st || S.tapped !== place) return;
    box.textContent = `${priceList(st.prices, cc)} (${priceSource(st.prices, cc)})`;
    box.hidden = false;
    $('placecard-fuel').hidden = false;
  }).catch(() => {});
}

const priceList = (prices, cc, most = 6) => prices.slice(0, most).map((x) => `${x.fuel} ${fmtPumpPrice(x.price, cc)}`).join(' · ');

function fmtPumpPrice(price, cc) {
  const currency = PRICE_SOURCES[cc]?.currency || 'EUR';
  return new Intl.NumberFormat(localeOf(getLang()), { style: 'currency', currency, minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(price);
}

// Where the prices are from, and how long since the station last changed them.
function priceSource(prices, cc) {
  const source = PRICE_SOURCES[cc].name;
  const newest = Math.max(...prices.map((x) => x.at));
  const ago = Date.now() - newest;
  return ago < 15 * 60000 ? source : t('pricesChanged', { source, ago: fmtDuration(ago / 1000, getLang()) });
}

// Prices on the list of stations near you, where the country publishes them.
async function addPumpPrices(center, ctrl) {
  const cc = await countryOf(center.lng, center.lat).catch(() => null);
  if (!PRICE_SOURCES[cc] || ctrl.signal.aborted) return;
  const stations = await pricesNear(cc, center, { signal: ctrl.signal, km: 5 }).catch(() => []);
  if (!stations.length || ctrl.signal.aborted || S.exploreCat !== 'fuel') return;
  S.nearby = S.nearby.map((p) => {
    const st = pricesAt(stations, p);
    return st ? { ...p, prices: st.prices, priceCc: cc } : p;
  });
  renderNearby(center);
}

async function sayFuelStation(kind) {
  const place = S.tapped;
  if (!place) return;
  try {
    await sendRoadReport(kind, { lng: place.lng, lat: place.lat });
    toast(t('fuelSaidThanks'));
    renderPlaceFuel();
  } catch {
    toast(t('fuelSaidFail'));
  }
}

/* ---------- The next buses and trains from a stop ---------- */

// For a bus stop or a station: its next departures, kept up to date while its
// card is open. Nothing is asked without the server.
const depsKey = (p) => (p && Number.isFinite(p.lat) ? `${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : '');

function renderPlaceDepartures() {
  const place = S.tapped;
  if (!CONFIG.server || !isStop(place)) {
    stopDepartures();
    $('placecard-deps').hidden = true;
    return;
  }
  const key = depsKey(place);
  if (S.deps?.key === key) {
    S.deps.place = place;
  } else {
    stopDepartures();
    const d = { key, place, data: null, error: null, at: 0, busy: false, timer: null };
    S.deps = d;
    d.timer = setInterval(() => {
      if (S.deps !== d) return;
      if (S.overlay !== 'placecard' || depsKey(S.tapped) !== key) { stopDepartures(); return; }
      if (Date.now() - d.at >= DEPS_REFRESH_MS || (d.error && Date.now() - d.at >= 15000)) loadDepartures(d);
      else drawDepartures();
    }, 5000);
    loadDepartures(d);
  }
  drawDepartures();
}

function stopDepartures() {
  if (!S.deps) return;
  clearInterval(S.deps.timer);
  S.deps = null;
  clearStopBuses();
}

async function loadDepartures(d) {
  if (d.busy) return;
  d.busy = true;
  try {
    d.data = await fetchDepartures({ server: CONFIG.server, lat: d.place.lat, lng: d.place.lng, name: d.place.name || '', version: CONFIG.version });
    d.error = null;
    d.fresh = Date.now();
  } catch (err) {
    d.error = err?.code || 'unavailable';
  }
  d.busy = false;
  d.at = Date.now();
  if (S.deps === d) drawDepartures();
}

function depWhen(dep, now) {
  const el = document.createElement('span');
  el.className = 'dep-when';
  if (dep.cancelled) {
    el.classList.add('is-late');
    el.textContent = t('journeyCancelled');
    return el;
  }
  const [kind, n] = whenLeaves(dep.at, now);
  const time = document.createElement('b');
  time.textContent = kind === 'now' ? t('depsNow') : kind === 'min' ? t('depsMin', { n }) : journeyClock(n);
  el.append(time);
  if (dep.live) {
    el.classList.add('is-live');
    time.setAttribute('aria-label', `${time.textContent}, ${t('depsLive')}`);
  }
  if (dep.late != null && dep.late >= 60) {
    const late = document.createElement('small');
    late.className = 'is-late';
    late.textContent = t('journeyLate', { time: fmtDuration(dep.late, getLang()) });
    el.append(late);
  }
  return el;
}

function drawDepartures() {
  const d = S.deps;
  const box = $('placecard-deps');
  if (!d) { box.hidden = true; return; }
  // Somewhere Transitous has no stop for: nothing to say.
  if (d.data && !d.data.stop) { box.hidden = true; return; }
  box.hidden = false;
  $('placecard-deps-title').textContent = t('depsTitle');
  const now = Date.now();
  const list = d.data ? stillToGo(d.data.list, now).slice(0, DEPS_SHOWN) : [];
  const stop = d.data?.stop && Number.isFinite(d.data.stop.lat) ? d.data.stop : d.place;
  const buses = busesFor(stop, [...new Set(list.filter((x) => x.kind === 'bus' && !x.cancelled).map((x) => x.name))]);
  setStopBuses(buses);
  const told = new Set();
  $('placecard-deps-list').replaceChildren(...list.map((dep) => {
    const li = document.createElement('li');
    li.className = 'dep-row';
    if (dep.cancelled) li.classList.add('is-cancelled');
    const where = document.createElement('span');
    where.className = 'dep-where';
    const to = document.createElement('span');
    to.className = 'dep-toward';
    to.textContent = dep.toward ? t('depsToward', { place: dep.toward }) : '';
    where.append(to);
    if (dep.track) {
      const track = document.createElement('small');
      track.textContent = t('depsTrack', { track: dep.track });
      where.append(track);
    }
    // The next of this line: where the real bus is, a tap to see it.
    const line = normLine(dep.name);
    const found = dep.kind === 'bus' && !told.has(line) ? buses.get(line) : null;
    if (found) {
      told.add(line);
      const real = document.createElement('button');
      real.type = 'button';
      real.className = `dep-bus${found.here ? ' is-here' : ''}${found.old ? ' is-old' : ''}`;
      real.textContent = busLine(found);
      real.addEventListener('click', () => showBus(stop, found));
      where.append(real);
    }
    li.append(rideChip(dep), where, depWhen(dep, now));
    return li;
  }));
  const note = $('placecard-deps-note');
  note.classList.toggle('is-late', !!d.error);
  if (!d.data && !d.error) note.textContent = t('depsLoading');
  else if (!d.data) note.textContent = t(d.error === 'offline' ? 'depsOffline' : 'depsFail');
  else if (d.error) note.textContent = t('depsStale', { time: journeyClock(d.fresh) });
  else if (!list.length) note.textContent = t('depsNone');
  else note.textContent = buses.size ? `${t('depsCredit')}. ${t('busCredit')}` : t('depsCredit');
}

/* ---------- Street photos of a place ---------- */

// Asked of Pintu's server once for each place, and kept for the visit. Nothing is
// asked without the server, with the setting off, or once the server has said it
// has no Mapillary key. Gives the photos, or null while they're on the way (then
// `whenIn` is called) or when there are none.
function placePhotos(place, whenIn) {
  if (!place || place.isCar || !CONFIG.server || !S.settings.photos || S.noPhotoKey) return null;
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
  const key = photoKey(place);
  const had = S.photos.get(key);
  if (had && !(had.retryAt && Date.now() > had.retryAt)) return had.list?.length ? had.list : null;
  const entry = { list: null };
  S.photos.set(key, entry);
  // A few dozen places is plenty for a visit.
  if (S.photos.size > 40) S.photos.delete(S.photos.keys().next().value);
  fetchPhotos({ server: CONFIG.server, lat: place.lat, lng: place.lng }).then((list) => {
    entry.list = list;
    if (list.length) whenIn?.();
  }).catch((err) => {
    entry.list = [];
    if (err?.code === 'nokey') S.noPhotoKey = true;
    // No signal, or the server busy: asked again a while later.
    else entry.retryAt = Date.now() + 120000;
  });
  return null;
}

function photoImage(src, alt = '') {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  return img;
}

const photoYear = (p) => (p.at ? String(new Date(p.at).getFullYear()) : '');

// In the place card: a row of small photos, each with the year it was taken.
function renderPlacePhotos() {
  const place = S.tapped;
  const box = $('placecard-photos');
  const list = placePhotos(place, () => { if (S.tapped === place) renderPlacePhotos(); });
  if (!list) {
    box.hidden = true;
    box.replaceChildren();
    delete box.dataset.key;
    return;
  }
  const key = `${photoKey(place)}|${getLang()}`;
  box.hidden = false;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const row = document.createElement('div');
  row.className = 'photo-row';
  list.forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'photo-thumb';
    b.setAttribute('aria-label', t('photoOpen', { n: i + 1, of: list.length }));
    const img = photoImage(p.small);
    img.loading = 'lazy';
    // A photo Mapillary no longer has is left out, and the row with it if it was the only one.
    img.addEventListener('error', () => {
      b.remove();
      if (!row.children.length) box.hidden = true;
    });
    const year = document.createElement('span');
    year.className = 'photo-year';
    year.textContent = photoYear(p);
    year.hidden = !year.textContent;
    b.append(img, year);
    b.addEventListener('click', () => openPhotos(place, list, i));
    row.append(b);
  });
  const credit = document.createElement('p');
  credit.className = 'photo-credit';
  credit.textContent = t('photosCredit');
  box.replaceChildren(row, credit);
}

// In the plan: one row, with the first photo, for the destination.
function renderPlanPhotos() {
  const place = S.dest;
  const row = $('plan-photos');
  const list = S.view === 'preview' ? placePhotos(place, () => { if (S.view === 'preview' && S.dest === place) renderPlanPhotos(); }) : null;
  row.hidden = !list;
  if (!list) return;
  const thumbs = $('plan-photos-thumbs');
  if (thumbs.dataset.src !== list[0].small) {
    thumbs.dataset.src = list[0].small;
    const img = photoImage(list[0].small);
    img.addEventListener('error', () => { row.hidden = true; });
    thumbs.replaceChildren(img);
  }
  $('plan-photos-title').textContent = t('photosTitle');
  $('plan-photos-detail').textContent = t(list.length === 1 ? 'photosOne' : 'photosMany', { n: list.length });
}

// The photos large, one at a time, swiped (or stepped) through.
function openPhotos(place, list, at = 0) {
  S.photoView = { place, list, at };
  openOverlay('photoview');
  $('photoview-title').textContent = place.name || t('photosTitle');
  const track = $('photoview-track');
  track.replaceChildren(...list.map((p) => {
    const fig = document.createElement('figure');
    fig.className = 'photoview-slide';
    fig.append(photoImage(p.thumb, t('photoAlt', { name: place.name || '' })));
    return fig;
  }));
  $('photoview-prev').hidden = $('photoview-next').hidden = list.length < 2;
  requestAnimationFrame(() => {
    track.scrollLeft = at * track.clientWidth;
    photoCaption();
    track.focus({ preventScroll: true });
  });
  photoCaption();
}

function stepPhoto(by) {
  const v = S.photoView;
  if (!v) return;
  const track = $('photoview-track');
  const to = Math.max(0, Math.min(v.list.length - 1, v.at + by));
  track.scrollTo({ left: to * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  v.at = to;
  photoCaption(false);
}

// Which photo is in view, when it was taken and by whom, and where it is on Mapillary.
function photoCaption(fromScroll = true) {
  const v = S.photoView;
  if (!v) return;
  const track = $('photoview-track');
  if (fromScroll !== false && track.clientWidth) {
    v.at = Math.max(0, Math.min(v.list.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
  }
  const p = v.list[v.at];
  $('photoview-count').textContent = v.list.length > 1 ? `${v.at + 1} / ${v.list.length}` : '';
  $('photoview-prev').disabled = v.at === 0;
  $('photoview-next').disabled = v.at === v.list.length - 1;
  // Credited as Mapillary asks: who took it (linked to them), the licence, and the photo on Mapillary.
  const when = p.at ? new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(new Date(p.at)) : '';
  const said = when ? (p.by ? 'photoTakenBy' : 'photoTaken') : p.by ? 'photoBy' : null;
  const cap = $('photoview-caption');
  cap.replaceChildren();
  if (said) {
    const [before, after = ''] = t(said, { when, by: '\u0000' }).split('\u0000');
    cap.append(before);
    if (p.by) {
      const who = document.createElement('a');
      who.href = `https://www.mapillary.com/app/user/${encodeURIComponent(p.by)}`;
      who.target = '_blank';
      who.rel = 'noopener';
      who.textContent = p.by;
      cap.append(who, after);
    }
  }
  cap.append(`${said ? ' · ' : ''}CC BY-SA 4.0`);
  const a = $('photoview-link');
  a.href = photoPage(p);
  a.textContent = t('photoMapillary');
}

// Over the place, in the part of the map the card doesn't cover. The card is
// measured by its size, as it may still be sliding up.
function flyToCard(place, zoom = null) {
  const card = $('placecard');
  const offset = matchMedia(LANDSCAPE).matches
    ? [card.offsetWidth / 2, 0]
    : [0, (PLACE_TOP_PX - card.offsetHeight) / 2];
  mapView?.flyToPlace(place.lng, place.lat, offset, { zoom });
}
const PLACE_TOP_PX = 110;   // the clock and the chips across the top

// Only a position: the search service can usually put a name to it.
async function nameTapped(place) {
  try {
    const named = await reversePlace(place.lng, place.lat);
    if (!named || S.tapped !== place || S.overlay !== 'placecard') return;
    // Its name, but the exact spot.
    S.tapped = { ...named, lng: place.lng, lat: place.lat };
    fillPlaceCard(S.tapped);
  } catch { /* the position still works */ }
}

// Going there: back to the main screen first, so that back from the plan comes
// back there too, and nothing is left behind a trip.
function goTapped() {
  const place = S.tapped;
  if (!place) return;
  S.afterBack = () => goTo(place);
  history.go(-(S.tappedBack || 1));
}

// Anyone can open it: a map link with the exact spot, and the name in the message.
function sharePlace() {
  const p = S.tapped;
  if (!p) return;
  const url = `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  // With its Plus Code, for where there's no street address to give.
  shareLink(url, [p.name, p.detail, `Plus Code ${encodePlus(p.lat, p.lng)}`].filter(Boolean).join(', '), p.name);
}

function openExplore(category, ask = null) {
  gps.start();
  if (S.overlay !== 'explore') { S.supper = null; S.marketDay = null; S.foodView = 'near'; }
  S.exploreCat = category;
  S.exploreAsk = ask;
  if (S.overlay !== 'explore') openOverlay('explore');
  renderExploreCats();
  loadNearby();
}

function renderExploreCats() {
  $('explore-cats').replaceChildren(...NEARBY_ORDER.map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(c === S.exploreCat));
    b.innerHTML = CATEGORY_ICONS[c];
    b.append(t(`cat_${c}`));
    b.setAttribute('aria-label', t(`near_${c}`));
    b.addEventListener('click', () => {
      if (c === S.exploreCat) return;
      S.exploreCat = c;
      // Another kind of place: what was asked for (one food, open now) no longer applies.
      if (S.exploreAsk?.term || c !== 'food') S.exploreAsk = S.exploreAsk?.center ? { center: S.exploreAsk.center, place: S.exploreAsk.place } : null;
      renderExploreCats();
      loadNearby();
    });
    return b;
  }));
}

async function loadNearby() {
  S.nearbyCtrl?.abort();
  const ctrl = new AbortController();
  S.nearbyCtrl = ctrl;
  const category = S.exploreCat;
  const ask = S.exploreAsk;
  const home = CONFIG.home.center;
  const center = ask?.center || (S.fix ? { lng: S.fix.lng, lat: S.fix.lat } : mapView?.center() || { lng: home[0], lat: home[1] });
  $('explore-where').textContent = ask?.place ? t('exploreNear', { place: ask.place }) : t(S.fix ? 'nearYou' : 'nearMap');
  $('explore-ask').hidden = true;
  S.halalMore = false;
  renderHalalBar('explore', category);
  renderFoodTools();
  renderMarketDays();
  const status = $('explore-status');
  status.classList.remove('is-error');
  status.textContent = t('nearbySearching');
  $('explore-list').replaceChildren();
  mapView?.setPins([], pickNearby);
  S.nearbyPage = MAX_SHOWN;
  S.nearbyDone = false;
  S.nearbyWhole = true;
  S.bikesLive = null;
  // Bikes: what the share schemes here say is at each dock now, asked alongside the map.
  const live = category === 'bikes' ? bikesNear(center, { signal: ctrl.signal, server: CONFIG.server }).catch(() => null) : null;
  wantMalls();
  // Shown by name, and by the mall it's in: "Oriental Kopi @ IOI City Mall".
  const named = (list) => {
    const malls = mallsNow();
    return list.map((p) => {
      const name = p.name || t(`unnamed_${category}`);
      const mall = malls && p.name && canBeInMall(p.kind) ? mallAt(malls, p.lng, p.lat) : null;
      // And the floor, where the map says: "Oriental Kopi @ IOI City Mall, Level 2".
      const label = withMall(name, mall);
      return { ...p, name, category, label: mall && p.level ? `${label}, ${t('mallLevel', { level: p.level })}` : label, ...(mall ? { mall } : {}) };
    });
  };
  try {
    const found = await findNearby(center, category, {
      signal: ctrl.signal, tileUrl: mapView?.tileUrl(), tags: category === 'food', term: ask?.term || '',
      // Shown as each source answers, while the slower ones are still being asked.
      onPart: (part) => {
        if (ctrl.signal.aborted || !part.length) return;
        if (category === 'market') S.marketRaw = part;
        const shaped = category === 'market' ? marketsTonight(part, marketNight(), { parseHours, isOpenAt })
          : category === 'sunset' ? pickSunset(part) : category === 'ideas' ? pickIdeas(part) : part;
        if (!shaped.length) return;
        S.nearby = named(shaped);
        renderNearby(center);
        status.textContent = '';
      },
    }).catch((err) => {
      // The map didn't answer, but the bike schemes may have.
      if (category === 'bikes' && !ctrl.signal.aborted) return Object.assign([], { whole: false });
      throw err;
    });
    if (ctrl.signal.aborted) return;
    let list = found;
    if (category === 'bikes') {
      const got = await live;
      if (ctrl.signal.aborted) return;
      S.bikesLive = got;
      list = [...floatingPlaces(got), ...mergeBikes(found, got?.stations || [])].sort((x, y) => x.distance - y.distance);
      if (!found.length && !list.length && found.whole === false) throw new Error('nothing answered');
    }
    // Pasar malam: tonight's first. Weekend ideas: a few of each, with the weekend's weather.
    if (category === 'market') { S.marketRaw = found; list = marketsTonight(found, marketNight(), { parseHours, isOpenAt }); }
    if (category === 'sunset') {
      list = pickSunset(found);
      S.sunsetInfo = await sunsetFor(center, list, ctrl.signal).catch(() => null);
      if (ctrl.signal.aborted) return;
    }
    if (category === 'ideas') {
      const wet = await weekendWet(center).catch(() => null);
      if (ctrl.signal.aborted) return;
      S.ideasWeather = wet;
      list = pickIdeas(found, { wet: !!wet?.both });
    }
    S.nearby = named(list);
    S.nearbyDone = true;
    // Only the nearest answered, not out to 38 km: said, not counted as all of them.
    S.nearbyWhole = found.whole !== false;
    renderNearby(center);
    const km = Math.round(wideRadius(category) / 1000);
    if (S.nearby.length) status.textContent = '';
    else if (!S.nearbyWhole) status.replaceChildren(`${t('nearbyNone')} ${t('nearbyFarFailed', { km })} `, retryButton());
    else status.textContent = category === 'market' ? marketNoneText() : t('nearbyNoneWide', { km });
    if (category === 'food') loadSaid(center);
    if (category === 'fuel') addPumpPrices(center, ctrl);
  } catch {
    if (ctrl.signal.aborted) return;
    status.classList.add('is-error');
    const msg = document.createElement('p');
    msg.textContent = t('nearbyFailed');
    status.replaceChildren(msg, retryButton());
  }
}

function retryButton() {
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'link-btn';
  retry.textContent = t('retry');
  retry.addEventListener('click', loadNearby);
  return retry;
}

// What was asked for, and how the list is narrowed: "Nasi lemak · buka sekarang".
function renderExploreAsk(openUnknown) {
  const ask = S.exploreAsk;
  const bits = [];
  if (ask?.term) bits.push(ask.term.charAt(0).toUpperCase() + ask.term.slice(1));
  if (ask?.open) bits.push(t('exploreOpenOnly'));
  if (ask?.open && openUnknown) bits.push(t('exploreOpenUnknown', { n: openUnknown }));
  if (S.exploreCat === 'food' && S.foodView === 'gems') bits.push(t('gemsNote'));
  if (S.exploreCat === 'food' && S.foodView === 'try') bits.push(t('tryNote'));
  if (S.exploreCat === 'sunset' && S.sunsetInfo?.sunset) {
    const sun = S.sunsetInfo;
    bits.push(t(sun.tomorrow ? 'sunsetTomorrow' : 'sunsetToday', { clock: fmtClock(new Date(sun.sunset), getLang()) }));
    if (sun.sky) bits.push(t('sunsetSky', { sky: t(`sky${sun.sky.charAt(0).toUpperCase()}${sun.sky.slice(1)}`) }));
  }
  if (S.exploreCat === 'bikes' && S.bikesLive?.stations?.length) {
    bits.push(t('bikesLive', { names: [...new Set(S.bikesLive.stations.map((s) => s.system))].slice(0, 3).join(', ') }));
  }
  if (S.exploreCat === 'ideas' && S.ideasWeather) {
    const w = S.ideasWeather;
    bits.push(t('ideasWeekend', { days: w.days.map((d) => `${d.name} ${t(d.wet ? 'weekendWet' : 'weekendDry')}`).join(', ') }));
    if (w.both) bits.push(t('ideasIndoor'));
  }
  $('explore-ask').textContent = bits.join(' · ');
  $('explore-ask').hidden = !bits.length;
}

// What a place in the list says under its name.
function nearbyLine(p, lang) {
  if (p.category === 'market' && p.market) {
    const m = p.market;
    const nights = m.nights.map((d) => new Date(Date.UTC(2026, 10, 1 + d)).toLocaleDateString(localeOf(lang), { weekday: 'short', timeZone: 'UTC' })).join(', ');
    const night = S.marketDay != null && S.marketDay !== weekdayNow() ? t('marketOnNight', { day: nightName(S.marketDay, lang) }) : t('marketTonight');
    const when = m.tonight ? [night, openLine(p.hours, marketNight(), p)?.text].filter(Boolean).join(', ') : m.known ? t('marketNights', { days: nights }) : t('marketUnknown');
    return [fmtDistance(p.distance), when].join(' · ');
  }
  if (p.category === 'sunset') {
    const sun = S.sunsetInfo;
    const drive = sun?.times?.get(p.id);
    const by = sun?.sunset && Number.isFinite(drive) ? sunsetLeaveBy(sun.sunset, drive) : null;
    const when = by == null ? '' : by < Date.now() ? t('sunsetLate') : t('sunsetLeave', { clock: fmtClock(new Date(by), lang) });
    return [fmtDistance(p.distance), kindLabel(p.kind, lang), facesSunset(p) ? t('sunsetWest') : '', when].filter(Boolean).join(' · ');
  }
  if (p.float) {
    const f = p.float;
    return [fmtDistance(p.distance), t('bikesFloat', { what: t(`bikeKind_${f.kind}`), n: f.count, m: 500 }), Number.isFinite(f.range) ? t('bikesRange', { km: Math.round(f.range / 1000) }) : ''].filter(Boolean).join(' · ');
  }
  if (p.system) return [fmtDistance(p.distance), p.system !== p.name ? p.system : '', ...bikeCounts(p)].filter(Boolean).join(' · ');
  if (p.toilet) {
    const has = [p.toilet.fee === 'no' ? t('toiletFree') : p.toilet.fee === 'yes' ? t('toiletFee') : '', p.toilet.wheelchair === 'yes' ? t('toiletWheelchair') : '', p.toilet.changing === 'yes' ? t('toiletChanging') : ''];
    return [fmtDistance(p.distance), ...has, openLine(p.hours, Date.now(), p)?.text].filter(Boolean).join(' · ');
  }
  if (p.category === 'food') return [fmtDistance(p.distance), cookingLabel(p) || kindLabel(p.kind, lang), foodOpenText(p)].filter(Boolean).join(' · ');
  if (p.prices) return [fmtDistance(p.distance), priceList(p.prices, p.priceCc, 2), openLine(p.hours, Date.now(), p)?.text].filter(Boolean).join(' · ');
  return [fmtDistance(p.distance), kindLabel(p.kind, lang), openLine(p.hours, Date.now(), p)?.text].filter(Boolean).join(' · ');
}

// What's at a dock now: "Bikes: 4 · E-bikes: 2 · Spaces to return: 9".
function bikeCounts(p) {
  if (!p.renting) return [t('bikesClosed')];
  const have = [p.bikes && t('bikesBikes', { n: p.bikes }), p.ebikes && t('bikesEbikes', { n: p.ebikes }), p.scooters && t('bikesScooters', { n: p.scooters })].filter(Boolean);
  return [...(have.length ? have : [t('bikesNone')]), Number.isFinite(p.docks) ? t('bikesDocks', { n: p.docks }) : ''];
}

// Scooters and bikes left in the street: the nearest of each kind, from each
// scheme, as a place to walk to, saying how many more there are about.
function floatingPlaces(got) {
  return (got?.floating || []).slice(0, 6).map((g) => ({
    id: `float:${g.system}:${g.kind}`, name: g.system, kind: g.kind === 'scooter' || g.kind === 'moped' ? 'kick-scooter_rental' : 'bicycle_rental',
    lng: g.nearest.lng, lat: g.nearest.lat, distance: g.nearest.distance,
    float: { kind: g.kind, count: g.count, ...(Number.isFinite(g.nearest.range) ? { range: g.nearest.range } : {}) },
  }));
}

// The weekend's weather where you are: { days: [{ name, wet }], both }.
async function weekendWet(center) {
  const days = await fetchWash(center.lat, center.lng);
  const now = Date.now();
  const ahead = days.filter((d) => d.date >= dayOf(now)).filter((d) => {
    const wd = new Date(`${d.date}T12:00:00+08:00`).getUTCDay();
    return wd === 6 || wd === 0;
  }).slice(0, 2);
  if (!ahead.length) return null;
  const lang = getLang();
  const list = ahead.map((d) => ({ name: new Date(`${d.date}T12:00:00+08:00`).toLocaleDateString(localeOf(lang), { weekday: 'long', timeZone: 'Asia/Kuala_Lumpur' }), wet: isWet(d) }));
  return { days: list, both: list.every((d) => d.wet) };
}

function renderNearby(center) {
  const lang = getLang();
  const all = halalFilter(S.nearby, S.exploreCat);
  // Open now, when asked: those known to be open; how many more aren't known.
  let openUnknown = 0;
  const list = { ...all };
  const food = S.exploreCat === 'food';
  if (food) list.shown = foodViewList(list.shown, center);
  // Supper: the best bets late at night, best first.
  if (food && S.supper && (S.foodView || 'near') === 'near') {
    list.shown = supperPicks(list.shown, { lineOf: (p) => openLine(p.hours, Date.now(), p), saidOf: saidAbout });
  } else if (S.exploreAsk?.open) {
    openUnknown = all.shown.filter((p) => !p.hours).length;
    list.shown = all.shown.filter((p) => { const o = openLine(p.hours, Date.now(), p); return o && o.kind !== 'shut'; });
  }
  renderExploreAsk(openUnknown);
  // Everything out to 38 km is there; shown thirty at a time, nearest first.
  const total = list.shown.length;
  const page = list.shown.slice(0, S.nearbyPage || MAX_SHOWN).map((p) => (food && !p.open ? { ...p, open: foodSure(p).level } : p));
  if (food) S.foodShown = page;
  $('explore-list').replaceChildren(...page.map((p) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    const strong = document.createElement('strong');
    strong.textContent = p.label || p.name;
    const span = document.createElement('span');
    span.textContent = p.supper ? supperLine(p, lang) : nearbyLine(p, lang);
    if (p.open) btn.dataset.open = p.open;
    btn.append(strong, span);
    halalMark(btn, p, list.on);
    btn.addEventListener('click', () => pickNearby(p));
    li.append(btn);
    return li;
  }), ...(food && S.foodView && S.foodView !== 'near' ? [] : halalMoreRow(list, () => renderNearby(center))), ...nearbyFooter(total, page.length, center));
  mapView?.setPins(page, pickNearby);
  if (list.shown.length) {
    const pad = { top: 120, bottom: $('explore').offsetHeight + 30, left: 40, right: 40 };
    mapView?.fit([[[center.lng, center.lat], ...list.shown.slice(0, 12).map((p) => [p.lng, p.lat])]], pad);
  }
  if (list.on && !list.shown.length && !list.unknown) $('explore-status').textContent = t('halalNone');
  if (food && S.supper && !list.shown.length && S.nearby.length) $('explore-status').textContent = t('supperNone');
  if (food && S.foodView === 'try') $('explore-status').textContent = list.shown.length ? '' : t('tryEmpty');
  if (food && S.foodView === 'gems') $('explore-status').textContent = list.shown.length ? '' : t('gemsNone');
}

// Under the list: how many there are out to 38 km (or still being looked for),
// and the next thirty.
function nearbyFooter(total, shown, center) {
  if (!total || (S.exploreCat === 'food' && S.foodView === 'try')) return [];
  const li = document.createElement('li');
  li.className = 'nearby-more';
  const km = Math.round(wideRadius(S.exploreCat) / 1000);
  if (shown < total) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'halal-btn';
    more.textContent = t('nearbyShowMore', { n: Math.min(MAX_SHOWN, total - shown) });
    more.addEventListener('click', () => {
      S.nearbyPage = shown + MAX_SHOWN;
      renderNearby(center);
    });
    li.append(more);
  }
  const note = document.createElement('span');
  const n = total.toLocaleString(locale());
  if (!S.nearbyDone) note.textContent = t('nearbyWiding', { n, km });
  else if (S.nearbyWhole) note.textContent = t(total === 1 ? 'nearbyCountOne' : 'nearbyCount', { n, km });
  else note.textContent = `${t('nearbyCountNear', { n })}. ${t('nearbyFarFailed', { km })}`;
  li.append(note);
  if (S.nearbyDone && !S.nearbyWhole) li.append(retryButton());
  return [li];
}

/* ---------- Food: how sure it's open, supper, pasar malam any night ---------- */

// A place as Pintu keeps track of it: its OpenStreetMap id, or where it is.
const placeKey = (p) => (/^(node|way|relation)\/\d+$/.test(p?.id || '') ? p.id : `${Number(p.lat).toFixed(4)},${Number(p.lng).toFixed(4)}`);
// What people there said lately (see "Dah buka?"), newest first.
const saidAbout = (p) => S.said?.get(placeKey(p)) || [];
const foodSure = (p) => openSureness(openLine(p.hours, Date.now(), p), saidAbout(p));
const agoText = (at) => { const min = Math.max(1, Math.round((Date.now() - at) / 60000)); return min < 60 ? t('agoMin', { n: min }) : t('agoHour', { n: Math.round(min / 60) }); };

// What its hours say, or what people there said, or that neither is known.
function foodOpenText(p) {
  const sure = foodSure(p);
  const line = openLine(p.hours, Date.now(), p);
  if (sure.by === 'hours') return sure.people ? `${line.text}, ${t(sure.open ? 'saidOpenToo' : 'saidShutToo', { n: sure.people.n, ago: agoText(sure.people.at) })}` : line.text;
  if (sure.by === 'people') return t(sure.open ? 'saidOpen' : 'saidShut', { n: sure.people.n, ago: agoText(sure.people.at) });
  return t('hoursUnknown');
}
function supperLine(p, lang) {
  const why = p.supper === 'usually' ? t('supperUsually') : foodOpenText(p);
  return [fmtDistance(p.distance), cookingLabel(p) || kindLabel(p.kind, lang), why].filter(Boolean).join(' · ');
}

// Its cooking, in words: "Mamak", "Cina", "Nasi kandar" (OpenStreetMap's first one).
function cookingLabel(p) {
  const c = String(p?.cuisine || '').split(/[;,]/)[0].trim().toLowerCase();
  if (!c) return '';
  const said = t(`cuisine_${c}`);
  return said === `cuisine_${c}` ? c.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase()) : said;
}

// The food tools over the list of food places: supper, and the rest.
function renderFoodTools() {
  const row = $('explore-food');
  const food = S.exploreCat === 'food';
  row.hidden = !food;
  if (!food) return;
  // Late at night, supper's best bets come first by themselves (it can be turned off).
  if (S.supper == null) S.supper = supperTime();
  const tool = (id, icon, text, pressed) => {
    const b = $(id);
    b.innerHTML = icon;
    b.append(text);
    if (pressed != null) b.setAttribute('aria-pressed', String(!!pressed));
  };
  const view = S.foodView || 'near';
  const tries = nakCuba().length;
  tool('food-supper', UI.moon, t('supperMode'), S.supper && view === 'near');
  tool('food-spin', UI.dice, t('spinTool'));
  tool('food-room', UI.people, t('roomTool'));
  tool('food-try', UI.bookmark, tries ? t('tryToolN', { n: tries }) : t('tryTool'), view === 'try');
  tool('food-gems', UI.gem, t('gemsTool'), view === 'gems');
  tool('food-pass', UI.stamp, t('passTool'));
  $('food-room').hidden = !CONFIG.server;
  watchShake(true);
}
function toggleSupper() {
  S.supper = !(S.supper && (S.foodView || 'near') === 'near');
  S.foodView = 'near';
  renderFoodTools();
  if (S.nearby?.length) renderNearby(exploreCenter()); else loadNearby();
}
const exploreCenter = () => S.exploreAsk?.center || (S.fix ? { lng: S.fix.lng, lat: S.fix.lat } : mapView?.center() || { lng: CONFIG.home.center[0], lat: CONFIG.home.center[1] });

// Pasar malam on any night of the week: tonight, or the next Monday, Tuesday...
const marketNight = () => (S.marketDay == null || S.marketDay === weekdayNow() ? Date.now() : eveningOf(S.marketDay));
const nightName = (d, lang, style = 'long') => new Date(Date.UTC(2026, 10, 1 + d)).toLocaleDateString(localeOf(lang), { weekday: style, timeZone: 'UTC' });
const marketNoneText = () => (S.marketDay != null && S.marketDay !== weekdayNow() ? t('marketNoneNight', { day: nightName(S.marketDay, getLang()) }) : t('marketNone'));
function renderMarketDays() {
  const row = $('explore-days');
  row.hidden = S.exploreCat !== 'market';
  if (row.hidden) return;
  const lang = getLang();
  const today = weekdayNow();
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => (today + i) % 7);
  row.replaceChildren(...days.map((d, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'day-chip';
    b.textContent = i === 0 ? t('marketTonightChip') : nightName(d, lang, 'short');
    b.setAttribute('aria-pressed', String((S.marketDay ?? today) === d));
    b.addEventListener('click', () => {
      S.marketDay = d === today ? null : d;
      renderMarketDays();
      if (!S.marketRaw) return;
      S.nearby = marketsTonight(S.marketRaw, marketNight(), { parseHours, isOpenAt }).map((p) => ({ ...p, name: p.name || t('unnamed_market'), category: 'market', label: p.name || t('unnamed_market') }));
      renderNearby(exploreCenter());
      $('explore-status').textContent = S.nearby.length ? '' : marketNoneText();
    });
    return b;
  }));
}

/* ---------- Food: the place card, Nak cuba, hidden gems ---------- */

const FOOD_KINDS = new Set(['restaurant', 'fast_food', 'cafe', 'food_court', 'marketplace']);
const SAID_NEAR_M = 300;          // "Dah buka?" is for someone there
const foodPass = () => ({ ...emptyPass(), ...load('foodPass', {}) });
const saveFoodPass = (p) => save('foodPass', p);
const nakCuba = () => load('nakCuba', []);
// The food places on the list now (after the halal filter and the rest), for a spin or a room.
const foodShown = () => S.foodShown || [];

// A food place as its card and the food screens carry it.
function foodPlace(p) {
  return {
    name: p.label || p.name, detail: [cookingLabel(p), kindLabel(p.kind, getLang())].filter(Boolean)[0] || '', lng: p.lng, lat: p.lat, country: '',
    food: { key: placeKey(p), id: p.id || '', hours: p.hours || '', cuisine: p.cuisine || '', kind: p.kind || '', halal: p.halal || null },
  };
}
// The card's place, as the food logic wants it.
const asFood = (place) => ({ ...place.food, id: place.food.id || place.food.key, name: place.name, lng: place.lng, lat: place.lat });

function renderPlaceFood() {
  const place = S.tapped;
  const box = $('placecard-food');
  box.hidden = !place?.food;
  if (box.hidden) return;
  const p = asFood(place);
  const sure = foodSure(p);
  const open = $('placecard-open');
  open.dataset.open = sure.level;
  open.textContent = foodOpenText(p);
  $('placecard-said-q').textContent = t('saidAsk');
  $('placecard-said-open').textContent = t('saidYesOpen');
  $('placecard-said-shut').textContent = t('saidNoShut');
  const tried = nakCuba().some((x) => x.key === p.key);
  $('placecard-try').innerHTML = UI.bookmark;
  $('placecard-try').append(t(tried ? 'tryOn' : 'tryAdd'));
  $('placecard-try').setAttribute('aria-pressed', String(tried));
  const pass = foodPass();
  const had = pass.places[p.key];
  const top = $('placecard-top');
  top.hidden = !had;
  top.innerHTML = UI.trophy;
  top.append(t(pass.top.includes(p.key) ? 'topOn' : 'topAdd'));
  top.setAttribute('aria-pressed', String(pass.top.includes(p.key)));
  $('placecard-pass').textContent = had
    ? t(had.visits === 1 ? 'passOnce' : 'passTimes', { n: had.visits, first: new Date(had.first).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) })
    : t('passNone');
}

// "Dah buka?": said by someone there, sent with no name, and a stamp in their passport if it's open.
async function sayOpen(open) {
  const place = S.tapped;
  if (!place?.food) return;
  const p = asFood(place);
  const far = S.fix ? haversine([S.fix.lng, S.fix.lat], [p.lng, p.lat]) : Infinity;
  if (far > SAID_NEAR_M) { toast(t('saidNear')); return; }
  const now = Date.now();
  // Shown at once, here and on the list.
  S.said ??= new Map();
  S.said.set(p.key, [{ open, at: now }, ...(S.said.get(p.key) || [])]);
  let pass = foodPass();
  const said = saidPoints(pass, p.key, open, now);
  pass = said.pass;
  let earned = said.earned;
  let fresh = false;
  if (open && far <= STAMP_NEAR_M * 2) {
    const st = stamp(pass, p, { key: p.key, at: now, state: stateOf(p) || null, abroad: abroadAt(p.lng, p.lat) });
    pass = st.pass;
    earned += st.earned;
    fresh = st.fresh;
  }
  const badges = newBadges(pass, now);
  saveFoodPass(badges.pass);
  toast(earned ? t(fresh ? 'saidThanksStamp' : 'saidThanks', { n: earned }) : t('saidThanksAgain'));
  for (const b of badges.got) setTimeout(() => toast(t('badgeNew', { name: t(`badge_${b}`) })), 2200);
  // Tried it: off the list of places to try.
  if (open && nakCuba().some((x) => x.key === p.key)) {
    save('nakCuba', nakCuba().filter((x) => x.key !== p.key));
    setTimeout(() => toast(t('tryDone')), badges.got.length ? 4400 : 2200);
  }
  renderPlaceFood();
  if (S.overlay === 'explore' || S.nearby?.length) renderNearby(exploreCenter());
  if (CONFIG.server) post('/food/said/add', { device: deviceCode(), place: p.key, lng: p.lng, lat: p.lat, open }).catch(() => {});
}

function toggleTry() {
  const place = S.tapped;
  if (!place?.food) return;
  const p = asFood(place);
  const list = nakCuba();
  const had = list.some((x) => x.key === p.key);
  save('nakCuba', had ? list.filter((x) => x.key !== p.key)
    : [{ key: p.key, id: p.id, name: p.name, lng: p.lng, lat: p.lat, cuisine: p.cuisine, kind: p.kind, hours: p.hours, halal: p.halal, added: Date.now() }, ...list].slice(0, 200));
  toast(t(had ? 'tryRemoved' : 'tryAdded', { name: p.name }));
  renderPlaceFood();
  renderFoodTools();
}

function toggleTop() {
  const place = S.tapped;
  if (!place?.food) return;
  const pass = foodPass();
  const on = !pass.top.includes(place.food.key);
  saveFoodPass(topSet(pass, place.food.key, on));
  toast(t(on ? 'topAdded' : 'topRemoved', { name: place.name }));
  renderPlaceFood();
}

// Arrived somewhere to eat with Pintu: a stamp.
function arrivedAtFood(place) {
  const p = asFood(place);
  const st = stamp(foodPass(), p, { key: p.key, at: Date.now(), state: stateOf(p) || null, abroad: abroadAt(p.lng, p.lat) });
  if (st.again) return;
  const badges = newBadges(st.pass);
  saveFoodPass(badges.pass);
  setTimeout(() => toast(t(st.fresh ? 'stampFresh' : 'stampAgain', { name: p.name, n: st.earned })), 1500);
  for (const b of badges.got) setTimeout(() => toast(t('badgeNew', { name: t(`badge_${b}`) })), 4000);
}

// What people said near where the list is, from the hub: S.said, by place.
async function loadSaid(center) {
  if (!CONFIG.server) return;
  const d = 0.35;    // about 38 km
  try {
    const json = await get(`/food/said?bbox=${[center.lng - d, center.lat - d, center.lng + d, center.lat + d].map((v) => v.toFixed(4)).join(',')}`);
    const map = new Map();
    for (const s of json?.said || []) {
      if (!map.has(s.place)) map.set(s.place, []);
      map.get(s.place).push({ open: !!s.open, at: s.at });
    }
    // What you said yourself, which may not be back from the hub yet.
    for (const [k, list] of S.said || []) for (const s of list) if (!(map.get(k) || []).some((x) => x.at === s.at)) map.set(k, [s, ...(map.get(k) || [])]);
    S.said = map;
    if (S.overlay === 'explore' && S.exploreCat === 'food' && S.nearby?.length) renderNearby(center);
  } catch { /* the hours alone, then */ }
}

// The list as Nak cuba or hidden gems has it, in place of what's near.
function foodViewList(shown, center) {
  if (S.foodView === 'try') {
    return nakCuba().map((x) => ({ ...x, id: x.id || x.key, category: 'food', label: x.name, distance: haversine([center.lng, center.lat], [x.lng, x.lat]) }))
      .sort((a, b) => a.distance - b.distance)
      .map((p) => ({ ...p, open: foodSure(p).level }));
  }
  if (S.foodView === 'gems') return gems(shown, { tried: new Set(Object.keys(foodPass().places)), keyOf: placeKey, chain: isChain });
  return shown;
}

function setFoodView(view) {
  S.foodView = S.foodView === view ? 'near' : view;
  if (S.foodView !== 'near') S.supper = false;
  renderFoodTools();
  renderNearby(exploreCenter());
}

/* ---------- Food: Makan apa? ---------- */

function openSpin() {
  const pool = spinPool(foodShown(), foodSure);
  if (!pool.length) { toast(t('spinNone')); return; }
  S.spin = { pool, pick: null, timer: null };
  openOverlay('foodspin');
  $('foodspin-title').textContent = t('spinTitle');
  $('foodspin-hint').textContent = t('spinHint');
  label($('foodspin-back'), t('back'), UI.close);
  $('foodspin-go').textContent = t('goHere');
  $('foodspin-again').textContent = t('spinAgain');
  $('foodspin-see').textContent = t('spinSee');
  runSpin();
}

// The names roll past, slowing, and stop on one.
function runSpin() {
  const sp = S.spin;
  if (!sp) return;
  clearTimeout(sp.timer);
  const pick = spinPick(sp.pool, { not: sp.pick ? placeKey(sp.pick) : null, keyOf: placeKey });
  sp.pick = null;
  const name = $('foodspin-name');
  const line = $('foodspin-line');
  $('foodspin-go').disabled = true;
  const land = () => {
    sp.pick = pick;
    name.textContent = pick.label || pick.name;
    line.textContent = nearbyLine(pick, getLang());
    $('foodspin-window').dataset.open = foodSure(pick).level;
    $('foodspin-window').classList.remove('is-rolling');
    $('foodspin-go').disabled = false;
    try { navigator.vibrate?.(30); } catch { /* none */ }
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || sp.pool.length < 2) { land(); return; }
  $('foodspin-window').classList.add('is-rolling');
  line.textContent = '';
  let i = Math.floor(Math.random() * sp.pool.length);
  let gap = 60;
  const step = () => {
    if (S.spin !== sp || S.overlay !== 'foodspin') return;
    i = (i + 1) % sp.pool.length;
    name.textContent = sp.pool[i].label || sp.pool[i].name;
    gap *= 1.16;
    if (gap > 320) { land(); return; }
    sp.timer = setTimeout(step, gap);
  };
  step();
}

function goSpin() {
  const p = S.spin?.pick;
  if (!p) return;
  const place = foodPlace(p);
  S.afterBack = () => goTo(place);
  history.go(-2);
}
function seeSpin() {
  const p = S.spin?.pick;
  if (!p) return;
  S.afterBack = () => showPlace(foodPlace(p), { from: 'explore' });
  history.back();
}

// A shake, while choosing food: a spin.
function watchShake(on) {
  if (on && !S.shake) {
    const shook = shakeWatcher();
    S.shake = (e) => {
      const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity;
      if (!a || !shook(a, performance.now(), { gravity: a === e.accelerationIncludingGravity })) return;
      if (S.overlay === 'foodspin') runSpin();
      else if (S.overlay === 'explore' && S.exploreCat === 'food') openSpin();
    };
    addEventListener('devicemotion', S.shake);
  } else if (!on && S.shake) {
    removeEventListener('devicemotion', S.shake);
    S.shake = null;
  }
}

/* ---------- Food: where we makan? ---------- */

const ROOM_POLL_MS = 4000;
const roomMember = (id) => {
  const all = load('roomMembers', {});
  if (!isCode(all[id], 10)) {
    all[id] = randomCode(10);
    save('roomMembers', Object.fromEntries(Object.entries(all).slice(-20)));
  }
  return all[id];
};

// From the food list: a room with the places on it, or one with a code.
function openRoomStart() {
  S.room = { id: null, state: null, votes: {}, at: 0, mode: 'start', back: 2 };
  openOverlay('foodroom');
  renderRoom();
}

async function startRoom() {
  const offered = roomPlaces(foodShown(), foodSure);
  if (offered.length < 2) { toast(t('roomTooFew')); return; }
  const places = offered.map((p) => ({ key: placeKey(p), name: p.label || p.name, lng: p.lng, lat: p.lat, about: [cookingLabel(p) || kindLabel(p.kind, getLang()), p.hours ? openLine(p.hours, Date.now(), p)?.text : ''].filter(Boolean).join(' · ').slice(0, 60), halal: ['yes', 'likely', 'porkfree'].includes(p.halal) ? p.halal : undefined }));
  $('foodroom-status').textContent = t('roomMaking');
  try {
    const made = await post('/food/room/start', { device: deviceCode(), places });
    S.room = { ...S.room, id: made.id, state: made, mode: 'vote', at: 0, votes: {} };
    $('foodroom-status').textContent = '';
    renderRoom();
    pollRoom();
  } catch {
    $('foodroom-status').textContent = t('roomFailed');
  }
}

// Someone's link (?makan=code), or a code typed in.
async function openRoom(id, { back = 1 } = {}) {
  if (!isCode(id, 6)) { toast(t('roomBadCode')); return; }
  if (S.overlay !== 'foodroom') {
    S.room = { id, state: null, votes: {}, at: 0, mode: 'loading', back };
    openOverlay('foodroom');
  } else {
    S.room = { ...S.room, id, state: null, votes: {}, at: 0, mode: 'loading' };
  }
  renderRoom();
  try {
    const state = await get(`/food/room?id=${id}`);
    if (S.room?.id !== id) return;
    S.room.state = state;
    S.room.mode = 'vote';
    renderRoom();
    pollRoom();
  } catch (e) {
    if (S.room?.id !== id) return;
    S.room.mode = 'gone';
    renderRoom();
  }
}

function pollRoom() {
  clearInterval(S.roomTimer);
  S.roomTimer = setInterval(async () => {
    const r = S.room;
    if (!r?.id || S.overlay !== 'foodroom') { clearInterval(S.roomTimer); return; }
    try {
      const state = await get(`/food/room?id=${r.id}`);
      if (S.room !== r) return;
      r.state = state;
      if (r.mode === 'done') renderRoom();
      else renderRoomHead();
    } catch { /* again next time */ }
  }, ROOM_POLL_MS);
}

function roomVote(yes) {
  const r = S.room;
  const place = r?.state?.places?.[r.at];
  if (!place) return;
  r.votes[place.key] = yes ? 1 : 0;
  r.at++;
  if (r.at >= r.state.places.length) sendRoomVotes();
  else renderRoom();
}

async function sendRoomVotes() {
  const r = S.room;
  r.mode = 'done';
  renderRoom();
  try {
    r.state = await post('/food/room/vote', { id: r.id, member: roomMember(r.id), name: S.settings.name || '', votes: r.votes });
    renderRoom();
  } catch {
    $('foodroom-status').textContent = t('roomFailed');
  }
}

function renderRoomHead() {
  const r = S.room;
  const st = r?.state;
  $('foodroom-title').textContent = t('roomTitle');
  label($('foodroom-back'), t('back'), UI.close);
  $('foodroom-sub').textContent = st ? [t(st.voters === 1 ? 'roomVotersOne' : 'roomVoters', { n: st.voters }), st.names?.length ? st.names.join(', ') : ''].filter(Boolean).join(': ') : '';
  $('foodroom-share').hidden = !r?.id;
  if (r?.id) {
    $('foodroom-code').textContent = r.id.toUpperCase();
    $('foodroom-code-label').textContent = t('roomCode');
    $('foodroom-send').textContent = t('roomSend');
  }
}

function renderRoom() {
  const r = S.room;
  if (!r || S.overlay !== 'foodroom') return;
  renderRoomHead();
  const start = r.mode === 'start';
  $('foodroom-start').hidden = !start;
  if (start) {
    $('foodroom-start-text').textContent = t('roomStartText', { n: Math.min(foodShown().length, 8) });
    $('foodroom-make').textContent = t('roomMake');
    $('foodroom-code-in').placeholder = t('roomCodeIn');
    $('foodroom-join').textContent = t('roomJoin');
  }
  const voting = r.mode === 'vote' && r.state && r.at < r.state.places.length;
  $('foodroom-card').hidden = !voting;
  if (voting) {
    const p = r.state.places[r.at];
    $('foodroom-place').textContent = p.name;
    const far = S.fix ? fmtDistance(haversine([S.fix.lng, S.fix.lat], [p.lng, p.lat])) : '';
    $('foodroom-about').textContent = [far, p.about, p.halal ? t(p.halal === 'yes' ? 'halalYes' : p.halal === 'porkfree' ? 'halalPorkFree' : 'halalLikely') : ''].filter(Boolean).join(' · ');
    $('foodroom-count').textContent = t('roomCount', { at: r.at + 1, of: r.state.places.length });
    $('foodroom-no').innerHTML = UI.close;
    $('foodroom-no').append(t('roomNo'));
    $('foodroom-yes').innerHTML = UI.check;
    $('foodroom-yes').append(t('roomYes'));
  }
  const done = r.mode === 'done' && r.state;
  $('foodroom-tally').hidden = !done;
  $('foodroom-go').hidden = true;
  $('foodroom-again').hidden = !done;
  if (done) {
    const res = roomResult(r.state);
    const most = Math.max(1, res.voters);
    $('foodroom-tally').replaceChildren(...res.ranked.map((x, i) => {
      const li = document.createElement('li');
      if (i === 0 && res.winner) li.className = 'is-winner';
      const name = document.createElement('strong');
      name.textContent = x.place.name;
      const bar = document.createElement('span');
      bar.className = 'room-bar';
      bar.style.setProperty('--w', `${Math.round((100 * x.yes) / most)}%`);
      const n = document.createElement('span');
      n.className = 'room-n';
      n.textContent = t('roomYesCount', { n: x.yes });
      li.append(name, bar, n);
      return li;
    }));
    if (res.winner) {
      $('foodroom-go').hidden = false;
      $('foodroom-go').textContent = t('roomGo', { name: res.winner.place.name });
    }
    $('foodroom-again').textContent = t('roomAgain');
  }
  $('foodroom-status').textContent = r.mode === 'loading' ? t('roomLoading') : r.mode === 'gone' ? t('roomGone') : '';
}

function roomGo() {
  const r = S.room;
  const win = r?.state ? roomResult(r.state).winner : null;
  if (!win) return;
  const p = win.place;
  const place = { name: p.name, detail: p.about || '', lng: p.lng, lat: p.lat, country: '', food: { key: p.key, id: /^(node|way|relation)\//.test(p.key) ? p.key : '', hours: '', cuisine: '', kind: 'restaurant', halal: p.halal || null } };
  S.afterBack = () => goTo(place);
  history.go(-(r.back || 1));
}

// Swiped: right for yes, left for no.
function watchRoomSwipe() {
  const card = $('foodroom-card');
  let x0 = null;
  // Not from its buttons: a tap there is a tap.
  card.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; x0 = e.clientX; card.setPointerCapture?.(e.pointerId); });
  card.addEventListener('pointermove', (e) => { if (x0 != null) card.style.setProperty('--dx', `${e.clientX - x0}px`); });
  const end = (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    card.style.setProperty('--dx', '0px');
    if (Math.abs(dx) > 80) roomVote(dx > 0);
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', () => { x0 = null; card.style.setProperty('--dx', '0px'); });
}

/* ---------- Food: your passport, Top makan, Lawan, your makan year ---------- */

function openPass() {
  openOverlay('foodpass');
  renderPass();
  loadLawan();
}

function renderPass() {
  if (S.overlay !== 'foodpass') return;
  const pass = foodPass();
  const s = passStats(pass);
  const streak = streakOf(pass);
  $('foodpass-title').textContent = t('passTitle');
  label($('foodpass-back'), t('back'), UI.close);
  $('foodpass-sub').textContent = t('passSub', { points: pass.points.toLocaleString(locale()), n: streak });
  $('foodpass-flame').innerHTML = UI.flame;
  $('foodpass-flame').hidden = !streak;
  // The numbers.
  const stat = (value, name) => { const d = document.createElement('div'); const dd = document.createElement('dd'); dd.textContent = value; const dt = document.createElement('dt'); dt.textContent = name; d.append(dt, dd); return d; };
  $('foodpass-stats').replaceChildren(stat(s.places, t('passPlaces')), stat(s.visits, t('passVisits')), stat(Object.keys(pass.badges).length, t('passBadges')), stat(longestStreak(pass), t('passBest')));
  // The badges: had, and still to get.
  $('foodpass-badges-title').textContent = t('passBadgesTitle');
  $('foodpass-badges').replaceChildren(...BADGES.map((b) => {
    const li = document.createElement('li');
    li.className = pass.badges[b.id] ? 'is-had' : '';
    const name = document.createElement('strong');
    name.textContent = t(`badge_${b.id}`);
    const how = document.createElement('span');
    how.textContent = t(`badgeHow_${b.id}`);
    li.append(name, how);
    return li;
  }));
  // Top makan.
  $('foodpass-top-title').textContent = t('topTitle');
  const top = pass.top.filter((k) => pass.places[k]);
  $('foodpass-top-none').hidden = !!top.length;
  $('foodpass-top-none').textContent = t('topNone');
  $('foodpass-top').replaceChildren(...top.map((k, i) => {
    const li = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = pass.places[k].name;
    const tools = document.createElement('span');
    tools.className = 'top-tools';
    const btn = (icon, text, run, off) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn';
      label(b, text, icon);
      b.disabled = !!off;
      b.addEventListener('click', run);
      return b;
    };
    tools.append(
      btn(UI.back.replace('<path d="M15 5l-7 7 7 7"/>', '<path d="M5 15l7-7 7 7"/>'), t('topUp'), () => { saveFoodPass(topMove(foodPass(), k, -1)); renderPass(); }, i === 0),
      btn(UI.back.replace('<path d="M15 5l-7 7 7 7"/>', '<path d="M5 9l7 7 7-7"/>'), t('topDown'), () => { saveFoodPass(topMove(foodPass(), k, 1)); renderPass(); }, i === top.length - 1),
      btn(UI.close, t('topOff'), () => { saveFoodPass(topSet(foodPass(), k, false)); renderPass(); }),
    );
    li.append(name, tools);
    return li;
  }));
  // Your makan year.
  const year = new Date(Date.now() + 8 * 3600e3).getUTCFullYear();
  const has = [year, year - 1].find((y) => makanYear(pass, y));
  S.passYear = has || null;
  $('foodpass-year').hidden = !has;
  if (has) $('foodpass-year').textContent = t('yearOpen', { year: has });
  // Places stamped, latest first.
  $('foodpass-places-title').textContent = t('passPlacesTitle');
  const places = Object.entries(pass.places).sort((a, b) => b[1].last - a[1].last).slice(0, 40);
  $('foodpass-none').hidden = !!places.length;
  $('foodpass-none').textContent = t('passEmpty');
  $('foodpass-places').replaceChildren(...places.map(([, p]) => {
    const li = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = p.name;
    const sub = document.createElement('span');
    sub.textContent = [t(p.visits === 1 ? 'passOnceShort' : 'passTimesShort', { n: p.visits }), new Date(p.last).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }), p.state || ''].filter(Boolean).join(' · ');
    li.append(name, sub);
    return li;
  }));
  renderLawan();
}

// Lawan: this week's two, everyone's vote; last week's winner.
async function loadLawan() {
  if (!CONFIG.server) return;
  try {
    S.lawan = await get(`/food/lawan?device=${deviceCode()}`);
    renderLawan();
  } catch { /* shown without it */ }
}

function renderLawan() {
  const l = S.lawan;
  const pair = l ? lawanOf(l.week) : null;
  $('foodpass-lawan').hidden = !pair;
  if (!pair) return;
  $('foodpass-lawan-title').textContent = t('lawanTitle');
  const total = l.tally[0] + l.tally[1];
  const voted = l.mine != null;
  [0, 1].forEach((i) => {
    const b = $(`lawan-${i}`);
    b.replaceChildren();
    const name = document.createElement('strong');
    name.textContent = pair[i];
    b.append(name);
    if (voted) {
      const pct = total ? Math.round((100 * l.tally[i]) / total) : 0;
      const n = document.createElement('span');
      n.textContent = `${pct}%`;
      b.append(n);
      b.style.setProperty('--w', `${pct}%`);
    } else {
      b.style.setProperty('--w', '0%');
    }
    b.setAttribute('aria-pressed', String(l.mine === i));
  });
  $('foodpass-lawan').classList.toggle('is-voted', voted);
  const lastPair = lawanOf(l.last?.week);
  const lt = l.last?.tally || [0, 0];
  const lastLine = lastPair && lt[0] + lt[1] ? (lt[0] === lt[1] ? t('lawanLastTie', { a: lastPair[0], b: lastPair[1] }) : t('lawanLast', { name: lastPair[lt[0] > lt[1] ? 0 : 1], pct: Math.round((100 * Math.max(...lt)) / (lt[0] + lt[1])) })) : '';
  $('foodpass-lawan-note').textContent = [voted ? t(total === 1 ? 'lawanVotesOne' : 'lawanVotes', { n: total }) : t('lawanAsk'), lastLine].filter(Boolean).join(' ');
}

async function voteLawan(pick) {
  const l = S.lawan;
  if (!l) return;
  try {
    S.lawan = await post('/food/lawan/vote', { device: deviceCode(), week: l.week, pick });
    renderLawan();
  } catch {
    toast(t('lawanFailed'));
  }
}

function openFoodYear(year) {
  const sum = makanYear(foodPass(), year);
  if (!sum) return;
  S.wrapped = { year, food: sum, at: 0 };
  openOverlay('wrapped');
  renderWrapped(true);
}

// The makan year as cards, like the driving year's.
function foodYearCards(w, plate) {
  const s = w.food;
  const pass = foodPass();
  const cards = [];
  cards.push(() => plate('green', 'intro', [h('p', 'wr-small', t('yearTitle')), h('p', 'wr-year', String(s.year))], [h('p', 'wr-sub', t('yearIntro')), h('p', 'wr-foot', t('wrappedTap'))]));
  cards.push(() => {
    const big = h('p', 'wr-big');
    countUp(big, s.places, t('yearPlacesUnit'));
    return plate('blue', 'distance', [h('p', 'wr-small', t('yearPlaces')), big], [h('p', 'wr-sub', t('yearVisits', { n: wholeNumber(s.visits), fresh: wholeNumber(s.fresh) }))]);
  });
  if (s.most) {
    cards.push(() => plate('green', 'month', [h('p', 'wr-small', t('yearMost')), h('p', 'wr-word', s.most.name)],
      [h('p', 'wr-sub', t('yearMostTimes', { n: s.most.times })), s.cooking ? h('p', 'wr-line', t('yearCooking', { cooking: cookingLabel({ cuisine: s.cooking }) })) : null]));
  }
  cards.push(() => {
    const rows = h('ul', 'wr-rows');
    const add = (text) => rows.append(h('li', '', text));
    if (s.latest) add(t('yearLatest', { clock: fmtClock(new Date(s.latest.at), getLang()), name: s.latest.name }));
    if (s.streak > 1) add(t('yearStreak', { n: s.streak }));
    if (s.states > 1) add(t('yearStates', { n: s.states }));
    if (s.said) add(t('yearSaid', { n: s.said }));
    if (s.badges.length) add(t('yearBadges', { list: s.badges.map((b) => t(`badge_${b}`)).join(', ') }));
    if (!rows.children.length) add(t('yearQuiet'));
    return plate('blue', 'habits', [h('p', 'wr-small', t('yearHabits'))], [rows]);
  });
  const top = pass.top.filter((k) => pass.places[k]).slice(0, 5);
  if (top.length) {
    cards.push(() => {
      const list = h('ol', 'wr-places');
      for (const k of top) list.append(h('li', '', pass.places[k].name));
      return plate('green', 'places', [h('p', 'wr-small', t('topTitle'))], [list]);
    });
  }
  cards.push(() => {
    const share = h('button', 'wr-share', t('shareTrip'));
    share.type = 'button';
    share.addEventListener('click', () => shareLink(new URL('./', location.href).href, t('yearShareText', { year: s.year, places: s.places, visits: s.visits, most: s.most?.name || '' }).replace(/ \(\)/, ''), `Pintu ${s.year}`));
    return plate('green', 'end', [h('p', 'wr-small', t('yearTitle')), h('p', 'wr-year', String(s.year))], [h('p', 'wr-sub', t('yearEnd', { points: pass.points.toLocaleString(locale()) })), share, h('p', 'wr-foot', t('wrappedOnPhone'))]);
  });
  return cards;
}

/* ---------- Holidays by state ---------- */

// A public holiday where you start or where you're going, on the day you'd be
// there: in only one of the two states, the roads and offices in the other
// are as on a working day. See holidays.js.
function renderPlanHoliday(route) {
  const row = $('plan-holiday');
  // Another country's first: it's the one you'd know less about.
  if (renderHolidayAbroad(route)) { row.hidden = false; return; }
  const data = route && !onFoot() ? holidays() : null;
  const from = data ? stateOf(S.routeFrom) : null;
  const to = data ? stateOf(S.dest) : null;
  const times = data && (from || to) ? tripTimes(route) : null;
  const h = times ? holidayOnTrip(data, { leave: times.leave, arrive: times.arrive, from, to }) : null;
  if (!h) { row.hidden = true; return; }
  row.hidden = false;
  const lang = getLang();
  const name = holidayName(h.holiday, lang);
  const split = h.at !== 'both' && h.other && h.other !== h.state;
  $('plan-holiday-icon').innerHTML = UI.calendar;
  $('plan-holiday-title').textContent = h.state && (split || !publicHoliday(data, Date.parse(`${h.holiday.date}T12:00:00+08:00`), null))
    ? t('holTitleState', { name, state: h.state }) : t('holTitle', { name });
  const bits = [split ? t(h.at === 'end' ? 'holThereOnly' : 'holHereOnly', { state: h.state, other: h.other }) : t('holBoth')];
  if (split) bits.push(t('holTraffic'));
  if (schoolBreak(data, times.arrive, to)) bits.push(t('holSchool'));
  $('plan-holiday-detail').textContent = bits.join(' ');
}

// Going to (or setting off from) another country on one of its public holidays:
// Songkran in Thailand, say. See holidays-abroad.js. Whether it was shown.
function renderHolidayAbroad(route) {
  if (!route || onFoot()) return false;
  const away = (p) => (p && /^[A-Z]{2}$/.test(p.country || '') && p.country !== 'MY' ? p.country : null);
  const ends = [[S.dest, 'arrive'], [S.routeFrom, 'leave']].filter(([p]) => away(p));
  if (!ends.length) return false;
  const data = holidaysAbroad();
  if (!data) return false;
  const times = tripTimes(route);
  for (const [p, when] of ends) {
    const h = holidayAbroad(data, p.country, times[when], p.lng);
    if (!h) continue;
    $('plan-holiday-icon').innerHTML = UI.calendar;
    $('plan-holiday-title').textContent = t('holTitleState', { name: h.name, state: countryName(p.country) });
    $('plan-holiday-detail').textContent = t('holAbroad');
    return true;
  }
  return false;
}
function holidaysAbroad() {
  if (!S.holidaysAbroad && !S.holidaysAbroadAsked) {
    S.holidaysAbroadAsked = true;
    loadHolidaysAbroad().then((data) => { S.holidaysAbroad = data; rerenderPlan(); }).catch(() => { S.holidaysAbroadAsked = false; });
  }
  return S.holidaysAbroad || null;
}
// A country's name in the language in use: Pintu's own for its neighbours, else the phone's.
function countryName(cc) {
  const own = t(`country_${cc}`);
  if (own !== `country_${cc}`) return own;
  try { return new Intl.DisplayNames([localeOf(getLang())], { type: 'region' }).of(cc) || cc; } catch { return cc; }
}

/* ---------- Open then? ---------- */

// "Buka 24 jam", "Buka hingga 10:00 mlm", "Tutup · buka 7:00 pg" for a place
// with opening hours, at the time you'd be there; null when not known.
// Opening hours, each kind written once worked out (a list out to 38 km has thousands).
const HOURS_SEEN = new Map();
function hoursParsed(text) {
  if (!HOURS_SEEN.has(text)) {
    if (HOURS_SEEN.size > 4000) HOURS_SEEN.clear();
    HOURS_SEEN.set(text, parseHours(text));
  }
  return HOURS_SEEN.get(text);
}
// The same hours, in the same state, in the same minute say the same: worked out once.
const LINES_SEEN = new Map();
function openLine(text, at, place) {
  if (!text) return null;
  const abroad = place && /^[A-Z]{2}$/.test(place.country || '') && place.country !== 'MY';
  const key = `${text}|${place ? (abroad ? `${place.country}${Math.round(place.lng)}` : stateOf(place) || '') : '-'}|${Math.floor(at / 60000)}|${getLang()}`;
  if (LINES_SEEN.has(key)) return LINES_SEEN.get(key);
  const h = hoursParsed(text);
  const now = h ? atArrival(h, at, place ? holidayThere(place) : null) : null;
  const line = !now ? null
    : h.always ? { kind: 'always', text: t('openAlways') }
      : now.state === 'shut' ? { kind: 'shut', opens: now.opens, text: now.opens ? t('openShutThen', { opens: whenText(now.opens) }) : t('openShutNow') }
        : now.closes ? { kind: now.state, closes: now.closes, text: t('openTill', { closes: whenText(now.closes) }) } : { kind: 'always', text: t('openAlways') };
  if (LINES_SEEN.size > 3000) LINES_SEEN.clear();
  LINES_SEEN.set(key, line);
  return line;
}

/* ---------- Notes on places ---------- */

// A note of your own on a place, kept on the phone: a gate code, which block.
// See notes.js.
const notesKept = () => load('notes', []);

function renderPlanNote() {
  const row = $('plan-note');
  const place = S.dest;
  row.hidden = !place;
  if (!place) return;
  const note = noteFor(notesKept(), place);
  const editing = S.noteEditing === hoursKey(place);
  $('plan-note-icon').innerHTML = UI.note;
  $('plan-note-title').textContent = t(note ? 'noteTitle' : 'noteAdd');
  $('plan-note-text').textContent = note && !editing ? note.text : '';
  $('plan-note-text').hidden = !note || editing;
  const input = $('plan-note-input');
  input.hidden = !editing;
  if (editing && document.activeElement !== input) input.value = note?.text || '';
  input.placeholder = t('notePlaceholder');
  const go = $('plan-note-go');
  go.hidden = editing;
  go.textContent = t(note ? 'noteChange' : 'noteWrite');
}

function editNote() {
  if (!S.dest) return;
  S.noteEditing = hoursKey(S.dest);
  renderPlanNote();
  $('plan-note-input').focus();
}

function saveNote() {
  const place = S.dest;
  if (!place) return;
  save('notes', withNote(notesKept(), place, $('plan-note-input').value));
  S.noteEditing = null;
  renderPlanNote();
}

/* ---------- Arrived safely ---------- */

// One tap on arrival: "Dah sampai" to someone you choose, by WhatsApp with
// their number saved in settings, or by the phone's share sheet. See message.js.
function renderArrivedSafe(place, shown) {
  const box = $('arrival-safe');
  box.hidden = !shown || !place;
  if (box.hidden) return;
  const who = (S.settings.safeName || '').trim();
  $('arrival-safe-send').textContent = who ? t('safeSendTo', { name: who }) : t('safeSend');
}

async function sendArrivedSafe() {
  const place = S.arrivedAt;
  const text = t('safeText', { place: place?.name || t('safeThere'), clock: fmtClock(new Date(), getLang()) });
  const how = await sendMessage({ phone: S.settings.safePhone, text });
  if (how === 'copy') toast(t('safeCopied'));
  if (how) $('arrival-safe-send').textContent = t('safeSent');
}

/* ---------- Picking people up ---------- */

// A stop with someone's number: as you get close, one tap tells them how long.
function setStopPhone(stop, phone) {
  stop.phone = String(phone || '').trim();
  renderPlan();
}

function checkPickup(st) {
  if (!S.route || S.sim || $('pickup-offer').hidden === false) return;
  const stop = S.stops.find((x) => x.phone && Number.isFinite(x.along) && x.along > st.s && !S.pickupSaid?.has(`${x.id}|${x.lat}`));
  if (!stop) return;
  const slow = slowness(S.route);
  const secs = timeBetween(S.route, st.s, stop.along) * slow;
  if (!pickupDue(secs)) return;
  S.pickupSaid ??= new Set();
  S.pickupSaid.add(`${stop.id}|${stop.lat}`);
  const mins = Math.max(1, Math.round(secs / 60));
  S.pickupNow = { stop, text: t('pickupText', { min: mins }) };
  $('pickup-title').textContent = t('pickupTitle', { name: stop.name });
  $('pickup-detail').textContent = `“${S.pickupNow.text}”`;
  $('pickup-yes').textContent = t('pickupSend');
  $('pickup-no').textContent = t('pickupNo');
  $('pickup-offer').hidden = false;
  clearTimeout(S.pickupTimer);
  S.pickupTimer = setTimeout(hidePickup, 60000);
}

function hidePickup() {
  clearTimeout(S.pickupTimer);
  $('pickup-offer').hidden = true;
}

async function sendPickup() {
  const now = S.pickupNow;
  hidePickup();
  if (now) await sendMessage({ phone: now.stop.phone, text: now.text });
}

/* ---------- Simple mode ---------- */

// Bigger, fewer, slower: for parents and grandparents. The extras in the plan
// are left out, the buttons are bigger, and the voice speaks more slowly.
function applySimple() {
  const on = !!S.settings.simple;
  document.body.classList.toggle('simple', on);
  voice.setSlower?.(on);
}

/* ---------- Lite mode ---------- */

// For an older phone or slow, dear data, anywhere: the map drawn lighter (as
// the battery saver does), flat with no 3D car, no satellite or street photos,
// no tour guide, the phone's own voice, and traffic and rain asked a third as
// often, with the map not saved along the route by itself (as Data Saver abroad).
// What it turns off is remembered and put back when it's turned off again.
const LITE = { view3d: false, satellite: false, photos: false, tour: false, saver: 'on' };

function setLite(on) {
  if (on === !!S.settings.lite) return;
  if (on) {
    setSetting('liteBefore', Object.fromEntries(Object.keys(LITE).map((k) => [k, S.settings[k]])));
    for (const [k, v] of Object.entries(LITE)) applyLiteSetting(k, v);
  } else {
    const before = S.settings.liteBefore || {};
    for (const k of Object.keys(LITE)) if (k in before) applyLiteSetting(k, before[k]);
    setSetting('liteBefore', null);
  }
  setSetting('lite', on);
  voice.setVoiceLight(on);
  renderSegments();
}

function applyLiteSetting(key, value) {
  if (S.settings[key] === value) return;
  if (key === 'view3d') { toggle3D(); return; }
  if (key === 'satellite') { setSatellite(value); return; }
  if (key === 'saver') { setSaverSetting(value); return; }
  setSetting(key, value);
}

/* ---------- Open when you get there ---------- */

// The destination's opening hours from OpenStreetMap, asked once a place;
// then whether it's open when you'd get there, and if not, others of the same
// kind that are. See hours.js.
const hoursKnown = new Map();   // place → { info } | { asking } | { none, retry }
const HOURS_RETRY_MS = 2 * 60 * 1000;
// Places that don't keep hours: a town, a road, a beach, a home.
const NO_HOURS = new Set(['place', 'highway', 'boundary', 'landuse', 'natural', 'waterway', 'railway', 'aeroway', 'building', 'residential', 'house', 'city', 'town', 'village', 'suburb', 'neighbourhood', 'hamlet', 'locality', 'road', 'street']);

const hoursKey = (p) => p.osm || (/^(node|way|relation)\//.test(p.id || '') ? p.id : `${p.name}|${p.lat?.toFixed(5)}|${p.lng?.toFixed(5)}`);

function hoursOf(place) {
  if (!place || place.unnamed || [].concat(place.kind || []).some((k) => NO_HOURS.has(k))) return null;
  const query = hoursQuery(place);
  if (!query) return null;
  const key = hoursKey(place);
  const known = hoursKnown.get(key);
  if (known?.info) return known.info;
  if (known?.asking || (known?.none && Date.now() < known.retry)) return null;
  hoursKnown.set(key, { asking: true });
  overpass(query).then((json) => {
    const info = json ? pickHours(json, place) : null;
    // No answer is asked again in a while; an answer without hours isn't.
    hoursKnown.set(key, info ? { info } : { none: true, retry: json ? Infinity : Date.now() + HOURS_RETRY_MS });
    const route = S.routes[S.selected];
    if (info && S.view === 'preview' && S.dest && hoursKey(S.dest) === key && route) renderPlanOpen(route);
  }).catch(() => hoursKnown.set(key, { none: true, retry: Date.now() + HOURS_RETRY_MS }));
  return null;
}

// Whether a day is a public holiday where a place is, for its opening hours.
function holidayThere(place) {
  // Abroad: that country's (see holidays-abroad.js).
  if (place && /^[A-Z]{2}$/.test(place.country || '') && place.country !== 'MY') {
    const abroad = holidaysAbroad();
    return abroad ? (ms) => !!holidayAbroad(abroad, place.country, ms, place.lng) : null;
  }
  const data = holidays();
  const state = stateOf(place);
  return data && state ? (ms) => !!publicHoliday(data, ms, state) : null;
}

// When you'd leave and get there: as the arrive-by time asks, or leaving now.
function tripTimes(route) {
  const now = Date.now();
  const total = withTraffic(route) + stayTotal();
  const plan = leaveBy(now, $('plan-arrive-time').value, total);
  if (!plan) return { leave: now, arrive: now + total * 1000 };
  return plan.late ? { leave: now, arrive: plan.arriveIfNow.getTime() } : { leave: plan.leave.getTime(), arrive: plan.arrive.getTime() };
}

// "9:00 pg", "9:00 pg esok" or "9:00 pg Isnin", from today.
function whenText(ms) {
  const d = new Date(ms);
  const today = new Date();
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(today).setHours(0, 0, 0, 0)) / 86400000);
  const clock = fmtClock(d, getLang());
  if (days === 0) return clock;
  if (days === 1) return `${clock} ${t('tomorrow')}`;
  return `${clock} ${d.toLocaleDateString(locale(), { weekday: 'long' })}`;
}

function renderPlanOpen(route) {
  const row = $('plan-open');
  const info = route ? hoursOf(S.dest) : null;
  const times = info ? tripTimes(route) : null;
  const isHoliday = holidayThere(S.dest);
  const at = info ? atArrival(info.hours, times.arrive, isHoliday) : null;
  row.hidden = !at || at.state === 'open';
  if (row.hidden) return;
  const key = `${hoursKey(S.dest)}|${times.arrive}`;
  if (S.openFind?.key !== key) {
    S.openCtrl?.abort();
    S.openFind = { key, state: 'idle', found: [] };
  }
  const f = S.openFind;
  const arrive = fmtClock(new Date(times.arrive), getLang());
  row.classList.toggle('is-shut', at.state === 'shut');
  row.classList.toggle('is-closing', at.state === 'closing');
  $('plan-open-icon').innerHTML = UI.clock;
  $('plan-open-title').textContent = t(at.state === 'shut' ? 'openShutTitle' : 'openClosingTitle');
  const said = at.state === 'closing'
    ? t('openClosingDetail', { arrive, closes: whenText(at.closes) })
    : at.opens ? t('openShutDetail', { arrive, opens: whenText(at.opens) }) : t('openShutLong', { arrive });
  const status = { idle: '', searching: t('openSearching'), none: t('openNone'), failed: t('openFailed'), done: t('openFound') }[f.state];
  $('plan-open-detail').textContent = [said, f.state === 'idle' ? t('openSource') : status].filter(Boolean).join(' ');
  const go = $('plan-open-go');
  go.hidden = !info.kind || f.state === 'searching' || f.state === 'done';
  go.textContent = t(f.state === 'failed' ? 'retry' : 'openFind');
  const lang = getLang();
  $('plan-open-list').replaceChildren(...(f.state === 'done' ? f.found : []).map((p) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    const strong = document.createElement('strong');
    strong.textContent = p.name;
    const span = document.createElement('span');
    const when = fmtClock(new Date(p.arrive), lang);
    span.textContent = p.at.closes == null ? t('openAllNight', { arrive: when }) : t('openUntil', { arrive: when, closes: whenText(p.at.closes) });
    btn.append(strong, span);
    btn.addEventListener('click', () => openPreview({ name: p.name, detail: '', lng: p.lng, lat: p.lat, country: S.dest?.country || '', osm: p.id }));
    li.append(btn);
    return li;
  }));
}

async function findOpen() {
  const route = S.routes[S.selected];
  const dest = S.dest;
  const info = route ? hoursOf(dest) : null;
  if (!info?.kind || !S.openFind) return;
  S.openCtrl?.abort();
  const ctrl = new AbortController();
  S.openCtrl = ctrl;
  const key = S.openFind.key;
  Object.assign(S.openFind, { state: 'searching', found: [] });
  renderPlanOpen(route);
  const done = (patch) => {
    if (ctrl.signal.aborted || S.openFind?.key !== key) return;
    Object.assign(S.openFind, patch);
    const now = S.routes[S.selected];
    if (S.view === 'preview' && now) renderPlanOpen(now);
  };
  try {
    const json = await overpass(othersQuery(info.kind, dest), { signal: ctrl.signal });
    if (!json) throw new Error('no answer');
    const near = (p) => haversine([dest.lng, dest.lat], [p.lng, p.lat]);
    const places = parseOthers(json, info.id).filter((p) => near(p) > 30).sort((a, b) => near(a) - near(b)).slice(0, 12);
    if (!places.length) { done({ state: 'none' }); return; }
    const times = tripTimes(route);
    // From where you start, when the routing server can say (up to 150 km);
    // otherwise from the place you were going to, once there.
    const from = S.routeFrom && haversine([S.routeFrom.lng, S.routeFrom.lat], [dest.lng, dest.lat]) < 140000 ? S.routeFrom : null;
    const mode = S.mode === 'transit' ? 'car' : S.mode;
    const [row] = await fetchDriveTimes([from || dest], { targets: places, signal: ctrl.signal, mode, avoidTolls: S.avoidTolls });
    const found = openOnes(places, row, from ? times.leave : times.arrive, 4, holidayThere(dest));
    done({ state: found.length ? 'done' : 'none', found });
  } catch {
    done({ state: 'failed' });
  }
}

/* ---------- Worth a stop ---------- */

// On a long drive, waterfalls, viewpoints, caves and hot springs just off the
// road, and better-known places worth a detour; found when asked, a stretch of
// road at a time, and shown by how long a detour you'd take. See sights.js.
const sightsShown = (route) => !!route && ['car', 'motorcycle', 'bicycle'].includes(S.mode) && route.distanceKm >= SIGHTS_FROM_KM;

function renderPlanSights(route) {
  const row = $('plan-sights');
  row.hidden = !sightsShown(route);
  if (row.hidden) { sightPins([]); return; }
  if (S.sights?.routeId !== route.id) {
    S.sightsCtrl?.abort();
    S.sights = { routeId: route.id, state: 'idle', found: [], open: null, about: {}, part: null, someFailed: false };
  }
  const f = S.sights;
  const lang = getLang();
  // How far off: by the road, 10 to 30 minutes there and back, or 30 to 60.
  // The one chosen last time, or else the first with any.
  const counts = f.state === 'done' ? DETOURS.map((m) => inBand(f.found, m, route.length).length) : [];
  const budget = DETOURS.includes(S.settings.sightDetour) ? S.settings.sightDetour : (DETOURS.find((m, i) => counts[i] > 0) ?? DETOUR_FIRST);
  const lower = DETOURS[DETOURS.indexOf(budget) - 1];
  const shown = f.state === 'done' ? inBand(f.found, budget, route.length) : [];
  const bandName = (m) => {
    const below = DETOURS[DETOURS.indexOf(m) - 1];
    if (below == null) return t('sightBandRoad');
    return `${below < 60 && m < 60 ? below : fmtDuration(below * 60, lang)}–${fmtDuration(m * 60, lang)}`;
  };
  $('plan-sights-icon').innerHTML = UI.star;
  $('plan-sights-title').textContent = t('sightsTitle');
  const detail = {
    idle: t('sightsDetail'),
    searching: f.part ? `${t('sightsSearching')} ${f.part.done}/${f.part.asked}` : t('sightsSearching'),
    none: t('sightsNone'),
    failed: t('sightsFailed'),
    done: !shown.length ? t('sightsNoneWithin')
      : lower == null ? t('sightsRoad', { time: fmtDuration(budget * 60, lang) })
        : t('sightsWithin', { from: fmtDuration(lower * 60, lang), to: fmtDuration(budget * 60, lang) }),
  }[f.state];
  $('plan-sights-detail').textContent = f.state === 'done' && f.someFailed ? `${detail} ${t('sightsSomeFailed')}` : detail;
  const go = $('plan-sights-go');
  go.hidden = f.state === 'searching' || f.state === 'done';
  go.textContent = t(f.state === 'failed' ? 'retry' : 'sightsGo');
  // How far you'd go: each choice with how many there are in it.
  const budgets = $('plan-sights-budget');
  budgets.hidden = f.state !== 'done';
  if (f.state === 'done') {
    budgets.replaceChildren(...DETOURS.map((m, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sight-budget';
      b.setAttribute('aria-pressed', String(m === budget));
      b.textContent = `${bandName(m)} (${counts[i]})`;
      b.addEventListener('click', () => {
        setSetting('sightDetour', m);
        f.open = null;
        renderPlanSights(S.routes[S.selected] || route);
      });
      return b;
    }));
  }
  $('plan-sights-list').replaceChildren(...shown.map((p) => {
    const li = document.createElement('li');
    li.className = 'sight';
    li.dataset.id = p.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    btn.setAttribute('aria-expanded', String(f.open === p.id));
    const strong = document.createElement('strong');
    strong.textContent = p.name;
    const span = document.createElement('span');
    // Its name in Thai too, as the signs there write it.
    const bits = [...(p.local ? [p.local] : []), t(`sightKind_${p.kind}`), t('sightAt', { at: fmtDistance(p.along) })];
    const time = fmtDuration(Math.max(60, detourFor(p)), lang);
    bits.push(p.off <= 300 ? t('sightOnRoad') : t(p.detour != null ? 'sightAdds' : 'sightAddsAbout', { time }));
    span.textContent = bits.join(' · ');
    btn.append(strong, span);
    btn.addEventListener('click', () => openSight(p));
    li.append(btn);
    if (f.open === p.id) {
      const more = document.createElement('div');
      more.className = 'sight-more';
      const about = f.about[p.id];
      if (p.wiki) {
        const text = document.createElement('p');
        text.textContent = about == null ? t('sightReading') : about || t('sightNoText');
        more.append(text);
        if (about) {
          const credit = document.createElement('a');
          credit.href = articleUrl(p.wiki);
          credit.target = '_blank';
          credit.rel = 'noopener';
          credit.textContent = t('sightWiki');
          more.append(credit);
        }
      }
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'link-btn';
      add.textContent = t('sightStop');
      add.addEventListener('click', () => {
        addStop({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, category: 'sights' });
      });
      more.append(add);
      li.append(more);
    }
    return li;
  }));
  sightPins(shown);
}

// The ones listed, on the map too: tapped, opened in the list.
function sightPins(list) {
  if (!list.length && !S.sightPinned) return;
  S.sightPinned = list.length > 0;
  mapView?.setPins(list.map((p) => ({ ...p, label: p.name, category: 'sights' })), (p) => {
    const f = S.sights;
    if (!f) return;
    if (f.open !== p.id) openSight(p);
    document.querySelector(`#plan-sights-list li[data-id="${CSS.escape(p.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

// Open one: what Wikipedia says about it, asked for the first time it's opened.
function openSight(p) {
  const f = S.sights;
  if (!f) return;
  f.open = f.open === p.id ? null : p.id;
  const route = S.routes[S.selected];
  if (f.open && p.wiki && !(p.id in f.about)) {
    f.about[p.id] = null;
    fetch(summaryUrl(p.wiki))
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => { f.about[p.id] = shortSummary(json); })
      .catch(() => { f.about[p.id] = ''; })
      .finally(() => { const now = S.routes[S.selected]; if (S.sights === f && S.view === 'preview' && now) renderPlanSights(now); });
  }
  if (route) renderPlanSights(route);
}

async function findSights() {
  const route = S.routes[S.selected];
  if (!sightsShown(route) || !S.sights) return;
  S.sightsCtrl?.abort();
  const ctrl = new AbortController();
  S.sightsCtrl = ctrl;
  const id = route.id;
  Object.assign(S.sights, { state: 'searching', found: [], open: null, part: null, someFailed: false });
  renderPlanSights(route);
  const done = (patch) => {
    if (ctrl.signal.aborted || S.sights?.routeId !== id) return;
    Object.assign(S.sights, patch);
    const now = S.routes[S.selected];
    if (S.view === 'preview' && now?.id === id) renderPlanSights(now);
  };
  try {
    // Kept with the app for Malaysia, Singapore and Brunei, found at once; asked
    // of the map servers only if that can't be had (a stretch of road at a time).
    let sights, failed = 0, asked = 0;
    try {
      sights = sightsNear(route, stopsOnly(await loadSightsData()), FAR_M + 5000);
    } catch {
      const live = await overpassAlong(route, sightsQuery, { padM: FAR_M, signal: ctrl.signal, onPart: (part) => done({ part }) });
      if (ctrl.signal.aborted) return;
      if (live.failed === live.asked) throw new Error('no answer');
      sights = parseSights({ elements: live.elements });
      failed = live.failed;
      asked = live.asked;
    }
    // Anywhere else in the world: the search server, a stretch at a time (see abroad.js).
    const covered = await keptCover();
    const away = outsideStretches(route, covered, FAR_M);
    if (away.length && !ctrl.signal.aborted) {
      const more = await sightsAbroad(away, { signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (more.failed === more.asked && !sights.length) throw new Error('no answer');
      // Those in Malaysia (a stretch's box reaches back over the border) are kept already.
      const have = new Set(sights.map((p) => p.id));
      sights = [...sights, ...more.found.filter((p) => !have.has(p.id) && !covered.inside(p.lng, p.lat))];
      failed += more.failed;
      asked += more.asked;
    }
    if (ctrl.signal.aborted) return;
    const picked = pickSights(route, sights);
    if (!picked.length) { done({ state: failed ? 'failed' : 'none' }); return; }
    // What each adds to the drive, off the road and back on (see detourAsk);
    // a few at a time, close together, as the routing server likes them.
    const timed = [];
    for (const group of detourGroups(picked)) {
      const { sources, targets } = detourAsk(route, group);
      const rows = await fetchDriveTimes(sources, { targets, signal: ctrl.signal, mode: S.mode, avoidTolls: S.avoidTolls }).catch(() => null);
      if (ctrl.signal.aborted) return;
      const adds = detourTimes(rows, group.length);
      group.forEach((p, i) => timed.push({ ...p, detour: adds[i] }));
    }
    done({ state: 'done', found: timed.sort((a, b) => a.along - b.along), someFailed: failed > 0 });
  } catch {
    done({ state: 'failed' });
  }
}

/* ---------- Park and ride ---------- */

// Into KL: driving all the way, or leaving the car at an LRT or MRT station on
// the way and the train the rest. Compared only when asked, as each train
// asked for is a request to the journey planner. See parkride.js.
function pnrCandidates(route) {
  if (!route || !CONFIG.server || !['car', 'motorcycle'].includes(S.mode) || S.stops.length || S.parkAt || !S.dest || !S.routeFrom) return [];
  if (!S.pnrData) {
    if (!S.pnrLoading) {
      S.pnrLoading = true;
      Promise.all([loadParkRide(), loadTransit()]).then(([parks, net]) => {
        S.pnrData = { parks, rail: net.stations };
        const now = S.routes[S.selected];
        if (S.view === 'preview' && now) renderPlanPnr(now);
      }).catch(() => { S.pnrLoading = false; });
    }
    return [];
  }
  return toAsk(parkRideOn(S.routeFrom, S.dest, S.pnrData.parks, S.pnrData.rail));
}

function renderPlanPnr(route) {
  const row = $('plan-pnr');
  const asked = pnrCandidates(route);
  row.hidden = !asked.length;
  if (row.hidden) return;
  if (S.pnr?.routeId !== route.id) {
    S.pnrCtrl?.abort();
    S.pnr = { routeId: route.id, state: 'idle', found: [] };
  }
  const f = S.pnr;
  const lang = getLang();
  const moto = S.mode === 'motorcycle';
  $('plan-pnr-icon').innerHTML = UI.train || UI.bus;
  $('plan-pnr-title').textContent = t(moto ? 'pnrTitleMoto' : 'pnrTitle');
  let detail;
  if (f.state === 'done') {
    const best = f.found[0];
    const v = f.verdict;
    detail = `${t(`pnr_${v.kind}`, { station: `${best.kind} ${best.name}`, clock: fmtClock(new Date(best.end), lang), by: fmtDuration(v.by, lang) })} ${t(moto ? 'pnrParkMoto' : 'pnrParkCar')}`;
  } else {
    detail = t({ idle: 'pnrDetail', searching: 'pnrSearching', none: 'pnrNone', failed: 'pnrFailed' }[f.state], { names: asked.map((p) => `${p.kind} ${p.name}`).join(t('pnrAnd')) });
  }
  $('plan-pnr-detail').textContent = detail;
  const go = $('plan-pnr-go');
  go.hidden = f.state === 'searching' || f.state === 'done';
  go.textContent = t(f.state === 'failed' ? 'retry' : 'pnrGo');
  $('plan-pnr-list').replaceChildren(...(f.state === 'done' ? f.found : []).map((p) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    const strong = document.createElement('strong');
    strong.textContent = `${p.kind} ${p.name}`;
    const span = document.createElement('span');
    span.textContent = t('pnrRow', { drive: fmtDuration(Math.max(60, p.driveS), lang), clock: fmtClock(new Date(p.end), lang) });
    btn.append(strong, span);
    btn.addEventListener('click', () => {
      S.stops = [];
      openPreview({ name: t('pnrPlace', { station: `${p.kind} ${p.name}` }), detail: t('pnrPlaceDetail'), lng: p.lng, lat: p.lat, country: 'MY' });
    });
    li.append(btn);
    return li;
  }));
}

async function findPnr() {
  const route = S.routes[S.selected];
  const asked = pnrCandidates(route);
  if (!asked.length || !S.pnr) return;
  S.pnrCtrl?.abort();
  const ctrl = new AbortController();
  S.pnrCtrl = ctrl;
  const id = route.id;
  const from = S.routeFrom, dest = S.dest;
  Object.assign(S.pnr, { state: 'searching', found: [] });
  renderPlanPnr(route);
  const done = (patch) => {
    if (ctrl.signal.aborted || S.pnr?.routeId !== id) return;
    Object.assign(S.pnr, patch);
    const now = S.routes[S.selected];
    if (S.view === 'preview' && now?.id === id) renderPlanPnr(now);
  };
  try {
    const now = Date.now();
    const [row] = await fetchDriveTimes([from], { targets: asked, signal: ctrl.signal, mode: S.mode, avoidTolls: S.avoidTolls });
    // The drive to each, as slowed by traffic as the drive all the way is.
    const slow = route.time > 0 ? withTraffic(route) / route.time : 1;
    const cands = asked.map((p, i) => ({ ...p, driveS: Number.isFinite(row[i]) ? row[i] * slow : null })).filter((p) => p.driveS != null);
    const withTrains = await Promise.all(cands.map(async (p) => {
      try {
        const json = await planTrips({
          server: CONFIG.server, from: p, to: dest, when: now + (p.driveS + PARK_S) * 1000,
          lang: getLang(), version: CONFIG.version, signal: ctrl.signal,
        });
        return { ...p, trips: prepareTrips(json).trips };
      } catch (err) {
        if (ctrl.signal.aborted) throw err;
        return { ...p, trips: [] };
      }
    }));
    const found = compareParkRide(withTrains, now);
    if (!found.length) { done({ state: 'none' }); return; }
    done({ state: 'done', found, verdict: verdict(found[0], now + withTraffic(route) * 1000) });
  } catch {
    done({ state: 'failed' });
  }
}

/* ---------- Meeting halfway ---------- */

// Meeting someone at the other end of the way: a place to eat about as far
// for each of you by drive time, near the middle. See halfway.js.
function meetShown(route) {
  return !!route && withCar() && !S.stops.length && !S.parkAt && !!S.dest && !!S.routeFrom
    && route.time >= MEET_MIN_S && haversine([S.routeFrom.lng, S.routeFrom.lat], [S.dest.lng, S.dest.lat]) <= MEET_MAX_M;
}

function renderPlanMeet(route) {
  const row = $('plan-meet');
  row.hidden = !meetShown(route);
  if (row.hidden) return;
  if (S.meet?.routeId !== route.id) {
    S.meetCtrl?.abort();
    S.meet = { routeId: route.id, state: 'idle', found: [] };
  }
  const m = S.meet;
  $('plan-meet-icon').innerHTML = UI.people;
  $('plan-meet-title').textContent = t('meetTitle');
  $('plan-meet-detail').textContent = t({ idle: 'meetDetail', searching: 'meetSearching', none: 'meetNone', failed: 'meetFailed', done: 'meetFound' }[m.state]);
  const go = $('plan-meet-go');
  go.hidden = m.state === 'searching' || m.state === 'done';
  go.textContent = t(m.state === 'failed' ? 'retry' : 'meetGo');
  const lang = getLang();
  $('plan-meet-list').replaceChildren(...(m.state === 'done' ? m.found : []).map((p) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    const strong = document.createElement('strong');
    strong.textContent = p.name;
    const span = document.createElement('span');
    span.textContent = [t('meetTimes', { you: fmtDuration(Math.max(60, p.a), lang), them: fmtDuration(Math.max(60, p.b), lang) }), kindLabel(p.kind, lang)].filter(Boolean).join(' · ');
    btn.append(strong, span);
    halalMark(btn, p, m.halal);
    btn.addEventListener('click', () => {
      S.stops = [];
      openPreview({ name: p.name, detail: kindLabel(p.kind, lang), lng: p.lng, lat: p.lat, country: '' });
    });
    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'icon-btn';
    label(share, t('meetShare', { name: p.name }), UI.share);
    share.addEventListener('click', () => {
      const url = `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
      shareLink(url, t('meetShareText', { name: p.name }), p.name);
    });
    li.append(btn, share);
    return li;
  }));
}

async function findMeet() {
  const route = S.routes[S.selected];
  if (!meetShown(route)) return;
  S.meetCtrl?.abort();
  const ctrl = new AbortController();
  S.meetCtrl = ctrl;
  const id = route.id;
  const from = S.routeFrom, to = routeEnd();
  const halal = !!S.settings.halal;
  S.meet = { routeId: id, state: 'searching', found: [], halal };
  renderPlanMeet(route);
  const done = (patch) => {
    if (ctrl.signal.aborted || S.meet?.routeId !== id) return;
    Object.assign(S.meet, patch);
    const now = S.routes[S.selected];
    if (S.view === 'preview' && now?.id === id) renderPlanMeet(now);
  };
  try {
    let places = [];
    for (const mid of middles(route)) {
      const found = await findNearby(mid, 'food', { signal: ctrl.signal, tileUrl: mapView?.tileUrl(), tags: halal }).catch(() => []);
      places = dedupe([...places, ...found.filter((p) => p.name)]);
      if (places.length >= MEET_ENOUGH) break;
    }
    if (halal) {
      const { shown, unknown } = halalFirst(places);
      places = [...shown, ...unknown];
    }
    places = places.slice(0, MEET_ASKED);
    if (!places.length) { done({ state: 'none' }); return; }
    const [mine, theirs] = await fetchDriveTimes([from, to], { targets: places, signal: ctrl.signal, mode: S.mode, avoidTolls: S.avoidTolls });
    const found = fairest(places, places.map((_, j) => ({ a: mine[j], b: theirs[j] })));
    done({ state: found.length ? 'done' : 'none', found });
  } catch {
    done({ state: 'failed' });
  }
}

/* ---------- Halal food ---------- */

// With "Halal only" on, food places marked halal come first, then those likely
// halal; those marked not halal go; the rest wait behind a button. See halal.js.
function halalFilter(places, category) {
  const on = category === 'food' && S.settings.halal;
  if (!on) return { on, shown: places, unknown: 0 };
  // Abroad, a chain isn't taken as halal: its Malaysian outlets are certified,
  // not necessarily those there. Look for the halal mark there.
  const away = (p) => (coverNow() ? abroadAt(p.lng, p.lat) : !!S.country && S.country !== 'MY');
  const judged = places.map((p) => (p.halal === 'likely' && isChain(p) && away(p) ? { ...p, halal: null } : p));
  const { shown, unknown } = halalFirst(judged, { porkFree: !!S.settings.halalPorkFree });
  return { on, shown: S.halalMore ? [...shown, ...unknown] : shown, unknown: S.halalMore ? 0 : unknown.length };
}

function halalMark(btn, p, on) {
  if (!on || !p.halal) return;
  const mark = document.createElement('span');
  mark.className = `halal-mark is-${p.halal}`;
  mark.textContent = t(p.halal === 'yes' ? 'halalYes' : p.halal === 'porkfree' ? 'halalPorkFree' : 'halalLikely');
  btn.append(mark);
}

function halalMoreRow(list, again) {
  if (!list.unknown) return [];
  const li = document.createElement('li');
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'link-btn halal-more';
  more.textContent = t('halalMore', { n: list.unknown });
  more.addEventListener('click', () => {
    S.halalMore = true;
    again();
  });
  li.append(more);
  return [li];
}

// The switch over a list of food places.
function renderHalalBar(where, category) {
  const bar = $(`${where}-halal`);
  bar.hidden = category !== 'food';
  const btn = $(`${where}-halal-btn`);
  btn.textContent = t('halalOnly');
  btn.setAttribute('aria-pressed', String(!!S.settings.halal));
  // "No pork, no lard" too, if wanted: after the halal ones, marked as not halal.
  let pork = bar.querySelector('.porkfree-btn');
  if (!pork) {
    pork = document.createElement('button');
    pork.type = 'button';
    pork.id = `${where}-porkfree-btn`;
    pork.className = 'halal-btn porkfree-btn';
    pork.addEventListener('click', () => {
      setSetting('halalPorkFree', !S.settings.halalPorkFree);
      S.halalMore = false;
      if (where === 'explore') loadNearby(); else loadStops();
    });
    btn.after(pork);
  }
  pork.hidden = !S.settings.halal;
  pork.textContent = t('halalPorkFreeToo');
  pork.setAttribute('aria-pressed', String(!!S.settings.halalPorkFree));
  // Abroad: chains aren't taken as halal there (see halalFilter).
  bar.querySelector('.halal-note').textContent = S.settings.halal ? [t('halalNote'), ...(S.settings.halalPorkFree ? [t('halalPorkFreeNote')] : []), ...(S.country && S.country !== 'MY' ? [t('halalAbroad')] : [])].join(' ') : '';
}

function toggleHalal(reload) {
  setSetting('halal', !S.settings.halal);
  S.halalMore = false;
  reload();
}

function pickNearby(p) {
  // Food: its card first, to see how sure it's open, say "Dah buka?", keep it to try.
  if (p.category === 'food') { showPlace(foodPlace(p), { from: 'explore' }); return; }
  const place = { name: p.label || p.name, detail: kindLabel(p.kind, getLang()), lng: p.lng, lat: p.lat, country: '' };
  S.afterBack = () => goTo(place);
  history.back();
}

function closeExplore() {
  S.nearbyCtrl?.abort();
  watchShake(false);
  mapView?.setPins([], pickNearby);
}

/* ---------- Home and work ---------- */

const SAVED_KINDS = ['home', 'work'];
const savedPlaces = () => load('saved', {});
const savingPlace = () => SAVED_KINDS.includes(S.searchFor);

function setSaved(kind, place) {
  const { name, detail, lng, lat, country, town } = place;
  save('saved', { ...savedPlaces(), [kind]: { name, detail: detail || '', lng, lat, country: country || '', ...(town ? { town } : {}) } });
  delete S.savedEta?.[kind];
  renderSaved();
  toast(t('savedDone', { name: t(kind) }));
  refreshSavedEtas();
  // A morning alert follows home and work wherever they move to.
  changeCommute({});
}

function removeSaved(kind) {
  const all = savedPlaces();
  delete all[kind];
  save('saved', all);
  delete S.savedEta?.[kind];
  renderSaved();
  changeCommute({});
}

function openSavedSearch(kind) {
  gps.start();
  S.searchFor = kind;
  pushHistory('search');
  show('search');
  resetSearch();
}

function goSaved(kind) {
  const place = savedPlaces()[kind];
  if (!place) { openSavedSearch(kind); return; }
  voice.unlockVoice();
  S.stops = [];
  S.start = null;
  pushHistory('preview');
  openPreview({ ...place, name: place.name || t(kind) });
}

function renderSaved() {
  const all = savedPlaces();
  const lang = getLang();
  for (const kind of SAVED_KINDS) {
    const place = all[kind];
    const btn = $(`saved-${kind}`);
    btn.classList.toggle('is-unset', !place);
    $(`saved-${kind}-name`).textContent = t(kind);
    let detail = t('savedSet');
    if (place) {
      const eta = S.savedEta?.[kind];
      if (eta?.here) detail = t('savedHere');
      else if (eta?.time != null) detail = t('savedEta', { time: fmtDuration(eta.time, lang), clock: fmtClock(new Date(Date.now() + eta.time * 1000), lang) });
      else detail = place.name;
    }
    $(`saved-${kind}-detail`).textContent = detail;
    btn.setAttribute('aria-label', `${t(kind)}. ${detail}`);
  }
  $('saved-list').replaceChildren(...SAVED_KINDS.map((kind) => {
    const place = all[kind];
    const li = document.createElement('li');
    const what = document.createElement('div');
    what.className = 'saved-what';
    const title = document.createElement('strong');
    title.textContent = t(kind);
    const where = document.createElement('span');
    where.textContent = place ? place.name : t('savedNotSet');
    what.append(title, where);
    const change = document.createElement('button');
    change.type = 'button';
    change.className = 'link-btn';
    change.textContent = place ? t('savedChange') : t('savedSet');
    change.setAttribute('aria-label', t('savedChangeAria', { name: t(kind) }));
    // Out of settings first, then the search.
    change.addEventListener('click', () => { S.afterBack = () => openSavedSearch(kind); history.back(); });
    li.append(what, change);
    if (place) {
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.className = 'link-btn';
      drop.textContent = t('savedRemove');
      drop.setAttribute('aria-label', t('savedRemoveAria', { name: t(kind) }));
      drop.addEventListener('click', () => removeSaved(kind));
      li.append(drop);
    }
    return li;
  }));
}

// How long to get home, or to work, from here. Asked again after a while, or a move.
async function refreshSavedEtas() {
  const fix = S.fix;
  if (!fix || S.savedBusy) return;
  const all = savedPlaces();
  S.savedEta ??= {};
  S.savedBusy = true;
  try {
    for (const kind of SAVED_KINDS) {
      const place = all[kind];
      if (!place) continue;
      const here = [fix.lng, fix.lat];
      const known = S.savedEta[kind];
      if (known && Date.now() - known.at < SAVED_FRESH_MS && haversine(here, known.from) < SAVED_MOVED_M) continue;
      if (haversine(here, [place.lng, place.lat]) < 300) {
        S.savedEta[kind] = { at: Date.now(), from: here, here: true };
        continue;
      }
      try {
        const [route] = await fetchRoutes({ from: fix, to: place, stops: [], mode: driveMode(), avoidTolls: S.avoidTolls });
        S.savedEta[kind] = { at: Date.now(), from: here, time: route.time };
      } catch {
        // Tried, and not again straight away. The name is shown meanwhile.
        S.savedEta[kind] = { at: Date.now(), from: here };
      }
    }
  } finally {
    S.savedBusy = false;
    renderSaved();
  }
}

function renderPlanPrayer(route) {
  const row = $('plan-prayer');
  const data = S.settings.solat ? prayers.data : null;
  const now = Date.now();
  const close = closePrayer(data, now);
  const during = close ? null : prayerDuringTrip(data, now, route.time);
  row.hidden = !close && !during;
  if (close) {
    $('plan-prayer-title').textContent = prayerText(close);
    $('plan-prayer-detail').textContent = '';
  } else if (during && during.name === 'maghrib' && isRamadan(during.at)) {
    // Breaking the fast on the road: where you'd be, and somewhere to eat.
    const s = distanceAfter(route, 0, during.afterSeconds);
    $('plan-prayer-title').textContent = t('iftarDuring', { clock: fmtClock(new Date(during.at), getLang()) });
    $('plan-prayer-detail').textContent = t('iftarDuringDetail', { dist: fmtDistance(s), left: fmtDistance(Math.max(0, route.length - s)) });
  } else if (during) {
    $('plan-prayer-title').textContent = t('prayerDuring', { name: NAMES[during.name], clock: fmtClock(new Date(during.at), getLang()) });
    $('plan-prayer-detail').textContent = t('prayerDuringDetail');
  }
  row.dataset.kind = !close && during?.name === 'maghrib' && isRamadan(during.at) ? 'food' : 'surau';
}

function prayerText(p) {
  const clock = fmtClock(new Date(p.at), getLang());
  if (p.name === 'maghrib' && isRamadan(p.at)) return p.state === 'now' ? t('iftarNow', { clock }) : t('iftarSoon', { min: p.minutes, clock });
  const name = NAMES[p.name];
  return p.state === 'now' ? t('prayerNow', { name, clock }) : t('prayerSoon', { name, min: p.minutes, clock });
}

function renderPrayer() {
  const p = S.settings.solat ? closePrayer(prayers.data, Date.now()) : null;
  $('hud-prayer').hidden = !p;
  if (p) $('hud-prayer').textContent = prayerText(p);
  if (S.view === 'nav') renderChips();
  if (S.view === 'preview' && S.routes[S.selected]) renderPlan();
}

function renderRangePill() {
  const v = vehicle();
  const left = v ? rangeLeft(v, 0) : null;
  $('hud-range').hidden = left == null;
  if (left != null) {
    $('hud-range').innerHTML = v.kind === 'ev' ? UI.ev : UI.fuel;
    $('hud-range').append(kmText(left));
  }
}

function renderAfterVehicleChange() {
  renderVehicleSummary();
  renderRangePill();
  if (S.view === 'preview') renderRoutes();
}

// The trip as a line, with what's coming marked along it.
function tripMarks(route, fromS, drivenKm) {
  const marks = [];
  const len = route.length || 1;
  let stopIndex = 0;
  for (const m of route.maneuvers) {
    if (!m.isStop) continue;
    if (m.beginDist > fromS) {
      const stop = S.stops[stopIndex++];
      marks.push({ f: m.beginDist / len, kind: 'stop', icon: CATEGORY_ICONS[stop?.category] || '' });
    }
  }
  const v = vehicle();
  const left = v ? rangeLeft(v, drivenKm) : null;
  if (left != null) {
    const at = fromS + Math.max(0, left - reserveKm(v)) * 1000;
    if (at < route.length) marks.push({ f: at / len, kind: 'fuel', icon: v.kind === 'ev' ? UI.ev : UI.fuel });
  }
  const data = S.settings.solat ? prayers.data : null;
  const during = prayerDuringTrip(data, Date.now(), timeBetween(route, fromS, route.length));
  if (during) {
    marks.push({ f: distanceAfter(route, fromS, during.afterSeconds) / len, kind: 'prayer', icon: UI.surau });
  }
  marks.push({ f: 1, kind: 'end', icon: '' });
  return marks;
}

function renderStrip(el, route, fromS, withMe) {
  const marks = tripMarks(route, fromS, withMe ? S.drivenKm : 0);
  const key = JSON.stringify([withMe, marks.map((m) => [Math.round(m.f * 200), m.kind])]);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  const fill = document.createElement('div');
  fill.className = 'strip-fill';
  const pieces = marks.map((m) => {
    const d = document.createElement('div');
    d.className = `mark mark-${m.kind}`;
    d.style.left = `${Math.min(100, m.f * 100)}%`;
    d.innerHTML = m.icon;
    return d;
  });
  el.replaceChildren(fill, ...pieces);
  if (withMe) {
    const me = document.createElement('div');
    me.className = 'mark mark-me';
    el.append(me);
    setStripProgress(el, fromS / (route.length || 1));
  }
}

function setStripProgress(el, f) {
  const clamped = Math.max(0, Math.min(1, f));
  const fill = el.querySelector('.strip-fill');
  const me = el.querySelector('.mark-me');
  if (fill) fill.style.transform = `scaleX(${clamped})`;
  if (me) me.style.left = `${clamped * 100}%`;
}

/* ---------- Choosing a stop ---------- */

const CATEGORY_ORDER = ['fuel', 'ev', 'rest', 'surau', 'food', 'toilets', 'playground', 'drivethru', 'night'];
const CATEGORY_LABELS = { fuel: 'catFuel', ev: 'catEv', rest: 'catRest', surau: 'catSurau', food: 'catFood', toilets: 'catToilets', playground: 'catPlayground', drivethru: 'catDriveThru', night: 'catNight' };

function tripRoute() { return S.route || S.routes[S.selected]; }
function tripFromS() { return S.view === 'nav' ? (S.lastState?.s ?? 0) : 0; }

function defaultCategory() {
  return vehicle()?.kind === 'ev' ? 'ev' : 'fuel';
}

function openStops(category = defaultCategory()) {
  if (!tripRoute()) return;
  S.stopCat = category;
  openOverlay('stops');
  renderStopCategories();
  loadStops();
}

function renderStopCategories() {
  $('stops-cats').replaceChildren(...CATEGORY_ORDER.map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(c === S.stopCat));
    b.innerHTML = CATEGORY_ICONS[c];
    b.append(t(CATEGORY_LABELS[c]));
    b.addEventListener('click', () => {
      S.stopCat = c;
      renderStopCategories();
      loadStops();
    });
    return b;
  }));
}

async function loadStops() {
  S.stopsCtrl?.abort();
  const ctrl = new AbortController();
  S.stopsCtrl = ctrl;
  const route = tripRoute();
  const fromS = tripFromS();
  S.stopResults = [];
  S.stopsShown = '';
  S.halalMore = false;
  renderHalalBar('stops', S.stopCat);
  $('stops-list').replaceChildren();
  mapView?.setPins([], pickStop);
  const status = $('stops-status');
  status.classList.remove('is-error');
  status.textContent = t('stopsSearching');
  // What each adds to the drive (see detour.js), asked for those not yet asked
  // about, one batch at a time, shown as each answer comes.
  S.stopDetours = new Map();
  const asked = new Set();
  let timing = false;
  const timeNew = () => {
    if (timing || ctrl.signal.aborted || S.mode === 'transit') return;
    const fresh = S.stopResults.filter((p) => !asked.has(p.id)).slice(0, 18);
    if (!fresh.length) return;
    fresh.forEach((p) => asked.add(p.id));
    timing = true;
    timeDetours(route, fresh, fromS, {
      fetchDriveTimes, signal: ctrl.signal, mode: S.mode, avoidTolls: S.avoidTolls,
      onPart: (adds) => {
        if (ctrl.signal.aborted) return;
        for (const [id, sec] of adds) S.stopDetours.set(id, sec);
        renderStopResults(route, fromS);
      },
    }).catch(() => {}).finally(() => { timing = false; timeNew(); });
  };
  const showFound = (found) => {
    S.stopResults = thinAlong(found).map((p) => ({ ...p, name: p.name || t(categoryName(p.category)) }));
    renderStopResults(route, fromS);
    timeNew();
  };
  try {
    const found = await findAlongRoute(route, S.stopCat, fromS, {
      signal: ctrl.signal,
      tags: S.stopCat === 'food' && S.settings.halal,
      tileUrl: mapView?.tileUrl(),
      // Worth showing straight away, while the rest of the road is still being read.
      onProgress: (list) => {
        if (ctrl.signal.aborted) return;
        status.textContent = t('stopsSearchingMore');
        showFound(list);
      },
    });
    if (ctrl.signal.aborted) return;
    showFound(found);
    status.textContent = S.stopResults.length ? '' : t('stopsNone');
  } catch {
    if (ctrl.signal.aborted) return;
    status.classList.add('is-error');
    const msg = document.createElement('p');
    msg.textContent = t('stopsFailed');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'link-btn';
    retry.textContent = t('retry');
    retry.addEventListener('click', loadStops);
    status.replaceChildren(msg, retry);
  }
}

function renderStopResults(route, fromS) {
  const list = halalFilter(S.stopResults, S.stopCat);
  const shown = `${list.shown.map((p) => `${p.id}:${p.halal || ''}:${S.stopDetours?.get(p.id) ?? ''}`).join()}|${list.unknown}`;
  if (shown === S.stopsShown) return;
  S.stopsShown = shown;
  const v = vehicle();
  const left = v && (S.stopCat === 'fuel' || S.stopCat === 'ev') ? rangeLeft(v, S.drivenKm) : null;
  $('stops-list').replaceChildren(...list.shown.map((p) => {
    const clock = fmtClock(new Date(Date.now() + timeBetween(route, fromS, p.along) * 1000), getLang());
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place';
    const strong = document.createElement('strong');
    strong.textContent = p.name;
    const a = document.createElement('span');
    a.textContent = t('stopAhead', { distance: fmtDistance(Math.max(p.ahead, 10)), clock });
    const b = document.createElement('span');
    b.textContent = p.side ? t(p.side === 'left' ? 'sideLeft' : 'sideRight', { distance: fmtDistance(p.off) }) : t('onRoute');
    btn.append(strong, a, b);
    // What going there adds to the drive, once the routing server has said.
    const adds = S.stopDetours?.get(p.id);
    if (adds != null) {
      const d = document.createElement('span');
      d.className = 'stop-adds';
      d.textContent = adds < 90 ? t('stopAddsNone') : t('stopAdds', { time: fmtDuration(adds, getLang()) });
      btn.append(d);
    }
    // Open then? From its hours on OpenStreetMap, when they're known.
    const open = openLine(p.hours, Date.now() + timeBetween(route, fromS, p.along) * 1000, p);
    if (open) {
      const o = document.createElement('span');
      o.className = `stop-open${/^shut/.test(open.kind) ? ' is-shut' : ''}`;
      o.textContent = open.text;
      btn.append(o);
    }
    if (left != null && p.ahead / 1000 > left) {
      const far = document.createElement('span');
      far.className = 'stop-far';
      far.textContent = t('stopFar');
      btn.append(far);
    }
    halalMark(btn, p, list.on);
    btn.addEventListener('click', () => pickStop(p));
    li.append(btn);
    return li;
  }), ...halalMoreRow(list, () => { S.stopsShown = ''; renderStopResults(route, fromS); }));
  mapView?.setPins(list.shown.map((p) => ({ ...p, label: p.name })), pickStop);
}

function closeStopsPanel() {
  S.stopsCtrl?.abort();
  mapView?.setPins([], pickStop);
  S.sightPinned = false;
  const route = S.routes[S.selected];
  if (S.view === 'preview' && route && S.sights?.state === 'done') renderPlanSights(route);
}

function pickStop(place) {
  history.back();
  addStop(place);
}

// Keep stops in the order you'll reach them.
function addStop(place) {
  const route = tripRoute();
  const fromS = tripFromS();
  const where = route ? placeOnRoute(route, place, fromS) : null;
  const stop = {
    id: place.id,
    name: place.name,
    detail: place.detail || '',
    lat: place.lat,
    lng: place.lng,
    category: place.category || null,
    along: where ? where.along : Infinity,
  };
  S.stops.push(stop);
  S.stops.sort((a, b) => a.along - b.along);
  mapView?.setStopPins(stopPins());
  if (S.sim) {
    S.simPlan.stops.push(stop);
    S.simPlan.changed = true;
  }
  if (S.view === 'nav') {
    S.lastReroute = 0;
    reroute(S.fix, { added: true });
    saveTrip();
  } else {
    loadRoutes();
  }
}

/* ---------- Guidance ---------- */

function beginTrip({ simulate }) {
  if (!load('safetySeen', false)) {
    $('safety').hidden = false;
    S.pendingSimulate = simulate;
    $('safety-ok').focus();
    return;
  }
  voice.unlockVoice();
  S.route = S.routes[S.selected];
  startGuidance({ simulate });
}

function saveTrip() {
  if (S.sim) return;
  save('trip', { dest: S.dest, parkAt: S.parkAt || null, stops: S.stops, mode: S.mode, avoidTolls: S.avoidTolls, at: Date.now() });
}

function startGuidance({ simulate }) {
  // Still waiting on what's along the routes: not needed once you're driving.
  if (S.along?.state === 'loading') {
    S.alongCtrl?.abort();
    clearTimeout(S.alongTimer);
    S.along = null;
  } else if (S.along?.features === 'loading') {
    // The lights are looked for along this one route instead, below.
    S.alongCtrl?.abort();
  }
  S.guidance = new Guidance(S.route, { walking: S.mode === 'walk', newDriver: newDriver() });
  S.greeted = false;
  roadwaysFor(S.route);
  loadCorners(S.route);
  loadTour(S.route);
  S.tripStops = [];
  S.tourTold = new Set();
  S.tourNames = [];
  watchHaze();
  watchBorders();
  // Driving time carries on into the next trip unless there was a proper rest.
  const before = load('driveTime', null);
  const carried = !simulate && before && Date.now() - before.at < RESTED_MS ? before.ms : 0;
  S.watch = new DriveWatch({ driving: carried });
  S.driveTimeSavedAt = 0;
  S.moment = null;
  S.lines = new Map();
  S.preparedFor = null;
  $('arrival-quip').textContent = '';
  S.carDirty = true;
  motion.setRoute(S.route);
  startScene(S.route);
  S.pace = new FramePace();
  S.lastState = null;
  S.lastTrimS = null;
  S.following = true;
  S.rerouting = false;
  S.rerouteFailed = false;
  S.wayBack = null;
  S.rerouteGap = 12000;
  S.lastFixAt = Date.now();
  S.drivenKm = 0;
  S.tripKm = 0;
  S.tripStart = Date.now();
  S.tripStates = new Set();
  noteTripStates(S.route);
  // A crash noticed: in a car or on a motorbike, driving for real.
  // A passenger: someone else is driving, so none of this is theirs to keep.
  S.passenger = !!S.passenger && S.mode === 'car';
  S.passengerSaid = false;
  S.crashWatch = !simulate && !S.passenger && S.settings.crashDetect !== false && (S.mode === 'car' || S.mode === 'motorcycle') ? new CrashWatch() : null;
  listenMotion(!!S.crashWatch);
  if (!simulate && !S.passenger && S.settings.dashcam && (S.mode === 'car' || S.mode === 'motorcycle')) startDashcam();
  S.crawl = new CrawlClock();
  S.drive = S.passenger ? null : new DriveReport();
  $('btn-plates').hidden = !S.passenger;
  if (S.passenger) toast(t('passengerOn'), 5000);
  S.lastDrivenS = null;
  S.rangeSpoken = 0;
  S.lastSignKey = null;
  S.camerasSaid = new Set();
  S.cameraPool = [];
  S.cameras = [];
  S.averages = [];
  S.averagePool = [];
  S.averageEntry = null;
  S.cameraFetchedAt = 0;
  loadCameras(S.route);
  S.tollPool = [];
  S.tolls = [];
  S.tollFetchedAt = 0;
  loadTolls(S.route);
  // Lights, bumps and crossings: the plan already asked, so only ask if it hadn't.
  S.tripFrom = savedNear(S.fix);
  S.featuresSaid = new Set();
  S.bumpSaidAt = -Infinity;
  const planned = S.along?.state === 'ready' ? S.along.found : null;
  const plannedFeatures = !!planned && S.along.features === 'ready';
  S.featurePool = plannedFeatures ? planned.features : [];
  S.restPool = planned?.rests || [];
  S.tollsPaid = new Map();
  S.lastPlaza = null;
  S.unpriced = [];
  hideRest();
  S.featureFetchedAt = plannedFeatures ? Date.now() : 0;
  S.features = placeFeatures(S.route);
  S.stopWatch = simulate ? null : new StopWatch();
  S.tripSpots = [];
  if (!S.marks && togetherReady()) loadMarks(S.route);
  if (!plannedFeatures) loadFeatures(S.route);
  warnTng();
  // Traffic looked up while choosing the route needn't be asked for again yet.
  S.traffic = S.route.traffic?.from === 0 && !onFoot() ? S.route.traffic : null;
  S.trafficAt = S.traffic ? S.traffic.at : 0;
  S.trafficStopped = false;
  S.jamsSaid = new Set();
  S.faster = null;
  S.fasterDeclined = null;
  renderFaster();
  loadTraffic();
  S.limitAsks = 0;
  loadLimits(S.route);
  saveMapAhead(S.route);
  S.driveLog = !simulate && S.settings.keepDrive ? new DriveLog({ dest: S.dest, mode: S.mode, version: CONFIG.version }) : null;
  S.roadReports = [];
  S.roadPlaced = [];
  S.roadSaid = new Set();
  S.roadAsked = new Set();
  S.roadAt = 0;
  S.roadCtrl?.abort();
  S.roadCtrl = null;
  answerReport(null);
  $('report-alert').hidden = true;
  loadRoadReports();
  // In the Android app, location carries on with the screen off for the whole drive.
  if (!simulate && (inApp() || onCarScreen())) gps.useBackground(nativePlugin('BackgroundGeolocation'), t('bgMessage'));
  // A trip shared before Pintu was closed carries on when the trip does.
  if (!simulate && S.pendingShare) S.share = S.pendingShare;
  S.pendingShare = null;
  S.awayWarned = false;
  $('camera-alert').hidden = true;
  $('road-alert').hidden = true;
  $('junction').hidden = true;
  S.cam = { ...(mapView ? mapView.camera() : { zoom: 16, pitch: 0 }), lane: 0 };
  S.poseStale = true;
  mapView?.setStart(null);
  mapView?.showRoutes([S.route], 0);
  mapView?.setStopPins(stopPins());

  replaceHistory('nav');
  show('nav');
  $('btn-recenter').hidden = true;
  $('sign-then').hidden = true;
  $('lanes').hidden = true;
  $('refill').hidden = true;
  $('nav-strip').dataset.key = '';
  renderStrip($('nav-strip'), S.route, 0, true);
  clearEndArmed();
  renderChips();
  acquireWake();

  if (simulate) {
    S.realFix = S.fix;
    S.simStops = [...S.stops];
    // Ending a simulated drive comes back to this plan, ready to change or drive.
    S.simPlan = { dest: S.dest, parkAt: S.parkAt, start: S.start, stops: [...S.stops], routes: S.routes, selected: S.selected, changed: false };
    S.sim = new SimulatedDrive(S.route, receiveFix, { factor: S.settings.simSpeed });
    renderSimPanel();
    S.sim.start();
    remove('trip');
  } else {
    S.simPlan = null;
    renderSimPanel();
    saveTrip();
    const car = savedCar();
    if (car && !onFoot() && (!S.fix || haversine([S.fix.lng, S.fix.lat], [car.lng, car.lat]) < CAR_SAME_M)) forgetCar();
    if (S.fix) onNavFix({ ...S.fix, time: Date.now() }, performance.now());
  }
}

function onNavFix(fix, takenAt) {
  const st = S.guidance.update(fix);
  S.lastState = st;
  if (S.crashWatch && !S.sim && S.crashWatch.fix({ speed: fix.speed, time: fix.time ?? Date.now() })) startCrashCheck();

  const speed = fix.motionSpeed ?? fix.speed ?? 0;
  if (st.onRoute) motion.onRoute(st.s, speed, takenAt);
  else motion.offRoute(fix.lng, fix.lat, fix.heading, speed, takenAt);

  if (S.lastDrivenS != null && st.s > S.lastDrivenS) {
    const km = (st.s - S.lastDrivenS) / 1000;
    S.drivenKm += km;
    S.tripKm += km;
  }
  S.lastDrivenS = st.s;
  if (!S.sim) S.crawl?.add(fix.time ?? Date.now(), fix.speed);
  if (!S.sim && !onFoot()) S.drive?.add({ time: fix.time ?? Date.now(), speed: fix.speed, accuracy: fix.accuracy, limit: limitHere(st) });

  renderSign(st);
  renderEta(st);
  renderCar();
  renderRoadNow(st);
  renderSpeed(fix, st);
  renderNavHeight(st);
  updateScene(st, fix);
  renderNavRange(st);
  keepWeatherFresh(st);
  renderChips();
  renderStrip($('nav-strip'), S.route, st.s, true);
  if (S.overlay === 'hudmode') renderHud(st, fix);

  // Two things due at once, like a stop and the next turn, are said as one line.
  S.gathering = [];
  // A passenger hears only that they're nearly there, and then there.
  for (const p of st.prompts) if (!S.passenger) say(p); else if (p.kind === 'arrive' || p.kind === 'stop') say({ ...p, passenger: true });
  if (S.passenger) passengerNear(st);
  renderCamera(st, fix);
  renderRoadFeature(st, fix);
  renderRoadSigns(st);
  renderTurnArrow(st);
  notePaidTolls(st);
  noteStop(st, fix);
  renderRoadReport(st, fix);
  if (Date.now() - (S.roadAt || 0) > REPORTS_EVERY_MS) loadRoadReports();
  if (Date.now() - (S.trafficAt || 0) > TRAFFIC_EVERY_MS * (roaming() ? 3 : 1) && !S.sim) loadTraffic();
  renderJam(st);
  flushSpeech();
  if (!st.prompts.length) sayWeather(st);
  if (!st.prompts.length) sayFog(st);
  if (!st.prompts.length) saySnow(st);
  if (!st.prompts.length) sayUnlit(st, fix);
  if (!st.prompts.length) sayJumaat(st);
  if (!st.prompts.length) sayFuelGap(st);
  if (!st.prompts.length) sayTour(st);
  if (!st.prompts.length) sayHaze(st);
  if (!st.prompts.length) sayBorder(st);
  if (!st.prompts.length) saySide(st);
  if (!st.prompts.length) sayFill(st);
  checkShelter(st, fix);
  checkPickup(st);
  checkWrongWay(st, fix);
  checkLights(st, fix);
  noteKnown(st, fix);
  watchDrive(fix, st);
  prepareAhead(st, fix);
  if (st.stopReached != null) onStopReached();

  if (st.arrived) { finishTrip(); return; }
  if (st.offRoute) {
    if (S.rerouteFailed) showWayBack(fix);
    reroute(fix);
  } else if (S.rerouteFailed) {
    // Back on the route found with no signal: said, and on as before.
    if (S.wayBack?.said) speakText(t('wayBackOn'));
    S.rerouteFailed = false;
    S.wayBack = null;
    S.rerouteGap = 12000;
    renderChips();
  }
}

// Off the route with no new one to be had (no signal): which way the planned
// route is and how far, on the chip, and said once: "Tiada isyarat untuk
// laluan baharu. Laluan asal 400 meter di sebelah kiri." See back-to-route.js.
function showWayBack(fix) {
  const back = wayBack(S.route, fix, S.lastDrivenS ?? 0);
  if (!back) return;
  const said = S.wayBack?.said || false;
  S.wayBack = { ...back, said };
  if (!said && back.distance >= 40) {
    S.wayBack.said = true;
    const where = back.side ? t(`wayBack_${back.side}`) : t('wayBackPoint', { dir: t(`dir${back.point}`) });
    speakText(t('wayBackSay', { distance: sayDistance(back.distance, getLang()), where }));
  }
  renderChips();
}

function say(prompt) {
  // Too quick to talk over, except to say you've arrived.
  if (S.sim && S.sim.factor >= SIM_FAST && prompt.kind !== 'arrive') return;
  if (S.settings.voiceLevel === 'turns' && !TURNS_ONLY.has(prompt.kind)) return;
  // A turn on a road you know, on a drive you make often: no need to say it.
  if (quietHere(prompt)) return;
  const lang = getLang();
  const who = S.settings.voiceCharacter;
  const base = speech(prompt, S.route.maneuvers, lang);
  if (!base) return;
  if (prompt.kind === 'arrive') {
    const quip = pick(who, 'arrive', lang);
    $('arrival-quip').textContent = plainSpeech(quip);
    // After a real drive, before anyone locks up: the back seat.
    const back = backSeatDue() ? ` [plain]${t('backSeatSay')}` : '';
    speakText(`${quip ? `${base} ${quip}` : base}${back}`, { wait: voice.WAIT_JOKE_MS, passenger: prompt.passenger });
    return;
  }
  let text = lineFor(prompt.kind, prompt.index, base);
  let wait = prompt.kind === 'now' ? voice.WAIT_TURN_MS : voice.WAIT_NORMAL_MS;
  // Once, at the start of a trip, and the instruction still follows at once.
  if (prompt.kind === 'intro' && !S.greeted) {
    S.greeted = true;
    const hello = pick(who, 'start', lang);
    if (hello) text = `${hello} [plain]${text}`;
    wait = voice.WAIT_GREETING_MS;
  }
  speakText(text, { wait, passenger: prompt.passenger });
}

// The same words whether they were fetched early or are said on the spot.
function lineFor(kind, index, base) {
  const who = S.settings.voiceCharacter;
  const key = `${who}|${kind}|${index}|${base}`;
  S.lines ??= new Map();
  if (!S.lines.has(key)) S.lines.set(key, dress(who, kind, base, getLang()));
  return S.lines.get(key);
}

// Directions to come, fetched while there's time so they're on the phone when needed.
function prepareAhead(st, fix) {
  if (voice.humanVoice() !== 'on' || S.settings.muted || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const mark = `${S.route.id}:${st.nextIndex}:${S.settings.voiceCharacter}`;
  if (S.preparedFor === mark) return;
  S.preparedFor = mark;
  const lang = getLang();
  for (const prompt of S.guidance.upcoming(fix.speed, 3)) {
    if (S.settings.voiceLevel === 'turns' && !TURNS_ONLY.has(prompt.kind)) continue;
    const base = speech(prompt, S.route.maneuvers, lang);
    if (base) voice.prepare(lineFor(prompt.kind, prompt.index, base));
  }
}

function flushSpeech() {
  const lines = S.gathering;
  S.gathering = null;
  if (!lines?.length) return;
  speakText(lines.map((l) => l.text).join(' [plain]'), { wait: Math.min(...lines.map((l) => l.options?.wait ?? voice.WAIT_NORMAL_MS)), passenger: lines.every((l) => l.options?.passenger) });
}

function speakText(text, options) {
  if (S.simScrub) return;
  // A passenger hears only that they're nearly there.
  if (S.passenger && S.view === 'nav' && !options?.passenger) return;
  if (S.gathering) {
    S.gathering.push({ text, options });
    return;
  }
  voice.speak(text, options);
  $('speak-live').textContent = plainSpeech(text);
  if (S.fixTime != null) S.watch?.heard(S.fixTime);
}

/* ---------- What a character makes of the drive ---------- */

const SPEED_MOMENT = /^overspeed/;

function watchDrive(fix, st) {
  S.fixTime = fix.time;
  if (!S.watch || onFoot() || S.simScrub || S.passenger) return;
  const limit = currentLimit(st);
  const road = S.route.maneuvers[st.currentIndex];
  const roadKmh = limit ?? (road?.time > 0 ? (road.length / road.time) * 3600 : null);
  const moments = S.watch.update({
    time: fix.time,
    kmh: fix.speed == null ? null : fix.speed * 3.6,
    limit,
    roadKmh,
    nearTurn: st.distanceToNext < 120,
    nearEnd: st.remainingDistance < 300,
    clearAhead: st.distanceToNext,
  });
  if (!S.sim && Date.now() - S.driveTimeSavedAt > DRIVE_TIME_SAVE_MS) saveDriveTime();
  if (moments.includes('longDrive')) offerRest(st);
  for (const key of moments) {
    // A word about speed matters more than a remark about the view.
    if (!S.moment || SPEED_MOMENT.test(key) || !SPEED_MOMENT.test(S.moment.key)) S.moment = { key, time: fix.time, limit };
  }
  sayMoment(st, fix);
}

function saveDriveTime() {
  if (!S.watch || S.sim) return;
  S.driveTimeSavedAt = Date.now();
  save('driveTime', { ms: S.watch.driving, at: Date.now() });
}

function sayMoment(st, fix) {
  const m = S.moment;
  if (!m) return;
  if (fix.time - m.time > MOMENT_KEEP_MS || S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) {
    S.moment = null;
    return;
  }
  // Directions come first. A remark waits until nothing is being said.
  if (st.prompts.length || st.arrived || st.distanceToNext < 60 || voice.busy()) return;
  S.moment = null;
  const text = momentLine(m.key, m.limit);
  if (text) speakText(text, { wait: voice.WAIT_JOKE_MS });
}

function momentLine(key, limit) {
  const who = S.settings.voiceCharacter;
  const lang = getLang();
  if (SPEED_MOMENT.test(key)) return dress(who, key, t('overspeedSay', { limit }), lang, { vars: { limit } });
  if (key !== 'longDrive') return dress(who, key, '', lang);
  const line = dress(who, key, t('restSay'), lang);
  const at = S.restTarget, s = S.lastState?.s ?? 0;
  return at && at.along > s ? `${line} ${t('restNext', { name: restName(at), distance: sayDistance(at.along - s, lang) })}` : line;
}

function onStopReached() {
  const stop = S.stops.shift();
  if (stop && !S.sim) (S.tripStops ??= []).push({ name: stop.name, at: Date.now() });
  mapView?.setStopPins(stopPins());
  saveTrip();
  if (stop && (stop.category === 'fuel' || stop.category === 'ev') && vehicle()?.range) {
    $('refill-text').textContent = t(stop.category === 'ev' ? 'refillAskEv' : 'refillAskFuel');
    $('refill').hidden = false;
  }
}

function renderSign(st) {
  const next = st.next;
  const d = describe(next, getLang());
  const sign = $('sign');
  // Green on expressways, blue on every other road, as on the real signs.
  sign.classList.toggle('blue', !(next.highway || next.toll));
  const key = `${st.nextIndex}:${getLang()}:${S.route.id}`;
  if (S.lastSignKey !== key) {
    S.lastSignKey = key;
    $('sign-icon').innerHTML = turnIcon(next);
    $('sign-action').textContent = d.action;
    $('sign-road').textContent = d.road;
    $('sign-ref').textContent = d.ref;
    $('sign-ref').hidden = !d.ref;
    $('sign-toward').textContent = d.toward ? t('towardSign', { to: d.toward }) : '';
    $('sign-toward').hidden = !d.toward;
    sign.classList.remove('swap');
    void sign.offsetWidth;
    sign.classList.add('swap');
  }
  $('sign-distance').textContent = fmtDistance(st.distanceToNext);
  showLockTurn(st, d);

  const then = $('sign-then');
  then.hidden = !st.then;
  if (st.then) $('then-icon').innerHTML = turnIcon(st.then);

  renderLanes(st);
  renderJunction(st);
}

// A picture of the exit or fork, so you know which way to go before you're there.
function renderJunction(st) {
  const box = $('junction');
  const next = st.next;
  const j = onFoot() ? null : junctionFor(next);
  const range = next.highway || next.toll ? JUNCTION_RANGE.highway : JUNCTION_RANGE.road;
  if (!j || st.distanceToNext > range) {
    box.hidden = true;
    box.dataset.key = '';
    return;
  }
  box.hidden = false;
  const key = `${st.nextIndex}:${S.route.id}:${getLang()}`;
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.className = `junction take-${j.take}`;
    $('junction-pic').innerHTML = junctionSvg(j);
    $('junction-exit').textContent = j.exitNo ? `${t('exitWord')} ${j.exitNo}` : '';
    const where = [j.branch, j.toward].filter(Boolean).join(' · ') || describe(next, getLang()).road;
    $('junction-to').textContent = where;
    $('junction-board').hidden = !where && !j.exitNo;
  }
  $('junction-fill').style.width = `${Math.round(clamp(1 - st.distanceToNext / range, 0, 1) * 100)}%`;
}

// The lanes to show for the next turn, once it's close enough to matter.
function lanesNow(st) {
  const lanes = laneView(st.next?.lanes);
  const range = st.next?.highway || st.next?.toll ? LANE_RANGE_HIGHWAY : LANE_RANGE_ROAD;
  return lanes && st.distanceToNext <= range ? lanes : null;
}

function fillLanes(box, lanes) {
  const key = JSON.stringify(lanes);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...lanes.map((l) => {
    const el = document.createElement('div');
    el.className = `lane ${l.state}`;
    el.innerHTML = laneIcon(l.direction, l.others);
    return el;
  }));
}

function renderLanes(st) {
  const lanes = lanesNow(st);
  const box = $('lanes');
  const showLanes = !!lanes;
  box.hidden = !showLanes;
  if (!showLanes) { box.dataset.key = ''; return; }
  fillLanes(box, lanes);
}

// Time still to go, with whatever the traffic ahead adds.
function timeLeft(st) {
  return st.remainingTime + (st.onRoute && S.settings.traffic ? delayAhead(S.traffic, st.s) : 0);
}

// When you'll get there, big, then how long and how far.
function renderEta(st) {
  const lang = getLang();
  const left = timeLeft(st);
  const at = Date.now() + left * 1000;
  // On the clocks where you're going, if they're not this phone's.
  const there = clockThere(S.dest, at);
  const clock = fmtClock(new Date(at), lang, there?.zone);
  $('eta-clock').textContent = clock;
  $('eta-clock').setAttribute('aria-label', t('arriveOnly', { clock: there ? `${clock} ${t('timeThere', { country: countryName(S.dest.country) })}` : clock }));
  $('eta-rest').textContent = `${there ? `${t('timeThere', { country: countryName(S.dest.country) })} · ` : ''}${fmtDuration(left, lang)} · ${fmtDistance(st.remainingDistance)}`;
}

// The name of the road you're on, at the foot of the map.
function renderRoadNow(st) {
  const box = $('road-now');
  const m = st.onRoute && !onFoot() ? S.route?.maneuvers[st.currentIndex] : null;
  const { name, ref } = m ? roadNames(m) : { name: '', ref: '' };
  const show = !!(name || ref) && S.overlay !== 'hudmode';
  box.hidden = !show;
  if (!show) return;
  $('road-now-name').textContent = name || ref;
  $('road-now-ref').textContent = name ? ref : '';
  $('road-now-ref').hidden = !(name && ref);
}

// The arrow painted on the road at the next turn, once it's close.
function renderTurnArrow(st) {
  const pick = st && S.view === 'nav' && !onFoot() ? arrowFor(S.route, st) : null;
  const key = pick ? `${S.route.id}|${pick.index}` : '';
  if (key === S.turnKey) return;
  S.turnKey = key;
  mapView?.setTurnArrow(pick ? turnArrow(S.route, pick.at) : null);
}

// Lights, humps and crossings standing on the road ahead, the next few.
const SIGNS_AHEAD_M = 900;
const SIGNS_MAX = 10;
function renderRoadSigns(st) {
  const on = S.view === 'nav' && S.settings.roadWarnings && st.onRoute && !onFoot();
  // Schools aren't stood on the road: they're said, at school times.
  const list = on ? (S.features || []).filter((f) => f.kind !== 'school' && f.along > st.s - 15 && f.along < st.s + SIGNS_AHEAD_M).slice(0, SIGNS_MAX) : [];
  const key = list.map((f) => f.id).join('|');
  if (key === S.signsKey) return;
  S.signsKey = key;
  mapView?.setRoadSigns(list);
}

function currentLimit(st) {
  if (!S.settings.speedLimit) return null;
  return limitHere(st);
}

// The speed limit where you are, if it's known, shown or not.
function limitHere(st) {
  if (onFoot() || !st?.onRoute) return null;
  return limitAt(S.laneFetch?.limits, st.s) ?? limitAt(S.ttLimits, st.s);
}

// How the drive went, for the arrival screen and the trip's line: only a real
// drive long enough to say anything about.
function driveReport() {
  if (S.sim || onFoot() || !S.drive || !(S.tripKm >= REPORT_MIN_KM)) return null;
  return S.drive.result;
}

function renderDriveReport(report) {
  const box = $('arrival-report');
  box.hidden = !report;
  if (!report) return;
  const lang = getLang();
  const parts = [];
  if (report.brakes) parts.push(t(report.brakes === 1 ? 'reportBrakeOne' : 'reportBrakes', { n: report.brakes }));
  if (report.starts) parts.push(t(report.starts === 1 ? 'reportStartOne' : 'reportStarts', { n: report.starts }));
  if (!report.brakes && !report.starts) parts.push(t('reportSmooth'));
  if (report.limitedS < 60) parts.push(t('reportNoLimit'));
  else parts.push(report.overS >= 30 ? t('reportOver', { time: fmtDuration(Math.round(report.overS / 60) * 60 || 60, lang) }) : t('reportWithin'));
  parts.push(t('reportTop', { kmh: report.topKmh }));
  $('arrival-report-title').textContent = t('reportTitle', { score: report.score });
  $('arrival-report-text').textContent = parts.join(' · ');
}

function renderSpeed(fix, st) {
  const known = fix.speed != null && !onFoot();
  $('speed').hidden = !known;
  // In miles an hour where the signs are (Britain, the US): see countries.js.
  const mph = usesMph(S.country);
  if (known) $('speed-value').textContent = String(Math.round(mph ? (fix.speed * 3.6) / KMH_PER_MPH : fix.speed * 3.6));
  $('speed-unit').textContent = mph ? 'mph' : t('speedUnit');

  const limit = currentLimit(st);
  const sign = $('speed-limit');
  sign.hidden = !limit;
  if (limit) {
    sign.textContent = String(shownLimit(limit));
    sign.setAttribute('aria-label', t('limitAria', { limit: shownLimit(limit) }));
  }
  const over = known && limit && fix.speed * 3.6 > limit + OVER_BY_KMH;
  $('speed').classList.toggle('is-over', !!over);
  renderLimitDrop(fix, st, limit);
}

// A lower limit coming up: beside the sign, and said once if you're faster
// than it. See limit-ahead.js.
function renderLimitDrop(fix, st, limit) {
  const box = $('limit-next');
  const drop = limit ? lowerLimitAhead((s) => limitHere({ ...st, s }), st.s, fix.speed ?? 0) : null;
  box.hidden = !drop;
  if (!drop) return;
  const shown = shownLimit(drop.limit);
  const distance = fmtDistance(Math.max(drop.ahead, 10));
  $('limit-next-sign').textContent = String(shown);
  $('limit-next-distance').textContent = distance;
  box.setAttribute('aria-label', t('limitDropAria', { limit: shown, distance }));
  const key = `drop:${S.route?.id}:${Math.round(drop.at / 50)}`;
  if (S.featuresSaid.has(key) || !worthSaying(drop, (fix.speed ?? 0) * 3.6)) return;
  if (!st.prompts.length && voice.busy() && drop.ahead > 120) return;
  S.featuresSaid.add(key);
  if (S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  speakText(t('limitDropSay', { limit: `${shown}${usesMph(S.country) ? ' mph' : ''}`, distance: sayDistance(drop.ahead, getLang()) }), { wait: voice.WAIT_TURN_MS });
}

/* ---------- Speed cameras ---------- */

// Cameras or toll booths near the route, from the copy kept with the app, and
// for any part of it abroad (where the copy doesn't reach) from the map server.
async function fromData(route, kind) {
  const found = await findAlong([route], { tolls: kind === 'tolls', cameras: kind === 'cameras', rests: false });
  return found[kind];
}

function loadCameras(route) {
  S.cameraCtrl?.abort();
  if (!S.settings.speedCameras || onFoot()) return;
  const ctrl = new AbortController();
  S.cameraCtrl = ctrl;
  S.cameraFetchedAt = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  const cameras = fromData(route, 'cameras').catch(() => fetchCameras(route, { signal: ctrl.signal }));
  Promise.all([cameras, routeCountries(route)]).then(([found]) => {
    if (S.route === route) loadAverages(route);
    S.cameraPool = found;
    if (S.view === 'nav' && S.route) S.cameras = placeCameras(S.route);
    renderMapCameras();
  }).catch(() => { /* none known is the same as none mapped: nothing to warn about */ })
    .finally(() => clearTimeout(timer));
}

/* ---------- Live traffic, from TomTom ---------- */

function loadTraffic() {
  if (!S.settings.traffic || S.trafficStopped || S.noTrafficKey || onFoot() || !S.route || S.trafficCtrl) return;
  const route = S.route;
  const from = S.lastState?.onRoute ? S.lastState.s : 0;
  const ctrl = new AbortController();
  S.trafficCtrl = ctrl;
  S.trafficAt = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  // A quicker way is looked for only on a straight trip to one place.
  const better = !S.sim && !onFoot() && !S.stops.length;
  fetchTraffic(route, from, { better, signal: ctrl.signal }).then((traffic) => {
    if (S.route !== route) return;
    S.traffic = traffic;
    considerFaster();
  }).catch((e) => {
    // No key, or a key TomTom won't take: stop asking for this trip.
    if (e?.kind === 'no key' || e?.kind === 'key refused' || e?.kind === 'daily limit') S.trafficStopped = true;
  }).finally(() => {
    clearTimeout(timer);
    if (S.trafficCtrl === ctrl) S.trafficCtrl = null;
  });
}

const FASTER_OFFER_MS = 30000;

async function considerFaster() {
  const traffic = S.traffic;
  const saving = fasterSaving(traffic);
  if (!saving || S.faster || S.fasterBusy || !S.fix) return;
  // Said no already: only ask again if it's become clearly better still.
  if (S.fasterDeclined != null && saving < S.fasterDeclined + 300) return;
  const through = throughPoints(traffic.better.path);
  if (!through.length) return;
  S.fasterBusy = true;
  try {
    const fix = S.fix;
    const [route] = await fetchRoutes({
      from: fix, to: routeEnd(), through, mode: S.mode, avoidTolls: S.avoidTolls, hiking: hiking(), ...walkOptions(fix), calm: newDriver(), exclude: avoidPoints(), scenic: S.scenic,
      heading: (fix.speed ?? 0) > 3 ? fix.heading : null,
    });
    if (S.view !== 'nav' || S.traffic !== traffic) return;
    // It should follow TomTom's roads: about as long, not a detour of its own.
    const expected = traffic.better.length;
    if (expected && Math.abs(route.length - expected) > Math.max(1500, expected * 0.12)) return;
    S.faster = { route, saving };
    S.driveLog?.event('quicker way offered');
    renderFaster();
    clearTimeout(S.fasterTimer);
    S.fasterTimer = setTimeout(() => dismissFaster(), FASTER_OFFER_MS);
    if (S.settings.voiceLevel === 'full') speakText(t('fasterSay', { time: sayDuration(saving, getLang()) }), { wait: voice.WAIT_NORMAL_MS });
  } catch { /* stay on the current route */ } finally {
    S.fasterBusy = false;
  }
}

function renderFaster() {
  const box = $('faster');
  box.hidden = !S.faster;
  if (!S.faster) return;
  const lang = getLang();
  $('faster-title').textContent = t('fasterTitle', { time: fmtDuration(S.faster.saving, lang) });
  const via = S.faster.route.via?.length ? t('via', { road: S.faster.route.via.slice(0, 2).join(', ') }) : '';
  $('faster-detail').textContent = via;
  $('faster-detail').hidden = !via;
}

function dismissFaster() {
  clearTimeout(S.fasterTimer);
  S.faster = null;
  renderFaster();
}

function acceptFaster() {
  const offer = S.faster;
  if (!offer) return;
  dismissFaster();
  S.driveLog?.event('quicker way taken');
  useRoute(offer.route);
  toast(t('fasterTaken', { time: fmtDuration(offer.saving, getLang()) }));
}

function declineFaster() {
  if (S.faster) S.fasterDeclined = S.faster.saving;
  dismissFaster();
}

/* ---------- Speed limits from TomTom ---------- */

// OpenStreetMap's limits come first where they're mapped; TomTom fills the gaps.
function loadLimits(route) {
  S.limitsCtrl?.abort();
  S.ttLimits = [];
  if (!CONFIG.server || onFoot() || !S.settings.speedLimit || (S.limitAsks || 0) >= 3) return;
  S.limitAsks = (S.limitAsks || 0) + 1;
  const ctrl = new AbortController();
  S.limitsCtrl = ctrl;
  fetchLimits(route, { signal: ctrl.signal }).then((limits) => {
    if (S.route === route) S.ttLimits = limits;
  }).catch(() => { /* only OpenStreetMap's, then */ });
}

function jamWords(near, lang) {
  return { kind: t(`jam_${near.jam.kind}`), distance: fmtDistance(Math.max(near.ahead, 10)), time: fmtDuration(near.delay, lang) };
}

function renderJam(st) {
  const box = $('jam-alert');
  const near = S.settings.traffic && st.onRoute && !onFoot() ? jamAhead(S.traffic, st.s) : null;
  box.hidden = !near;
  if (!near) return;
  const lang = getLang();
  const words = jamWords(near, lang);
  const closed = near.jam.kind === 'ROAD_CLOSURE';
  box.dataset.kind = near.jam.kind;
  $('jam-icon').innerHTML = UI[JAM_ICONS[near.jam.kind]];
  $('jam-distance').textContent = near.inside ? t('jamLeft', { distance: fmtDistance(Math.max(near.left, 10)) }) : words.distance;
  $('jam-delay').hidden = closed || near.delay < 60;
  box.classList.toggle('is-dark-ink', near.jam.kind === 'BREAKDOWN' || near.jam.kind === 'HAZARD');
  $('jam-delay').textContent = t('jamDelay', { time: words.time });
  box.setAttribute('aria-label', t(near.inside ? 'jamAriaIn' : 'jamAria', { ...words, distance: near.inside ? fmtDistance(near.left) : words.distance }));
  const id = `${Math.round(near.jam.start / 50)}`;
  if (near.inside || near.ahead > JAM_SAY_M || S.jamsSaid.has(id)) return;
  if (!st.prompts.length && voice.busy()) return;
  S.jamsSaid.add(id);
  if (S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const say = { kind: words.kind, distance: sayDistance(near.ahead, lang), time: sayDuration(near.delay, lang) };
  const plain = closed || near.delay < 60;
  speakText(t(plain ? 'jamSayPlain' : 'jamSay', say), { wait: voice.WAIT_TURN_MS });
}

/* ---------- Toll plazas, for the HUD ---------- */

function loadTolls(route) {
  S.tollCtrl?.abort();
  if (onFoot() || !route.hasToll) return;
  const ctrl = new AbortController();
  S.tollCtrl = ctrl;
  S.tollFetchedAt = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  fromData(route, 'tolls').catch(() => fetchTolls(route, { signal: ctrl.signal })).then((found) => {
    S.tollPool = found;
    if (S.view === 'nav' && S.route) S.tolls = tollsOnRoute(S.route, found);
  }).catch(() => { /* the HUD just won't mention plazas */ })
    .finally(() => clearTimeout(timer));
}

function renderCamera(st, fix) {
  const box = $('camera-alert');
  const on = S.settings.speedCameras && st.onRoute && !onFoot();
  const near = on ? cameraAhead(S.cameras, st.s, fix.speed ?? 0) : null;
  // An average speed check you're in or coming to, unless a camera is right ahead.
  const avg = on ? averageAhead(S.averages, st.s, alertDistance(fix.speed ?? 0)) : null;
  if (avg && !(near && near.ahead < 300 && !avg.inside)) { renderAverage(st, fix, avg); return; }
  if (!avg) S.averageEntry = null;
  box.hidden = !near;
  box.classList.remove('is-average', 'is-over');
  if (!near) return;
  S.cameraNear = near.camera;
  const lang = getLang();
  const zone = !!near.camera.zone;
  box.classList.toggle('is-zone', zone);
  $('camera-icon').innerHTML = zone ? UI.hazard : UI.camera;
  const limit = zone ? currentLimit(st) : near.camera.limit ?? currentLimit(st);
  // A danger zone: how far it goes on once you're in it, never where a camera is.
  const inZone = zone && near.ahead <= 0;
  const distance = fmtDistance(Math.max(inZone ? near.camera.end - st.s : near.ahead, 10));
  $('camera-distance').textContent = zone ? t(inZone ? 'zoneFor' : 'zoneIn', { distance }) : distance;
  box.setAttribute('aria-label', t(zone ? (inZone ? 'zoneForAria' : 'zoneInAria') : 'cameraAria', { distance }));
  $('camera-limit').hidden = !limit;
  $('camera-limit').textContent = limit ? String(shownLimit(limit)) : '';
  if (S.camerasSaid.has(near.camera.id)) return;
  // Already in a danger zone (a drive that starts in one): shown, not said.
  if (zone && near.ahead <= 0) { S.camerasSaid.add(near.camera.id); return; }
  // Not over a direction that's being said, unless it's nearly too late.
  if (!st.prompts.length && voice.busy() && near.ahead > 150) return;
  S.camerasSaid.add(near.camera.id);
  if (S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const words = { distance: sayDistance(near.ahead, lang), length: sayDistance(near.camera.length || 0, lang), limit: limit ? `${shownLimit(limit)}${usesMph(S.country) ? ' mph' : ''}` : '' };
  const say = zone ? (limit ? 'zoneSayLimit' : 'zoneSay') : (limit ? 'cameraSayLimit' : 'cameraSay');
  speakText(t(say, words), { wait: voice.WAIT_TURN_MS });
}

// An average speed check (average-speed.js): how far it goes on, and your
// average since it started, against the limit.
function renderAverage(st, fix, avg) {
  const box = $('camera-alert');
  const z = avg.zone;
  box.hidden = false;
  box.classList.add('is-average');
  box.classList.remove('is-zone');
  S.cameraNear = null;
  $('camera-icon').innerHTML = UI.camera;
  const limit = z.limit ?? currentLimit(st);
  const now = fix.time ?? Date.now();
  if (avg.inside && S.averageEntry?.id !== z.id) S.averageEntry = { id: z.id, s: Math.max(z.fromS, st.s), t: now };
  const mean = avg.inside ? averageSoFar(S.averageEntry, st.s, now) : null;
  const distance = fmtDistance(Math.max(avg.inside ? avg.left : avg.ahead, 10));
  const length = fmtDistance(z.length);
  $('camera-distance').textContent = avg.inside
    ? (mean ? t('averageNow', { speed: shownLimit(Math.round(mean)), distance }) : t('averageLeft', { distance }))
    : t('averageIn', { distance });
  box.classList.toggle('is-over', !!(mean && limit && mean > limit + 2));
  box.setAttribute('aria-label', avg.inside ? t('averageAriaIn', { distance }) : t('averageAria', { distance, length }));
  $('camera-limit').hidden = !limit;
  $('camera-limit').textContent = limit ? String(shownLimit(limit)) : '';
  const key = `avg:${z.id}`;
  if (S.camerasSaid.has(key)) return;
  if (!st.prompts.length && voice.busy() && avg.ahead > 150) return;
  S.camerasSaid.add(key);
  if (S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const lang = getLang();
  const words = { distance: sayDistance(Math.max(avg.ahead, 0), lang), length: sayDistance(z.length, lang), limit: limit ? `${shownLimit(limit)}${usesMph(S.country) ? ' mph' : ''}` : '' };
  speakText(t(limit ? 'averageSayLimit' : 'averageSay', words), { wait: voice.WAIT_TURN_MS });
}

// Average speed checks along the route, as the law where each is allows them.
function loadAverages(route) {
  if (!S.settings.speedCameras || onFoot()) return;
  overpassAlong(route, averageQuery, { padM: AVG_PAD_M }).then(({ elements }) => {
    if (S.view !== 'nav') return;
    S.averagePool = parseAverage(elements).filter((z) => !cameraLaw(countryNow(z.from.lng, z.from.lat) || S.country));
    if (S.route) S.averages = averageOnRoute(S.route, S.averagePool);
  }).catch(() => { /* none known: nothing to say */ });
}

/* ---------- Traffic lights, bumps and railway crossings ---------- */

const BUMP_SAY_KMH = 30;      // slower than this, you'll see it in time anyway
const BUMP_QUIET_M = 150;     // a row of bumps is said once
const ROAD_ICONS_AHEAD = { light: () => UI.signal, bump: () => UI.bump, rail: () => UI.railCross, school: () => UI.school, animal: (f) => (f?.animal === 'elephant' ? UI.elephant : UI.paw) };

// Lights, bumps, crossings and places to rest, for a route the plan didn't ask about.
function loadFeatures(route) {
  S.featureCtrl?.abort();
  if (onFoot()) return;
  const ctrl = new AbortController();
  S.featureCtrl = ctrl;
  S.featureFetchedAt = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  // R&Rs from the copy kept with the app; lights and bumps from a map server.
  findAlong([route], { signal: ctrl.signal, tolls: false, cameras: false, rests: true }).then((found) => {
    if (S.featureCtrl === ctrl) S.restPool = found.rests;
  }).catch(() => {});
  fetchAlong([route], { signal: ctrl.signal, waits: SLOW_WAITS, tolls: false, cameras: false, rests: false, features: true }).then((found) => {
    S.featurePool = found.features;
    if (S.view === 'nav' && S.route) S.features = placeFeatures(S.route);
  }).catch(() => { /* nothing known is nothing to warn about */ })
    .finally(() => clearTimeout(timer));
}

// Whether it's a time when children are arriving at or leaving school, in the
// state you're in (Kedah, Kelantan and Terengganu have Friday and Saturday off).
function schoolHours(fix) {
  const now = Date.now();
  if (!S.schoolState || now - S.schoolState.at > 5 * 60000) {
    S.schoolState = { at: now, name: stateOf(fix) };
  }
  // Not on a public holiday there, nor in the term break (see holidays.js).
  return schoolTime(now, S.schoolState.name) && !noSchool(holidays(), now, S.schoolState.name);
}

// The states, and the holidays, loaded the first time they're wanted.
function stateOf(p) {
  if (!S.statesList && !S.statesAsked) {
    S.statesAsked = true;
    loadStates().then((list) => { S.statesList = list; rerenderPlan(); }).catch(() => { S.statesAsked = false; });
  }
  if (!S.statesList || !p) return null;
  // Each place worked out once: a list out to 38 km asks about thousands, each time it's drawn.
  const key = `${Number(p.lng).toFixed(5)},${Number(p.lat).toFixed(5)}`;
  S.stateSeen ??= new Map();
  if (!S.stateSeen.has(key)) {
    if (S.stateSeen.size > 5000) S.stateSeen.clear();
    S.stateSeen.set(key, stateAt(S.statesList, p.lng, p.lat));
  }
  return S.stateSeen.get(key);
}
function holidays() {
  if (!S.holidays && !S.holidaysAsked) {
    S.holidaysAsked = true;
    loadHolidays().then((data) => { S.holidays = data; rerenderPlan(); }).catch(() => { S.holidaysAsked = false; });
  }
  return S.holidays || null;
}
function rerenderPlan() {
  const route = S.routes[S.selected];
  if (S.view === 'preview' && route && S.routeState === 'ready') { renderPlanHoliday(route); renderPlanOpen(route); renderPlanCountry(route); }
}

function renderRoadFeature(st, fix) {
  const box = $('road-alert');
  const on = S.settings.roadWarnings && st.onRoute && !onFoot();
  const near = on ? featureAhead(S.features, st.s, fix.speed ?? 0, { light: true, bump: true, rail: true, school: schoolHours(fix), animal: true }) : null;
  box.hidden = !near;
  if (!near) {
    if (on && !renderWildAhead(st, fix) && !renderBendAhead(st, fix) && !renderNarrowAhead(st) && !renderHillAhead(st)) renderSunAhead(st);
    return;
  }
  const { feature, ahead } = near;
  S.roadNear = feature;
  const lang = getLang();
  const distance = fmtDistance(Math.max(ahead, 10));
  box.dataset.kind = feature.kind;
  $('road-alert-icon').innerHTML = ROAD_ICONS_AHEAD[feature.kind](feature);
  $('road-alert-distance').textContent = distance;
  box.setAttribute('aria-label', feature.kind === 'animal' ? t('animalAria', { animal: animalName(feature.animal), distance }) : t(`roadAria_${feature.kind}`, { distance }));
  if (S.featuresSaid.has(feature.id)) return;
  if (!st.prompts.length && voice.busy() && ahead > 80) return;
  S.featuresSaid.add(feature.id);
  if (S.settings.voiceLevel !== 'full' || (S.sim && S.sim.factor >= SIM_FAST)) return;
  if (feature.kind === 'light' && !S.settings.sayLights) return;
  if (feature.kind === 'bump') {
    if ((fix.speed ?? 0) * 3.6 < BUMP_SAY_KMH || feature.along - S.bumpSaidAt < BUMP_QUIET_M) return;
    S.bumpSaidAt = feature.along;
  }
  const words = { distance: sayDistance(ahead, lang), animal: animalName(feature.animal) };
  speakText(t(feature.kind === 'animal' ? 'animalSay' : `roadSay_${feature.kind}`, words), { wait: voice.WAIT_TURN_MS });
}

// "Camels", "deer", or "animals" where the map doesn't say which.
const animalName = (a) => t(a ? `animal_${a}` : 'animal_any');

/* ---------- Fixing the map ---------- */

const placeFeatures = (route) => featuresOnRoute(route, markFeatures(S.featurePool || [], S.marks || []));
const placeCameras = (route) => toZones(camerasOnRoute(route, lawful(markCameras(S.cameraPool || [], S.marks || []))));

// Cameras as the law where each one is allows (camera-law.js): none where it
// doesn't, France's as danger zones.
const lawful = (cameras) => lawfulCameras(cameras, countryNow, S.country, { passenger: !!S.passenger }).kept;

// The countries each route goes through (world.js), asked once per route.
function routeCountries(route) {
  if (!route?.coords) return Promise.resolve([]);
  if (!S.routeCountries.has(route.id)) {
    S.routeCountries.set(route.id, countriesAlong(route).catch(() => []).then((list) => { route.countries = list; return list; }));
  }
  return S.routeCountries.get(route.id);
}
const MARK_ICONS = { light: () => UI.signal, bump: () => UI.bump, camera: () => UI.camera };

// For a drive started before the plan had asked.
function loadMarks(route) {
  fetchMarks(marksBox([route])).then((fixes) => {
    S.marks = fixes;
    if (S.view !== 'nav' || !S.route) return;
    S.features = placeFeatures(S.route);
    S.cameras = placeCameras(S.route);
    renderMapCameras();
  }).catch(() => { /* the map as it is, then */ });
}

function renderMarkKinds() {
  $('mark-title').textContent = t('markTitle');
  $('mark-kinds').replaceChildren(...MARK_KINDS.map((kind) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `report-kind mark-${kind}`;
    b.innerHTML = MARK_ICONS[kind]();
    const word = document.createElement('span');
    word.textContent = t(`mark_${kind}`);
    b.append(word);
    b.addEventListener('click', () => {
      S.afterBack = () => submitMark(kind, 'add', S.fix);
      history.back();
    });
    return b;
  }));
}

async function submitMark(kind, action, where, ref = null) {
  if (!where) { toast(t('roadNoFix')); return; }
  try {
    const r = await sendMark({ kind, action, fix: where, ref });
    S.marks = [...(S.marks || []), { id: r?.id ?? -1, kind, action, lng: where.lng, lat: where.lat, ref }];
    if (S.view === 'nav' && S.route) {
      S.features = placeFeatures(S.route);
      S.cameras = placeCameras(S.route);
      renderMapCameras();
    }
    toast(action === 'add' ? t('markSent', { kind: t(`mark_${kind}`) }) : t('markGoneSent'));
  } catch {
    toast(t('fareAskFailed'), 5000);
  }
}

// Tapping a warning: is it really not there?
function askNotHere(kind, thing) {
  if (!thing || !togetherReady() || !MARK_KINDS.includes(kind)) return;
  S.markAsk = { kind, thing };
  $('mark-ask-title').textContent = t(`markGone_${kind}`);
  $('mark-ask-yes').textContent = t('markGoneYes');
  $('mark-ask-no').textContent = t('markGoneNo');
  $('mark-ask').hidden = false;
  clearTimeout(S.markAskTimer);
  S.markAskTimer = setTimeout(() => { $('mark-ask').hidden = true; }, 15000);
}

function answerNotHere(gone) {
  $('mark-ask').hidden = true;
  clearTimeout(S.markAskTimer);
  const ask = S.markAsk;
  S.markAsk = null;
  if (!gone || !ask) return;
  const { kind, thing } = ask;
  const ref = /^(node|way|mark)\/\d+$/.test(thing.id || '') ? thing.id : null;
  submitMark(kind, 'gone', { lng: thing.lng, lat: thing.lat }, ref);
}

// Where a real drive stops like at a red light.
function noteStop(st, fix) {
  if (!S.stopWatch || !st.onRoute || onFoot()) return;
  if (st.s < 200 || st.remainingDistance < 200) return;
  const m = S.route.maneuvers[st.currentIndex];
  const stop = S.stopWatch.note({ time: fix.time, speed: fix.speed, lng: fix.lng, lat: fix.lat, road: m ? roadNames(m).name || roadNames(m).ref || '' : '' });
  if (!stop) return;
  save('lightSpots', rememberStop(load('lightSpots', []), stop));
  S.tripSpots.push(stop);
}

function renderLightAsk(drove) {
  const box = $('arrival-light');
  const known = markFeatures(S.featurePool || [], S.marks || []).filter((f) => f.kind === 'light');
  const here = (spot) => (S.tripSpots || []).some((p) => haversine([p.lng, p.lat], [spot.lng, spot.lat]) <= 30);
  const ask = drove && togetherReady() ? lightsToAsk(load('lightSpots', []), known, here)[0] : null;
  S.lightAsk = ask || null;
  box.hidden = !ask;
  if (!ask) return;
  $('arrival-light-title').textContent = ask.road ? t('lightAskTitle', { road: ask.road }) : t('lightAskHere');
  $('arrival-light-text').textContent = t('lightAskText', { n: ask.days.length });
  $('arrival-light-yes').textContent = t('lightAskYes');
  $('arrival-light-no').textContent = t('lightAskNo');
}

function answerLight(yes) {
  const spot = S.lightAsk;
  S.lightAsk = null;
  $('arrival-light').hidden = true;
  if (!spot) return;
  save('lightSpots', settleSpot(load('lightSpots', []), spot));
  if (yes) submitMark('light', 'add', { lng: spot.lng, lat: spot.lat });
}

/* ---------- Time to rest ---------- */

const REST_OFFER_MS = 90000;
const restName = (r) => r.name || t(r.kind === 'rnr' ? 'nameRest' : 'nameLayby');

function offerRest(st) {
  if (onFoot() || !S.route) return;
  const lang = getLang();
  const target = nextRest(restsOnRoute(S.route, S.restPool || []), st.s);
  S.restTarget = target;
  $('rest-title').textContent = t('restTitle', { time: fmtDuration(Math.round(S.watch.driving / 60000) * 60, lang) });
  $('rest-detail').textContent = target
    ? t('restAt', { name: restName(target), distance: fmtDistance(target.along - st.s), clock: fmtClock(new Date(Date.now() + timeBetween(S.route, st.s, target.along) * 1000), lang) })
    : t('restAnywhere');
  $('rest-yes').textContent = t(target ? 'restStop' : 'restOk');
  $('rest-no').textContent = t('restLater');
  $('rest-no').hidden = !target;
  $('rest-offer').hidden = false;
  clearTimeout(S.restTimer);
  S.restTimer = setTimeout(hideRest, REST_OFFER_MS);
}

function hideRest() {
  clearTimeout(S.restTimer);
  $('rest-offer').hidden = true;
}

function takeRest() {
  const target = S.restTarget;
  hideRest();
  if (!target || S.view !== 'nav') return;
  addStop({ id: target.id, name: restName(target), lat: target.lat, lng: target.lng, category: 'rest' });
}

/* ---------- Rain ahead, on a motorbike: somewhere to wait it out ---------- */

const SHELTER_OFFER_MS = 90000;

function checkShelter(st, fix) {
  if (driveMode() !== 'motorcycle' || S.sim || !S.settings.weather || !S.route) return;
  watchShelter(fix);
  if (S.shelter?.taken || S.shelterLooking) return;
  const rain = rainAhead(st.s);
  if (!rain?.radar || rain.ahead > LOOK_M || rain.ahead < SOON_M) return;
  // Once for each patch of rain.
  const key = `${S.route.id}:${Math.round(rain.s / 3000)}`;
  if (S.shelterKey === key) return;
  S.shelterKey = key;
  findShelter(st.s, rain);
}

// Petrol stations along the way, and the R&Rs already known: the one to wait at.
async function findShelter(fromS, rain) {
  const route = S.route;
  S.shelterLooking = true;
  const rests = restsOnRoute(route, S.restPool || []).map((r) => ({ ...r, name: restName(r), shelter: 'rest' }));
  let fuel = [];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    fuel = await findAlongRoute(route, 'fuel', fromS, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
  } catch { /* the R&Rs, if any */ }
  S.shelterLooking = false;
  if (S.route !== route || S.view !== 'nav') return;
  const s = S.lastState?.s ?? fromS;
  const pick = pickShelter([...rests, ...fuel.map((p) => ({ ...p, shelter: 'fuel' }))], { s, rainS: rain.s, farSide: (along) => farSide(route, along) });
  offerShelter(pick, rain, s);
}

function offerShelter(pick, rain, s) {
  const lang = getLang();
  S.shelterPick = pick;
  $('shelter-title').textContent = rainLine(rain, Math.max(0, rain.s - s));
  if (pick) {
    const name = pick.name || t(pick.shelter === 'rest' ? 'nameRest' : 'shelterFuel');
    const clock = fmtClock(new Date(Date.now() + timeBetween(S.route, s, pick.along) * 1000), lang);
    $('shelter-detail').textContent = t('shelterAt', { name, distance: fmtDistance(pick.along - s), clock });
    $('shelter-yes').textContent = t('shelterStop');
    $('shelter-no').textContent = t('shelterNo');
    $('shelter-no').hidden = false;
    speakText(t('shelterSay', { name, distance: sayDistance(Math.max(200, pick.along - s), lang) }), { wait: voice.WAIT_JOKE_MS });
  } else {
    $('shelter-detail').textContent = t('shelterNone');
    $('shelter-yes').textContent = t('restOk');
    $('shelter-no').hidden = true;
  }
  $('shelter-offer').hidden = false;
  clearTimeout(S.shelterTimer);
  S.shelterTimer = setTimeout(hideShelter, SHELTER_OFFER_MS);
}

function hideShelter() {
  clearTimeout(S.shelterTimer);
  $('shelter-offer').hidden = true;
}

function takeShelter() {
  const pick = S.shelterPick;
  hideShelter();
  if (!pick || S.view !== 'nav') return;
  S.shelter = { place: pick, taken: true, waiting: false, since: 0, timer: null };
  addStop({ id: pick.id, name: pick.name || t(pick.shelter === 'rest' ? 'nameRest' : 'shelterFuel'), lat: pick.lat, lng: pick.lng, category: pick.shelter === 'rest' ? 'rest' : 'fuel' });
}

// Stopped there: watched until the rain has moved off. Ridden on: done.
function watchShelter(fix) {
  const sh = S.shelter;
  if (!sh?.taken || !fix) return;
  const away = haversine([fix.lng, fix.lat], [sh.place.lng, sh.place.lat]);
  if (!sh.waiting && away <= ARRIVED_M && (fix.speed ?? 0) < 1.5) {
    sh.waiting = true;
    sh.since = Date.now();
    toast(t('shelterWaiting'), 6000);
    speakText(t('shelterWaiting'));
    checkShelterRain();
    sh.timer = setInterval(checkShelterRain, 60000);
  } else if (sh.waiting && away > LEFT_M) {
    endShelter();
  } else if (sh.waiting && Date.now() - (sh.lastCheck || 0) >= 60000) {
    checkShelterRain();
  }
}

async function checkShelterRain() {
  const sh = S.shelter;
  if (!sh?.waiting || sh.checking) return;
  if (Date.now() - sh.since > WATCH_MS) { endShelter(); return; }
  sh.checking = true;
  sh.lastCheck = Date.now();
  try {
    const frame = await radarFrame();
    // A picture taken before you stopped says nothing new.
    if (frame.at > sh.lastFrame || !sh.lastFrame) {
      sh.lastFrame = frame.at;
      const reader = radarReader(frame);
      const s = S.lastState?.s ?? 0;
      const near = await reader.nearest(sh.place.lng, sh.place.lat, CLEAR_M);
      const ahead = S.route ? await rainOnRoute(S.route, s, reader, CLEAR_AHEAD_M + 1000) : null;
      if (S.shelter === sh && rainGone(near, ahead, s)) {
        toast(t('shelterClear'), 8000);
        speakText(t('shelterClear'));
        try { navigator.vibrate?.([200, 100, 200]); } catch { /* no buzz */ }
        endShelter();
      }
    }
  } catch { /* the next picture, then */ }
  sh.checking = false;
}

function endShelter() {
  clearInterval(S.shelter?.timer);
  S.shelter = null;
  hideShelter();
}

/* ---------- Touch 'n Go ---------- */

const tngBalance = () => cleanBalance(load('tng', null));

// Plazas passed, with the fare where it's known.
function notePaidTolls(st) {
  if (S.sim || !st.onRoute || !S.tolls?.length || !S.tollsPaid) return;
  for (const toll of S.tolls) {
    if (toll.along > st.s - 30 || S.tollsPaid.has(toll.id)) continue;
    const prev = S.lastPlaza || null;
    const rm = fareAt(S.route, toll)?.rm ?? driverFare(S.driverFares?.[toll.id], prev);
    S.tollsPaid.set(toll.id, { rm, prev, name: toll.name || '', gantry: !!toll.gantry });
    S.lastPlaza = toll.id;
  }
}

function payTolls() {
  const passed = [...(S.tollsPaid?.entries() || [])];
  S.tollsPaid = null;
  S.lastPlaza = null;
  // Asked about when you arrive: the plazas nobody knew the fare of.
  S.unpriced = S.mode === 'car' ? passed.filter(([, p]) => p.rm == null).map(([id, p]) => ({ id, ...p })) : [];
  const paid = passed.map(([, p]) => p.rm).filter((rm) => Number.isFinite(rm));
  if (!paid.length) return;
  const next = afterTolls(load('tng', null), paid);
  if (next) save('tng', next);
}

function renderPlanTng(route) {
  const row = $('plan-tng');
  const tolls = alongOf(route)?.tolls || [];
  row.hidden = !(S.mode === 'car' && tolls.length);
  if (row.hidden) return;
  const bal = tngBalance();
  const check = tngCheck(bal, tolls);
  row.classList.toggle('is-short', check?.state === 'short');
  row.classList.toggle('is-maybe', check?.state === 'maybe');
  $('plan-tng-edit').textContent = t(bal ? 'tngEdit' : 'tngAdd');
  if (!bal) {
    $('plan-tng-title').textContent = t('tngUnset');
    $('plan-tng-detail').textContent = t('tngUnsetDetail');
    return;
  }
  $('plan-tng-title').textContent = t('tngRowTitle', { rm: money(bal.rm) });
  $('plan-tng-detail').textContent = check.state === 'short' ? t('tngShort', { need: money(check.need) })
    : check.state === 'maybe' ? t('tngMaybe') : t('tngOk');
}

function renderTngSetting() {
  const bal = tngBalance();
  if (document.activeElement !== $('tng-balance')) $('tng-balance').value = bal ? bal.rm.toFixed(2) : '';
  const d = bal ? new Date(bal.at) : null;
  const day = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  $('tng-status').textContent = bal ? [t('tngStatus', { date: dateText(day) }), bal.guessed ? t('tngGuessed') : ''].filter(Boolean).join(' ') : '';
}

function saveTng() {
  const bal = cleanBalance({ rm: parseFloat($('tng-balance').value), at: Date.now() });
  if (!bal) return;
  save('tng', bal);
  renderTngSetting();
  toast(t('tngSaved'));
}

// Said as the drive starts, when the card may not cover the tolls.
function warnTng() {
  if (S.sim || S.mode !== 'car') return;
  const check = tngCheck(tngBalance(), alongOf(S.route)?.tolls || []);
  if (check?.state === 'short' || check?.state === 'maybe') speakText(t('tngSay'), { wait: voice.WAIT_TURN_MS });
}

/* ---------- Emergency ---------- */

function openSos() {
  gps.start();
  openOverlay('sos');
  renderSos();
  renderSosTold();
  loadSosHospitals();
}

function renderSos() {
  const fix = S.fix;
  // The number there, and the others (police, fire) where they're separate.
  renderCallButtons();
  const line = emergencyLine();
  $('sos-others').hidden = !line;
  $('sos-others').textContent = line;
  $('sos-coords').textContent = fix ? `${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)}` : t('sosNoFix');
  $('sos-coords').classList.toggle('tip', !fix);
  $('sos-share').disabled = !fix;
  renderSms($('sos-sms'), fix, t('sosShareText'));
}

// Where you are, by SMS: it gets through where there's signal but no data.
function renderSms(a, fix, words) {
  a.hidden = !fix;
  a.innerHTML = UI.sms;
  a.append(t('sosSms'));
  if (!fix) { a.removeAttribute('href'); return; }
  const at = `${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`;
  a.href = smsLink(`${words} ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} https://maps.google.com/?q=${at}`);
}

// Abroad: your own country's embassies and consulates nearest you (embassy.js).
async function loadSosEmbassies(center) {
  const box = $('sos-embassy');
  const home = homeCc();
  const abroad = !!center && !!S.country && S.country !== home;
  box.hidden = !abroad;
  if (!abroad) return;
  const list = $('sos-embassies');
  const status = $('sos-embassy-status');
  $('sos-embassy-label').textContent = t('sosEmbassy', { country: countryName(home) });
  const all = $('sos-embassy-all');
  all.hidden = !MISSIONS[home];
  if (MISSIONS[home]) { all.href = MISSIONS[home]; all.textContent = t('sosEmbassyAll'); }
  const duty = $('sos-embassy-duty');
  duty.hidden = !DUTY_PHONE[home];
  if (DUTY_PHONE[home]) { duty.href = `tel:${DUTY_PHONE[home]}`; duty.textContent = t('sosEmbassyDuty'); }
  status.hidden = false;
  status.textContent = t('sosLooking');
  list.replaceChildren();
  const key = `${home}:${center.lat.toFixed(1)},${center.lng.toFixed(1)}`;
  let found = S.embassies?.key === key ? S.embassies.list : null;
  if (!found) {
    const json = await overpass(embassyQuery(home, center.lat, center.lng)).catch(() => null);
    found = json ? parseEmbassies(json, center) : null;
    if (found) S.embassies = { key, list: found };
  }
  if (S.overlay !== 'sos') return;
  status.hidden = !!found?.length;
  status.textContent = found ? t('sosEmbassyNone', { country: countryName(home) }) : t('sosEmbassyFail');
  list.replaceChildren(...(found || []).slice(0, 2).map((p) => {
    const li = document.createElement('li');
    const what = document.createElement('span');
    what.className = 'sos-hosp';
    const name = document.createElement('strong');
    name.textContent = p.name || t(`embassy_${p.kind}`);
    const far = document.createElement('span');
    far.textContent = `${t(`embassy_${p.kind}`)} · ${fmtDistance(p.distance)}`;
    what.append(name, far);
    li.append(what);
    if (p.phone) {
      const call = document.createElement('a');
      call.className = 'plate plate-btn plate-small plate-ghost';
      call.href = `tel:${p.phone.replace(/[^\d+]/g, '')}`;
      call.textContent = t('sosEmbassyCall');
      li.append(call);
    }
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'plate plate-btn plate-small';
    go.textContent = t('sosGo');
    go.addEventListener('click', () => {
      const place = { name: p.name || t(`embassy_${p.kind}`), detail: '', lng: p.lng, lat: p.lat, country: '' };
      S.afterBack = () => {
        if (S.view === 'nav') endTrip();
        goTo(place);
      };
      history.back();
    });
    li.append(go);
    return li;
  }));
}

async function loadSosHospitals() {
  S.sosCtrl?.abort();
  const list = $('sos-hospitals');
  const status = $('sos-hosp-status');
  const center = S.fix || await waitForFix();
  if (S.overlay !== 'sos') return;
  renderSos();
  if (!center) { status.textContent = t('sosNoFix'); list.replaceChildren(); return; }
  loadSosEmbassies(center);
  const ctrl = new AbortController();
  S.sosCtrl = ctrl;
  status.hidden = false;
  status.textContent = t('sosLooking');
  // The nearest three, shown as soon as any source has them; closer ones
  // added as the others answer.
  const show = (found) => list.replaceChildren(...found.slice(0, 3).map((p) => {
    const li = document.createElement('li');
    const what = document.createElement('span');
    what.className = 'sos-hosp';
    const name = document.createElement('strong');
    name.textContent = p.name || t('unnamed_hospital');
    const far = document.createElement('span');
    far.textContent = fmtDistance(p.distance);
    what.append(name, far);
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'plate plate-btn plate-small';
    go.textContent = t('sosGo');
    go.addEventListener('click', () => {
      const place = { name: p.name || t('unnamed_hospital'), detail: '', lng: p.lng, lat: p.lat, country: '' };
      S.afterBack = () => {
        if (S.view === 'nav') endTrip();
        goTo(place);
      };
      history.back();
    });
    li.append(what, go);
    return li;
  }));
  let found = [];
  try {
    found = await findNearby({ lng: center.lng, lat: center.lat }, 'hospital', {
      signal: ctrl.signal,
      onPart: (part) => { if (!ctrl.signal.aborted && S.overlay === 'sos' && part.length) { status.hidden = true; show(part); } },
    });
  } catch { found = []; }
  if (ctrl.signal.aborted || S.overlay !== 'sos') return;
  status.hidden = found.length > 0;
  status.textContent = found.length ? '' : t('sosNone');
  show(found);
}

function shareSos() {
  const fix = S.fix;
  if (!fix) return;
  const at = `${fix.lat.toFixed(5)},${fix.lng.toFixed(5)}`;
  shareLink(`https://maps.google.com/?q=${at}`, t('sosShareText'), t('sosTitle'));
}

/* ---------- Paid parking ---------- */

function renderCarPaid(car) {
  const box = $('car-paid');
  box.hidden = !car;
  if (!car) return;
  const lang = getLang();
  $('car-paid-label').textContent = t('carPaidLabel');
  const left = parkingLeft(car);
  if (!$('car-paid-choices').childElementCount || $('car-paid-choices').dataset.lang !== lang) {
    $('car-paid-choices').dataset.lang = lang;
    $('car-paid-choices').replaceChildren(...CHOICES_MIN.map((min) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.min = String(min);
      b.textContent = min < 60 ? t('carPaidMin', { n: min }) : t('carPaidHour', { n: min / 60 });
      b.addEventListener('click', () => setParking(min));
      return b;
    }));
  }
  for (const b of $('car-paid-choices').children) b.setAttribute('aria-pressed', String(Number(b.dataset.min) === car.paidMin && left > 0));
  $('car-paid-status').hidden = left == null;
  if (left == null) return;
  if (left > 0) {
    $('car-paid-left').textContent = `${t('carPaidUntil', { clock: fmtClock(new Date(car.paidUntil), lang) })} · ${t('carPaidLeft', { time: fmtDuration(Math.ceil(left / 60000) * 60, lang) })}`;
    $('car-paid-note').textContent = t(car.pushed ? 'carPaidPush' : 'carPaidOpen');
  } else {
    $('car-paid-left').textContent = t('carPaidOver');
    $('car-paid-note').textContent = '';
  }
  $('car-paid-stop').textContent = t('carPaidStop');
}

async function setParking(min) {
  const car = savedCar();
  if (!car) return;
  const until = Date.now() + min * 60000;
  save('car', { ...car, paidUntil: until, paidMin: min, warned: false, pushed: false });
  renderCarSheet();
  renderCarPill();
  // Closed, Pintu can only remind you through a notification from its server.
  if (inApp()) return;
  try {
    await remindOnServer(until, getLang(), await workerReady());
    const now = savedCar();
    if (now?.paidUntil === until) save('car', { ...now, pushed: true });
  } catch { /* reminded only while open, then */ }
  if (S.overlay === 'car') renderCarSheet();
}

function stopParking() {
  const car = savedCar();
  if (car) {
    const { paidUntil, paidMin, warned, pushed, ...rest } = car;
    save('car', rest);
  }
  remindOff();
  renderCarSheet();
  renderCarPill();
}

function checkParking() {
  const car = savedCar();
  if (!car?.paidUntil) return;
  if (warnDue(car)) {
    save('car', { ...car, warned: true });
    const words = t('parkSay', { n: Math.max(1, Math.round(parkingLeft(car) / 60000)) });
    toast(words, 8000);
    speakText(words);
  }
  renderCarPill();
  if (S.overlay === 'car') renderCarPaid(savedCar());
}

function renderNavRange(st) {
  const v = vehicle();
  const left = v ? rangeLeft(v, S.drivenKm) : null;
  const pill = $('nav-range');
  pill.hidden = left == null;
  S.rangeWarning = null;
  if (left == null) return;
  const warning = rangeWarning(v, S.drivenKm, st.remainingDistance / 1000);
  S.rangeWarning = warning;
  pill.classList.toggle('is-low', !!warning);
  pill.innerHTML = v.kind === 'ev' ? UI.ev : UI.fuel;
  pill.append(kmText(left));
  if (warning) {
    const level = warning.urgent ? 2 : 1;
    if (S.rangeSpoken < level) {
      S.rangeSpoken = level;
      const km = sayDistance(warning.left * 1000, getLang());
      speakText(dress(S.settings.voiceCharacter, 'fuel', t(v.kind === 'ev' ? 'rangeSayEv' : 'rangeSayFuel', { km }), getLang()));
    }
  }
}

function renderChips() {
  const chips = [];
  if (S.sim) chips.push({ text: t('sim'), quiet: true });
  if (S.passenger) chips.push({ text: t('passengerChip'), quiet: true });
  if (S.rerouting) chips.push({ text: t('rerouting') });
  else if (S.rerouteFailed) chips.push({ text: t('rerouteFail') });
  if (S.rerouteFailed && S.wayBack) chips.push({ text: t('wayBackChip', { distance: fmtDistance(S.wayBack.distance), dir: t(`dir${S.wayBack.point}`) }) });
  if (!S.sim) {
    if (S.gpsDenied) chips.push({ text: t('gpsDenied') });
    else if (Date.now() - S.lastFixAt > ((S.fix?.speed ?? 0) > 2 ? NO_GPS_MOVING : NO_GPS_STILL)) chips.push({ text: t('noGps') });
    else if (S.lastState?.weak) chips.push({ text: t('weakGps') });
  }
  if (S.rangeWarning) {
    const v = vehicle();
    const ev = v?.kind === 'ev';
    chips.push({
      text: t(ev ? 'rangeChipEv' : 'rangeChipFuel', { km: kmText(S.rangeWarning.left) }),
      action: () => openStops(ev ? 'ev' : 'fuel'),
    });
  }
  const rain = S.lastState ? rainAhead(S.lastState.s) : null;
  if (rain && rain.ahead <= RAIN_CHIP_M) {
    chips.push({ text: t(`${rain.kind}Chip`, { distance: fmtDistance(Math.max(rain.ahead, 100)) }), action: openWeather });
  }
  if (S.weather?.warnings?.length) chips.push({ text: t('warningsTitle'), quiet: true, action: openWeather });
  const p = S.settings.solat ? closePrayer(prayers.data, Date.now()) : null;
  if (p) chips.push({ text: `${prayerText(p)}. ${t('findSurau')}`, quiet: true, action: () => openStops('surau') });

  const key = chips.map((c) => c.text).join('|');
  if ($('chips').dataset.key === key) return;
  $('chips').dataset.key = key;
  $('chips').replaceChildren(...chips.map((c) => {
    const el = document.createElement(c.action ? 'button' : 'span');
    if (c.action) { el.type = 'button'; el.addEventListener('click', c.action); }
    el.className = `chip${c.quiet ? ' chip-quiet' : ''}`;
    el.textContent = c.text;
    return el;
  }));
}

async function reroute(fix, { added = false } = {}) {
  if (S.rerouting || !fix) return;
  const now = Date.now();
  if (now - S.lastReroute < S.rerouteGap) return;
  S.lastReroute = now;
  S.rerouting = true;
  const before = S.lastState ? S.lastState.remainingTime : null;
  S.driveLog?.event(added ? 'stop added' : 'reroute');
  if (!S.rerouteFailed && !added) speakText(dress(S.settings.voiceCharacter, 'reroute', t('rerouteSay'), getLang()));
  renderChips();
  try {
    const moving = (fix.speed ?? 0) > 3;
    const [route] = await fetchRoutes({
      from: fix,
      to: routeEnd(),
      stops: S.stops,
      mode: S.mode,
      hiking: hiking(),
      ...walkOptions(fix),
      avoidTolls: S.avoidTolls,
      calm: newDriver(), exclude: avoidPoints(), scenic: S.scenic,
      heading: moving ? fix.heading : null,
    });
    if (S.view !== 'nav') return;
    useRoute(route);
    if (added) {
      const extra = before != null ? Math.round((route.time - before) / 60) : 0;
      toast(extra >= 1 ? t('stopAddedMore', { time: fmtDuration(route.time - before, getLang()) }) : t('stopAdded'));
    }
  } catch {
    S.rerouteFailed = true;
    S.rerouteGap = Math.min(S.rerouteGap * 1.5, 45000);
    if (added) toast(t('stopFailed'));
  } finally {
    S.rerouting = false;
    if (S.view === 'nav') renderChips();
  }
}

// A new route mid-trip: everything that follows the route starts again on it.
function useRoute(route) {
  S.route = route;
  roadwaysFor(route);
  loadCorners(route);
  loadTour(route);
  noteTripStates(route);
  S.guidance = new Guidance(route, { walking: S.mode === 'walk', newDriver: newDriver() });
  motion.setRoute(route);
  startScene(route);
  S.cameras = placeCameras(route);
  S.averages = averageOnRoute(route, S.averagePool || []);
  renderMapCameras();
  if (Date.now() - (S.cameraFetchedAt || 0) > CAMERA_REFETCH_MS) loadCameras(route);
  S.tolls = tollsOnRoute(route, S.tollPool || []);
  if (Date.now() - (S.tollFetchedAt || 0) > CAMERA_REFETCH_MS) loadTolls(route);
  S.features = placeFeatures(route);
  if (Date.now() - (S.featureFetchedAt || 0) > CAMERA_REFETCH_MS) loadFeatures(route);
  placeRoadReports();
  // Traffic for the old route doesn't belong to this one.
  S.traffic = null;
  S.jamsSaid = new Set();
  S.trafficAt = Math.min(S.trafficAt || 0, Date.now() - TRAFFIC_EVERY_MS + TRAFFIC_AGAIN_MS);
  if (S.sim) {
    S.sim.setRoute(route);
    S.simStops = [...S.stops];
  }
  S.lastDrivenS = null;
  S.lastTrimS = null;
  S.lastSignKey = null;
  S.rerouteFailed = false;
  S.wayBack = null;
  S.rerouteGap = 12000;
  mapView?.showRoutes([route], 0);
  S.rerouting = false;
  $('nav-strip').dataset.key = '';
  dismissFaster();
  loadLimits(route);
  saveMapAhead(route, S.lastState?.onRoute ? S.lastState.s : 0);
  if (S.fix) onNavFix({ ...S.fix, time: Date.now() }, performance.now());
}

// "Semak kemas kini" in the settings: looked for now, and if there's a new
// version, Pintu starts again in it as soon as it's in.
async function checkUpdateNow() {
  const state = $('update-state');
  if (S.updated) { restartForUpdate(); return; }
  if (navigator.onLine === false) { state.textContent = t('updateOffline'); return; }
  state.textContent = t('updateLooking');
  S.updateAsked = true;
  const failed = () => { S.updateAsked = false; if (!S.reloading) state.textContent = t('updateFailed'); };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('no service worker');
    await reg.update();
    if (S.updated) { restartForUpdate(); return; }
    const coming = reg.installing || reg.waiting;
    if (!coming) {
      S.updateAsked = false;
      state.textContent = t('updateNone', { v: CONFIG.version });
      return;
    }
    // Being fetched: Pintu starts again when it takes over (see watchUpdates).
    state.textContent = t('updateFound');
    coming.addEventListener?.('statechange', () => { if (coming.state === 'redundant') failed(); });
    setTimeout(() => { if (S.updateAsked && !S.reloading) failed(); }, UPDATE_WAIT_MS);
  } catch {
    failed();
  }
}

// Which route server answered last, so it's easy to see the backups at work.
function renderVersion() {
  const from = { stadia: 'Stadia Maps', fossgis: 'FOSSGIS', tomtom: 'TomTom' }[load('lastProvider', '')];
  $('version').textContent = from ? t('versionFrom', { v: CONFIG.version, from }) : t('version', { v: CONFIG.version });
  $('update-check').textContent = t('updateCheck');
  $('update-check').hidden = !('serviceWorker' in navigator);
}

/* ---------- Problem reports ---------- */

function reportInfo() {
  const s = S.settings;
  const used = usage();
  const drive = lastDrive();
  const attach = !!drive && $('report-drive').checked && !$('report-drive-row').hidden;
  const on = (k) => (s[k] ? 'on' : 'off');
  return {
    version: CONFIG.version,
    note: $('report-note').value.trim(),
    agent: navigator.userAgent,
    screen: `${innerWidth}×${innerHeight} @${window.devicePixelRatio || 1}x`,
    installed: matchMedia('(display-mode: standalone)').matches,
    online: navigator.onLine !== false,
    lang: getLang(),
    theme: s.theme,
    voice: `${s.voiceLevel}, ${s.voiceCharacter || 'standard'}`,
    gps: S.gpsDenied ? 'refused' : S.fix ? `last accuracy ${Math.round(S.fix.accuracy ?? 0)} m` : 'no reading yet',
    settings: `3D ${on('view3d')}, traffic ${on('traffic')}, traffic map ${on('trafficMap')}, cameras ${on('speedCameras')}, limits ${on('speedLimit')}, offline map ${on('offlineMap')}`,
    tomtom: `${used.today} today, ${used.month} this month`,
    map: mapView ? 'loaded' : 'failed to load',
    provider: S.route?.provider || S.routes?.[S.selected]?.provider || '',
    drive,
    attached: attach,
    errors: recentErrors(),
  };
}

async function sendReport() {
  const info = reportInfo();
  try {
    const how = await shareReport({ text: reportText(info), drive: info.attached ? info.drive : null });
    if (how === 'copied') toast(t('reportCopied'));
    $('report-note').value = '';
  } catch (e) {
    // Closing the share sheet isn't a failure.
    if (e?.name === 'AbortError') return;
    rememberError(`report: ${e?.name || ''} ${e?.message || ''}`.trim(), 'share');
    toast(t('reportFailed', { why: e?.name || 'Error' }));
  }
}

/* ---------- The route's map, kept for no signal ---------- */

const MAP_SAVE_WAIT_MS = 4000;

function saveMapAhead(route, from = 0) {
  S.mapSaveCtrl?.abort();
  // Abroad on the phone's data, not by itself: "Save the map now" on the plan does it on Wi-Fi.
  if (!S.settings.offlineMap || S.sim || !canSaveMap() || roaming()) return;
  const template = mapView?.tileUrl() || CONFIG.poiTiles;
  if (!template) return;
  const ctrl = new AbortController();
  S.mapSaveCtrl = ctrl;
  // The map and the first directions come first; this can wait a moment.
  setTimeout(() => {
    if (ctrl.signal.aborted) return;
    saveRouteMap(route, template, { from, signal: ctrl.signal }).then((r) => {
      if (r.saved) save('mapSaved', { at: Date.now(), tiles: r.saved, bytes: r.bytes });
    }).catch(() => { /* the map works as before */ });
  }, MAP_SAVE_WAIT_MS);
}

function keepVehicleLevel() {
  const v = vehicle();
  if (!v || S.sim) return;
  v.level = levelAfter(v, S.drivenKm);
  saveVehicles();
  renderRangePill();
}

// A line for the monthly summary, kept on this phone.
function keepTripSummary() {
  if (S.sim || !S.guidance || onFoot() || !S.settings.keepTrips || S.passenger) return;
  const plan = tripPlan(pricedVehicle(), S.tripKm);
  const v = pricedVehicle();
  const report = driveReport();
  recordTrip({
    ...(report ? { b: report.brakes, a: report.starts, o: report.overS, sc: report.score } : {}),
    km: S.tripKm, s: S.crawl?.span || (Date.now() - S.tripStart) / 1000, slow: S.crawl?.slow || 0, cost: plan?.cost ?? null, mode: S.mode, to: S.dest?.name || '',
    l: plan?.unit === 'L' ? plan.used : null, g: v?.grade || null, from: S.tripFrom || '',
    // For the year: where it ended, the states on the way, the town.
    e: S.fix ? [S.fix.lng, S.fix.lat] : S.dest ? [S.dest.lng, S.dest.lat] : null,
    st: [...(S.tripStates || [])], tw: S.dest?.town || '',
  });
  // A long one: a page in the diary.
  const heights = S.route?.heights?.filter(Number.isFinite) || [];
  keepEntry({
    at: Date.now(), from: S.tripFrom || S.start?.name || '', to: S.dest?.name || '', km: S.tripKm, s: S.crawl?.span || (Date.now() - S.tripStart) / 1000,
    states: [...(S.tripStates || [])], stops: S.tripStops || [], towns: S.tourNames || [], high: heights.length ? Math.max(...heights) : null,
  });
}

// The states each route of the trip goes through, for the year's map.
function noteTripStates(route) {
  if (S.sim || onFoot() || !route || !S.settings.keepTrips) return;
  const into = S.tripStates;
  loadStates().then((states) => {
    for (const name of namesOf(statesAlong(states, route))) into?.add(name);
  }).catch(() => {});
}

// The trip's over one way or another: put everything back.
function stopGuidance() {
  S.lockTurns?.clear();
  keepTripSummary();
  keepKnown();
  S.crashWatch = null;
  listenMotion(false);
  stopDashcam();
  // On a car's screen, location always comes from the app.
  gps.useBackground(onCarScreen() ? nativePlugin('BackgroundGeolocation') : null, t('bgMessage'));
  S.crawl = null;
  S.drive = null;
  S.roadCtrl?.abort();
  S.roadCtrl = null;
  S.roadReports = [];
  S.roadPlaced = [];
  mapView?.setReports([], ROAD_ICONS);
  answerReport(null);
  $('report-alert').hidden = true;
  if (!S.sim) {
    stopSharing(!!S.arriving);
    // Friends see you've arrived; after that, nothing more is sent.
    const c = S.convoy;
    if (c && S.arriving) {
      c.send({ fix: S.fix, eta: Date.now(), remaining: 0 }).finally(() => c.stop());
      S.convoy = null;
      mapView?.setFriends([]);
    }
  }
  S.arriving = false;
  S.cameraCtrl?.abort();
  S.cameras = [];
  S.averages = [];
  S.averageEntry = null;
  S.featureCtrl?.abort();
  S.features = [];
  hideRest();
  endShelter();
  payTolls();
  $('road-alert').hidden = true;
  S.tollCtrl?.abort();
  S.tolls = [];
  S.trafficCtrl?.abort();
  S.trafficCtrl = null;
  S.traffic = null;
  $('jam-alert').hidden = true;
  dismissFaster();
  S.limitsCtrl?.abort();
  S.ttLimits = [];
  S.mapSaveCtrl?.abort();
  S.driveLog?.save();
  S.driveLog = null;
  saveDriveTime();
  keepVehicleLevel();
  leaveFullscreen();
  S.weatherSaid = null;
  if (S.sim) {
    S.sim.stop();
    S.sim = null;
    S.simScrub = false;
    renderSimPanel();
    // A simulated drive must not leave you standing at its pretend finish.
    S.fix = S.realFix || null;
  }
  motion.clearRoute();
  if (S.fix) motion.offRoute(S.fix.lng, S.fix.lat, S.fix.heading, 0, performance.now());
  S.guidance = null;
  S.route = null;
  S.scene = null;
  mapView?.setLanes(NO_LANES);
  if (S.cam) S.cam.lane = 0;
  S.lastState = null;
  S.rangeWarning = null;
  S.stops = [];
  remove('trip');
  releaseWake();
  clearTimeout(S.followTimer);
  clearEndArmed();
  window.speechSynthesis?.cancel();
}

function arrivalStats() {
  const lang = getLang();
  const parts = [];
  const distance = fmtDistance(S.tripKm * 1000);
  parts.push(S.sim ? distance : t('statsDrive', { distance, time: fmtDuration((Date.now() - S.tripStart) / 1000, lang) }));
  const v = pricedVehicle();
  if (v?.consumption) {
    const plan = tripPlan(v, S.tripKm);
    parts.push(plan.cost != null
      ? t('statsUsedCost', { amount: amountText(plan.used), unit: plan.unit, cost: money(plan.cost) })
      : t('statsUsed', { amount: amountText(plan.used), unit: plan.unit }));
  }
  return parts.join(', ');
}

// Children and pets have been left in locked cars by people who simply forgot
// they were there; the reminder costs one line at the end of each drive.
const backSeatDue = () => !!S.settings.backSeat && !onFoot() && S.mode !== 'motorcycle' && !S.sim && !S.passenger;

function finishTrip() {
  S.driveLog?.event('arrived');
  const place = S.dest;
  const walked = onFoot();
  const simulated = !!S.sim;
  // Someone dropped off: the car didn't stay, and there's no walk for the driver.
  const dropped = !!S.parkAt?.dropOff;
  $('arrival-stats').textContent = arrivalStats();
  renderDriveReport(driveReport());
  S.arriving = true;
  stopGuidance();
  mapView?.clearRoutes();
  mapView?.setDestination(null);
  mapView?.setStopPins([]);
  mapView?.flat();
  S.dest = null;
  S.start = null;
  S.parkAt = null;
  $('arrival-place').textContent = place ? place.name : '';
  S.arrivedAt = place;
  // A drive that ended here left the car here (a passenger's didn't).
  const drove = !walked && !simulated && !S.passenger;
  S.passenger = false;
  $('btn-plates').hidden = true;
  if (drove && !dropped) {
    const spot = S.fix || place;
    if (spot) saveCar(spot, place?.name || '');
    $('arrival-car-text').textContent = t('carRemembered');
    $('arrival-car-note').value = '';
  }
  $('arrival-car').hidden = !drove || dropped;
  // Your own note on the place: the gate code, now that you're at the gate.
  const note = place ? noteFor(notesKept(), place) : null;
  $('arrival-note').hidden = !note;
  if (note) $('arrival-note').textContent = t('noteArrive', { text: note.text });
  renderArrivedSafe(place, !simulated);
  if (!simulated && place?.food) arrivedAtFood(place);
  const backSeat = $('arrival-backseat');
  backSeat.hidden = !(drove && S.settings.backSeat && driveMode() !== 'motorcycle');
  backSeat.replaceChildren();
  backSeat.insertAdjacentHTML('afterbegin', UI.backSeat);
  backSeat.append(t('backSeatShow'));
  const hot = drove ? heatAtArrival() : null;
  if (hot) backSeat.append(` ${t('heatBackSeat', { temp: hot.temp })}`);
  renderFareAsk(drove ? S.unpriced : []);
  renderLightAsk(drove);
  const work = $('arrival-work');
  work.hidden = !drove || !S.settings.keepTrips;
  work.setAttribute('aria-pressed', 'false');
  work.textContent = t('workMark');
  if (walked && !simulated && place?.isCar) forgetCar();
  // Where the road ends isn't always where the door is.
  $('arrival-walk').hidden = walked || simulated || !place || dropped;
  $('arrival-fix').hidden = simulated;
  S.fixNear = place ? { lng: place.lng, lat: place.lat } : null;
  S.mall = mallFor(place);
  $('arrival-mall').hidden = !S.mall;
  if (S.mall) $('arrival-mall').textContent = t('mallOpen', { name: S.mall.name });
  replaceHistory('arrival');
  S.overlay = null;
  show('arrival');
  $('arrival-done').focus();
  // Nothing to tap on a car's screen: back to the map after a while.
  if (onCarScreen()) setTimeout(() => { if (S.view === 'arrival') $('arrival-done').click(); }, 12000);
}

function endTrip() {
  S.passenger = false;
  $('btn-plates').hidden = true;
  if (S.sim) {
    stopGuidance();
    backToPlan();
    return;
  }
  stopGuidance();
  backOnWheels();
  S.dest = null;
  S.start = null;
  S.parkAt = null;
  S.routes = [];
  mapView?.clearRoutes();
  mapView?.setDestination(null);
  mapView?.setStopPins([]);
  mapView?.flat();
  replaceHistory('idle');
  S.overlay = null;
  show('idle');
  if (S.fix) mapView?.centerOn(S.fix.lng, S.fix.lat);
}

// After a simulated drive: the plan it came from, just as it was.
function backToPlan() {
  const plan = S.simPlan;
  S.simPlan = null;
  S.dest = plan.dest;
  S.parkAt = plan.parkAt;
  S.start = plan.start;
  S.stops = plan.stops;
  S.routes = plan.routes;
  S.selected = plan.selected;
  S.overlay = null;
  mapView?.level();
  mapView?.setDestination(S.dest);
  mapView?.setStart(S.start);
  mapView?.setStopPins(stopPins());
  $('dest-name').textContent = S.dest.name;
  $('dest-detail').textContent = S.dest.detail || '';
  $('dest-detail').hidden = !S.dest.detail;
  renderEnds();
  replaceHistory('preview');
  show('preview');
  if (plan.changed) { loadRoutes(); return; }
  S.routeState = 'ready';
  renderRoutes();
  mapView?.showRoutes(S.routes, S.selected);
  fitRoutes();
  // A simulated walk ended here too, so you're back in the car.
  backOnWheels();
}

/* ---------- Walking to the door ---------- */

function walkToDoor() {
  const place = S.arrivedAt;
  if (!place) return;
  S.returnMode = S.mode;
  S.mode = 'walk';
  S.carDirty = true;
  S.startWhenRouted = true;
  S.stops = [];
  replaceHistory('preview');
  S.overlay = null;
  openPreview(place);
}

// Walking was only for this last bit. Next time, you're back in the car.
function backOnWheels() {
  if (!onFoot() || !S.returnMode || hiking()) return;
  S.mode = S.returnMode;
  S.returnMode = null;
  S.carDirty = true;
  renderSegments();
  renderRangePill();
}

/* ---------- Inside a mall ---------- */

function renderPlanMall() {
  const mall = mallFor(S.dest);
  S.mall = mall;
  $('plan-mall').hidden = !mall;
  if (!mall) return;
  $('plan-mall-title').textContent = t('mallOpen', { name: mall.name });
  $('plan-mall-detail').textContent = t('mallDetail');
}

function openMall() {
  const mall = S.mall;
  if (!mall) return;
  $('mall-title').textContent = mall.name;
  $('mall-map').href = mall.map;
  $('mall-list').href = mall.directory;
  $('mall-search').value = '';
  $('mall-results').replaceChildren();
  openOverlay('mall');
  loadShops(mall);
}

async function loadShops(mall) {
  const status = $('mall-status');
  const box = $('mall-search');
  box.hidden = true;
  if (!CONFIG.server) {
    status.textContent = t('mallNoServer');
    return;
  }
  S.mallCtrl?.abort();
  const ctrl = new AbortController();
  S.mallCtrl = ctrl;
  status.textContent = t('mallLoading');
  try {
    S.shops = await fetchShops(mall, { signal: ctrl.signal });
    if (ctrl.signal.aborted) return;
    status.textContent = '';
    box.hidden = false;
  } catch {
    if (!ctrl.signal.aborted) status.textContent = t('mallFailed');
  }
}

function renderShops() {
  const q = $('mall-search').value.trim();
  const found = searchShops(S.shops || [], q);
  $('mall-status').textContent = q && !found.length ? t('mallNone', { q }) : '';
  $('mall-results').replaceChildren(...found.map((shop) => {
    const li = document.createElement('li');
    li.className = 'shop';
    const name = document.createElement('strong');
    name.textContent = shop.name;
    const lot = document.createElement('span');
    lot.textContent = shop.lot;
    li.append(name, lot);
    return li;
  }));
}

/* ---------- Rain and floods ---------- */

async function loadWeather(route, fromS = 0) {
  if (!S.settings.weather || onFoot()) {
    S.weather = null;
    return;
  }
  S.weatherCtrl?.abort();
  const ctrl = new AbortController();
  S.weatherCtrl = ctrl;
  S.weather = { routeId: route.id, at: Date.now(), pending: true, warnings: [] };
  renderPlanWeather(route);
  try {
    const result = await checkRouteWeather(route, fromS, { signal: ctrl.signal });
    if (ctrl.signal.aborted) return;
    S.weather = { routeId: route.id, at: Date.now(), ...result };
  } catch {
    if (ctrl.signal.aborted) return;
    S.weather = { routeId: route.id, at: Date.now(), rain: null, rainFailed: true, warnings: [], warningsFailed: true };
  }
  renderPlanWeather(route);
  if (S.overlay === 'weather') renderWeatherSheet();
}

function keepWeatherFresh(st) {
  if (!S.settings.weather || onFoot() || S.simScrub) return;
  const stale = S.weather?.routeId !== S.route.id || Date.now() - S.weather.at > WEATHER_REFRESH_MS;
  if (stale) loadWeather(S.route, st.s);
  // Radar has a new picture every 10 minutes, and the road ahead moves on.
  if (S.radar?.routeId !== S.route.id || Date.now() - S.radar.at > RADAR_EVERY_MS * (roaming() ? 3 : 1)) loadRadar(S.route, st.s);
}

// The next rain still ahead of where you are now: falling now, by radar, if
// there's any on the next stretch of road; else as forecast.
function rainAhead(s, routeId = S.route?.id) {
  const r = S.radar;
  if (r?.first && r.routeId === routeId && r.first.s >= s - 500) {
    return { ...r.first, ahead: Math.max(0, r.first.s - s), radar: true, at: r.frameAt };
  }
  const first = S.weather?.rain?.first;
  if (!first || first.s < s - 1000) return null;
  return { ...first, ahead: Math.max(0, first.s - s) };
}

function rainLine(rain, ahead) {
  if (rain.radar) {
    const what = t(`radar_${rain.kind}`);
    return ahead < 1000 ? t('radarHere', { what }) : t('radarAhead', { what, distance: fmtDistance(ahead) });
  }
  if (ahead < 1000) return t(`${rain.kind}Here`);
  return t(`${rain.kind}Ahead`, { distance: fmtDistance(ahead), clock: fmtClock(new Date(rain.at), getLang()) });
}

/* ---------- Rain falling now, from radar ---------- */

// The newest radar picture, asked for at most every few minutes and shared by
// the map, the road ahead and the main screen. See radar.js.
async function radarFrame(signal) {
  const had = S.radarFrame;
  if (had && Date.now() - had.fetched < 4 * 60000) return had.frame;
  const frame = await fetchFrame({ signal });
  S.radarFrame = { frame, fetched: Date.now(), reader: null };
  return frame;
}

// One reader per picture, so tiles already read aren't fetched again.
function radarReader(frame) {
  const had = S.radarFrame;
  if (had?.frame === frame && had.reader) return had.reader;
  const reader = new RadarReader(frame);
  if (had?.frame === frame) had.reader = reader;
  return reader;
}

async function loadRadar(route, fromS = 0) {
  if (!S.settings.weather || onFoot()) {
    S.radar = null;
    return;
  }
  const mine = { routeId: route.id, at: Date.now(), pending: true };
  S.radar = mine;
  try {
    const frame = await radarFrame();
    const found = await rainOnRoute(route, fromS, radarReader(frame));
    if (S.radar !== mine) return;
    S.radar = { routeId: route.id, at: mine.at, frameAt: frame.at, ...found };
  } catch {
    if (S.radar !== mine) return;
    S.radar = { routeId: route.id, at: mine.at, failed: true };
  }
  if (S.view === 'preview' && route.id === S.routes[S.selected]?.id) renderPlanWeather(route);
  if (S.overlay === 'weather') renderWeatherSheet();
}

// "Radar, 8 minutes ago: ..." for the weather sheet.
function radarLine() {
  const r = S.radar;
  if (!r || r.pending) return t('radarChecking');
  if (r.failed) return t('radarFailed');
  const age = Math.max(0, Math.round((Date.now() - r.frameAt) / 60000));
  const s = S.view === 'nav' ? (S.lastState?.s ?? 0) : 0;
  const what = r.first && r.first.s >= s - 500
    ? rainLine({ ...r.first, radar: true }, Math.max(0, r.first.s - s))
    : t('radarDry', { distance: fmtDistance(Math.max(0, r.upTo - s)) });
  return t('radarAge', { min: age, what });
}

// The radar over the map, when wanted, kept to the newest picture.
async function renderRadarLayer() {
  clearTimeout(S.radarLayerTimer);
  if (!S.settings.radarMap) {
    mapView?.setRadar(null);
    return;
  }
  try {
    const frame = await radarFrame();
    if (S.settings.radarMap) mapView?.setRadar(radarTiles(frame));
  } catch {
    toast(t('radarFailed'));
  }
  S.radarLayerTimer = setTimeout(renderRadarLayer, 5 * 60000);
}

// On a motorbike, before setting off: rain falling within 10 km of here, on
// the main screen. Looked at again with each new picture.
async function renderRainNear() {
  const pill = $('hud-rain');
  const fix = S.fix;
  const want = S.settings.weather && driveMode() === 'motorcycle' && !onFoot() && S.view === 'idle' && fix;
  if (!want) {
    pill.hidden = true;
    return;
  }
  if (S.rainNear && Date.now() - S.rainNear.at < RADAR_EVERY_MS && haversine([fix.lng, fix.lat], S.rainNear.where) < 2000) {
    showRainNear();
    return;
  }
  const mine = { at: Date.now(), where: [fix.lng, fix.lat], pending: true };
  S.rainNear = mine;
  try {
    const frame = await radarFrame();
    const near = await radarReader(frame).nearest(fix.lng, fix.lat, 10000);
    if (S.rainNear !== mine) return;
    S.rainNear = { ...mine, pending: false, near };
  } catch {
    if (S.rainNear === mine) S.rainNear = { ...mine, pending: false, failed: true };
  }
  showRainNear();
}

function showRainNear() {
  const pill = $('hud-rain');
  const r = S.rainNear;
  const near = r && !r.pending && !r.failed ? r.near : null;
  pill.hidden = !near || S.view !== 'idle';
  if (!near) return;
  const what = t(`radar_${near.kind}`);
  pill.innerHTML = `${UI.rain}<span></span>`;
  pill.querySelector('span').textContent = near.m < 1000 ? t('radarHere', { what }) : t('radarNear', { what, distance: fmtDistance(near.m) });
  pill.classList.toggle('is-heavy', near.kind !== 'rain');
}

// The warning worth showing first: a danger one, then a storm, then the rest.
function mainWarning(list) {
  const rank = (w) => (w.danger ? 0 : w.storm ? 1 : 2);
  return [...(list || [])].sort((a, b) => rank(a) - rank(b))[0] || null;
}
const warnTitle = (w) => w.title?.[getLang()] || w.title?.en || w.heading[getLang()] || w.heading.en;

// "Selangor: Sepang, Kuala Langat" for each state on the route the warning names.
function warnWhere(warn, entries) {
  const on = entries ? new Set(entries.map((e) => e.name)) : null;
  return warn.states
    .filter((name) => !on || on.has(name))
    .map((name) => (warn.places?.[name]?.length ? `${name}: ${warn.places[name].join(', ')}` : name))
    .join(' · ');
}

function renderPlanWarning(route) {
  const row = $('plan-warn');
  const w = S.weather;
  const warn = S.settings.weather && !onFoot() && route && w?.routeId === route.id && !w.pending ? mainWarning(w.warnings) : null;
  row.hidden = !warn;
  if (!warn) return;
  const lang = getLang();
  $('plan-warn-title').textContent = t('warnOnRoute', { title: warnTitle(warn) });
  const parts = [];
  if (warn.until) parts.push(t('warnUntilShort', { clock: fmtClock(new Date(warn.until), lang) }));
  parts.push('MET Malaysia');
  if (w.warnings.length > 1) parts.push(t('warningsMany', { n: w.warnings.length }));
  $('plan-warn-detail').textContent = parts.join(' · ');
  const where = warnWhere(warn, w.entries);
  $('plan-warn-where').textContent = where;
  $('plan-warn-where').hidden = !where;
  row.classList.toggle('is-danger', !!warn.danger);
}

function renderPlanWeather(route) {
  renderPlanWarning(route);
  renderPlanFog(route);
  renderPlanSnow(route);
  renderPlanQuake(route);
  renderPlanDust(route);
  renderPlanUnpaved(route);
  renderPlanAlerts(route);
  renderPlanHeat(route);
  if (S.view === 'preview') renderMapWarnings();
  const row = $('plan-weather');
  const w = S.weather;
  row.hidden = !S.settings.weather || onFoot();
  if (row.hidden) return;
  if (route && S.radar?.routeId !== route.id) loadRadar(route);
  if (route && w?.routeId !== route.id) {
    loadWeather(route);
    return;
  }
  const title = $('plan-weather-title');
  const detail = $('plan-weather-detail');
  row.classList.toggle('is-wet', !!(w?.rain?.first || w?.warnings?.length));
  if (!w || w.pending) {
    title.textContent = t('weatherChecking');
    detail.textContent = '';
    return;
  }
  const first = rainAhead(0, route?.id);
  row.classList.toggle('is-wet', !!(first || w?.warnings?.length));
  if (first) title.textContent = rainLine(first, first.ahead);
  else title.textContent = t(w.rainFailed ? 'weatherFailed' : 'weatherClear');
  // The warnings have their own row above.
  detail.textContent = '';
}

// The forecast for the route in the plan, once it's in.
function forecastFor(route) {
  const w = S.weather;
  return S.settings.weather && !onFoot() && route && w?.routeId === route.id && !w.pending ? w.rain : null;
}

/* ---------- Fog in the hills ---------- */

// From the forecast along the way, with the hill tops looked at too (see
// weather.js): where fog is likely when you'd be there.
function renderPlanFog(route) {
  const row = $('plan-fog');
  const fog = forecastFor(route)?.fog;
  row.hidden = !fog;
  if (!fog) return;
  const lang = getLang();
  const road = roadOver(route, Math.max(0, fog.s - 1000), Math.min(route.length, fog.s + 1000));
  const clock = fmtClock(new Date(fog.at), lang);
  const where = road ? t('fogWhere', { road, clock }) : t('fogWhereNoRoad', { distance: fmtDistance(fog.s), clock });
  const vis = fog.vis != null ? ` ${t('fogVis', { distance: fmtDistance(Math.max(50, Math.round(fog.vis / 50) * 50)) })}` : '';
  $('plan-fog-icon').innerHTML = UI.fog;
  $('plan-fog-title').textContent = t(fog.thick ? 'fogThick' : 'fogTitle');
  $('plan-fog-detail').textContent = `${where}${vis} ${t('fogTip')}`;
  $('plan-fog-credit').textContent = t('forecastBy');
}

const FOG_SAY_M = 3000;

// Said once, three kilometres before.
function sayFog(st) {
  if (S.settings.voiceLevel !== 'full' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || onFoot()) return;
  const fog = S.weather?.routeId === S.route.id ? S.weather.rain?.fog : null;
  if (!fog) return;
  const ahead = fog.s - st.s;
  if (ahead > FOG_SAY_M || ahead < -1000 || st.distanceToNext < 400) return;
  const key = `${S.route.id}:${Math.round(fog.s / 1000)}`;
  if (S.fogSaid === key) return;
  S.fogSaid = key;
  speakText(t('fogSay', { distance: sayDistance(Math.max(ahead, 200), getLang()) }), { wait: voice.WAIT_NORMAL_MS });
}

/* ---------- Official warnings abroad ---------- */

// The weather services' warnings in force on the way (alerts-world.js), asked
// once per route that leaves Malaysia; MET Malaysia's own are in the rain row.
function renderPlanAlerts(route) {
  const row = $('plan-alerts');
  if (!route?.coords || !route.countries || route.countries.every((c) => c.cc === 'MY')) { row.hidden = true; return; }
  if (route.alerts === undefined) {
    route.alerts = null;
    const us = route.countries.some((c) => c.cc === 'US');
    Promise.all([
      worldAlerts(route).catch(() => []),
      us ? usAlerts(route, (lng, lat) => countryNow(lng, lat) === 'US').catch(() => []) : [],
    ]).then(([world, nws]) => {
      route.alerts = [...nws, ...world].slice(0, 4);
      if (route.alerts.length && S.view === 'preview' && S.routes[S.selected] === route) renderPlanAlerts(route);
    });
  }
  const list = route.alerts || [];
  row.hidden = !list.length;
  if (row.hidden) return;
  const lang = getLang();
  $('plan-alerts-icon').innerHTML = UI.storm;
  $('plan-alerts-title').textContent = t(list.length === 1 ? 'alertsOne' : 'alertsMany', { n: list.length });
  const when = (ms) => new Intl.DateTimeFormat(localeOf(lang), { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  $('plan-alerts-list').replaceChildren(...list.map((a) => {
    const li = document.createElement('li');
    const what = document.createElement('b');
    what.textContent = a.fire ? t('firesEvent') : `${a.event || a.headline}`;
    const parts = a.fire ? [t('firesWhere', { km: a.fire.km }), 'NASA FIRMS'] : [a.area, a.expires ? t('alertUntil', { time: when(a.expires) }) : '', a.sender].filter(Boolean);
    li.append(what, ` ${parts.join(' · ')}`);
    if (a.severity === 'Extreme' || a.severity === 'Severe') li.classList.add('is-severe');
    return li;
  }));
  $('plan-alerts-credit').textContent = t('alertsCredit');
}

/* ---------- Unpaved roads ---------- */

// Where most roads are paved, unpaved ones aren't asked about.
const PAVED = new Set(['MY', 'SG', 'BN', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'NO', 'CH', 'JP', 'KR', 'TW', 'HK', 'MO', 'AE', 'QA', 'BH', 'IL']);

// Unpaved stretches of the way (routing.js), asked once per route abroad, and
// what rain does to them.
function renderPlanUnpaved(route) {
  const row = $('plan-unpaved');
  const driving = S.mode === 'car' || S.mode === 'motorcycle';
  if (!route?.coords || !driving || !route.countries) { row.hidden = true; return; }
  if (route.unpaved === undefined) {
    route.unpaved = null;
    if (route.countries.some((c) => !PAVED.has(c.cc))) {
      fetchUnpaved(route, { mode: S.mode }).then((list) => {
        route.unpaved = list;
        if (list.length && S.view === 'preview' && S.routes[S.selected] === route) renderPlanUnpaved(route);
      }).catch(() => {});
    }
  }
  const metres = (route.unpaved || []).reduce((sum, x) => sum + (x.to - x.from), 0);
  row.hidden = metres < 2000;
  if (row.hidden) return;
  $('plan-unpaved-icon').innerHTML = UI.hazard;
  $('plan-unpaved-title').textContent = t('unpavedTitle', { km: Math.round(metres / 1000) });
  const rain = forecastFor(route)?.first;
  $('plan-unpaved-detail').textContent = t(rain ? 'unpavedRain' : 'unpavedTip');
}

/* ---------- Dust and sand storms ---------- */

// Asked once per route, only where dust storms happen (dust.js).
function renderPlanDust(route) {
  const row = $('plan-dust');
  if (!route?.coords || onFoot() || !route.countries) { row.hidden = true; return; }
  if (route.dust === undefined) {
    route.dust = null;
    if (route.countries.some((c) => DUST_BELT.has(c.cc))) {
      const samples = routeSamples(route, 0);
      fetch(dustUrl(samples)).then((res) => (res.ok ? res.json() : null)).then((json) => {
        route.dust = json ? dustOn(json, samples) : null;
        if (route.dust && S.view === 'preview' && S.routes[S.selected] === route) renderPlanDust(route);
      }).catch(() => {});
    }
  }
  const dust = route.dust;
  row.hidden = !dust;
  if (!dust) return;
  const clock = fmtClock(new Date(dust.at), getLang());
  const road = roadOver(route, Math.max(0, dust.s - 2000), Math.min(route.length, dust.s + 2000));
  $('plan-dust-icon').innerHTML = UI.fog;
  $('plan-dust-title').textContent = t(dust.kind === 'storm' ? 'dustStormTitle' : 'dustTitle');
  const where = road ? t('snowWhere', { road, clock }) : t('snowWhereNoRoad', { distance: fmtDistance(dust.s), clock });
  $('plan-dust-detail').textContent = `${where} ${t(dust.kind === 'storm' ? 'dustStormTip' : 'dustTip')}`;
  $('plan-dust-credit').textContent = t('dustCredit');
}

/* ---------- Earthquakes ---------- */

// Strong earthquakes near the way in the last two days (quakes.js), asked once
// for the box around the routes, and again after ten minutes.
function renderPlanQuake(route) {
  const row = $('plan-quake');
  if (!route?.coords || onFoot()) { row.hidden = true; return; }
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of S.routes) for (const [lng, lat] of r.coords) { box[0] = Math.min(box[0], lng); box[1] = Math.min(box[1], lat); box[2] = Math.max(box[2], lng); box[3] = Math.max(box[3], lat); }
  const key = box.map((x) => Math.round(x)).join(',');
  if (S.quakes?.key !== key || Date.now() - S.quakes.at > 600e3) {
    S.quakes = { key, at: Date.now(), list: null };
    fetch(quakeUrl(box)).then((res) => (res.ok ? res.json() : null)).then((json) => {
      if (S.quakes?.key !== key) return;
      S.quakes.list = json ? parseQuakes(json) : [];
      if (S.view === 'preview' && S.routes[S.selected]) renderPlanQuake(S.routes[S.selected]);
    }).catch(() => {});
  }
  const near = S.quakes.list ? quakeNear(S.quakes.list, route.coords) : null;
  row.hidden = !near;
  if (!near) return;
  const lang = getLang();
  const hours = Math.max(1, Math.round((Date.now() - near.quake.at) / 3600e3));
  $('plan-quake-icon').innerHTML = UI.hazard;
  $('plan-quake-title').textContent = t('quakeTitle', { mag: near.quake.mag.toFixed(1) });
  $('plan-quake-detail').textContent = `${t('quakeWhere', { km: near.km, ago: fmtDuration(hours * 3600, lang) })} ${t('quakeTip')}`;
  $('plan-quake-credit').textContent = t('quakeCredit');
}

/* ---------- Snow and ice ---------- */

// Snow or ice forecast on the way (weather.js), when you'd be there, with the
// winter tyre rule of the country it's in (road-rules.js).
function renderPlanSnow(route) {
  const row = $('plan-snow');
  const snow = forecastFor(route)?.snow;
  row.hidden = !snow;
  if (!snow) return;
  const lang = getLang();
  const clock = fmtClock(new Date(snow.at), lang);
  const road = roadOver(route, Math.max(0, snow.s - 2000), Math.min(route.length, snow.s + 2000));
  const cc = countryAtS(route.countries, snow.s);
  const winter = cc ? winterLine(cc, snow.at) : null;
  $('plan-snow-icon').innerHTML = UI.storm;
  $('plan-snow-title').textContent = t(snow.kind === 'snow' ? 'snowTitle' : 'iceTitle');
  const where = road ? t('snowWhere', { road, clock }) : t('snowWhereNoRoad', { distance: fmtDistance(snow.s), clock });
  $('plan-snow-detail').textContent = [where, t(snow.kind === 'snow' ? 'snowTip' : 'iceTip'), winter].filter(Boolean).join(' ');
  $('plan-snow-credit').textContent = t('forecastBy');
}

// Said once, five kilometres before.
function saySnow(st) {
  if (S.settings.voiceLevel !== 'full' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST) || onFoot()) return;
  const snow = S.weather?.routeId === S.route.id ? S.weather.rain?.snow : null;
  if (!snow) return;
  const ahead = snow.s - st.s;
  if (ahead > 5000 || ahead < -1000 || st.distanceToNext < 400) return;
  const key = `${S.route.id}:${Math.round(snow.s / 1000)}`;
  if (S.snowSaid === key) return;
  S.snowSaid = key;
  speakText(t(snow.kind === 'snow' ? 'snowSay' : 'iceSay', { distance: sayDistance(Math.max(ahead, 200), getLang()) }), { wait: voice.WAIT_NORMAL_MS });
}

/* ---------- Heat ---------- */

// 35°C or more (MET Malaysia's first level), or feeling 41°C or more, on the
// way or where you get to, when you'd be there.
function renderPlanHeat(route) {
  const row = $('plan-heat');
  const heat = forecastFor(route)?.heat;
  row.hidden = !heat;
  if (!heat) return;
  const lang = getLang();
  const clock = fmtClock(new Date(heat.at), lang);
  const road = heat.end ? null : roadOver(route, Math.max(0, heat.s - 2000), Math.min(route.length, heat.s + 2000));
  $('plan-heat-icon').innerHTML = UI.heat;
  $('plan-heat-title').textContent = t(heat.end ? 'heatEnd' : road ? 'heatRoad' : 'heatTitle', { temp: heat.temp, road, clock });
  const mode = driveMode();
  const feels = heat.feels != null && heat.feels >= heat.temp + 3 ? `${t('heatFeels', { feels: heat.feels })} ` : '';
  $('plan-heat-detail').textContent = feels + t(mode === 'motorcycle' ? 'heatTipRider' : mode === 'bicycle' ? 'heatTipBike' : 'heatTipCar');
  $('plan-heat-credit').textContent = t('forecastBy');
}

// Hot where you've got to: said with the back seat check.
function heatAtArrival() {
  const heat = S.weather?.rain?.heat;
  return heat?.end && Math.abs(heat.at - Date.now()) < 2 * 3600e3 ? heat : null;
}

function openWeather() {
  renderWeatherSheet();
  openOverlay('weather');
}

function renderWeatherSheet() {
  const w = S.weather;
  const lang = getLang();
  const s = S.lastState?.s ?? 0;
  $('weather-radar').textContent = radarLine();
  const rain = $('weather-rain');
  if (!w || w.pending) rain.textContent = t('weatherChecking');
  else if (w.rainFailed) rain.textContent = t('weatherFailed');
  else if (!w.rain?.first) rain.textContent = t('weatherClear');
  else {
    const first = w.rain.first;
    rain.textContent = rainLine(first, Math.max(0, first.s - s));
    const worst = w.rain.worst;
    if (worst && worst.kind !== first.kind) {
      const more = document.createElement('span');
      more.textContent = t('worstLater', { what: rainLine(worst, Math.max(0, worst.s - s)) });
      rain.append(more);
    }
  }
  const box = $('weather-warnings');
  const parts = [];
  if (w?.warnings?.length) {
    const head = document.createElement('p');
    head.className = 'warnings-title';
    head.textContent = t('warningsTitle');
    parts.push(head);
    for (const item of w.warnings) {
      const card = document.createElement('div');
      card.className = `warning${item.danger ? ' is-danger' : ''}`;
      const strong = document.createElement('strong');
      strong.textContent = item.heading[lang] || item.heading.en;
      const text = document.createElement('p');
      text.textContent = item.text[lang] || item.text.en;
      card.append(strong, text);
      if (item.until) {
        const until = document.createElement('p');
        until.textContent = t('warningUntil', { when: fmtClock(new Date(item.until), lang) });
        card.append(until);
      }
      parts.push(card);
    }
    if (w.warnings.some((x) => x.flood)) {
      const flood = document.createElement('p');
      flood.className = 'warnings-title';
      flood.textContent = t('floodRisk');
      parts.push(flood);
    }
  } else if (w?.warningsFailed) {
    const failed = document.createElement('p');
    failed.className = 'tip';
    failed.textContent = t('warningsFailed');
    parts.push(failed);
  }
  box.replaceChildren(...parts);
}

function sayWeather(st) {
  if (S.settings.voiceLevel !== 'full' || S.simScrub || (S.sim && S.sim.factor >= SIM_FAST)) return;
  const rain = rainAhead(st.s);
  if (!rain || rain.ahead > RAIN_SAY_M || st.distanceToNext < 400) return;
  const key = `${S.route.id}:${rain.kind}:${rain.radar ? 'radar' : 'forecast'}`;
  if (S.weatherSaid === key) return;
  S.weatherSaid = key;
  const lang = getLang();
  const distance = sayDistance(Math.max(rain.ahead, 200), lang);
  let text = rain.radar ? t('radarSay', { what: t(`radar_${rain.kind}`), distance }) : t(`${rain.kind}Say`, { distance });
  // On a motorbike: where to put the raincoat on, and where not to.
  if (driveMode() === 'motorcycle') text += ` ${t('riderSay')}`;
  // In a car, lights on in the rain (a motorbike's are on all the time).
  else if (driveMode() === 'car' && S.settings.roadWarnings) text += ` ${t('lightsRain')}`;
  speakText(dress(S.settings.voiceCharacter, 'rain', text, lang), { wait: voice.WAIT_JOKE_MS });
}

/* ---------- Who's talking ---------- */

function renderCharacters() {
  const lang = getLang();
  $('voice-chars').replaceChildren(...CHARACTER_IDS.map((id) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'char-opt';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(S.settings.voiceCharacter === id));
    const name = document.createElement('strong');
    name.textContent = characterName(id, lang);
    const about = document.createElement('span');
    about.textContent = characterAbout(id, lang);
    btn.append(name, about);
    // Accents come only with the human voices. The phone's voice is the same for all.
    if (voice.humanVoicesOffered()) {
      const tag = document.createElement('small');
      tag.textContent = characterTag(id, lang);
      btn.append(tag);
    }
    btn.addEventListener('click', () => chooseCharacter(id));
    li.append(btn);
    return li;
  }));
}

function chooseCharacter(id) {
  setSetting('voiceCharacter', id);
  voice.setVoiceStyle(characterVoice(id));
  voice.setVoiceCharacter(id);
  renderCharacters();
  renderVoiceStatus();
  trySample();
}

// The first time a character speaks, their voice is being made, which takes a while.
// Afterwards it says if that wasn't a human voice, and why, so it's never a mystery.
function hearNow(line) {
  voice.unlockVoice();
  const hint = $('voice-wait');
  hint.textContent = voice.humanVoice() === 'on' ? t('voicePreparing') : '';
  voice.speak(line, { evenIfMuted: true, wait: voice.WAIT_SAMPLE_MS, onStart: () => { hint.textContent = ''; } }).then((heard) => {
    if (heard !== 'phone' || !voice.humanVoicesOffered() || !castSpeaks()) return;
    const why = voice.voiceProblem() || (voice.humanVoice() === 'on' ? t('voiceTooSlow') : t('voiceNotConnected'));
    hint.textContent = t('voiceHeardPhone', { why });
    renderVoiceStatus();
  });
}

// Runs one real line through the server, and reports on it in full.
async function checkVoiceNow() {
  const box = $('voice-report');
  const check = $('voice-check');
  check.disabled = true;
  box.replaceChildren(t('voiceChecking'));
  const { kind, report } = await voice.testHumanVoice(S.settings.voiceCharacter, getLang());
  check.disabled = false;
  const summary = document.createElement('p');
  summary.className = kind === 'works' ? 'voice-good' : 'voice-bad';
  summary.textContent = t(`voiceReport_${kind.replace('-', '_')}`);
  const parts = [summary];
  if (report) {
    const details = document.createElement('pre');
    details.className = 'voice-trace';
    const steps = (report.steps || []).map((n) => [n.step, n.status, n.ms != null ? `${n.ms}ms` : '', n.voice, n.why].filter((x) => x != null && x !== '').join(' '));
    details.textContent = [`${report.engine ?? '-'} ${report.who ?? ''} ${report.lang ?? ''} ${report.where ?? ''} ${report.problem ?? ''} ${report.status ?? ''}`.replace(/\s+/g, ' ').trim(), ...steps].join('\n');
    parts.push(details);
  }
  box.replaceChildren(...parts);
  renderVoiceStatus();
  if (kind === 'works') trySample();
}

function trySample() {
  hearNow(sample(S.settings.voiceCharacter, getLang(), t('voiceSample')));
}

// Hear what a character would say, without having to break the speed limit to find out.
function tryMoment(key) {
  const who = S.settings.voiceCharacter;
  const lang = getLang();
  const limit = 90;
  let line;
  if (key === 'rain') line = dress(who, 'rain', t('rainSay', { distance: sayDistance(2000, lang) }), lang);
  else if (key === 'arrive') line = dress(who, 'arrive', t('arriveSample'), lang);
  else line = momentLine(key, limit);
  hearNow(line);
}

function setVoiceLevel(level) {
  setSetting('voiceLevel', level);
  renderSegments();
}

/* ---------- HUD: read in the windscreen ---------- */

function openHud() {
  openOverlay('hudmode');
  $('hudmode').classList.toggle('is-mirror', S.settings.hudMirror);
  document.documentElement.requestFullscreen?.()?.catch?.(() => {});
  S.hudKey = null;
  showHudControls();
  if (S.lastState && S.fix) renderHud(S.lastState, S.fix);
}

function leaveFullscreen() {
  clearTimeout(S.hudTimer);
  if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
}

function showHudControls() {
  $('hm-controls').classList.remove('is-hidden');
  clearTimeout(S.hudTimer);
  S.hudTimer = setTimeout(() => $('hm-controls').classList.add('is-hidden'), HUD_CONTROLS_MS);
}

function renderHudMirror() {
  $('hm-mirror').textContent = t(S.settings.hudMirror ? 'hudMirrorOn' : 'hudMirrorOff');
  $('hudmode').classList.toggle('is-mirror', S.settings.hudMirror);
}

function renderHudInk() {
  const ink = HUD_INKS.includes(S.settings.hudInk) ? S.settings.hudInk : 'white';
  $('hudmode').dataset.ink = ink;
  $('hm-inks').setAttribute('aria-label', t('hudInk'));
  $('hm-inks').replaceChildren(...HUD_INKS.map((name) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hm-ink ink-${name}`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(name === ink));
    b.setAttribute('aria-label', t(`ink_${name}`));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setSetting('hudInk', name);
      renderHudInk();
      showHudControls();
    });
    return b;
  }));
}

function renderHud(st, fix) {
  const next = st.next;
  const key = `${st.nextIndex}:${S.route.id}:${getLang()}`;
  if (S.hudKey !== key) {
    S.hudKey = key;
    $('hm-arrow').innerHTML = turnIcon(next);
    const d = describe(next, getLang());
    $('hm-road').textContent = d.road || d.ref || d.action;
  }
  $('hm-distance').textContent = fmtDistance(st.distanceToNext);
  $('hm-bar-fill').style.transform = `scaleX(${clamp(1 - st.distanceToNext / HUD_BAR_M, 0, 1)})`;
  const known = fix.speed != null;
  const kmh = known ? Math.round(fix.speed * 3.6) : 0;
  $('hm-speed').textContent = known ? String(kmh) : '–';
  const limit = currentLimit(st);
  $('hm-limit').hidden = !limit;
  if (limit) $('hm-limit').textContent = String(limit);
  $('hm-speed').parentElement.classList.toggle('is-over', !!(limit && kmh > limit + OVER_BY_KMH));
  const lang = getLang();
  const left = timeLeft(st);
  $('hm-eta').replaceChildren(fmtDuration(left, lang));
  const rest = document.createElement('span');
  rest.textContent = fmtClock(new Date(Date.now() + left * 1000), lang);
  $('hm-eta').append(rest);

  const lanes = onFoot() ? null : lanesNow(st);
  $('hm-lanes').hidden = !lanes;
  $('hm-face').classList.toggle('has-lanes', !!lanes);
  if (lanes) fillLanes($('hm-lanes'), lanes);
  else $('hm-lanes').dataset.key = '';

  const toll = st.onRoute && !onFoot() ? tollAhead(S.tolls, st.s) : null;
  $('hm-toll').hidden = !toll;
  if (toll) $('hm-toll-distance').textContent = fmtDistance(Math.max(toll.ahead, 10));
  const jam = S.settings.traffic && st.onRoute && !onFoot() ? jamAhead(S.traffic, st.s) : null;
  $('hm-jam').hidden = !jam;
  if (jam) {
    $('hm-jam-icon').innerHTML = UI[JAM_ICONS[jam.jam.kind]];
    $('hm-jam-word').textContent = t(`jam_${jam.jam.kind}`);
    $('hm-jam-distance').textContent = jam.inside ? '' : fmtDistance(Math.max(jam.ahead, 10));
    $('hm-jam-more').textContent = jam.jam.kind === 'ROAD_CLOSURE' || (!jam.inside && jam.delay < 60) ? ''
      : jam.inside ? t('jamLeft', { distance: fmtDistance(Math.max(jam.left, 10)) }) : t('jamDelay', { time: fmtDuration(jam.delay, lang) });
  }

  const tired = !!(S.watch?.tired && !onFoot());
  $('hm-rest').hidden = !tired;
  // Upright there's only room for one, so the most pressing goes first.
  const first = [['hm-toll', toll], ['hm-jam', jam], ['hm-rest', tired]].find(([, on]) => on)?.[0];
  for (const id of ['hm-toll', 'hm-jam', 'hm-rest']) $(id).classList.toggle('is-first', id === first);
  if (tired) $('hm-rest-more').textContent = t('hudRestMore', { hours: Math.floor(S.watch.driving / 3600000) });
}

/* ---------- Controlling a simulated drive ---------- */

function renderSimPanel() {
  const on = !!S.sim;
  $('sim-panel').hidden = !on;
  $('sim-seek').hidden = !on;
  $('nav-bar').classList.toggle('is-sim', on);
  if (!on) return;
  label($('sim-play'), t(S.sim.paused ? 'simPlay' : 'simPause'), S.sim.paused ? UI.play : UI.pause);
  $('sim-speeds').replaceChildren(...SIM_SPEEDS.map((factor) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(S.sim.factor === factor));
    b.textContent = `${factor}×`;
    b.addEventListener('click', () => setSimSpeed(factor));
    return b;
  }));
}

function setSimSpeed(factor) {
  if (!S.sim) return;
  S.sim.setFactor(factor);
  setSetting('simSpeed', factor);
  renderSimPanel();
}

function toggleSimPause() {
  if (!S.sim) return;
  if (S.sim.paused) S.sim.resume();
  else S.sim.pause(motion.s ?? S.sim.s);
  renderSimPanel();
}

// Put the simulated car anywhere on the route, without it counting as a detour.
function simSeek(target) {
  const route = S.route;
  if (!S.sim || !route || !S.guidance) return;
  const s = clamp(target, 0, Math.max(0, route.length - SIM_END_GAP_M));
  S.guidance.jumpTo(s);
  motion.jump(s, performance.now());
  // The car would have used this much by here, whichever way it got here.
  S.drivenKm = s / 1000;
  S.tripKm = s / 1000;
  S.lastDrivenS = s;
  S.rangeSpoken = 0;
  // Stops before here are behind you, and those after it are still to come.
  const passed = route.maneuvers.filter((m) => m.isStop && s >= m.beginDist - 25).length;
  S.stops = S.simStops.slice(passed);
  mapView?.setStopPins(stopPins());
  $('refill').hidden = true;
  S.following = true;
  S.poseStale = true;
  S.lastTrimS = null;
  S.lastSignKey = null;
  $('btn-recenter').hidden = true;
  clearTimeout(S.followTimer);
  $('nav-strip').dataset.key = '';
  // Lane counts may not have been fetched for the stretch you've landed on.
  if (!S.simScrub) S.laneFetch.until = 0;
  S.sim.seek(s);
  mapView?.setRemaining(route, s);
  setStripProgress($('nav-strip'), s / route.length);
  $('sim-seek').setAttribute('aria-valuenow', String(Math.round((s / route.length) * 100)));
}

function simNextTurn() {
  const st = S.lastState;
  if (!S.sim || !st) return;
  const list = S.route.maneuvers;
  let i = st.nextIndex;
  // Already just before this one: on to the one after.
  if (st.distanceToNext <= SIM_LEAD_M + 10 && i < list.length - 1) i++;
  const to = list[i].beginDist - SIM_LEAD_M;
  if (to > st.s) simSeek(to);
}

function openSteps() {
  if (!S.sim || !S.route) return;
  renderSteps();
  openOverlay('steps');
  $('steps-list').querySelector('.is-next')?.scrollIntoView({ block: 'center' });
}

function renderSteps() {
  const at = S.lastState?.s ?? 0;
  const next = S.lastState?.nextIndex;
  const lang = getLang();
  // The first is only "head off", which is already behind you or right here.
  $('steps-list').replaceChildren(...S.route.maneuvers.map((m, i) => {
    if (i === 0) return null;
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `place step${m.beginDist < at ? ' is-past' : ''}${i === next ? ' is-next' : ''}`;
    const icon = document.createElement('span');
    icon.className = 'step-icon';
    icon.innerHTML = turnIcon(m);
    const text = document.createElement('span');
    text.className = 'step-text';
    const d = describe(m, lang);
    const strong = document.createElement('strong');
    strong.textContent = d.road ? `${d.action} ${d.road}` : d.action;
    const where = document.createElement('span');
    where.textContent = t('stepAt', { distance: fmtDistance(m.beginDist) });
    text.append(strong, where);
    btn.append(icon, text);
    btn.addEventListener('click', () => {
      history.back();
      simSeek(m.beginDist - SIM_LEAD_M);
    });
    li.append(btn);
    return li;
  }).filter(Boolean));
}

function wireSimSeek() {
  const el = $('sim-seek');
  const at = (e) => {
    const r = $('nav-strip').getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1) * S.route.length;
  };
  let dragging = false, lastS = 0, lastMove = 0;
  el.addEventListener('pointerdown', (e) => {
    if (!S.sim) return;
    dragging = true;
    el.setPointerCapture?.(e.pointerId);
    S.sim.held = true;
    S.simScrub = true;
    lastS = at(e);
    simSeek(lastS);
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging || !S.sim) return;
    lastS = at(e);
    const now = performance.now();
    if (now - lastMove < 60) return;
    lastMove = now;
    simSeek(lastS);
  });
  const finish = () => {
    if (!dragging) return;
    dragging = false;
    if (!S.sim) return;
    S.sim.held = false;
    S.simScrub = false;
    simSeek(lastS);
  };
  el.addEventListener('pointerup', finish);
  el.addEventListener('pointercancel', finish);
  el.addEventListener('keydown', (e) => {
    if (!S.sim) return;
    const step = S.route.length / 50;
    const now = S.lastState?.s ?? 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') simSeek(now + step);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') simSeek(now - step);
    else return;
    e.preventDefault();
  });
}

function clearEndArmed() {
  clearTimeout(S.endArmedTimer);
  S.endArmedTimer = null;
  $('btn-end').classList.remove('is-armed');
  $('btn-end').textContent = t('end');
}

function onEndTap() {
  // Two taps, so a bump on a mount can't end the trip.
  if (S.endArmedTimer) { endTrip(); return; }
  $('btn-end').classList.add('is-armed');
  $('btn-end').textContent = t('endConfirm');
  S.endArmedTimer = setTimeout(clearEndArmed, 3500);
}

/* ---------- Keeping the screen on ---------- */

async function acquireWake() {
  if (S.view !== 'nav' && S.overlay !== 'ride') return;
  const awake = nativePlugin('KeepAwake');
  if (awake) {
    S.wake = { release: () => Promise.resolve(awake.allowSleep()).catch(() => {}) };
    Promise.resolve(awake.keepAwake()).catch(() => {});
    return;
  }
  try {
    S.wake = await navigator.wakeLock.request('screen');
    S.wake.addEventListener('release', () => { S.wake = null; });
  } catch {
    if (!S.wakeWarned) { S.wakeWarned = true; toast(t('noWake'), 6000); }
  }
}

function releaseWake() {
  try { S.wake?.release(); } catch { /* already gone */ }
  S.wake = null;
}

window.addEventListener('error', (e) => rememberError(e.message, e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : ''));
window.addEventListener('unhandledrejection', (e) => rememberError(e.reason?.message || String(e.reason), 'promise'));

document.addEventListener('visibilitychange', () => {
  // Back in Pintu soon after looking on Google Maps: offer to paste what was copied there.
  if (!document.hidden && S.googleAt && Date.now() - S.googleAt < GOOGLE_BACK_MS && !$('search').hidden) {
    S.backFromGoogle = true;
    renderSearch(S.lastResults || []);
  }
  if (document.hidden) {
    S.hiddenAt = Date.now();
    if (S.view === 'nav' && !S.sim) {
      S.driveLog?.event('left the app');
      S.driveLog?.save();
      // A web page gets no location while another app is in front, so say so,
      // once a trip, while there's still a moment to speak.
      if (!S.awayWarned && !gps.bg && S.settings.voiceLevel !== 'off' && window.speechSynthesis) {
        S.awayWarned = true;
        try {
          const u = new SpeechSynthesisUtterance(t('awaySay'));
          u.lang = voice.chooseVoice(window.speechSynthesis.getVoices?.() || [], getLang()).tag;
          window.speechSynthesis.speak(u);
        } catch { /* nothing to be done */ }
      }
    }
    return;
  }
  if (S.settings.theme === 'auto') applyTheme();
  renderClock();
  renderPrayer();
  if (S.view !== 'nav') return;
  acquireWake();
  if (!S.sim && !gps.bg) gps.restart();
  const away = Date.now() - S.hiddenAt;
  if (away > 5000 && S.guidance) {
    toast(t('resumed'));
    const p = S.guidance.repeat();
    if (p) say(p);
  }
});

/* ---------- Picking up an interrupted trip ---------- */

function offerResume() {
  const trip = load('trip', null);
  if (!trip || !trip.dest || Date.now() - trip.at > TRIP_MAX_AGE) {
    remove('trip');
    return;
  }
  $('resume-text').textContent = t('resumeAsk', { place: trip.dest.name });
  $('resume').hidden = false;
  S.resumeTrip = trip;
}

function resumeTrip() {
  const trip = S.resumeTrip;
  $('resume').hidden = true;
  S.mode = trip.mode;
  S.avoidTolls = trip.avoidTolls;
  S.stops = trip.stops || [];
  S.start = null;
  voice.unlockVoice();
  S.startWhenRouted = true;
  S.parkAt = trip.parkAt || null;
  pushHistory('preview');
  openPreview(trip.dest, { keepParking: true });
}

/* ---------- Moving to another phone ---------- */

// Everything this phone remembers, locked with a code made here; the code
// opens it in Pintu on another phone, or in the Play Store's Pintu. See move.js.
const moveWords = (err) => ({ tooBig: 'moveTooBig', notFound: 'moveNotFound', wrongCode: 'moveWrong' }[err instanceof MoveError ? err.code : ''] || 'moveOffline');

async function makeMoveCode() {
  const btn = $('move-make');
  btn.disabled = true;
  $('move-status').textContent = t('moveMaking');
  try {
    const { code, until } = await makeMove();
    $('move-code').textContent = showCode(code);
    $('move-code-note').textContent = t('moveCodeNote', { date: new Date(until).toLocaleDateString(localeOf(getLang()), { day: 'numeric', month: 'long' }) });
    $('move-code-box').hidden = false;
    $('move-status').textContent = '';
  } catch (err) {
    $('move-status').textContent = t(moveWords(err));
  }
  btn.disabled = false;
}

async function takeMoveCode() {
  const code = readCode($('move-enter').value);
  if (!code) {
    $('move-status').textContent = t('moveBadCode');
    return;
  }
  const btn = $('move-take');
  btn.disabled = true;
  $('move-status').textContent = t('moveTaking');
  try {
    const { count } = await takeMove(code);
    $('move-status').textContent = t('moveDone', { n: count });
    // Everything just put here is read afresh.
    setTimeout(() => location.reload(), 900);
  } catch (err) {
    $('move-status').textContent = t(moveWords(err));
    btn.disabled = false;
  }
}

// A backup as a file: downloaded in a browser; in the Android app, written out
// and handed to the share sheet, to keep in Drive or Files.
async function saveBackup() {
  const name = backupName();
  const text = backupText();
  const appShare = nativePlugin('Share');
  const fs = nativePlugin('Filesystem');
  if (appShare && fs) {
    try {
      const path = `pintu/${name}`;
      await fs.writeFile({ path, data: text, directory: 'CACHE', encoding: 'utf8', recursive: true });
      const { uri } = await fs.getUri({ path, directory: 'CACHE' });
      await appShare.share({ title: name, files: [uri], dialogTitle: t('setBackup') });
    } catch { /* cancelled */ }
    return;
  }
  saveFile(name, text, 'application/json');
}

async function loadBackup(file) {
  if (!file) return;
  const status = $('backup-status');
  try {
    const { count } = restoreBackup(await file.text());
    status.textContent = t('backupDone', { n: count });
    setTimeout(() => location.reload(), 900);
  } catch {
    status.textContent = t('backupBad');
  }
  $('backup-load').value = '';
}

/* ---------- On a car's screen (Android Auto) ---------- */

// The Android app shows this page on the car's screen: the map, with the speed
// and warnings, while the car's own cards show the next turn and the arrival.
// Places are chosen on the car's screen, from its lists. See car.js.
function beginCarScreen() {
  document.documentElement.classList.add('is-car');
  if (onFoot()) S.mode = S.returnMode || (load('mode', 'car') === 'motorcycle' ? 'motorcycle' : 'car');
  startCar(onCarCommand);
  gps.useBackground(nativePlugin('BackgroundGeolocation'), t('bgMessage'));
  S.wantCenter = true;
  gps.start();
  // A trip under way carries on.
  $('resume').hidden = true;
  if (S.resumeTrip) resumeTrip();
  // While the car's screen has Pintu, the phone's own Pintu stays quiet.
  const beat = () => save('carScreen', Date.now());
  beat();
  setInterval(beat, CAR_BEAT_MS);
  addEventListener('pagehide', () => remove('carScreen'));
  renderCar();
}

// On the phone, while the car's screen has Pintu: a word saying so, and no
// second voice. Back to normal once the car's screen has gone.
function watchCarScreen() {
  const check = () => {
    const on = carActive(carSeenAt(load('carScreen', 0)));
    if (on === !!S.carElsewhere) return;
    S.carElsewhere = on;
    $('car-elsewhere-title').textContent = t('carElsewhere');
    $('car-elsewhere-text').textContent = t('carElsewhereText');
    $('car-elsewhere').hidden = !on;
    voice.setMuted(on || !!S.settings.muted);
  };
  check();
  setInterval(check, 3000);
}

function onCarCommand(kind, data) {
  if (kind === 'area') { carArea(data); return; }
  if (kind === 'dark') {
    S.carTheme = data.on ? 'night' : 'day';
    applyTheme();
    S.carDirty = true;
    return;
  }
  if (kind === 'places') { sendPlaces(carPlaces()); return; }
  if (kind === 'search') { carSearch(String(data.q || '').trim().slice(0, 100)); return; }
  if (kind === 'go') { carGo(String(data.id || '')); return; }
  if (kind === 'mute') {
    const muted = typeof data.on === 'boolean' ? data.on : !S.settings.muted;
    setSetting('muted', muted);
    voice.setMuted(muted);
    renderMute();
    return;
  }
  if (kind === 'stop') {
    S.startWhenRouted = false;
    if (S.view === 'nav') endTrip();
    else if (S.view === 'preview') {
      leaveDestination();
      replaceHistory('idle');
      show('idle');
    } else if (S.view === 'arrival') $('arrival-done').click();
    renderCar();
    return;
  }
  if (kind === 'done' && S.view === 'arrival') $('arrival-done').click();
}

// The part of the car's screen its cards leave clear, sent in the screen's own
// pixels: as the page's, for the map and for where the speed goes.
function carArea(a) {
  const w = Number(a.width), h = Number(a.height);
  if (!(w > 0 && h > 0)) return;
  const k = innerWidth / w;
  const c = {
    left: Math.max(0, a.left * k),
    top: Math.max(0, a.top * k),
    right: Math.max(0, (w - a.right) * k),
    bottom: Math.max(0, (h - a.bottom) * k),
  };
  S.carInsets = c;
  const root = document.documentElement.style;
  for (const [side, v] of Object.entries(c)) root.setProperty(`--car-${side}`, `${Math.round(v)}px`);
  S.poseStale = true;
}

// Home, work and the places gone to lately, for the car's list.
function carPlaces() {
  const out = [];
  S.carPicks = new Map();
  const saved = savedPlaces();
  for (const kind of SAVED_KINDS) {
    const p = saved[kind];
    if (!p) continue;
    S.carPicks.set(kind, { ...p, name: p.name || t(kind) });
    out.push({ id: kind, kind, name: t(kind), detail: p.name || '', far: carFar(p) });
  }
  load('recents', []).slice(0, 8).forEach((p, i) => {
    const id = `r${i}`;
    S.carPicks.set(id, p);
    out.push({ id, kind: 'recent', name: p.name, detail: p.detail || '', far: carFar(p) });
  });
  return out;
}

const carFar = (p) => (S.fix && Number.isFinite(p?.lat) ? fmtDistance(haversine([S.fix.lng, S.fix.lat], [p.lng, p.lat])) : '');

// A search typed on the car's screen (when parked), answered in its list.
async function carSearch(q) {
  S.carSearchCtrl?.abort();
  const ctrl = new AbortController();
  S.carSearchCtrl = ctrl;
  if (!q) { sendResults([]); return; }
  const near = S.fix;
  let list = [];
  try {
    list = (await find(q, { near, signal: ctrl.signal, wait: false, server: CONFIG.server })).slice(0, 8);
  } catch { list = []; }
  if (ctrl.signal.aborted) return;
  S.carFound = list;
  sendResults(list.map((p, i) => ({ id: `s${i}`, kind: 'found', name: p.name, detail: p.detail || '', far: carFar(p) })));
}

// Off to a place chosen on the car's screen, straight away, by the best way.
function carGo(id) {
  const place = S.carPicks?.get(id) || (/^s\d+$/.test(id) ? S.carFound?.[Number(id.slice(1))] : null);
  if (!place) return;
  if (S.view === 'nav') endTrip();
  if (onFoot()) S.mode = S.returnMode || 'car';
  voice.unlockVoice();
  if (!place.unnamed && id.startsWith('s')) addRecent(place);
  S.stops = [];
  S.start = null;
  S.startWhenRouted = true;
  pushHistory('preview');
  openPreview({ ...place });
  renderCar();
}

// What the car's cards show: the next turn and the one after, how far, and
// when you'll arrive; or that the way is being found; or that you've arrived.
function renderCar() {
  if (!onCarScreen()) return;
  const lang = getLang();
  // The car screen's own few buttons are in four languages: English for the rest.
  const state = { mode: 'idle', lang: CAR_LANGS.has(lang) ? lang : 'en', muted: !!S.settings.muted };
  if (S.view === 'nav' && S.route && S.lastState) {
    const st = S.lastState;
    state.mode = 'nav';
    state.dest = S.dest?.name || '';
    if (st.next) state.step = { ...carStep(st.next, describe(st.next, lang), carIcon(st.next)), dist: distanceOnCard(st.distanceToNext) };
    if (st.then) state.then = carStep(st.then, describe(st.then, lang), carIcon(st.then));
    const left = timeLeft(st);
    state.arrive = Math.round((Date.now() + left * 1000) / 60000) * 60000;
    state.left = Math.max(60, Math.round(left / 60) * 60);
    state.far = distanceOnCard(st.remainingDistance);
  } else if (S.view === 'preview' && S.dest) {
    state.dest = S.dest.name || '';
    if (S.routeState === 'error') {
      state.mode = 'error';
      state.error = t(S.routeError || 'errOffline');
    } else state.mode = 'routing';
  } else if (S.view === 'arrival') {
    state.mode = 'arrived';
    state.dest = $('arrival-place').textContent;
  }
  sendState(state);
}

const CAR_LANGS = new Set(['ms', 'en', 'zh', 'ta']);
function carIcon(m) {
  const key = m.type === 26 ? `t26-${m.roundabout_exit_count || 0}` : `t${m.type}`;
  sendIcon(key, turnIcon(m));
  return key;
}

/* ---------- Wiring ---------- */

function setSetting(key, value) {
  S.settings[key] = value;
  save('settings', S.settings);
}

// Words, units and names in `lang`, or in English if its words can't be had yet.
async function useLanguage(lang) {
  await loadLang(lang);
  setLang(lang);
  const got = getLang() === lang ? lang : 'en';
  setLang(got);
  setUnitLang(got);
  setNameLang(got);
  voice.setVoiceLang(got);
  return got === lang;
}

async function changeLanguage(lang) {
  setSetting('lang', lang);
  const ready = await useLanguage(lang);
  // Another was tapped while this one's words were on the way.
  if (S.settings.lang !== lang) return;
  // No signal for its words: they come as soon as there is.
  if (!ready) addEventListener('online', () => { if (S.settings.lang === lang) changeLanguage(lang); }, { once: true });
  applyStaticText();
  renderSegments();
  renderRoutes();
  S.lastSignKey = null;
  if (S.lastState) { renderSign(S.lastState); renderEta(S.lastState); }
  $('chips').dataset.key = '';
  renderChips();
  // The morning message comes in the language Pintu speaks.
  if (commuteSettings().on) changeCommute({});
}

function wire() {
  $('preview').addEventListener('animationend', updateBottomInset);
  $('where').addEventListener('click', openSearch);
  $('saved-home').addEventListener('click', () => goSaved('home'));
  $('car-pill').addEventListener('click', openCar);
  $('car-back').addEventListener('click', () => history.back());
  $('car-go').addEventListener('click', () => (savedCar() ? walkToCar() : saveCarHere()));
  $('car-here').addEventListener('click', saveCarHere);
  $('car-found').addEventListener('click', () => { forgetCar(); history.back(); });
  $('car-note').addEventListener('change', (e) => setCarNote(e.target.value));
  $('arrival-car-note').addEventListener('change', (e) => setCarNote(e.target.value));
  $('placecard-back').addEventListener('click', () => history.back());
  $('placecard-go').addEventListener('click', goTapped);
  $('placecard-share').addEventListener('click', sharePlace);
  $('placecard-fix').addEventListener('click', () => {
    const p = S.tapped;
    if (p) openFixMap({ lng: p.lng, lat: p.lat, name: p.name || '' });
  });
  $('fix-back').addEventListener('click', () => history.back());
  $('fix-send').addEventListener('click', sendFix);
  $('fix-set-btn').addEventListener('click', () => openFixPick(null));
  $('plan-drop-go').addEventListener('click', toggleDropOff);
  $('passenger-on').addEventListener('change', (e) => { S.passenger = e.target.checked; });
  $('btn-plates').addEventListener('click', openPlates);
  $('plates-open').addEventListener('click', openPlates);
  $('plates-back').addEventListener('click', () => history.back());
  $('plates-reset').addEventListener('click', () => { remove('plates'); renderPlates(); });
  $('plan-leave-remind').addEventListener('click', toggleLeaveRemind);
  $('plan-pack').addEventListener('click', () => { S.packOpen = !S.packOpen; renderPlanPack(); });
  $('lockturns-on').addEventListener('change', (e) => setLockTurns(e.target.checked));
  $('backup-save').addEventListener('click', saveBackup);
  $('backup-load').addEventListener('change', (e) => loadBackup(e.target.files?.[0]));
  $('contrast-on').addEventListener('change', (e) => { setSetting('contrast', e.target.checked); applyContrast(); });
  $('plan-order-go').addEventListener('click', useStopOrder);
  $('explore-back').addEventListener('click', () => history.back());
  for (const b of document.querySelectorAll('.explore-chip')) b.addEventListener('click', () => openExplore(b.dataset.cat));
  $('saved-work').addEventListener('click', () => goSaved('work'));
  $('camera-on').addEventListener('change', (e) => {
    setSetting('speedCameras', e.target.checked);
    if (!e.target.checked) $('camera-alert').hidden = true;
  });
  $('road-on').addEventListener('change', (e) => {
    setSetting('roadWarnings', e.target.checked);
    $('lights-say').disabled = !e.target.checked;
    if (!e.target.checked) $('road-alert').hidden = true;
    else if (S.view === 'nav' && S.route && !S.featurePool?.length) loadFeatures(S.route);
  });
  $('lights-say').addEventListener('change', (e) => setSetting('sayLights', e.target.checked));
  $('offline-on').addEventListener('change', (e) => setSetting('offlineMap', e.target.checked));
  $('roam-on').addEventListener('change', (e) => { setSetting('dataSaverAbroad', e.target.checked); onRoaming(); });
  $('home-country').addEventListener('change', (e) => { setSetting('home', e.target.value); S.fxWorld = null; onRoaming(); });
  $('plan-savemap-go').addEventListener('click', saveMapNow);
  $('update-check').addEventListener('click', checkUpdateNow);
  $('welcome-ok').addEventListener('click', () => { $('welcome').hidden = true; clearTimeout(S.welcomeTimer); });
  $('keep-drive').addEventListener('change', (e) => {
    setSetting('keepDrive', e.target.checked);
    if (!e.target.checked) {
      forgetDrive();
      S.driveLog = null;
      $('report-drive-row').hidden = true;
    }
  });
  $('report-btn').addEventListener('click', sendReport);
  $('placecard-fuel-queue').addEventListener('click', () => sayFuelStation('fuelQueue'));
  $('placecard-fuel-none').addEventListener('click', () => sayFuelStation('noFuel'));
  $('keep-trips').addEventListener('change', (e) => setSetting('keepTrips', e.target.checked));
  $('summary-open').addEventListener('click', openSummary);
  $('wrapped-close').addEventListener('click', () => history.back());
  $('wrapped-prev').addEventListener('click', () => stepWrapped(-1));
  $('wrapped-next').addEventListener('click', () => stepWrapped(1));
  addEventListener('keydown', (e) => {
    if (S.overlay !== 'wrapped') return;
    if (e.key === 'ArrowRight') stepWrapped(1);
    if (e.key === 'ArrowLeft') stepWrapped(-1);
  });
  $('summary-back').addEventListener('click', () => history.back());
  $('month-prev').addEventListener('click', () => shiftMonth(-1));
  $('month-next').addEventListener('click', () => shiftMonth(1));
  $('month-forget').addEventListener('click', forgetMonths);
  for (const value of ['auto', 'on', 'off']) $(`saver-${value}`).addEventListener('click', () => setSaverSetting(value));
  $('search-mic').addEventListener('click', voiceSearch);
  $('where-mic').addEventListener('click', () => {
    openSearch();
    voiceSearch();
  });
  $('traffic-map-on').addEventListener('change', (e) => {
    setSetting('trafficMap', e.target.checked);
    syncTrafficMap();
  });
  $('btn-traffic').addEventListener('click', toggleTrafficMap);
  $('faster-yes').addEventListener('click', acceptFaster);
  $('faster-no').addEventListener('click', declineFaster);
  $('plan-charge').addEventListener('click', planChargingStops);
  $('traffic-on').addEventListener('change', (e) => {
    setSetting('traffic', e.target.checked);
    $('traffic-map-on').disabled = !e.target.checked;
    syncTrafficMap();
    if (!e.target.checked) {
      $('jam-alert').hidden = true;
      $('hm-jam').hidden = true;
    } else if (S.view === 'nav') {
      loadTraffic();
    }
  });
  $('plan-arrive-time').addEventListener('input', () => { renderPlanArrive(S.routes[S.selected]); renderPlanOpen(S.routes[S.selected]); renderPlanSun(S.routes[S.selected]); renderPlanHoliday(S.routes[S.selected]); });
  $('plan-best').addEventListener('click', () => {
    S.bestOpen = !S.bestOpen;
    renderPlanBest(S.routes[S.selected]);
    if (S.bestOpen) $('plan-best').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  for (const day of [0, 1, 2]) $(`best-day-${day}`).addEventListener('click', () => { S.bestDay = day; S.bestPick = null; renderPlanBest(S.routes[S.selected]); });
  $('plan-parking').addEventListener('click', () => {
    if (S.parkAt || S.parking?.state !== 'ready') return;
    S.parkingOpen = !S.parkingOpen;
    renderPlanParking();
  });
  $('plan-parking-clear').addEventListener('click', clearParking);
  $('plan-tng-edit').addEventListener('click', () => {
    openOverlay('settings');
    renderTngSetting();
    requestAnimationFrame(() => { $('set-tng-title').scrollIntoView({ block: 'center' }); $('tng-balance').focus(); });
  });
  $('tng-save').addEventListener('click', () => {
    saveTng();
    if (S.view === 'preview') renderRoutes();
  });
  $('tng-balance').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('tng-save').click(); });
  $('rest-yes').addEventListener('click', takeRest);
  $('pickup-yes').addEventListener('click', sendPickup);
  $('plan-known-go').addEventListener('click', () => { S.quietOff = !S.quietOff; renderPlanKnown(S.routes[S.selected]); });
  $('wrongway-ok').addEventListener('click', clearWrongWay);
  $('quiet-known-on').addEventListener('change', (e) => { setSetting('quietKnown', e.target.checked); S.quietCache = null; });
  $('corners-on').addEventListener('change', (e) => setCorners(e.target.checked));
  $('tour-on').addEventListener('change', (e) => { setSetting('tour', e.target.checked); if (e.target.checked && S.view === 'nav') loadTour(S.route); });
  $('quiz-open').addEventListener('click', openQuiz);
  $('quiz-back').addEventListener('click', () => history.back());
  $('quiz-next').addEventListener('click', nextQuiz);
  $('homeway-open').addEventListener('click', openHomeway);
  $('homeway-back').addEventListener('click', () => history.back());
  $('homeway-from').addEventListener('input', () => { clearTimeout(S.homewayTimer); S.homewayTimer = setTimeout(findHomewayFrom, 400); });
  $('homeway-send').addEventListener('click', sendHomeway);
  $('plan-avoid-go').addEventListener('click', () => { S.avoidPicking = !S.avoidPicking; renderPlanAvoid(S.routes[S.selected]); });
  $('pickup-no').addEventListener('click', hidePickup);
  $('plan-note-go').addEventListener('click', editNote);
  $('plan-note-text').addEventListener('click', editNote);
  $('plan-note-input').addEventListener('change', saveNote);
  $('plan-note-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('plan-note-input').blur(); } });
  $('plan-note-input').addEventListener('blur', saveNote);
  $('arrival-safe-send').addEventListener('click', sendArrivedSafe);
  $('simple-on').addEventListener('change', (e) => { setSetting('simple', e.target.checked); applySimple(); });
  $('lite-on').addEventListener('change', (e) => setLite(e.target.checked));
  $('safe-name').addEventListener('change', (e) => setSetting('safeName', e.target.value.trim()));
  $('safe-phone').addEventListener('change', (e) => setSetting('safePhone', e.target.value.trim()));
  $('shelter-yes').addEventListener('click', takeShelter);
  $('shelter-no').addEventListener('click', hideShelter);
  $('road-alert').addEventListener('click', () => askNotHere(S.roadNear?.kind, S.roadNear));
  // A danger zone has no camera to say isn't there.
  $('camera-alert').addEventListener('click', () => { if (!S.cameraNear?.zone) askNotHere('camera', S.cameraNear); });
  $('mark-ask-yes').addEventListener('click', () => answerNotHere(true));
  $('mark-ask-no').addEventListener('click', () => answerNotHere(false));
  $('arrival-light-yes').addEventListener('click', () => answerLight(true));
  $('arrival-light-no').addEventListener('click', () => answerLight(false));
  $('arrival-work').addEventListener('click', toggleWorkTrip);
  $('arrival-tolls-send').addEventListener('click', sendFares);
  $('month-csv').addEventListener('click', downloadWork);
  $('budi-save').addEventListener('click', saveBudi);
  $('care-save').addEventListener('click', saveCare);
  $('care-ok').addEventListener('click', careSeen);
  $('last-ok').addEventListener('click', () => { save('lastTrainSeen', Date.now()); $('last-note').hidden = true; });
  $('last-see').addEventListener('click', seeLastTrain);
  $('sos-breakdown').addEventListener('click', openBreakdown);
  $('bd-back').addEventListener('click', () => history.back());
  $('plan-ets-go').addEventListener('click', () => $('mode-transit').click());
  $('work-rate').addEventListener('change', (e) => {
    const r = cleanRate(e.target.value);
    if (r == null) remove('workRate'); else save('workRate', r);
  });
  renderCareNote();
  morningWash();
  $('rest-no').addEventListener('click', hideRest);
  $('btn-sos').addEventListener('click', openSos);
  $('btn-sos-nav').addEventListener('click', openSos);
  $('sos-back').addEventListener('click', () => history.back());
  $('sos-share').addEventListener('click', shareSos);
  $('car-paid-stop').addEventListener('click', stopParking);
  setInterval(checkParking, 30000);
  checkParking();
  $('plan-other-go').addEventListener('click', takeOtherWay);
  $('btn-cams').addEventListener('click', toggleMapCameras);
  $('plan-warn').addEventListener('click', openWeather);
  $('plan-toll').addEventListener('click', () => {
    if (S.along?.state === 'error') { retryAlong(); return; }
    if (S.along?.state !== 'ready') return;
    S.tollOpen = !S.tollOpen;
    renderPlanToll(S.routes[S.selected]);
  });
  $('btn-settings').addEventListener('click', () => {
    openOverlay('settings');
    renderYearButtons();
    S.guardStopArmed = false;
    renderGuardSetting();
    renderClipsButton();
    renderVoiceStatus();
    voice.checkHumanVoice().then(renderVoiceStatus);
    renderInstall();
    renderSegments();
    renderVehicleSummary();
  });
  $('settings-back').addEventListener('click', () => history.back());
  $('btn-locate').addEventListener('click', () => {
    S.wantCenter = true;
    gps.start();
    if (S.fix) { S.wantCenter = false; mapView?.centerOn(S.fix.lng, S.fix.lat); }
    if (S.gpsDenied) toast(t('gpsDenied'), 6000);
  });
  for (const id of ['btn-3d', 'btn-3d-idle']) $(id).addEventListener('click', toggle3D);

  $('hud-prayer').addEventListener('click', () => {
    openSearch();
    $('search-input').value = 'surau';
    onSearchInput();
  });
  $('hud-range').addEventListener('click', openVehicle);

  $('search-back').addEventListener('click', () => history.back());
  $('search-input').addEventListener('input', () => onSearchInput());
  // A shared message pasted in: read with its lines, before the box joins them.
  $('search-input').addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!text.includes('\n') || !parseLocationText(text)) return;
    e.preventDefault();
    $('search-input').value = oneLine(text);
    onSearchInput(text);
  });
  $('search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(S.searchTimer);
      const q = $('search-input').value.trim();
      // A link is already being opened: searching for its letters would only
      // replace the place with "nothing found".
      if (parseLocationText(q)) return;
      if (q.length >= 2) runSearch(q);
    }
  });
  $('recents-clear').addEventListener('click', () => { remove('recents'); renderSearch([]); });

  $('preview-back').addEventListener('click', () => history.back());
  $('mode-car').addEventListener('click', () => setMode('car'));
  $('mode-moto').addEventListener('click', () => setMode('motorcycle'));
  $('mode-bike').addEventListener('click', () => setMode('bicycle'));
  $('mode-walk').addEventListener('click', () => setMode('walk'));
  $('mode-transit').addEventListener('click', () => setMode('transit'));
  $('journey-when-kind').addEventListener('change', setJourneyWhen);
  $('journey-when-time').addEventListener('change', setJourneyWhen);
  $('journey-earlier').addEventListener('click', () => moreJourneys('earlier'));
  $('journey-later').addEventListener('click', () => moreJourneys('later'));
  $('journey-back').addEventListener('click', () => openJourneyTrip(null));
  $('search-paste').addEventListener('click', pasteLink);
  $('search-ask').addEventListener('click', () => runAsk(S.searchAsk));
  $('search-google').addEventListener('click', () => { S.googleAt = Date.now(); });
  $('plan-weather').addEventListener('click', openWeather);
  $('plan-mall').addEventListener('click', openMall);
  $('weather-back').addEventListener('click', () => history.back());
  $('camview-back').addEventListener('click', () => history.back());
  $('mall-back').addEventListener('click', () => history.back());
  $('mall-search').addEventListener('input', renderShops);
  $('arrival-walk').addEventListener('click', walkToDoor);
  $('arrival-fix').addEventListener('click', () => openFixPick(S.fixNear));
  $('arrival-mall').addEventListener('click', openMall);
  $('btn-hud').addEventListener('click', openHud);
  $('hudmode').addEventListener('click', showHudControls);
  $('hm-close').addEventListener('click', (e) => { e.stopPropagation(); history.back(); });
  $('hm-mirror').addEventListener('click', (e) => {
    e.stopPropagation();
    setSetting('hudMirror', !S.settings.hudMirror);
    renderHudMirror();
    showHudControls();
  });
  $('voice-full').addEventListener('click', () => setVoiceLevel('full'));
  $('voice-turns').addEventListener('click', () => setVoiceLevel('turns'));
  $('limit-on').addEventListener('change', (e) => setSetting('speedLimit', e.target.checked));
  $('crash-on').addEventListener('change', (e) => setSetting('crashDetect', e.target.checked));
  $('dashcam-on').addEventListener('change', (e) => {
    setSetting('dashcam', e.target.checked);
    if (S.view === 'nav') { if (e.target.checked) startDashcam(); else stopDashcam(); }
  });
  $('btn-dashcam').addEventListener('click', () => saveDashClip('tap'));
  $('clips-open').addEventListener('click', openClips);
  $('clips-back').addEventListener('click', () => history.back());
  $('plan-kampung').addEventListener('click', openKampung);
  $('kampung-back').addEventListener('click', () => history.back());
  for (const id of ['kampung-date', 'kampung-time']) $(id).addEventListener('change', readKampungWhen);
  $('kampung-fast').addEventListener('change', (e) => { if (S.kampung) { S.kampung.fasting = e.target.checked; renderKampung(); } });
  $('trip-day').addEventListener('change', (e) => { if (S.kampung) { S.kampung.dayS = +e.target.value * 3600; save('tripDayS', S.kampung.dayS); renderKampung(); } });
  $('kampung-add').addEventListener('click', addKampungStops);
  $('guard-invite').addEventListener('click', () => ensureName(inviteGuard));
  $('guard-test').addEventListener('click', testGuard);
  $('guard-stop').addEventListener('click', stopGuard);
  $('crash-ok').addEventListener('click', () => answerCrash(true));
  $('crash-help').addEventListener('click', () => answerCrash(false));
  $('gw-back').addEventListener('click', () => history.back());
  $('gw-notify').addEventListener('click', notifyGuardWatch);
  $('gw-go').addEventListener('click', goToGuarded);
  $('sos-ok').addEventListener('click', sayImOk);
  $('newdriver-on').addEventListener('change', (e) => {
    setSetting('newDriver', e.target.checked);
    if (S.guidance) S.guidance.newDriver = e.target.checked && S.mode !== 'walk';
    if (S.view === 'preview' && S.routes.length) loadRoutes();
  });
  $('backseat-on').addEventListener('change', (e) => setSetting('backSeat', e.target.checked));
  $('lit-on').addEventListener('change', (e) => setSetting('litAtNight', e.target.checked));
  $('wheelchair-on').addEventListener('change', (e) => setSetting('wheelchair', e.target.checked));
  $('ai-on').addEventListener('change', (e) => setSetting('aiSearch', e.target.checked));
  $('photos-on').addEventListener('change', (e) => {
    setSetting('photos', e.target.checked);
    renderPlacePhotos();
    renderPlanPhotos();
  });
  $('photoview-back').addEventListener('click', () => history.back());
  $('photoview-prev').addEventListener('click', () => stepPhoto(-1));
  $('photoview-next').addEventListener('click', () => stepPhoto(1));
  $('photoview-track').addEventListener('scroll', photoCaption, { passive: true });
  $('photoview-track').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepPhoto(e.key === 'ArrowLeft' ? -1 : 1); }
  });
  $('plan-photos').addEventListener('click', () => {
    const list = placePhotos(S.dest);
    if (list?.length) openPhotos(S.dest, list, 0);
  });
  $('weather-on').addEventListener('change', (e) => {
    setSetting('weather', e.target.checked);
    S.weather = null;
    S.radar = null;
    renderRainNear();
  });
  for (const id of ['radar-map-on', 'weather-radar-map']) {
    $(id).addEventListener('change', (e) => {
      setSetting('radarMap', e.target.checked);
      $('radar-map-on').checked = $('weather-radar-map').checked = e.target.checked;
      renderRadarLayer();
    });
  }
  $('hud-rain').addEventListener('click', () => {
    setSetting('radarMap', true);
    $('radar-map-on').checked = $('weather-radar-map').checked = true;
    renderRadarLayer();
  });
  $('plan-tollsabroad-avoid').addEventListener('click', () => {
    const box = $('avoid-tolls');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
  });
  $('avoid-tolls').addEventListener('change', (e) => {
    S.avoidTolls = e.target.checked;
    save('avoidTolls', S.avoidTolls);
    loadRoutes();
  });
  // The back roads, this time only.
  $('scenic-on').addEventListener('change', (e) => {
    S.scenic = e.target.checked;
    loadRoutes();
  });
  // Away from a chosen start, the main button shows the route instead of driving it.
  $('start').addEventListener('click', () => (seaFirst() ? seaGo(seaFirst()) : beginTrip({ simulate: awayFromStart() })));
  $('sea-fly-go').addEventListener('click', () => S.sea?.fly && seaGo({ airport: S.sea.fly.from }));
  $('plan-fly-go').addEventListener('click', () => S.planFly?.fly && seaGo({ airport: S.planFly.fly.from }));
  $('plan-sg-rts-go').addEventListener('click', goRail);
  $('plan-meet-go').addEventListener('click', findMeet);
  $('plan-open-go').addEventListener('click', findOpen);
  $('plan-pnr-go').addEventListener('click', findPnr);
  $('plan-sights-go').addEventListener('click', findSights);
  $('plan-border-phrases-btn').addEventListener('click', () => {
    const key = `plan-border:${S.borderInto}`;
    S.phrasesOpen = S.phrasesOpen === key ? null : key;
    renderPhrases(S.borderInto);
  });
  $('plan-country-phrases-btn').addEventListener('click', () => {
    const key = `plan-country:${S.planCountry}`;
    S.phrasesOpen = S.phrasesOpen === key ? null : key;
    renderPhrases(S.planCountry, 'plan-country');
  });
  $('try-sim').addEventListener('click', () => {
    if (awayFromStart()) driveViaStart();
    else beginTrip({ simulate: true });
  });
  $('from-row').addEventListener('click', () => openEndSearch('start'));
  $('to-row').addEventListener('click', () => openEndSearch('to'));
  $('swap-ends').addEventListener('click', swapEnds);
  $('quick-here').addEventListener('click', () => {
    if (savingPlace()) {
      const kind = S.searchFor;
      if (!S.fix) { toast(t(S.gpsDenied ? 'gpsDenied' : 'gpsNone'), 6000); return; }
      S.afterBack = () => setSaved(kind, { name: t(kind), detail: '', lng: S.fix.lng, lat: S.fix.lat, country: '' });
      history.back();
      return;
    }
    history.back();
    setStart(null);
  });
  $('quick-map').addEventListener('click', openMapPick);
  $('pick-back').addEventListener('click', () => history.back());
  $('area-new').addEventListener('click', openAreaPick);
  $('area-back').addEventListener('click', () => history.back());
  $('area-save').addEventListener('click', useAreaPick);
  $('pick-use').addEventListener('click', useMapPick);
  $('sim-play').addEventListener('click', toggleSimPause);
  $('sim-next').addEventListener('click', simNextTurn);
  $('sim-list').addEventListener('click', openSteps);
  $('steps-back').addEventListener('click', () => history.back());
  wireSimSeek();

  $('add-stop').addEventListener('click', () => openStops());
  $('btn-add-stop').addEventListener('click', () => openStops());
  $('stops-back').addEventListener('click', () => history.back());
  $('stops-other').addEventListener('click', openStopSearch);
  $('plan-prayer').addEventListener('click', () => openStops($('plan-prayer').dataset.kind || 'surau'));
  $('plan-fuel-edit').addEventListener('click', openVehicle);
  $('plan-level').addEventListener('input', (e) => {
    const v = vehicle();
    if (!v) return;
    v.level = Number(e.target.value);
    saveVehicles();
    renderPlan();
    renderRangePill();
  });

  $('set-vehicle-open').addEventListener('click', openVehicle);
  $('vehicle-back').addEventListener('click', () => history.back());

  $('safety-ok').addEventListener('click', () => {
    save('safetySeen', true);
    $('safety').hidden = true;
    beginTrip({ simulate: S.pendingSimulate });
  });

  $('sign').addEventListener('click', () => {
    const p = S.guidance?.repeat();
    if (p) say(p);
  });
  $('btn-mute').addEventListener('click', () => {
    const muted = !S.settings.muted;
    setSetting('muted', muted);
    voice.setMuted(muted);
    renderMute();
  });
  $('btn-recenter').addEventListener('click', () => {
    S.following = true;
    S.poseStale = true;
    $('btn-recenter').hidden = true;
    clearTimeout(S.followTimer);
  });
  $('btn-end').addEventListener('click', onEndTap);

  $('refill-yes').addEventListener('click', () => {
    const v = vehicle();
    if (v) {
      v.level = 100;
      S.drivenKm = 0;
      S.rangeSpoken = 0;
      if (!S.sim) saveVehicles();
    }
    $('refill').hidden = true;
    $('nav-strip').dataset.key = '';
  });
  $('refill-no').addEventListener('click', () => { $('refill').hidden = true; });

  $('explore-halal-btn').addEventListener('click', () => toggleHalal(loadNearby));
  $('food-supper').addEventListener('click', toggleSupper);
  $('food-spin').addEventListener('click', openSpin);
  $('food-room').addEventListener('click', openRoomStart);
  $('food-try').addEventListener('click', () => setFoodView('try'));
  $('food-gems').addEventListener('click', () => setFoodView('gems'));
  $('food-pass').addEventListener('click', openPass);
  $('placecard-said-open').addEventListener('click', () => sayOpen(true));
  $('placecard-said-shut').addEventListener('click', () => sayOpen(false));
  $('placecard-try').addEventListener('click', toggleTry);
  $('placecard-top').addEventListener('click', toggleTop);
  $('foodspin-back').addEventListener('click', () => history.back());
  $('foodspin-again').addEventListener('click', runSpin);
  $('foodspin-go').addEventListener('click', goSpin);
  $('foodspin-see').addEventListener('click', seeSpin);
  $('foodroom-back').addEventListener('click', () => history.back());
  $('foodroom-make').addEventListener('click', startRoom);
  $('foodroom-join').addEventListener('click', () => openRoom($('foodroom-code-in').value.trim().toLowerCase(), { back: S.room?.back || 2 }));
  $('foodroom-send').addEventListener('click', () => S.room?.id && shareLink(`${location.origin}${location.pathname}?makan=${S.room.id}`, t('roomShareText', { code: S.room.id.toUpperCase() }), t('roomTitle')));
  $('foodroom-yes').addEventListener('click', () => roomVote(true));
  $('foodroom-no').addEventListener('click', () => roomVote(false));
  $('foodroom-go').addEventListener('click', roomGo);
  $('foodroom-again').addEventListener('click', () => { if (!S.room) return; S.room.mode = 'vote'; S.room.at = 0; S.room.votes = {}; renderRoom(); });
  watchRoomSwipe();
  $('foodpass-back').addEventListener('click', () => history.back());
  $('foodpass-year').addEventListener('click', () => S.passYear && openFoodYear(S.passYear));
  $('lawan-0').addEventListener('click', () => voteLawan(0));
  $('lawan-1').addEventListener('click', () => voteLawan(1));
  $('stops-halal-btn').addEventListener('click', () => toggleHalal(loadStops));
  $('move-make').addEventListener('click', makeMoveCode);
  $('move-take').addEventListener('click', takeMoveCode);
  $('move-enter').addEventListener('keydown', (e) => { if (e.key === 'Enter') takeMoveCode(); });
  $('move-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('move-code').textContent);
      $('move-copy').textContent = t('moveCopied');
    } catch { /* it can be written down instead */ }
  });

  $('arrival-done').addEventListener('click', () => {
    if (S.simPlan) { backToPlan(); return; }
    backOnWheels();
    replaceHistory('idle');
    show('idle');
  });

  $('resume-yes').addEventListener('click', resumeTrip);
  $('resume-no').addEventListener('click', () => {
    remove('trip');
    $('resume').hidden = true;
    S.pendingShare?.end(false);
    S.pendingShare = null;
  });
  $('btn-share').addEventListener('click', shareTrip);
  $('btn-report').addEventListener('click', openRoadReport);
  $('report-back').addEventListener('click', () => history.back());
  $('report-still').addEventListener('click', () => answerReport(true));
  $('report-gone').addEventListener('click', () => answerReport(false));
  $('together-back').addEventListener('click', () => history.back());
  $('together-share').addEventListener('click', togetherShare);
  $('together-stop').addEventListener('click', togetherStop);
  $('convoy-bar').addEventListener('click', () => openTogether('convoy'));
  $('plan-convoy').addEventListener('click', startConvoy);
  $('join-yes').addEventListener('click', joinConvoy);
  $('join-no').addEventListener('click', () => history.back());
  $('join-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinConvoy(); });
  $('name-save').addEventListener('click', saveName);
  $('name-cancel').addEventListener('click', () => history.back());
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveName(); });
  $('watch-back').addEventListener('click', () => history.back());
  $('watch-go').addEventListener('click', goToWatched);
  $('sharing-name').addEventListener('change', (e) => setSetting('name', e.target.value.replace(/\s+/g, ' ').trim().slice(0, 30)));
  $('commute-on').addEventListener('change', (e) => switchCommute(e.target.checked));
  $('commute-time').addEventListener('change', (e) => { if (/^\d\d:\d\d$/.test(e.target.value)) changeCommute({ time: e.target.value }); });
  $('commute-slow').addEventListener('change', (e) => changeCommute({ slowOnly: e.target.checked }));
  $('commute-test').addEventListener('click', testCommute);

  for (const l of LANGS) $(`lang-${l}`).addEventListener('click', () => changeLanguage(l));
  $('voice-test').addEventListener('click', trySample);
  $('voice-check').addEventListener('click', checkVoiceNow);
  for (const b of document.querySelectorAll('#voice-try button')) b.addEventListener('click', () => tryMoment(b.dataset.moment));
  $('look-map').addEventListener('click', () => setSatellite(false));
  $('look-sat').addEventListener('click', () => setSatellite(true));
  $('btn-transit').addEventListener('click', toggleTransit);
  $('btn-trails').addEventListener('click', toggleHiking);
  $('hike-back').addEventListener('click', () => openPointBack('start'));
  $('car-point').addEventListener('click', () => openPointBack('car'));
  $('pointback-close').addEventListener('click', () => history.back());
  $('pointback-route').addEventListener('click', pointBackRoute);
  $('plan-offline').addEventListener('click', () => downloadHike(S.routes[S.selected]));
  $('gpx-open').addEventListener('click', () => $('gpx-file').click());
  $('gpx-file').addEventListener('change', (e) => importGpx(e.target.files?.[0]));
  $('hike-gpx').addEventListener('click', exportHike);
  $('hike-tell').addEventListener('click', () => ensureName(() => openHikeTell()));
  $('hike-shared-change').addEventListener('click', openHikeTell);
  $('hike-shared-again').addEventListener('click', () => S.hikeShare && sendHikeLink(S.hikeShare));
  $('hike-tell-no').addEventListener('click', () => { $('hike-tell-card').hidden = true; });
  $('hike-tell-yes').addEventListener('click', confirmHikeTell);
  $('hw-back').addEventListener('click', () => history.back());
  $('hw-notify').addEventListener('click', notifyHikeWatch);
  $('hw-go').addEventListener('click', goToHiker);
  $('journey-ride').addEventListener('click', startRide);
  $('ride-end').addEventListener('click', () => history.back());
  $('pointback-track').addEventListener('click', () => { if (S.point) { S.point.mode = 'track'; renderPointBack(); } });
  $('pointback-straight').addEventListener('click', () => { if (S.point) { S.point.mode = 'straight'; renderPointBack(); } });
  $('hike-stop').addEventListener('click', toggleHiking);
  $('hike-ask-no').addEventListener('click', () => { $('hike-ask').hidden = true; });
  $('hike-ask-yes').addEventListener('click', stopHiking);
  // The hike is kept every so often; and always as Pintu goes into the background.
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.hike) saveHike(); });
  $('btn-sat').addEventListener('click', () => {
    setSatellite(!S.settings.satellite);
    toast(t(S.settings.satellite ? 'satOn' : 'satOff'));
  });
  for (const theme of ['auto', 'day', 'night']) {
    $(`theme-${theme}`).addEventListener('click', () => {
      setSetting('theme', theme);
      applyTheme();
      renderSegments();
    });
  }
  $('solat-on').addEventListener('change', (e) => {
    setSetting('solat', e.target.checked);
    if (e.target.checked && S.fix) prayers.update(S.fix.lat, S.fix.lng);
    renderPrayer();
  });
  $('install-btn').addEventListener('click', async () => {
    const ev = S.installEvent;
    if (!ev) return;
    S.installEvent = null;
    ev.prompt();
    await ev.userChoice;
    renderInstall();
  });
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    S.installEvent = e;
    renderInstall();
  });
  addEventListener('resize', () => {
    updateBottomInset();
    S.poseStale = true;
    mapView?.resize();
  });
  $('map-retry').addEventListener('click', startMap);

  voice.onVoicesReady(renderVoiceStatus);
  setInterval(() => {
    if (S.settings.theme === 'auto') applyTheme();
    renderPrayer();
  }, 30000);
  setInterval(renderClock, 15000);
  setInterval(() => { if (S.view === 'nav' && !S.sim) renderChips(); }, 5000);
}

/* ---------- With other people: shared trips, convoys, road reports ---------- */

const FRIEND_COLORS = ['#E8590C', '#9C36B5', '#2B8A3E', '#C2255C', '#1971C2', '#5F3DC4', '#0C8599', '#A61E4D'];
const ROAD_ICONS = { police: UI.police, crash: UI.crash, hazard: UI.hazard, jam: UI.trafficLight, closed: UI.closed };
const togetherReady = () => !!CONFIG.server;

// Your name, asked for once, the first time someone else will see it.
function ensureName(then) {
  if (S.settings.name) { then(); return; }
  S.afterName = then;
  $('name-input').value = '';
  openOverlay('name');
  setTimeout(() => $('name-input').focus(), 50);
}

function saveName() {
  const name = $('name-input').value.replace(/\s+/g, ' ').trim().slice(0, 30);
  if (!name) { $('name-input').focus(); return; }
  setSetting('name', name);
  $('sharing-name').value = name;
  const next = S.afterName;
  S.afterName = null;
  S.afterBack = next;
  history.back();
}

// The phone's share sheet, or the clipboard where there isn't one.
async function shareLink(url, text, title) {
  // The Android app's own share sheet: its web view has none.
  const appShare = nativePlugin('Share');
  if (appShare) {
    try {
      await appShare.share({ title, text, url, dialogTitle: title });
      return true;
    } catch {
      return false;
    }
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast(t('shareCopied'), 5000);
    return true;
  } catch {
    toast(url, 10000);
    return false;
  }
}

function tripNumbers() {
  const st = S.lastState;
  if (S.view === 'nav' && st) return { eta: Date.now() + timeLeft(st) * 1000, remaining: Math.round(st.remainingDistance) };
  const r = S.routes?.[S.selected];
  if (S.view === 'preview' && r) return { eta: Date.now() + withTraffic(r) * 1000, remaining: Math.round(r.distanceKm * 1000) };
  return { eta: null, remaining: null };
}

// Once a second: send where you are to whoever is following, and hear from the convoy.
function tickTogether() {
  const now = Date.now();
  if (S.share && S.view === 'nav' && !S.sim && S.share.due(now) && S.fix) {
    S.share.send({ fix: S.fix, ...tripNumbers(), dest: S.dest }, now).then(() => {
      if (S.share?.over) S.share = null;
      renderShareBtn();
    });
  }
  const c = S.convoy;
  if (c && !S.sim && (S.view === 'nav' || S.view === 'preview' || S.view === 'idle') && c.due(now, S.view === 'nav')) {
    c.send({ fix: S.fix, ...tripNumbers() }, now).then(() => {
      if (c.over && S.convoy === c) {
        S.convoy = null;
        toast(t('convoyGone'));
      }
      renderConvoy();
    });
  }
}

/* ----- A live link to your trip ----- */

function renderShareBtn() {
  const btn = $('btn-share');
  btn.hidden = !togetherReady() || !!S.sim || S.view !== 'nav';
  const on = !!S.share;
  label(btn, t('shareTripAria'), UI.share);
  const word = document.createElement('span');
  word.textContent = t(on ? (S.share.watched ? 'shareWatched' : 'shareOn') : 'shareTrip');
  btn.append(word);
  btn.classList.toggle('is-on', on);
  btn.setAttribute('aria-pressed', String(on));
}

function shareTrip() {
  if (S.share) { openTogether('share'); return; }
  ensureName(async () => {
    if (!S.fix || S.view !== 'nav') { toast(t('roadNoFix')); return; }
    try {
      const share = await new TripShare().start({ name: S.settings.name, dest: S.dest, fix: S.fix, ...tripNumbers() });
      S.share = share;
      renderShareBtn();
      const sent = await shareLink(share.link, t('shareText', { dest: S.dest?.name || '' }), t('shareTitle'));
      if (sent) toast(t('shareStarted'), 6000);
    } catch {
      toast(t('shareFailed'), 5000);
    }
  });
}

function stopSharing(arrived = false) {
  if (!S.share) return;
  S.share.end(arrived);
  S.share = null;
  renderShareBtn();
}

/* ----- Following someone's trip ----- */

function openWatch(id) {
  S.watching = { id, data: null, failures: 0, gone: false, fitted: false, timer: null };
  openOverlay('watch');
  renderWatch();
  pollWatch();
}

async function pollWatch() {
  const w = S.watching;
  if (!w) return;
  clearTimeout(w.timer);
  try {
    w.data = await watchTrip(w.id);
    w.failures = 0;
  } catch (e) {
    if (e?.status === 404) w.gone = true;
    else w.failures++;
  }
  if (S.watching !== w) return;
  renderWatch();
  if (!w.gone && !w.data?.ended) w.timer = setTimeout(pollWatch, 10000);
}

function renderWatch() {
  const w = S.watching;
  if (!w) return;
  const d = w.data;
  const lang = getLang();
  const name = d?.name || t('watchSomeone');
  $('watch-title').textContent = w.gone ? t('watchGone') : t('watchTitle', { name });
  $('watch-to').textContent = d?.dest?.name ? t('watchTo', { dest: d.dest.name }) : '';
  let eta = '';
  if (d?.arrived) eta = t('watchArrived', { name, dest: d.dest.name });
  else if (d?.ended) eta = t('watchEnded');
  else if (d?.eta) eta = t('watchEta', { clock: fmtClock(new Date(d.eta), lang), time: fmtDuration(Math.max(60, (d.eta - d.now) / 1000), lang) });
  $('watch-eta').textContent = eta;
  const ago = d ? Math.floor((d.now - d.at) / 60000) : 0;
  $('watch-at').textContent = w.failures ? t('watchFailed') : d && !d.ended ? t('watchAt', { ago: ago < 1 ? t('watchNow') : t('watchAgo', { n: ago }) }) : '';
  $('watch-go').hidden = !d?.dest;
  if (d?.dest) $('watch-go').textContent = t('watchGoThere', { dest: d.dest.name || '' });
  if (!d || !mapView) return;
  mapView.setFriends(d.pos && !d.arrived ? [{ id: 'watch', name, pos: d.pos, color: FRIEND_COLORS[0] }] : []);
  mapView.setDestination(d.dest);
  if (!w.fitted && d.pos) {
    w.fitted = true;
    mapView.fit([[[d.pos.lng, d.pos.lat], [d.dest.lng, d.dest.lat]]], { top: 120, bottom: $('watch').offsetHeight + 40, left: 50, right: 50 });
  }
}

function closeWatch() {
  if (!S.watching) return;
  clearTimeout(S.watching.timer);
  S.watching = null;
  mapView?.setFriends(convoyFriends());
  mapView?.setDestination(null);
}

function goToWatched() {
  const dest = S.watching?.data?.dest;
  if (!dest) return;
  S.afterBack = () => goTo({ name: dest.name, detail: '', lng: dest.lng, lat: dest.lat, country: '' });
  history.back();
}

/* ----- Convoys ----- */

function convoyFriends() {
  const c = S.convoy;
  if (!c) return [];
  return c.members.map((m, i) => ({ id: m.member, name: m.name, pos: m.pos, color: FRIEND_COLORS[i % FRIEND_COLORS.length], me: m.member === c.member }))
    .filter((m) => !m.me);
}

function convoyLine(m) {
  if (m.remaining === 0) return t('convoyArrived');
  if (m.gap == null) return m.pos ? '' : t('convoyUnknown');
  if (Math.abs(m.gap) < 150) return t('convoyNear');
  return t(m.gap > 0 ? 'convoyAhead' : 'convoyBehind', { distance: fmtDistance(Math.abs(m.gap)) });
}

function renderConvoy() {
  const c = S.convoy;
  const others = c ? convoyOrder(c.members, c.member, tripNumbers().remaining) : [];
  if (!S.watching) mapView?.setFriends(convoyFriends());
  const bar = $('convoy-bar');
  bar.hidden = !c || S.view !== 'nav';
  if (!bar.hidden) {
    $('convoy-bar-icon').innerHTML = UI.people;
    $('convoy-bar-text').textContent = others.length
      ? others.slice(0, 2).map((m) => [m.name, convoyLine(m)].filter(Boolean).join(' ')).join(' · ') + (others.length > 2 ? ` +${others.length - 2}` : '')
      : t('convoyAlone');
  }
  if (S.view === 'preview') renderPlanConvoy();
  if (S.overlay === 'together' && S.together === 'convoy') renderTogether();
}

function renderPlanConvoy() {
  const row = $('plan-convoy');
  row.hidden = !togetherReady() || onFoot();
  if (row.hidden) return;
  $('plan-convoy-icon').innerHTML = UI.people;
  $('plan-convoy-chev').innerHTML = UI.chevron;
  const c = S.convoy;
  const names = c ? c.members.filter((m) => m.member !== c.member).map((m) => m.name).filter(Boolean) : [];
  $('plan-convoy-title').textContent = c ? t('convoyTitle') : t('convoyStart');
  $('plan-convoy-detail').textContent = !c ? t('convoyStartDetail') : names.length ? t('convoyBar', { names: names.join(', ') }) : t('convoyAlone');
}

function startConvoy() {
  if (S.convoy) { openTogether('convoy'); return; }
  ensureName(async () => {
    try {
      const c = await Convoy.start({ name: S.settings.name, dest: S.dest, fix: S.fix });
      S.convoy = c;
      renderConvoy();
      const sent = await shareLink(c.link, t('convoyText', { dest: S.dest?.name || '' }), t('convoyTitle'));
      if (sent) toast(t('convoyStarted'), 5000);
    } catch {
      toast(t('convoyFailed'), 5000);
    }
  });
}

async function leaveConvoy() {
  const c = S.convoy;
  if (!c) return;
  S.convoy = null;
  mapView?.setFriends([]);
  renderConvoy();
  toast(t('convoyLeft'));
  await c.leave();
}

async function offerConvoy(id) {
  if (S.convoy?.id === id) {
    goTo({ ...S.convoy.dest, detail: '', country: '' });
    return;
  }
  let peek;
  try {
    peek = await Convoy.peek(id);
  } catch (e) {
    toast(t(e?.status === 404 ? 'convoyGone' : 'convoyFailed'), 6000);
    return;
  }
  S.joining = { id, peek };
  const names = peek.members.map((m) => m.name).filter(Boolean);
  $('join-title').textContent = t('convoyJoinTitle', { dest: peek.dest.name });
  $('join-text').textContent = t('convoyJoinText', { names: names.length ? names.join(', ') : t('convoyJoinSomeone') });
  $('join-name').value = S.settings.name || '';
  openOverlay('convoyjoin');
}

async function joinConvoy() {
  const j = S.joining;
  if (!j) return;
  const name = $('join-name').value.replace(/\s+/g, ' ').trim().slice(0, 30);
  if (!name) { $('join-name').focus(); return; }
  setSetting('name', name);
  $('join-yes').disabled = true;
  try {
    if (S.convoy) await S.convoy.leave();
    const c = await Convoy.join(j.id, { name, fix: S.fix });
    S.convoy = c;
    S.joining = null;
    S.afterBack = () => goTo({ name: c.dest.name, detail: '', lng: c.dest.lng, lat: c.dest.lat, country: '' });
    history.back();
  } catch (e) {
    toast(t(e?.status === 409 ? 'convoyFull' : e?.status === 404 ? 'convoyGone' : 'convoyFailed'), 6000);
  } finally {
    $('join-yes').disabled = false;
  }
}

/* ----- The sheet for either ----- */

function openTogether(kind) {
  S.together = kind;
  openOverlay('together');
  renderTogether();
}

function renderTogether() {
  const kind = S.together;
  const share = kind === 'share';
  $('together-title').textContent = t(share ? 'shareMenuTitle' : 'convoyTitle');
  $('together-text').textContent = t(share ? 'shareMenuText' : 'convoyMenuText');
  $('together-share').textContent = t(share ? 'shareAgain' : 'convoyShare');
  $('together-stop').textContent = t(share ? 'shareStop' : 'convoyLeave');
  const c = S.convoy;
  const rows = !share && c ? convoyOrder(c.members, c.member, tripNumbers().remaining) : [];
  $('together-list').replaceChildren(...rows.map((m, i) => {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'friend-dot';
    dot.style.setProperty('--friend', FRIEND_COLORS[c.members.indexOf(c.members.find((x) => x.member === m.member)) % FRIEND_COLORS.length] || FRIEND_COLORS[i]);
    dot.textContent = (m.name || '?').charAt(0).toUpperCase();
    const name = document.createElement('strong');
    name.textContent = m.name || t('convoyJoinSomeone');
    const where = document.createElement('span');
    where.textContent = convoyLine(m);
    li.append(dot, name, where);
    return li;
  }));
  $('together-list').hidden = !rows.length;
}

function togetherShare() {
  if (S.together === 'share' && S.share) shareLink(S.share.link, t('shareText', { dest: S.dest?.name || '' }), t('shareTitle'));
  if (S.together === 'convoy' && S.convoy) shareLink(S.convoy.link, t('convoyText', { dest: S.convoy.dest?.name || '' }), t('convoyTitle'));
}

function togetherStop() {
  const kind = S.together;
  S.afterBack = () => {
    if (kind === 'share') {
      stopSharing(false);
      toast(t('shareStopped'));
    } else {
      leaveConvoy();
    }
  };
  history.back();
}

/* ----- Road reports ----- */

function renderReportKinds() {
  $('report-kinds').replaceChildren(...REPORT_KINDS.map((kind) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `report-kind report-${kind}`;
    b.innerHTML = ROAD_ICONS[kind];
    const word = document.createElement('span');
    word.textContent = t(`road_${kind}`);
    b.append(word);
    b.addEventListener('click', () => {
      S.afterBack = () => submitReport(kind);
      history.back();
    });
    return b;
  }));
}

function openRoadReport() {
  renderReportKinds();
  renderMarkKinds();
  openOverlay('roadreport');
}

async function submitReport(kind) {
  if (!S.fix) { toast(t('roadNoFix')); return; }
  try {
    const r = await sendRoadReport(kind, S.fix);
    // Your own report needn't be read back to you.
    if (r?.id != null) {
      S.roadSaid?.add(r.id);
      S.roadAsked?.add(r.id);
    }
    toast(t('roadSent', { kind: t(`road_${kind}`) }));
  } catch {
    toast(t('roadFailed'), 5000);
  }
}

function loadRoadReports() {
  if (!togetherReady() || onFoot() || !S.route || S.roadCtrl) return;
  const route = S.route;
  const ctrl = new AbortController();
  S.roadCtrl = ctrl;
  S.roadAt = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  const from = S.lastState?.onRoute ? S.lastState.s : 0;
  fetchReports(reportBox(route, from), { signal: ctrl.signal }).then((found) => {
    if (S.route !== route) return;
    S.roadReports = found;
    placeRoadReports();
  }).catch(() => { /* none heard is the same as none reported */ })
    .finally(() => {
      clearTimeout(timer);
      if (S.roadCtrl === ctrl) S.roadCtrl = null;
    });
}

function placeRoadReports() {
  S.roadPlaced = S.route ? reportsOnRoute(S.route, S.roadReports || []) : [];
  mapView?.setReports(S.view === 'nav' ? S.roadPlaced : [], ROAD_ICONS);
}

function renderRoadReport(st, fix) {
  const box = $('report-alert');
  const near = st.onRoute && !onFoot() ? reportAhead(S.roadPlaced, st.s, fix.speed ?? 0) : null;
  box.hidden = !near;
  if (near) {
    const { report, ahead } = near;
    const lang = getLang();
    box.dataset.kind = report.kind;
    $('report-icon').innerHTML = ROAD_ICONS[report.kind];
    const distance = fmtDistance(Math.max(ahead, 10));
    $('report-distance').textContent = distance;
    box.setAttribute('aria-label', t('roadAhead', { kind: t(`road_${report.kind}`), distance }));
    if (!S.roadSaid.has(report.id) && !(voice.busy() && !st.prompts.length && ahead > 200)) {
      S.roadSaid.add(report.id);
      if (S.settings.voiceLevel === 'full' && !(S.sim && S.sim.factor >= SIM_FAST)) {
        speakText(t(`say_${report.kind}`, { distance: sayDistance(ahead, lang) }), { wait: voice.WAIT_TURN_MS });
      }
    }
  }
  // Just past one: is it still there? Not in a practice drive, where nobody's looking.
  if (!S.sim && !S.asking) {
    const passed = justPassed(S.roadPlaced, st.s, S.roadAsked);
    if (passed) askAboutReport(passed);
  }
}

function askAboutReport(report) {
  S.roadAsked.add(report.id);
  S.asking = report;
  $('report-ask-title').textContent = t('roadAsk', { kind: t(`road_${report.kind}`) });
  $('report-ask').hidden = false;
  clearTimeout(S.askTimer);
  S.askTimer = setTimeout(() => answerReport(null), 12000);
}

function answerReport(still) {
  const report = S.asking;
  S.asking = null;
  clearTimeout(S.askTimer);
  $('report-ask').hidden = true;
  if (!report || still == null) return;
  voteReport(report.id, still).catch(() => {});
  if (!still) {
    S.roadReports = (S.roadReports || []).filter((r) => r.id !== report.id);
    placeRoadReports();
  }
  toast(t('roadThanks'));
}

/* ----- Morning alerts ----- */

const commuteSettings = () => ({ ...COMMUTE_DEFAULTS, ...(S.settings.commute || {}) });
const homeAndWork = () => { const s = savedPlaces(); return s.home && s.work ? s : null; };

function nextAlertText(c, now = new Date()) {
  const [h, m] = c.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    if (!c.days.includes(d.getDay())) continue;
    if (i === 0 && now.getHours() * 60 + now.getMinutes() >= h * 60 + m) continue;
    const day = i === 0 ? t('today') : i === 1 ? t('tomorrow') : t(`dayLong_${d.getDay()}`);
    d.setHours(h, m, 0, 0);
    return t('commuteReady', { day, time: fmtClock(d, getLang()) });
  }
  return '';
}

function renderCommute(status) {
  const c = commuteSettings();
  const places = homeAndWork();
  const ready = togetherReady() && !!places;
  // Notifications need a browser: the Android app's web view has none.
  $('set-commute').hidden = !togetherReady() || inApp();
  $('commute-on').checked = c.on;
  $('commute-on').disabled = !ready && !c.on;
  $('commute-more').hidden = !c.on;
  $('commute-time').value = c.time;
  $('commute-days').replaceChildren(...DAY_ORDER.map((d) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'day';
    b.textContent = t(`day_${d}`);
    b.setAttribute('aria-pressed', String(c.days.includes(d)));
    b.setAttribute('aria-label', t(`dayLong_${d}`));
    b.addEventListener('click', () => {
      const days = c.days.includes(d) ? c.days.filter((x) => x !== d) : [...c.days, d];
      if (!days.length) return;
      changeCommute({ days });
    });
    return b;
  }));
  $('commute-slow').checked = c.slowOnly;
  $('commute-status').textContent = status ?? (!places ? t('commuteNeedSaved') : c.on ? nextAlertText(c) : '');
}

async function workerReady() {
  if (!('serviceWorker' in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 6000))]);
}

async function sendCommute() {
  const c = commuteSettings();
  const places = homeAndWork();
  if (!places) throw new CommuteError('places');
  return commuteOn({ home: places.home, work: places.work, time: c.time, days: c.days, slowOnly: c.slowOnly, lang: getLang() }, await workerReady());
}

function commuteProblem(e) {
  if (e instanceof CommuteError) return t({ denied: 'commuteDenied', unsupported: 'commuteUnsupported', places: 'commuteNeedSaved' }[e.kind] || 'commuteFailed');
  return t('commuteFailed');
}

async function switchCommute(on) {
  if (!on) {
    setSetting('commute', { ...commuteSettings(), on: false });
    renderCommute();
    commuteOff(await workerReady());
    return;
  }
  renderCommute(t('commuteSaving'));
  try {
    await sendCommute();
    setSetting('commute', { ...commuteSettings(), on: true });
    renderCommute();
  } catch (e) {
    setSetting('commute', { ...commuteSettings(), on: false });
    renderCommute(commuteProblem(e));
  }
}

// A change to the time, the days or home and work goes to the server too.
function changeCommute(change) {
  setSetting('commute', { ...commuteSettings(), ...change });
  renderCommute();
  if (!commuteSettings().on) return;
  clearTimeout(S.commuteTimer);
  S.commuteTimer = setTimeout(() => {
    if (!homeAndWork()) { switchCommute(false); return; }
    sendCommute().then(() => renderCommute()).catch((e) => renderCommute(commuteProblem(e)));
  }, 800);
}

async function testCommute() {
  try {
    await commuteTest();
    toast(t('commuteSent'), 5000);
  } catch (e) {
    toast(t(e?.status === 429 ? 'commuteTooMany' : e?.status === 503 ? 'commuteNoKey' : 'commuteFailed'), 6000);
  }
}

/* ---------- Pump prices ---------- */

async function loadFuelPrices() {
  const fuel = await fetchFuelPrices();
  if (!fuel || fuel === S.fuel || (S.fuel && fuel.at === S.fuel.at)) return;
  S.fuel = fuel;
  renderFuelWeek();
  if (S.view === 'preview' && S.routeState === 'ready') renderRoutes();
}

function renderFuelWeek() {
  const el = $('fuel-week');
  const f = S.fuel;
  el.hidden = !f?.prices || isStale(f);
  if (el.hidden) return;
  const list = [...GRADES.petrol, ...GRADES.diesel]
    .filter((g) => f.prices[g])
    .map((g) => `${t(`grade_${g}`)} RM${money(f.prices[g])}`)
    .join(', ');
  el.textContent = t('fuelWeek', { date: dateText(f.date), list });
}

/* ---------- Saying where to go ---------- */

function renderMic() {
  const on = !!S.ear;
  const btn = $('search-mic');
  label(btn, t(on ? 'micStop' : 'micSearch'), UI.mic);
  btn.classList.toggle('is-listening', on);
  btn.setAttribute('aria-pressed', String(on));
}

function voiceSearch() {
  if (S.ear) {
    S.ear.stop();
    return;
  }
  const input = $('search-input');
  input.blur();
  clearTimeout(S.searchTimer);
  S.searchCtrl?.abort();
  input.value = '';
  renderSearch([]);
  input.placeholder = t('voiceListening');
  $('search-status').textContent = t('voiceHint');
  const forWhat = S.searchFor;
  S.ear = listen({
    lang: getLang(),
    onWords: (words) => { input.value = words; },
    onDone: (words) => {
      earDone();
      heard(words, forWhat);
    },
    onFail: (why) => {
      earDone();
      voiceFailed(why);
    },
  });
  renderMic();
}

function earDone() {
  S.ear = null;
  setSearchPrompt();
  renderMic();
}

function cancelEar() {
  if (!S.ear) return;
  S.ear.cancel();
  earDone();
}

function voiceFailed(why) {
  const key = why === 'not-allowed' || why === 'service-not-allowed' ? 'voiceMicDenied'
    : why === 'network' ? 'voiceNoNet'
      : why === 'no-speech' || why === 'aborted' ? 'voiceHeardNothing'
        : 'voiceFailed';
  $('search-status').textContent = t(key);
}

// What was said, done: home, work, your car and the nearest petrol station go
// straight there, and anything else is searched for.
async function heard(words, forWhat) {
  // The search was closed or changed while listening.
  if (S.searchFor !== forWhat || $('search').hidden) return;
  let asked = understand(words);
  // Not followed by the phone's own lists: the server asked what it means.
  if (asked?.kind === 'search' && forWhat === 'destination' && CONFIG.server && S.settings.aiSearch && navigator.onLine !== false && worthAsking(words)) {
    $('search-input').value = words;
    $('search-status').textContent = t('askThinking');
    const found = await askAi(words, getLang());
    if (S.searchFor !== forWhat || $('search').hidden) return;
    $('search-status').textContent = '';
    if (found) asked = found;
  }
  if (!asked) {
    voiceFailed('no-speech');
    return;
  }
  const input = $('search-input');
  // Choosing a stop, a start or your home, what you said is only ever searched for.
  if (forWhat !== 'destination' || asked.kind === 'search') {
    input.value = asked.kind === 'search' ? asked.query : words;
    // Already asked about: not again.
    if (asked.ai) S.aiAsk = { q: asked.query, state: 'done', found: null };
    onSearchInput();
    return;
  }
  input.value = words;
  if (asked.kind === 'saved') {
    const place = savedPlaces()[asked.which];
    if (!place) {
      S.searchFor = asked.which;
      resetSearch();
      $('search-status').textContent = t('voiceNotSet', { name: t(asked.which) });
      return;
    }
    input.blur();
    voice.unlockVoice();
    replaceHistory('preview');
    S.stops = [];
    S.start = null;
    openPreview({ ...place, name: place.name || t(asked.which) });
    return;
  }
  if (asked.kind === 'ask') {
    runAsk(asked);
    return;
  }
  S.afterBack = asked.kind === 'car' ? () => openCar() : () => openExplore(asked.category);
  history.back();
}

/* ---------- The month in trips ---------- */

const monthIndex = (m) => m.year * 12 + m.month;

function openSummary() {
  const now = new Date();
  S.month = { year: now.getFullYear(), month: now.getMonth() };
  S.forgetArmed = false;
  openOverlay('summary');
  renderSummary();
}

function shiftMonth(by) {
  const i = monthIndex(S.month) + by;
  S.month = { year: Math.floor(i / 12), month: ((i % 12) + 12) % 12 };
  renderSummary();
}

function renderSummary() {
  if (!S.month) return;
  renderYearButtons();
  const lang = getLang();
  const trips = keptTrips();
  const months = tripMonths(trips);
  const now = new Date();
  const latest = monthIndex({ year: now.getFullYear(), month: now.getMonth() });
  const earliest = months.length ? Math.min(latest, monthIndex(months[months.length - 1])) : latest;
  const at = monthIndex(S.month);
  $('month-prev').disabled = at <= earliest;
  $('month-next').disabled = at >= latest;
  $('month-name').textContent = new Date(S.month.year, S.month.month, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const m = monthSummary(trips, S.month.year, S.month.month);
  $('month-empty').hidden = m.trips > 0;
  $('month-empty').textContent = t('monthEmpty');
  $('month-body').hidden = m.trips === 0;
  $('month-forget').hidden = !trips.length;
  $('month-forget').textContent = t(S.forgetArmed ? 'monthForgetSure' : 'monthForget');
  $('month-forget').classList.toggle('is-armed', !!S.forgetArmed);
  if (!m.trips) return;

  $('month-km').textContent = fmtDistance(m.km * 1000);
  $('month-trips').textContent = m.trips === 1 ? t('monthTripsOne') : t('monthTrips', { n: m.trips });
  const diff = m.km - m.prevKm;
  $('month-vs').hidden = !m.prevKm;
  $('month-vs').textContent = Math.abs(diff) < 1 ? t('monthVsSame') : t(diff > 0 ? 'monthVsMore' : 'monthVsLess', { km: fmtDistance(Math.abs(diff) * 1000) });

  const most = Math.max(...m.perDay, 0.1);
  $('month-days').replaceChildren(...m.perDay.map((km) => {
    const bar = document.createElement('span');
    bar.style.setProperty('--h', `${Math.max(km ? 4 : 0, Math.round((km / most) * 100))}%`);
    return bar;
  }));
  $('month-days-last').textContent = String(m.perDay.length);

  const share = Math.round((100 * m.slow) / Math.max(1, m.seconds));
  const rows = [
    [t('monthDriving'), fmtDuration(m.seconds, lang)],
    [t('monthSlow'), m.slow < 30 ? '0 min' : t('monthSlowShare', { time: fmtDuration(m.slow, lang), pct: share })],
    [t('monthCost'), m.cost == null ? t('monthCostNone') : m.costAll ? `RM${money(m.cost)}` : t('monthCostSome', { cost: money(m.cost), n: m.costed })],
  ];
  if (m.longest) rows.push([t('monthLongest'), m.longest.to ? t('monthLongestDetail', { km: fmtDistance(m.longest.km * 1000), to: m.longest.to }) : fmtDistance(m.longest.km * 1000)]);
  if (m.top) rows.push([t('monthTop'), t('monthTopDetail', { name: m.top.name, n: m.top.count })]);
  const driving = monthDriving(trips.filter((x) => { const d = new Date(x.at); return d.getFullYear() === S.month.year && d.getMonth() === S.month.month; }));
  if (driving) {
    rows.push([t('monthDrivingMark'), t('monthDrivingDetail', {
      score: driving.score, brakes: driving.brakes, over: fmtDuration(Math.round(driving.overS / 60) * 60, lang),
    })]);
  }
  const now2 = new Date();
  const thisMonth = S.month.year === now2.getFullYear() && S.month.month === now2.getMonth();
  if (thisMonth && trips.some((x) => x.g === BUDI_GRADE)) {
    const b = budiUsed(trips, load('budi', null));
    rows.push([t('setBudi'), `${t('budiStatus', { litres: amountText(b.litres), limit: b.limit })}${b.guessed ? ` ${t('budiGuess')}` : ''}`]);
  }
  const work = workTrips(trips, S.month.year, S.month.month);
  $('month-csv').hidden = !work.length;
  $('month-csv').textContent = t('workCsv');
  if (work.length) {
    const sum = workTotals(work, load('workRate', null));
    rows.push([t('workRow'), sum.claim != null ? t('workSumClaim', { n: sum.trips, km: fmtDistance(sum.km * 1000), claim: money(sum.claim) }) : t('workSum', { n: sum.trips, km: fmtDistance(sum.km * 1000) })]);
  }
  $('month-rows').replaceChildren(...rows.map(([name, value]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    return row;
  }));
}

/* ---------- The dashcam ---------- */

async function startDashcam() {
  if (S.dashcam) return;
  // Shorter pieces only where a test asks for them.
  const cam = new Dashcam({ ...(globalThis.__dashcamTiming || {}), onLost: () => { if (S.dashcam === cam) { S.dashcam = null; renderDashBtn(); toast(t('dashcamLost'), 6000); } } });
  S.dashcam = cam;
  renderDashBtn();
  try {
    await cam.start();
  } catch {
    if (S.dashcam === cam) S.dashcam = null;
    toast(t('dashcamFailed'), 7000);
  }
  renderDashBtn();
}

function stopDashcam() {
  S.dashcam?.stop();
  S.dashcam = null;
  renderDashBtn();
}

function renderDashBtn() {
  const b = $('btn-dashcam');
  b.hidden = !S.dashcam?.on;
  b.classList.toggle('is-saving', !!S.dashSaving);
}

// The two minutes before and the half minute after, kept on the phone.
async function saveDashClip(reason) {
  const cam = S.dashcam;
  if (!cam?.on || (S.dashSaving && reason !== 'crash')) return;
  S.dashSaving = true;
  renderDashBtn();
  if (reason !== 'crash') toast(t('dashSaving'), 5000);
  const fix = S.fix;
  try {
    const clip = await cam.save(reason);
    await keepClip({ ...clip, lat: fix?.lat ?? null, lng: fix?.lng ?? null, kmh: fix?.speed != null ? Math.round(fix.speed * 3.6) : null });
    if (!S.crash) toast(t('dashSaved', { time: fmtDuration(clip.seconds, getLang()) }), 5000);
  } catch {
    toast(t('dashSaveFailed'), 6000);
  } finally {
    S.dashSaving = false;
    renderDashBtn();
  }
}

async function renderClipsButton() {
  let n = 0;
  try { n = (await listClips()).length; } catch { /* no storage here */ }
  $('clips-open').textContent = t('clipsOpen', { n });
}

async function openClips() {
  openOverlay('clips');
  closeClipPlayer();
  await renderClips();
}

async function renderClips() {
  let clips = [];
  try { clips = await listClips(); } catch { /* no storage here */ }
  $('clips-empty').hidden = clips.length > 0;
  $('clips-empty').textContent = t('clipsEmpty');
  const lang = getLang();
  $('clips-list').replaceChildren(...clips.map((c) => {
    const li = h('li', `clip-row${c.reason === 'crash' ? ' is-crash' : ''}`);
    const d = new Date(c.at);
    const main = h('div', 'clip-main');
    main.append(h('strong', '', `${d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmtClock(d, lang)}`));
    const bits = [fmtDuration(c.seconds, lang)];
    if (c.kmh != null) bits.push(t('clipKmh', { n: c.kmh }));
    if (c.lat != null) bits.push(`${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`);
    main.append(h('span', 'clip-detail', bits.join(' · ')));
    if (c.reason === 'crash') main.append(h('span', 'clip-tag', t('clipCrash')));
    const play = h('button', 'link-btn', t('clipPlay'));
    play.type = 'button';
    play.addEventListener('click', () => playClip(c.id));
    const share = h('button', 'link-btn', t('clipShare'));
    share.type = 'button';
    share.addEventListener('click', () => shareClip(c.id));
    const del = h('button', 'link-btn clip-delete', t('clipDelete'));
    del.type = 'button';
    del.addEventListener('click', async () => {
      if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = t('clipDeleteSure'); return; }
      await deleteClip(c.id);
      closeClipPlayer();
      renderClips();
    });
    const acts = h('div', 'clip-acts');
    acts.append(play, share, del);
    li.append(main, acts);
    return li;
  }));
}

// A clip's pieces, one after another.
async function playClip(id) {
  const clip = await getClip(id);
  if (!clip) return;
  closeClipPlayer();
  const video = $('clip-video');
  const urls = clip.blobs.map((b) => URL.createObjectURL(b));
  S.clipPlaying = { urls, i: 0 };
  const show = () => {
    const p = S.clipPlaying;
    if (!p) return;
    video.src = p.urls[p.i];
    $('clip-playing').textContent = t('clipPiece', { i: p.i + 1, n: p.urls.length });
    video.play?.().catch(() => {});
  };
  video.onended = () => { const p = S.clipPlaying; if (p && p.i < p.urls.length - 1) { p.i++; show(); } };
  $('clip-player').hidden = false;
  show();
}

function closeClipPlayer() {
  const p = S.clipPlaying;
  S.clipPlaying = null;
  const video = $('clip-video');
  video.pause?.();
  video.removeAttribute('src');
  for (const u of p?.urls || []) URL.revokeObjectURL(u);
  $('clip-player').hidden = true;
}

const SHARE_CHUNK = 3 * 256 * 1024;     // a multiple of three, so base64 pieces join up
const toBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

// To WhatsApp, the gallery or Drive: the phone's share sheet with the files.
async function shareClip(id) {
  const clip = await getClip(id);
  if (!clip) return;
  const files = clipFiles(clip);
  const title = t('clipShareTitle');
  const appShare = nativePlugin('Share');
  const fs = nativePlugin('Filesystem');
  try {
    if (appShare && fs) {
      // The app's web view can't share files itself: they're written out, a piece at a time, then shared.
      const uris = [];
      for (const f of files) {
        const path = `pintu/${f.name}`;
        for (let i = 0; i < f.size; i += SHARE_CHUNK) {
          const data = await toBase64(f.slice(i, i + SHARE_CHUNK));
          if (i === 0) await fs.writeFile({ path, data, directory: 'CACHE', recursive: true });
          else await fs.appendFile({ path, data, directory: 'CACHE' });
        }
        uris.push((await fs.getUri({ path, directory: 'CACHE' })).uri);
      }
      await appShare.share({ title, files: uris, dialogTitle: title });
      return;
    }
    if (navigator.canShare?.({ files })) {
      await navigator.share({ title, files });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError' || /cancel/i.test(e?.message || '')) return;
  }
  // Otherwise, saved to the phone's downloads.
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
}

/* ---------- Balik kampung ---------- */

// A long drive, or one over a border: worth planning.
const kampungShown = (route) => !!route && (S.mode === 'car' || S.mode === 'motorcycle')
  && (route.distanceKm >= LONG_KM || (S.borders?.routeId === route.id && !!S.borders.list?.some((c) => c.into !== 'MY')));

function renderPlanKampung(route) {
  const row = $('plan-kampung');
  row.hidden = !kampungShown(route);
  if (row.hidden) return;
  const fest = festivalNear(Date.now());
  $('plan-kampung-title').textContent = t('kampungRow');
  $('plan-kampung-detail').textContent = fest ? t('kampungRowFest', { name: t(`fest_${fest.key}`) }) : t('kampungRowDetail');
  if (S.overlay === 'kampung') renderKampung();
}

function openKampung() {
  const route = S.routes[S.selected];
  if (!route) return;
  const soon = new Date();
  soon.setMinutes(Math.ceil(soon.getMinutes() / 15) * 15, 0, 0);
  const same = S.kampung?.routeId === route.id;
  S.kampung = { routeId: route.id, departAt: same ? S.kampung.departAt : soon.getTime(), fasting: same ? S.kampung.fasting : null };
  openOverlay('kampung');
  const d = new Date(S.kampung.departAt);
  const two = (n) => String(n).padStart(2, '0');
  $('kampung-date').value = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  $('kampung-time').value = `${two(d.getHours())}:${two(d.getMinutes())}`;
  $('trip-day').value = String(Math.round((S.kampung.dayS || load('tripDayS', DAY_S)) / 3600));
  renderKampung();
}

function readKampungWhen() {
  if (!S.kampung) return;
  const [y, m, d] = ($('kampung-date').value || '').split('-').map(Number);
  const [hh, mm] = ($('kampung-time').value || '').split(':').map(Number);
  if (![y, m, d, hh, mm].every(Number.isFinite)) return;
  S.kampung.departAt = new Date(y, m - 1, d, hh, mm).getTime();
  renderKampung();
}

// JAKIM's times for the month you leave, where you start and where you're going.
function kampungSolat(departAt) {
  if (!S.settings.solat) return { state: 'off' };
  const from = S.routeFrom || S.fix;
  const to = routeEnd();
  if (!from || !to) return { state: 'off' };
  const d = new Date(departAt);
  const y = d.getFullYear(), m = d.getMonth() + 1;
  const key = `${from.lat.toFixed(1)},${from.lng.toFixed(1)}|${to.lat.toFixed(1)},${to.lng.toFixed(1)}|${y}-${m}`;
  S.kampungSolat ??= {};
  if (S.kampungSolat[key]) return S.kampungSolat[key];
  const entry = { state: 'loading' };
  S.kampungSolat[key] = entry;
  const one = (p) => fetchMonth(p.lat, p.lng, { year: y, month: m });
  Promise.all([one(from), one(to)]).then(([a, b]) => {
    Object.assign(entry, { state: a || b ? 'ready' : 'none', origin: a || b, dest: b || a });
    renderKampung();
  });
  return entry;
}

function renderKampung() {
  const k = S.kampung;
  if (!k || S.overlay !== 'kampung') return;
  const route = S.routes.find((r) => r.id === k.routeId) || S.routes[S.selected];
  if (!route) return;
  const lang = getLang();
  const clock = (ms) => {
    const d = new Date(ms);
    const day = d.toDateString() !== new Date(k.departAt).toDateString() ? ` ${d.toLocaleDateString(locale(), { weekday: 'short' })}` : '';
    return `${fmtClock(d, lang)}${day}`;
  };
  $('kampung-trip').textContent = t('kampungTrip', { dest: S.dest?.name || '', km: fmtDistance(route.distanceKm * 1000), time: fmtDuration(route.time, lang) });
  // Over a border, or more than a day's driving: the trip over days.
  const crossings = S.borders?.routeId === route.id ? S.borders.list || [] : [];
  const dayS = k.dayS || load('tripDayS', DAY_S);
  const abroad = crossings.some((c) => c.into !== 'MY');
  const multi = abroad || route.time > dayS + 1800;
  $('kampung-title').textContent = t(multi ? 'tripTitle' : 'kampungTitle');
  $('trip-day-wrap').hidden = !multi;

  // The festive rush, if it's that time.
  const fest = festivalNear(k.departAt);
  $('kampung-festive').hidden = !fest;
  if (fest) {
    const on = new Date(fest.start).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
    $('kampung-festive-title').textContent = t('kampungFestTitle', { name: t(`fest_${fest.key}`), date: on });
    $('kampung-festive-text').textContent = `${t(`fest_${fest.phase}${fest.peak ? 'Peak' : ''}`)} ${t('festTraffic')}`;
    $('kampung-festive').classList.toggle('is-peak', fest.peak);
  }

  const ramadan = !multi && isRamadan(k.departAt);
  $('kampung-fast-wrap').hidden = !ramadan;
  const fasting = ramadan && k.fasting !== false;
  $('kampung-fast').checked = fasting;

  // The R&Rs come with what's along the route; prayers from JAKIM.
  const along = alongOf(route);
  const status = $('kampung-status');
  if (!along && S.along?.state === 'loading') {
    status.textContent = t('kampungFinding');
    $('kampung-line').replaceChildren();
    $('kampung-add').hidden = true;
    renderKampungCheck(k);
    return;
  }
  const solat = kampungSolat(k.departAt);
  status.textContent = !along ? t('kampungNoRests') : solat.state === 'loading' ? t('kampungSolatLoading') : '';
  const end = k.departAt + (route.time + 4 * 3600) * 1000;
  const mid = k.departAt + (route.time / 2) * 1000;
  // Over days, solat isn't fitted in: the times would move with each night.
  const prayers = solat.state === 'ready' && !multi ? [...prayersBetween(solat.origin, k.departAt, mid), ...prayersBetween(solat.dest, mid, end)] : [];
  const pv = pricedVehicle();
  const fuel = pv ? tripPlan(pv, route.distanceKm, fuelOf(route)) : null;
  const refillKm = fuel && fuel.status !== 'enough' ? fuel.refillWithinKm : null;
  const plan = planDrive(route, along?.rests || [], { departAt: k.departAt, prayers, fasting, refillKm });
  k.plan = plan;

  const rows = [];
  const rowLi = (kind, at, title, km, tags = [], icon = '') => {
    const li = h('li', `kl-row kl-${kind}`);
    const main = h('div', 'kl-main');
    main.append(h('strong', '', title));
    if (km != null) main.append(h('span', 'kl-km', km));
    if (tags.length) {
      const box = h('span', 'kl-tags');
      for (const [text, cls] of tags) box.append(h('span', `kl-tag${cls ? ` ${cls}` : ''}`, text));
      main.append(box);
    }
    const dot = h('span', 'kl-dot');
    dot.setAttribute('aria-hidden', 'true');
    if (icon) dot.innerHTML = icon;
    li.append(h('span', 'kl-clock', clock(at)), dot, main);
    return li;
  };
  const row = (...a) => rows.push({ at: a[1], li: rowLi(...a) });
  row('depart', k.departAt, t('kampungDepart'), null, [], UI.car);
  const days = multi ? planDays(route, plan, { departAt: k.departAt, restOf: restOfStop, crossings, dayS }) : null;
  if (days) for (const e of days.events) if (e.kind === 'stop') e.stop.at = e.at;
  for (const x of plan.stops) {
    const tags = [];
    const prayerAt = x.prayer ? fmtClock(new Date(x.prayer.at), lang) : '';
    if (x.why.includes('iftar')) tags.push([t('kampungIftar', { clock: prayerAt }), 'kl-iftar']);
    else if (x.why.includes('solat')) tags.push([t('kampungSolat', { name: NAMES[x.prayer.name], clock: prayerAt }), 'kl-solat']);
    else tags.push([t('kampungRest'), '']);
    if (x.why.includes('fuel')) tags.push([t('kampungFuel'), 'kl-fuel']);
    const name = x.rest ? x.rest.name || t(x.rest.kind === 'rnr' ? 'kampungRnr' : 'kampungLayby') : t('kampungNoRnr');
    const icon = x.why.includes('iftar') ? UI.moon : x.why.includes('solat') ? UI.surau : x.why.includes('fuel') ? UI.fuel : UI.coffee;
    row('stop', x.at, name, fmtDistance(x.along), tags, icon);
  }
  for (const p of plan.onWay) row('prayer', p.at, t('kampungOnWay', { name: NAMES[p.name] }), null, [[t('kampungOnWayTag'), 'kl-solat']], UI.surau);
  // Over days: the nights and the borders, with a heading for each day.
  if (days) {
    for (const e of days.events) {
      if (e.kind === 'night') {
        const [lng, lat] = pointAt(route, e.along);
        const where = tripPlaceName(lng, lat);
        const li = rowLi('night', e.at, where ? t('tripNightNear', { where }) : t('tripNight'), fmtDistance(e.along), [[t(e.why === 'border' ? 'tripNightBorder' : 'tripNightUntil', { clock: clock(e.until) }), '']], UI.bed);
        const hotels = h('a', 'link-btn', t('tripHotels'));
        hotels.href = `https://www.google.com/maps/search/hotels/@${lat.toFixed(5)},${lng.toFixed(5)},13z`;
        hotels.target = '_blank';
        hotels.rel = 'noopener';
        li.querySelector('.kl-main').append(hotels);
        rows.push({ at: e.at, li, night: e });
      } else if (e.kind === 'border') {
        const c = e.crossing;
        const tags = [];
        if (e.wait) tags.push([t('tripBorderWait', { clock: clock(e.at + e.wait) }), 'kl-fuel']);
        else if (c.border.hours && c.into !== 'MY') tags.push([t('tripBorderHours', { opens: fmtClock(new Date(2026, 0, 1, c.border.hours[0]), lang), closes: c.border.hours[1] === 24 ? t('borderMidnight') : fmtClock(new Date(2026, 0, 1, c.border.hours[1]), lang) }), '']);
        row('border', e.at, t(c.into === 'MY' ? 'tripBorderHome' : 'tripBorder', { country: t(`country_${c.into}`), name: c.border.name }), fmtDistance(e.along), tags, UI.card);
      }
    }
  }
  const arriveAt = days ? days.arriveAt : plan.arriveAt;
  row('arrive', arriveAt, t('kampungArrive', { dest: S.dest?.name || '' }), fmtDistance(route.length), [], UI.flag);
  rows.sort((a, b) => a.at - b.at || (a.night ? 1 : 0) - (b.night ? 1 : 0));
  const list = [];
  let day = 0;
  for (const r of rows) {
    if (days) {
      const n = days.days.findIndex((d) => r.at >= d.start && r.at <= (d.end ?? Infinity)) + 1 || day;
      if (n > day) {
        day = n;
        list.push(h('li', 'kl-day', t('tripDay', { n, date: new Date(days.days[n - 1].start).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }) })));
      }
    }
    list.push(r.li);
  }
  $('kampung-line').replaceChildren(...list);
  $('kampung-note').textContent = days
    ? t('tripNote', { days: days.days.length, stops: plan.stops.length, drive: fmtDuration(route.time, lang) })
    : t('kampungNote', { stops: plan.stops.length, time: fmtDuration(plan.stopped, lang) });
  const addable = plan.stops.filter((x) => x.rest && !S.stops.some((st) => Math.abs(st.lat - x.rest.lat) < 1e-4 && Math.abs(st.lng - x.rest.lng) < 1e-4));
  $('kampung-add').hidden = !addable.length || S.stops.length >= MAX_STOPS;
  $('kampung-add').textContent = t('kampungAdd', { n: Math.min(addable.length, MAX_STOPS - S.stops.length) });
  renderKampungCheck(k);
}

const KAMPUNG_CHECKS = ['tyres', 'oil', 'lights', 'tng', 'charger', 'water', 'sleep', 'tell'];

// The town a night's stop is near, asked once for each place.
function tripPlaceName(lng, lat) {
  const key = `${lng.toFixed(2)},${lat.toFixed(2)}`;
  S.tripNames ??= new Map();
  if (S.tripNames.has(key)) return S.tripNames.get(key);
  S.tripNames.set(key, '');
  reversePlace(lng, lat).then((p) => {
    const name = p?.town || p?.city || p?.name || '';
    S.tripNames.set(key, name);
    if (name) renderKampung();
  }).catch(() => {});
  return '';
}

function renderKampungCheck(k) {
  const day = new Date(k.departAt).toDateString();
  const kept = load('kampungCheck', null);
  const ticks = kept?.day === day ? kept.ticks : [];
  $('kampung-check').replaceChildren(...KAMPUNG_CHECKS.map((key) => {
    const li = h('li');
    const box = h('label', 'kampung-tick');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = ticks.includes(key);
    input.addEventListener('change', () => {
      const now = load('kampungCheck', null);
      const list = now?.day === day ? now.ticks : [];
      save('kampungCheck', { day, ticks: input.checked ? [...new Set([...list, key])] : list.filter((x) => x !== key) });
    });
    box.append(input, h('span', '', t(`kampungCheck_${key}`)));
    li.append(box);
    return li;
  }));
}

// The planned rests, as stops on the route.
function addKampungStops() {
  const plan = S.kampung?.plan;
  if (!plan) return;
  const room = MAX_STOPS - S.stops.length;
  const adding = plan.stops.filter((x) => x.rest && !S.stops.some((st) => Math.abs(st.lat - x.rest.lat) < 1e-4 && Math.abs(st.lng - x.rest.lng) < 1e-4)).slice(0, room);
  if (!adding.length) return;
  for (const x of adding) {
    const route = S.routes[S.selected];
    const where = route ? placeOnRoute(route, x.rest, 0) : null;
    S.stops.push({ name: x.rest.name || t(x.rest.kind === 'rnr' ? 'kampungRnr' : 'kampungLayby'), detail: '', lat: x.rest.lat, lng: x.rest.lng, category: 'rest', along: where ? where.along : Infinity });
  }
  S.stops.sort((a, b) => a.along - b.along);
  mapView?.setStopPins(stopPins());
  toast(t('kampungAdded', { n: adding.length }));
  history.back();
  loadRoutes();
}

/* ---------- A crash, noticed ---------- */

// The phone's motion sensor, while driving: a hard knock is one half of a crash.
function listenMotion(on) {
  if (on && !S.onMotion) {
    S.onMotion = (e) => {
      const w = S.crashWatch;
      if (!w) return;
      const a = e.acceleration;
      if (a && a.x != null) w.motion(a, Date.now());
      else if (e.accelerationIncludingGravity?.x != null) w.motion(e.accelerationIncludingGravity, Date.now(), true);
    };
    addEventListener('devicemotion', S.onMotion);
    // Some phones ask first; the tap on Mula is the moment to.
    try { globalThis.DeviceMotionEvent?.requestPermission?.().catch(() => {}); } catch { /* not asked here */ }
  } else if (!on && S.onMotion) {
    removeEventListener('devicemotion', S.onMotion);
    S.onMotion = null;
  }
}

// Are you OK? Thirty seconds to say, before help is asked for.
function startCrashCheck() {
  if (S.crash) return;
  S.crash = { left: ANSWER_S, fix: S.fix, timer: null };
  S.driveLog?.event('crash check');
  saveDashClip('crash');
  render();
  renderCrash();
  $('crash-ok').focus();
  const nudge = () => {
    navigator.vibrate?.([600, 250, 600, 250, 600]);
    speakText(`[plain]${t('crashSay', { n: S.crash?.left ?? ANSWER_S })}`, { wait: voice.WAIT_TURN_MS });
  };
  nudge();
  S.crash.timer = setInterval(() => {
    const c = S.crash;
    if (!c) return;
    c.left -= 1;
    if (c.left <= 0) { answerCrash(false); return; }
    renderCrash();
    if (c.left % 10 === 0) nudge();
  }, 1000);
}

function renderCrash() {
  if (!S.crash) return;
  $('crash-count').textContent = String(S.crash.left);
  $('crash-sub').textContent = t('crashSub', { n: S.crash.left });
}

async function answerCrash(ok) {
  const c = S.crash;
  if (!c) return;
  clearInterval(c.timer);
  S.crash = null;
  S.crashWatch?.answered(Date.now());
  render();
  if (ok) {
    S.driveLog?.event('crash check: fine');
    toast(t('crashFine'));
    return;
  }
  // No answer, or help asked for: the 999 button, and whoever looks out is told.
  S.driveLog?.event('crash check: help');
  openSos();
  speakText(`[plain]${t('crashHelpSayN', { n: emergencyNow().call })}`);
  const g = myGuard();
  const fix = S.fix || c.fix;
  if (!g) { S.crashTold = { at: Date.now(), none: true }; renderSosTold(); return; }
  S.crashTold = { at: Date.now(), sending: true };
  renderSosTold();
  try {
    const r = await guardAlert(g, { pos: posOf(fix), name: S.settings.name || '' });
    S.crashTold = { at: Date.now(), n: r.told || 0, sent: true };
  } catch {
    S.crashTold = { at: Date.now(), failed: true };
  }
  renderSosTold();
}

// On the SOS sheet, after a crash: who was told, and a way to say you're fine.
function renderSosTold() {
  const told = S.crashTold && Date.now() - S.crashTold.at < 3600e3 ? S.crashTold : null;
  const el = $('sos-told');
  el.hidden = !told;
  $('sos-ok').hidden = !told?.sent;
  if (!told) return;
  el.textContent = told.none ? t('sosToldNone') : told.sending ? t('sosToldSending') : told.failed ? t('sosToldFailed')
    : told.n === 1 ? t('sosToldOne') : told.n ? t('sosTold', { n: told.n }) : t('sosToldNobody');
}

async function sayImOk() {
  const g = myGuard();
  S.crashTold = null;
  renderSosTold();
  if (!g) return;
  try {
    await guardOk(g);
    toast(t('sosOkSent'));
  } catch {
    toast(t('sosOkFailed'), 6000);
  }
}

/* ---------- Whoever looks out for you ---------- */

async function renderGuardSetting() {
  const g = myGuard();
  $('guard-invite').textContent = t(g ? 'guardInviteMore' : 'guardInvite');
  $('guard-test').hidden = !g;
  $('guard-stop').hidden = !g;
  $('guard-stop').textContent = t(S.guardStopArmed ? 'guardStopSure' : 'guardStop');
  $('guard-stop').classList.toggle('is-armed', !!S.guardStopArmed);
  const status = $('guard-status');
  status.textContent = g ? t('guardChecking') : t('guardNone');
  if (!g || !togetherReady()) return;
  try {
    const r = await guardStatus(g);
    if (myGuard()?.id !== g.id) return;
    status.textContent = r.watchers === 1 ? t('guardOne') : r.watchers ? t('guardMany', { n: r.watchers }) : t('guardWaiting');
  } catch (e) {
    if (e?.status === 404) {
      remove('guard');
      renderGuardSetting();
      return;
    }
    status.textContent = t('guardOffline');
  }
}

async function inviteGuard() {
  if (!togetherReady()) return;
  let g = myGuard();
  try {
    g ||= await startGuard(S.settings.name);
  } catch {
    toast(t('guardFailed'), 6000);
    return;
  }
  renderGuardSetting();
  shareLink(guardLink(g), t('guardShareText', { name: S.settings.name }), t('guardShareTitle'));
}

async function testGuard() {
  const g = myGuard();
  if (!g) return;
  try {
    const r = await guardAlert(g, { test: true, name: S.settings.name || '' });
    toast(r.told === 1 ? t('guardTestedOne') : r.told ? t('guardTested', { n: r.told }) : t('guardTestedNobody'), 6000);
  } catch (e) {
    toast(e?.status === 429 ? t('guardTooSoon') : t('guardFailed'), 6000);
  }
}

async function stopGuard() {
  const g = myGuard();
  if (!g) return;
  if (!S.guardStopArmed) {
    S.guardStopArmed = true;
    renderGuardSetting();
    return;
  }
  S.guardStopArmed = false;
  await endGuard(g);
  renderGuardSetting();
  toast(t('guardStopped'));
}

// The other side: someone asked you to look out for them.
function openGuardWatch(id) {
  S.guardWatch = { id, data: null, gone: false, failures: 0, timer: null, fitted: false };
  openOverlay('guardwatch');
  renderGuardWatch();
  pollGuardWatch();
}

async function pollGuardWatch() {
  const w = S.guardWatch;
  if (!w) return;
  clearTimeout(w.timer);
  try {
    w.data = await watchGuard(w.id);
    w.failures = 0;
  } catch (e) {
    if (e?.status === 404) w.gone = true;
    else w.failures++;
  }
  if (S.guardWatch !== w) return;
  renderGuardWatch();
  if (!w.gone) w.timer = setTimeout(pollGuardWatch, 60000);
}

function renderGuardWatch() {
  const w = S.guardWatch;
  if (!w) return;
  const d = w.data;
  const lang = getLang();
  const name = d?.name || t('watchSomeone');
  const clock = (ms) => fmtClock(new Date(ms), lang);
  const alert = d?.alert && !d.alert.ok ? d.alert : null;
  $('gw-title').textContent = w.gone ? t('gwGone') : alert ? t('gwCrash', { name }) : t('gwTitle', { name });
  const status = $('gw-status');
  status.textContent = alert ? t('gwCrashAt', { time: clock(alert.at) }) : d?.alert?.ok ? t('gwOkAt', { name, time: clock(d.alert.ok) }) : '';
  status.classList.toggle('is-late', !!alert);
  $('gw-text').textContent = w.gone ? '' : w.failures ? t('watchFailed') : alert ? t('gwCrashText', { name }) : d ? t('gwText', { name }) : '';
  const followed = load('guardsFollowed', []).includes(w.id);
  $('gw-notify').hidden = !d || followed || !canNotify();
  $('gw-notified').hidden = !d || !followed || !!alert;
  if (d) $('gw-notified').textContent = t('gwNotified', { name });
  $('gw-call').hidden = !alert;
  $('gw-go').hidden = !alert;
  if (!mapView) return;
  mapView.setFriends(alert ? [{ id: 'guard', name, pos: alert.pos, color: FRIEND_COLORS[0] }] : []);
  if (alert && !w.fitted) {
    w.fitted = true;
    mapView.fit([[[alert.pos.lng, alert.pos.lat], [alert.pos.lng + 0.004, alert.pos.lat + 0.004], [alert.pos.lng - 0.004, alert.pos.lat - 0.004]]], { top: 120, bottom: $('guardwatch').offsetHeight + 40, left: 50, right: 50 });
  }
}

async function notifyGuardWatch() {
  const w = S.guardWatch;
  if (!w?.data) return;
  try {
    if (!canNotify()) throw new Error('unsupported');
    const allowed = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (allowed !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.ready;
    const sub = await pushSubscription(reg);
    await followGuard(w.id, sub, getLang());
    save('guardsFollowed', [w.id, ...load('guardsFollowed', []).filter((x) => x !== w.id)].slice(0, 20));
  } catch {
    toast(t('hwNotifyFailed'), 7000);
  }
  renderGuardWatch();
}

function goToGuarded() {
  const d = S.guardWatch?.data;
  const pos = d?.alert?.pos;
  if (!pos) return;
  const place = { name: t('hwPlace', { name: d.name || t('watchSomeone') }), detail: '', lng: pos.lng, lat: pos.lat, country: '' };
  S.afterBack = () => goTo(place, { remember: false });
  history.back();
}

function closeGuardWatch() {
  if (!S.guardWatch) return;
  clearTimeout(S.guardWatch.timer);
  S.guardWatch = null;
  mapView?.setFriends(convoyFriends());
}

/* ---------- The year with Pintu ---------- */

// Places the phone knows by name, to place trips kept before they said where they ended.
const knownPlaces = () => [...load('recents', []), ...Object.values(savedPlaces())];

// A year that's over is kept as its summary, before its lines go after 13 months.
function keepPastYears() {
  try {
    const next = keepYears(keptTrips(), load('wrapped', {}), Date.now(), { known: knownPlaces() });
    if (next) save('wrapped', next);
  } catch { /* nothing to keep */ }
}

const thisYearSoFar = (year) => { const d = new Date(); return year === d.getFullYear() && d.getMonth() < 11; };

function renderYearButtons() {
  const years = S.settings.keepTrips ? yearsToTell(keptTrips(), load('wrapped', {})).slice(0, 3) : [];
  for (const id of ['set-years', 'summary-years']) {
    const box = $(id);
    box.hidden = !years.length;
    box.replaceChildren(...years.map((year) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plate year-btn';
      const big = document.createElement('strong');
      big.textContent = t('wrappedOpen', { year });
      b.append(big);
      if (thisYearSoFar(year)) {
        const small = document.createElement('span');
        small.textContent = t('wrappedSoFar');
        b.append(small);
      }
      b.addEventListener('click', () => openWrapped(year));
      return b;
    }));
  }
}

// The year from the lines still kept, or as it was kept when that's fuller.
function wrappedSummary(year, states = null) {
  const fresh = yearSummary(keptTrips(), year, { states, known: knownPlaces() });
  const kept = load('wrapped', {})[year];
  return kept && (!fresh || kept.trips > fresh.trips) ? kept : fresh;
}

function openWrapped(year) {
  const sum = wrappedSummary(year);
  if (!sum) return;
  S.wrapped = { year, sum, at: 0, states: null };
  openOverlay('wrapped');
  renderWrapped(true);
  // The outlines of the states, for the map and for trips that only said where they ended.
  loadStates().then((states) => {
    if (S.wrapped?.year !== year) return;
    S.wrapped.states = states;
    S.wrapped.sum = wrappedSummary(year, states);
    renderWrapped(false);
  }).catch(() => {});
}

function stepWrapped(by) {
  const w = S.wrapped;
  if (!w) return;
  const n = wrappedCards(w).length;
  if (w.at + by >= n) { history.back(); return; }
  if (w.at + by < 0) return;
  w.at += by;
  renderWrapped(true);
}

function renderWrapped(fresh) {
  const w = S.wrapped;
  if (!w || S.overlay !== 'wrapped') return;
  const cards = wrappedCards(w);
  w.at = Math.max(0, Math.min(w.at, cards.length - 1));
  $('wrapped-bars').replaceChildren(...cards.map((_, i) => {
    const bar = document.createElement('span');
    if (i < w.at) bar.className = 'done';
    if (i === w.at) bar.className = 'now';
    return bar;
  }));
  const card = $('wrapped-card');
  card.replaceChildren(cards[w.at]());
  card.dataset.card = String(w.at);
  if (fresh) {
    card.classList.remove('is-new');
    void card.offsetWidth;
    card.classList.add('is-new');
  }
  $('wrapped-prev').disabled = w.at === 0;
}

// A little element: tag.class, with text.
function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

const wholeNumber = (n) => Math.round(n).toLocaleString(locale());
const monthName = (m) => new Date(2026, m, 1).toLocaleDateString(locale(), { month: 'long' });
const weekdayName = (d) => new Date(2026, 0, 4 + d).toLocaleDateString(locale(), { weekday: 'long' });

// The number on the distance sign, counted up once as it comes into view.
function countUp(el, to, unit) {
  const show = (v) => { el.firstChild.textContent = wholeNumber(v); };
  el.append(h('span', '', ''), h('small', '', unit));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || to < 10) { show(to); return; }
  const start = performance.now(), ms = 900;
  const tick = (now) => {
    if (!el.isConnected) return;
    const f = Math.min(1, (now - start) / ms);
    show(to * (1 - (1 - f) ** 3));
    if (f < 1) requestAnimationFrame(tick);
  };
  show(0);
  requestAnimationFrame(tick);
}

// The year as road signs, one at a time: green like an expressway's, blue like
// any other road's.
function wrappedCards(w) {
  const s = w.sum;
  const lang = getLang();
  // A sign: what it's about and its big figure, then the rest. Side by side when sideways.
  const plate = (tone, kind, head, body) => {
    const d = h('div', `plate wr-plate wr-is-${kind}${tone === 'blue' ? ' blue' : ''}`);
    const top = h('div', 'wr-head');
    top.append(...head.filter(Boolean));
    const rest = h('div', 'wr-body');
    rest.append(...body.filter(Boolean));
    d.append(top, rest);
    return d;
  };
  if (w.food) return foodYearCards(w, plate);
  const cards = [];

  cards.push(() => plate('green', 'intro',
    [h('p', 'wr-small', 'Pintu'), h('p', 'wr-year', String(s.year))],
    [h('p', 'wr-sub', thisYearSoFar(s.year) ? `${t('wrappedIntro')}, ${t('wrappedSoFar')}` : t('wrappedIntro')),
      h('p', 'wr-foot', t('wrappedTap'))]));

  cards.push(() => {
    const big = h('p', 'wr-big');
    countUp(big, s.km, 'km');
    const most = Math.max(1, ...s.monthKm);
    const bars = h('div', 'wr-months');
    bars.setAttribute('aria-hidden', 'true');
    s.monthKm.forEach((km) => { const b = h('span'); b.style.setProperty('--h', `${Math.max(km ? 6 : 2, Math.round((km / most) * 100))}%`); bars.append(b); });
    const far = farAs(s.km);
    const like = far.kind === 'earth' ? t('wrappedEarth', { n: far.n.toLocaleString(locale()) })
      : far.kind === 'nse' ? t('wrappedNse', { n: far.n.toLocaleString(locale()) }) : t('wrappedNsePart', { pct: far.pct });
    return plate('green', 'distance',
      [h('p', 'wr-small', t('wrappedDistance')), big],
      [h('p', 'wr-sub', t('wrappedKmLine', { n: wholeNumber(s.trips), days: wholeNumber(s.days) })), bars, h('p', 'wr-line', like)]);
  });

  cards.push(() => {
    const hours = s.seconds / 3600;
    const big = h('p', 'wr-big');
    if (hours >= 1) big.append(h('span', '', wholeNumber(hours)), h('small', '', t('wrappedHoursUnit')));
    else big.append(h('span', '', fmtDuration(s.seconds, lang)));
    const pct = Math.round((100 * s.slow) / Math.max(1, s.seconds));
    return plate('blue', 'time',
      [h('p', 'wr-small', t('wrappedTime')), big],
      [s.slow >= 60 ? h('p', 'wr-line', t('wrappedStuck', { time: fmtDuration(s.slow, lang), pct })) : null,
        s.cost != null ? h('p', 'wr-line', t(s.costAll ? 'wrappedCost' : 'wrappedCostSome', { cost: wholeNumber(s.cost) })) : null]);
  });

  cards.push(() => {
    const body = [];
    const counts = [];
    if (s.states.length) counts.push(s.states.length === 1 ? t('wrappedStatesOne') : t('wrappedStates', { n: s.states.length }));
    if (s.towns.length) counts.push(s.towns.length === 1 ? t('wrappedTownsOne') : t('wrappedTowns', { n: s.towns.length }));
    if (counts.length) body.push(h('p', 'wr-mid', counts.join(', ')));
    if (s.states.length) body.push(h('p', 'wr-line', s.states.join(', ')));
    if (s.towns.length) body.push(h('p', 'wr-line wr-faint', s.towns.slice(0, 8).join(', ')));
    if (!s.states.length && !s.points.length) body.push(h('p', 'wr-line', t('wrappedMapLater')));
    const map = w.states && (s.states.length || s.points.length) ? wrappedMap(w.states, s) : null;
    return plate('blue', 'where', [h('p', 'wr-small', t('wrappedWhere')), map], body);
  });

  if (s.places.length) {
    cards.push(() => {
      const list = h('ol', 'wr-places');
      for (const p of s.places) {
        const li = h('li');
        li.append(h('span', 'wr-place', p.name), h('span', 'wr-count', `${wholeNumber(p.count)} ${t('wrappedTimes')}`));
        list.append(li);
      }
      return plate('blue', 'places', [h('p', 'wr-small', t('wrappedPlaces'))], [list]);
    });
  }

  if (s.smoothest || s.busiest) {
    cards.push(() => {
      const furthest = s.busiest ? t('wrappedBusiest', { month: monthName(s.busiest.month), km: fmtDistance(s.busiest.km * 1000) }) : null;
      if (s.smoothest) {
        return plate('green', 'month',
          [h('p', 'wr-small', t('wrappedSmooth')), h('p', 'wr-word', monthName(s.smoothest.month))],
          [h('p', 'wr-sub', t('wrappedSmoothLine', { score: s.smoothest.score })), furthest ? h('p', 'wr-line', furthest) : null]);
      }
      return plate('green', 'month',
        [h('p', 'wr-small', t('wrappedFurthest')), h('p', 'wr-word', monthName(s.busiest.month))],
        [h('p', 'wr-sub', fmtDistance(s.busiest.km * 1000))]);
    });
  }

  cards.push(() => {
    const rows = h('ul', 'wr-rows');
    const add = (text) => rows.append(h('li', '', text));
    add(t('wrappedHour', { clock: fmtClock(new Date(2026, 0, 1, s.hour, 0), lang) }));
    add(t('wrappedDay', { day: weekdayName(s.weekday) }));
    if (s.longest) add(s.longest.to ? t('wrappedLongest', { km: fmtDistance(s.longest.km * 1000), to: s.longest.to }) : t('wrappedLongestKm', { km: fmtDistance(s.longest.km * 1000) }));
    if (s.workKm >= 1) add(t('wrappedWork', { km: fmtDistance(s.workKm * 1000) }));
    return plate('blue', 'habits', [h('p', 'wr-small', t('wrappedHabits'))], [rows]);
  });

  cards.push(() => {
    const grid = h('dl', 'wr-grid');
    const stat = (value, name, unit) => {
      const d = h('div');
      const dd = h('dd', '', value);
      if (unit) dd.append(h('small', '', unit));
      d.append(h('dt', '', name), dd);
      grid.append(d);
    };
    stat(wholeNumber(s.km), t('wrappedDistance'), 'km');
    stat(wholeNumber(s.trips), t('wrappedTripsLabel'));
    stat(wholeNumber(s.seconds / 3600), t('wrappedHoursLabel'));
    if (s.states.length) stat(String(s.states.length), s.states.length === 1 ? t('wrappedStatesOne').replace(/^1\s*/, '') : t('wrappedStates', { n: '' }).trim());
    const share = h('button', 'wr-share', t('shareTrip'));
    share.type = 'button';
    share.addEventListener('click', () => shareWrapped(s));
    return plate('green', 'end', [h('p', 'wr-small', 'Pintu'), h('p', 'wr-year', String(s.year))], [grid, share, h('p', 'wr-foot', t('wrappedOnPhone'))]);
  });
  return cards;
}

// The states drawn, lit where you drove, a dot where you went.
function wrappedMap(states, s) {
  const m = mapOf(states, { lit: s.states, points: s.points });
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${m.width} ${m.height}`);
  svg.setAttribute('class', 'wr-map');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', s.states.join(', ') || t('wrappedWhere'));
  for (const shape of m.shapes) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', shape.d);
    path.setAttribute('class', shape.lit ? 'lit' : '');
    svg.append(path);
  }
  for (const dot of m.dots) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', dot.x);
    c.setAttribute('cy', dot.y);
    c.setAttribute('r', dot.r);
    svg.append(c);
  }
  return svg;
}

function shareWrapped(s) {
  const states = s.states.length ? (s.states.length === 1 ? t('wrappedStatesOne') : t('wrappedStates', { n: s.states.length })) : '';
  const trips = s.trips === 1 ? t('monthTripsOne') : t('monthTrips', { n: wholeNumber(s.trips) });
  const text = t('wrappedShareText', { year: s.year, km: `${wholeNumber(s.km)} km`, trips, states }).replace(/, \./, '.');
  shareLink(new URL('./', location.href).href, text, `Pintu ${s.year}`);
}

/* ---------- Work trips, BUDI95 and the car ---------- */

// Home or work, if the drive started there.
function savedNear(fix) {
  if (!fix) return '';
  const saved = savedPlaces();
  for (const kind of ['home', 'work']) {
    const p = saved[kind];
    if (p && haversine([fix.lng, fix.lat], [p.lng, p.lat]) < 300) return t(kind);
  }
  return '';
}

/* ---------- Asking what a plaza cost ---------- */

function renderFareAsk(plazas) {
  const box = $('arrival-tolls');
  box.hidden = !plazas?.length || !CONFIG.server;
  if (box.hidden) return;
  S.fareAsk = plazas.slice(0, 8);
  $('arrival-tolls-title').textContent = t('fareAskTitle');
  $('arrival-tolls-text').textContent = t('fareAskText');
  $('arrival-tolls-send').textContent = t('fareAskSend');
  $('arrival-tolls-send').disabled = false;
  $('arrival-tolls-list').replaceChildren(...S.fareAsk.map((p, i) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    label.htmlFor = `fare-${i}`;
    label.textContent = p.name || t(p.gantry ? 'tollGantry' : 'tollPlazaUnnamed');
    const wrap = document.createElement('span');
    wrap.className = 'fare-in';
    const input = document.createElement('input');
    input.id = `fare-${i}`;
    input.className = 'text-input';
    input.type = 'number';
    input.inputMode = 'decimal';
    input.min = '0';
    input.max = '300';
    input.step = '0.01';
    wrap.append('RM', input);
    li.append(label, wrap);
    return li;
  }));
}

async function sendFares() {
  const paid = (S.fareAsk || []).map((p, i) => ({ plaza: p.id, prev: p.prev, rm: parseFloat($(`fare-${i}`).value) }))
    .filter((p) => Number.isFinite(p.rm) && p.rm >= 0 && p.rm <= 300);
  if (!paid.length) return;
  $('arrival-tolls-send').disabled = true;
  try {
    await post('/fares/add', { device: deviceCode(), paid });
    for (const p of paid) S.faresAsked?.delete(p.plaza);
    $('arrival-tolls').hidden = true;
    toast(t('fareAskThanks'));
  } catch {
    $('arrival-tolls-send').disabled = false;
    toast(t('fareAskFailed'), 5000);
  }
}

function toggleWorkTrip() {
  const btn = $('arrival-work');
  const on = btn.getAttribute('aria-pressed') !== 'true';
  if (!markLastTrip({ w: on })) return;
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = t(on ? 'workMarked' : 'workMark');
}

function downloadWork() {
  const list = workTrips(keptTrips(), S.month.year, S.month.month);
  if (!list.length) return;
  const head = ['csvDate', 'csvTime', 'csvFrom', 'csvTo', 'csvKm', 'csvFuel', 'csvClaim'].map((k) => t(k));
  const csv = workCsv(list, load('workRate', null), head);
  const name = `pintu-${S.month.year}-${String(S.month.month + 1).padStart(2, '0')}.csv`;
  saveFile(name, csv, 'text/csv;charset=utf-8');
}

// A file for the phone to keep: downloaded in a browser; in the Android app,
// whose web view can't download, handed to the share sheet.
function saveFile(name, text, type) {
  if (inApp()) { shareLink('', text, name); return; }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function renderBudiSetting() {
  const b = cleanBudi(load('budi', null));
  if (document.activeElement !== $('budi-limit')) $('budi-limit').value = String(b.limit);
  const used = budiUsed(keptTrips(), b);
  $('budi-status').textContent = `${t('budiStatus', { litres: amountText(used.litres), limit: used.limit })}${used.guessed ? ` ${t('budiGuess')}` : ''}`;
}

function saveBudi() {
  const before = cleanBudi(load('budi', null));
  const limit = parseInt($('budi-limit').value, 10);
  const actual = $('budi-actual').value === '' ? null : parseFloat($('budi-actual').value);
  const d = new Date();
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const fixed = actual != null && Number.isFinite(actual) && actual >= 0 ? { month, litres: actual, at: Date.now() } : before.fixed;
  save('budi', cleanBudi({ limit: Number.isFinite(limit) ? limit : before.limit, fixed }));
  $('budi-actual').value = '';
  renderBudiSetting();
  toast(t('savedOk'));
}

function renderCareSetting() {
  const c = cleanCare(load('care', null));
  const fill = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v ?? ''; };
  const odo = odometerNow(c, keptTrips());
  fill('care-odo', odo);
  fill('care-service', c.serviceAt);
  fill('care-tax', c.roadTax);
  fill('care-ins', c.insurance);
  $('care-status').textContent = odo != null ? t('careOdoNow', { km: fmtDistance(odo * 1000) }) : '';
  renderWashLine();
  if (!S.wash || Date.now() - S.wash.at > 3600e3) loadWash();
}

/* ---------- Car wash weather ---------- */

// See wash.js: from the forecast where the car is (or you are), whether today's
// worth washing it, or better to wait for a dry day.
const washSpot = () => savedCar() || S.fix || null;

async function loadWash() {
  const at = washSpot();
  if (!S.settings.weather || !at || S.washLoading) return;
  S.washLoading = true;
  try {
    const days = await fetchWash(at.lat, at.lng);
    // Which state, for its weekend.
    S.statesList ??= await loadStates().catch(() => null);
    S.wash = { at: Date.now(), days, spot: { lng: at.lng, lat: at.lat } };
  } catch {
    S.wash = { at: Date.now(), failed: true };
  } finally {
    S.washLoading = false;
  }
  renderWashLine();
  renderCareNote();
}

function washDayLabel(date) {
  const lang = getLang();
  const now = Date.now();
  if (date === dayOf(now)) return t('today');
  if (date === dayOf(now + 86400e3)) return t('tomorrow');
  return new Date(`${date}T12:00:00+08:00`).toLocaleDateString(localeOf(lang), { weekday: 'long', timeZone: 'Asia/Kuala_Lumpur' });
}

function washText(r) {
  const what = t(driveMode() === 'motorcycle' ? 'washBike' : 'washCar');
  if (r.verdict === 'go') return t(r.dryUntil ? 'washGo' : 'washGoWeek', { what, day: washDayLabel(r.day), until: r.dryUntil ? washDayLabel(r.dryUntil) : '' });
  if (r.verdict === 'wait') return t('washWait', { what, rain: washDayLabel(r.rain), day: washDayLabel(r.day) });
  return t('washWet', { what });
}

function renderWashLine() {
  const line = $('care-wash');
  const w = S.wash;
  const r = w?.days ? washDay(w.days) : null;
  line.hidden = !S.settings.weather || !w || (!w.failed && !r);
  if (line.hidden) return;
  line.textContent = w.failed ? t('washFailed') : `${t('washLine', { text: washText(r) })} (${t('forecastBy')})`;
}

// On a morning off (the weekend there, or a public holiday), a good day to wash
// is said on the main screen, once a weekend.
const WASH_SEEN_MS = 3 * 86400e3;
function washMorning(now = Date.now()) {
  const hour = new Date(now + 8 * 3600e3).getUTCHours();
  return hour >= 7 && hour < 12 && now - (load('washSeen', 0) || 0) > WASH_SEEN_MS;
}
function morningWash() {
  if (!S.settings.weather || !washMorning()) return;
  const day = new Date(Date.now() + 8 * 3600e3).getUTCDay();
  // Friday too, for the states whose weekend it is; the state's worked out after.
  if (day === 5 || day === 6 || day === 0 || publicHoliday(holidays(), Date.now(), null)) setTimeout(loadWash, 4000);
}
function washNote() {
  const w = S.wash;
  if (!w?.days || !washMorning() || S.view !== 'idle') return null;
  const state = stateOf(w.spot);
  if (!dayOff(holidays(), Date.now(), state)) return null;
  const r = washDay(w.days);
  return r?.verdict === 'go' && r.day === dayOf(Date.now()) ? r : null;
}

function saveCare() {
  const before = cleanCare(load('care', null));
  const odoTyped = $('care-odo').value;
  const odoNow = odometerNow(before, keptTrips());
  // Only a new reading moves the odometer's starting point.
  const newOdo = odoTyped !== '' && Number(odoTyped) !== odoNow;
  save('care', cleanCare({
    ...before,
    odometer: newOdo ? odoTyped : before.odometer,
    odometerAt: newOdo ? Date.now() : before.odometerAt,
    serviceAt: $('care-service').value,
    roadTax: $('care-tax').value || null,
    insurance: $('care-ins').value || null,
  }));
  renderCareSetting();
  renderCareNote();
  toast(t('savedOk'));
}

function careLine(d) {
  const lang = getLang();
  if (d.kind === 'service') {
    const c = cleanCare(load('care', null));
    return d.step === 'over' ? t('careService_over', { km: fmtDistance(Math.abs(d.kmLeft) * 1000) })
      : t('careService_soon', { km: fmtDistance(d.kmLeft * 1000), at: fmtDistance(c.serviceAt * 1000) });
  }
  const date = new Date(`${d.date}T12:00:00+08:00`).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' });
  return t(`care${d.kind === 'roadTax' ? 'RoadTax' : 'Insurance'}_${d.step === 'over' ? 'over' : 'soon'}`, { days: d.days, date });
}

function renderCareNote() {
  const due = careToShow(load('care', null), keptTrips());
  const wash = due.length ? null : washNote();
  S.washShown = !!wash;
  $('care-note').hidden = !due.length && !wash;
  if (!due.length && !wash) return;
  $('care-text').textContent = wash ? washText(wash) : due.map(careLine).join(' ');
  $('care-ok').textContent = t('careOk');
}

function careSeen() {
  if (S.washShown) save('washSeen', Date.now());
  else {
    const care = load('care', null);
    save('care', markSeen(care, careToShow(care, keptTrips())));
  }
  renderCareNote();
}

// Two taps, so one stray tap can't lose a year of trips.
function forgetMonths() {
  clearTimeout(S.forgetTimer);
  if (!S.forgetArmed) {
    S.forgetArmed = true;
    renderSummary();
    S.forgetTimer = setTimeout(() => {
      S.forgetArmed = false;
      if (S.overlay === 'summary') renderSummary();
    }, 4000);
    return;
  }
  S.forgetArmed = false;
  forgetTrips();
  remove('diary');
  toast(t('monthForgotten'));
  renderSummary();
}

/* ---------- Battery saver ---------- */

function applySaver() {
  const on = saverOn(S.settings.saver, S.battery);
  if (on !== S.saving) {
    S.saving = on;
    mapView?.setSaver(on);
    if (on && S.settings.saver === 'auto' && S.battery) toast(t('saverAutoOn', { pct: Math.round(S.battery.level * 100) }), 5000);
  }
  renderSaverNow();
}

function renderSaverNow() {
  const el = $('saver-now');
  el.hidden = !S.saving;
  if (S.saving) el.textContent = S.battery ? t('saverNowBattery', { pct: Math.round(S.battery.level * 100) }) : t('saverNow');
}

function setSaverSetting(value) {
  setSetting('saver', value);
  renderSegments();
  applySaver();
}

function openVehicle() {
  openOverlay('vehicle');
  vehicleUI.open();
}

function setMode(mode) {
  if (S.mode === mode) return;
  S.mode = mode;
  S.returnMode = null;
  // You won't want to open Pintu on foot next time just because you did today.
  if (mode === 'car' || mode === 'motorcycle') save('mode', mode);
  S.carDirty = true;
  renderSegments();
  renderRangePill();
  loadRoutes();
}

async function startMap() {
  $('map-problem').hidden = true;
  try {
    mapView = new MapView($('map'), {
      theme: currentTheme(),
      view3d: S.settings.view3d,
      // Where you were last, whose map this phone already has, rather than the whole country first.
      at: load('lastAt', null),
      onLongPress,
      onUserMove,
      onAltTap: (i) => selectRoute(i),
      onOtherTap: () => takeOtherWay(),
      onPlaceTap,
      onPuckTap: () => { if (S.view === 'idle' && !S.overlay) openCar(); },
      onTransitTap,
      trafficTiles: CONFIG.server ? `${CONFIG.server}/tiles` : null,
      satelliteTiles: CONFIG.server ? `${CONFIG.server}/tiles` : null,
      satellite: S.settings.satellite,
    });
    await mapView.init();
    mapView.whenShown().then(() => { S.mapDrawn = true; openSplash(); });
    mapView.setSaver(S.saving);
    mapView.setCarOn(S.settings.view3d);
    syncTrafficMap();
    syncTransit();
    mapView.setHiking(hiking());
    showHikeTrack();
  } catch {
    $('map-problem-text').textContent = t('mapFailed');
    $('map-problem').hidden = false;
    openSplash();
  }
}

// The opening screen gives way: when the map first shows, or a moment after the
// app's ready whatever the map's doing (the app works before the map does, and
// its tiles fill in as they come). See index.html.
function openSplash() {
  const el = document.getElementById('splash');
  if (!el || el.classList.contains('is-open')) return;
  // Through the doorway: it moves a little below the middle as it grows, so it soon fills the screen.
  const sign = el.querySelector('.splash-sign')?.getBoundingClientRect();
  if (sign?.height) el.style.setProperty('--splash-dy', `${Math.round(innerHeight * 0.58 - (sign.top + sign.height * 0.625))}px`);
  el.classList.add('is-open');
  setTimeout(() => el.remove(), 480);
  showNews();
}

// Just updated: which version and what's new in it, on the main screen, gone at a
// tap. Nobody waits at the door for it.
function showNews() {
  const news = S.news;
  S.news = null;
  if (!news || S.view !== 'idle') return;
  const el = $('news');
  $('news-title').textContent = news.title;
  $('news-text').textContent = news.text;
  el.hidden = false;
  const done = () => { el.hidden = true; };
  el.addEventListener('click', done, { once: true });
  setTimeout(done, NEWS_MS);
}

// What the opening screen says (js/splash.js): good morning, or a festival's
// greeting on the day; that Pintu has just been updated, and what's new; and,
// if it's taking a while, what it's waiting for.
function fillSplash() {
  if (!document.getElementById('splash')) return;
  $('splash-greet').textContent = t(greetingAt());
  loadHolidays().then((data) => {
    S.holidays ??= data;
    const fest = festivalOn(data, dayOf(Date.now()));
    if (!fest || !document.getElementById('splash')) return;
    $('splash-greet').innerHTML = `${motifSvg(fest.motif)}<span></span>`;
    $('splash-greet').lastChild.textContent = t(fest.key);
    $('splash-greet').classList.add('is-festive');
    $('splash').style.setProperty('--splash-accent', fest.accent === 'flag' ? FLAG_BAR : fest.accent);
  }).catch(() => {});
  // Just updated: which version, and what's new in it.
  const seen = load('seenVersion', null);
  let usedBefore = false;
  try { usedBefore = Object.keys(localStorage).some((k) => k.startsWith('pintu.')); } catch { /* not kept */ }
  save('seenVersion', CONFIG.version);
  if (justUpdated({ seen, current: CONFIG.version, usedBefore })) {
    const news = WHATS_NEW[CONFIG.version]?.[S.settings.lang] || WHATS_NEW[CONFIG.version]?.en;
    if (news) S.news = { title: t('splashUpdated', { v: CONFIG.version }), text: news };
  }
  // Still opening after a moment: why.
  const waiting = () => {
    if (S.mapDrawn || !document.getElementById('splash')) return;
    $('splash-note').textContent = t(waitingFor({ online: navigator.onLine, connection: navigator.connection }));
  };
  setTimeout(() => {
    waiting();
    addEventListener('online', waiting);
    addEventListener('offline', waiting);
  }, SPLASH_WAIT_MS);
}

// A new version of Pintu, kept by the service worker while this one opened:
// opened again with it straight away, if you've only just opened it and are
// looking at the map; otherwise it's there the next time.
// A new version: started at once if it comes in just after opening, on the main
// screen. Otherwise when you come back to Pintu and it's on the main screen with
// nothing open, so nothing you're doing is lost. A phone can keep the app in the
// background for days without opening it afresh, and a browser only looks for a
// new version when a page is opened, so coming back is also when it's looked for
// (at most every ten minutes).
const UPDATE_LOOK_MS = 10 * 60000;
const UPDATE_IDLE_MS = 10000;    // a new version in: started once Pintu's been left alone this long on the main screen
const UPDATE_WAIT_MS = 90000;    // looked for from the settings: given up on after this
const restartForUpdate = () => { S.reloading = true; location.reload(); };
function watchUpdates() {
  const had = !!navigator.serviceWorker.controller;
  const quiet = () => S.view === 'idle' && !S.overlay;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || S.reloading) return;
    S.updated = true;
    if (S.updateAsked || (quiet() && performance.now() < 60000)) restartForUpdate();
  });
  // One came in while Pintu's open: started once it's on the main screen with
  // nothing open, untouched for a while and not on the move (the opening screen
  // then says what's new), rather than waiting to be left and come back to.
  S.lastTouch = performance.now();
  const touched = () => { S.lastTouch = performance.now(); };
  addEventListener('pointerdown', touched, { capture: true, passive: true });
  addEventListener('keydown', touched, { capture: true });
  setInterval(() => {
    if (!S.updated || S.reloading || document.hidden || !quiet()) return;
    if (performance.now() - S.lastTouch < UPDATE_IDLE_MS || (S.fix?.speed ?? 0) > 3) return;
    restartForUpdate();
  }, 5000);
  let looked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || S.reloading) return;
    touched();
    if (S.updated && quiet()) { restartForUpdate(); return; }
    if (Date.now() - looked < UPDATE_LOOK_MS) return;
    looked = Date.now();
    navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}

function onUserMove() {
  if (S.view === 'preview') S.previewMoved = true;
  if (S.view !== 'nav') return;
  S.following = false;
  $('btn-recenter').hidden = false;
  clearTimeout(S.followTimer);
  // Back to following by itself, so a stray touch can't leave you off the map.
  S.followTimer = setTimeout(() => {
    if (S.view === 'nav') $('btn-recenter').click();
  }, 15000);
}

async function main() {
  // The map library is on its way already (index.html): started while the rest gets ready.
  loadMapLibre().catch(() => {});
  if (!await useLanguage(S.settings.lang)) addEventListener('online', () => changeLanguage(S.settings.lang), { once: true });
  document.documentElement.dir = RTL.has(getLang()) ? 'rtl' : 'ltr';
  fillSplash();
  voice.setMuted(S.settings.muted);
  voice.setVoiceStyle(characterVoice(S.settings.voiceCharacter));
  voice.setVoiceCharacter(S.settings.voiceCharacter);
  voice.setVoiceLight(!!S.settings.lite);
  if (!S.settings.lite) voice.checkHumanVoice();
  applyTheme();
  applyContrast();
  applySimple();
  // A hike carries on after a reload: on foot, with the way you've come.
  if (hiking()) {
    S.hikeReturnMode = load('mode', 'car');
    S.mode = 'walk';
    S.hike = new HikeLog(load('hike', null));
    S.hikeShare = HikeShare.resume();
  }
  applyStaticText();
  renderSegments();
  wire();
  keepPastYears();
  replaceHistory('idle');
  show('idle');
  offerResume();
  if (onCarScreen()) beginCarScreen();
  else startGpsIfAllowed();
  // Rain near you on a motorbike, and the radar on the map if it's wanted.
  if (S.settings.radarMap) renderRadarLayer();
  setInterval(renderRainNear, 60000);
  if (inApp()) watchCarScreen();
  // Mid-hike, where you are matters from the start.
  if (hiking()) gps.start();
  // A trip shared before Pintu was closed: kept for the trip if it's picked up again.
  const shared = TripShare.resume();
  if (shared) {
    if (S.resumeTrip) S.pendingShare = shared;
    else shared.end(false);
  }
  setInterval(tickTogether, 1000);
  watchBattery((b) => {
    S.battery = b;
    applySaver();
  });
  applySaver();
  requestAnimationFrame(frame);
  loadFuelPrices();
  loadWild();
  setTimeout(openSplash, SPLASH_MAX_MS);
  await startMap();
  openIncoming();
  watchAppLinks();

  if ('serviceWorker' in navigator) {
    watchUpdates();
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

main();

// The one voice in use, for the browser tests to listen to.
export { voice };
