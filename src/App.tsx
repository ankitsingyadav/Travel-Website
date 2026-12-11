import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CloudRain,
  Compass,
  Eye,
  EyeOff,
  MapPin,
  Menu,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import Lenis from 'lenis';
import { Engine } from './scene/engine';
import { DURATION } from './scene/camera';
import { Ambience } from './ambience';

interface TripMemory {
  id: string;
  journeyId: JourneyId;
  side: 'left' | 'right';
  start: number;
  end: number;
  title: string;
  location: string;
  season: string;
  image: string;
  caption: string;
  story: string;
}

type JourneyId = 'lake' | 'aurora' | 'forest' | 'fjord' | 'bespoke';

interface JourneyDay {
  day: string;
  title: string;
  detail: string;
}

interface Journey {
  id: JourneyId;
  name: string;
  meta: string;
  price: string;
  image: string;
  tag: string;
  note: string;
  includes: string[];
  subtitle: string;
  bestSeason: string;
  groupSize: string;
  cabin: {
    name: string;
    description: string;
  };
  highlights: string[];
  days: JourneyDay[];
}

interface Destination {
  id: string;
  n: string;
  name: string;
  place: string;
  length: string;
  season: string;
  journeyId: JourneyId;
  image: string;
  line: string;
}

interface SeasonalityTrack {
  journeyId: JourneyId;
  name: string;
  bestSeason: string;
  peakMonths: number[];
  tone: 'gold' | 'emerald';
}

/** Alternating left/right previous-trip memories synced to forward scroll (0 -> 1). */
const TRIP_MEMORIES: TripMemory[] = [
  {
    id: 'mem-lake',
    journeyId: 'lake',
    side: 'left',
    start: 0.08,
    end: 0.25,
    title: 'Dusk at Lantern Lake',
    location: 'Northern Lakes · 68°N',
    season: 'Autumn 2025',
    image: '/images/lake.jpg',
    caption: 'First evening on the wooden jetty as the lanterns came alive.',
    story:
      'After a quiet afternoon by rowboat, our six guests gathered along the stone shore while mist settled over the water and the first warm lamps reflected across the lake.',
  },
  {
    id: 'mem-aurora',
    journeyId: 'aurora',
    side: 'right',
    start: 0.24,
    end: 0.43,
    title: 'Green Sky Over Lyngen',
    location: 'Tromsø & Lyngen Alps',
    season: 'Winter 2025',
    image: '/images/aurora.jpg',
    caption: 'Clear skies at midnight, three hours from the nearest town.',
    story:
      'Our weather guide led the group to a sheltered ridge just before the clouds parted. For ninety minutes the aurora ribboned overhead in complete silence.',
  },
  {
    id: 'mem-forest',
    journeyId: 'forest',
    side: 'left',
    start: 0.42,
    end: 0.61,
    title: 'Dawn on the Pine Trail',
    location: 'Old-Growth Taiga',
    season: 'Spring 2025',
    image: '/images/forest.jpg',
    caption: 'Cedar smoke, damp moss, and coffee poured on the cabin porch.',
    story:
      'Morning light filtered through century-old pines while our group walked six unhurried kilometres toward a timber stove cabin overlooking the creek.',
  },
  {
    id: 'mem-fjord',
    journeyId: 'fjord',
    side: 'right',
    start: 0.60,
    end: 0.79,
    title: 'Still Water in the Fjord',
    location: 'Western Fjords',
    season: 'Summer 2025',
    image: '/images/fjord.jpg',
    caption: 'Where the road ends and only small wooden boats continue.',
    story:
      'We cut the engine halfway into the narrowest arm of the fjord. Sheer granite walls rose straight from mirror-still water while seabirds circled above.',
  },
  {
    id: 'mem-traveler',
    journeyId: 'bespoke',
    side: 'left',
    start: 0.78,
    end: 0.95,
    title: 'Above the Headland',
    location: 'Arctic Ridge',
    season: 'Late Autumn 2025',
    image: '/images/traveler.jpg',
    caption: 'The final overlook before descending back to the lantern tree.',
    story:
      'Every Aurora journey ends with a slow ascent to a quiet ridge—time to look back over the water, the path walked, and the unhurried days behind you.',
  },
];

const DESTINATIONS: Destination[] = [
  {
    id: 'lake',
    n: '01',
    name: 'The Lantern Lake',
    place: 'Northern lakes',
    length: '4 days',
    season: 'Sep – Nov',
    journeyId: 'lake',
    image: '/images/lake.jpg',
    line: 'A still sheet of water, a wooden jetty and the last of the light.',
  },
  {
    id: 'aurora',
    n: '02',
    name: 'Aurora Nights',
    place: 'Tromsø & the Lyngen Alps',
    length: '5 days',
    season: 'Nov – Mar',
    journeyId: 'aurora',
    image: '/images/aurora.jpg',
    line: 'Long winter nights under a green sky, with a guide who reads the weather.',
  },
  {
    id: 'forest',
    n: '03',
    name: 'The Pine Trail',
    place: 'Old-growth forest',
    length: '3 days',
    season: 'May – Oct',
    journeyId: 'forest',
    image: '/images/forest.jpg',
    line: 'Mist on the needles at dawn and a cabin with a stove at the end of it.',
  },
  {
    id: 'fjord',
    n: '04',
    name: 'Still Fjords',
    place: 'Western fjords',
    length: '6 days',
    season: 'Jun – Sep',
    journeyId: 'fjord',
    image: '/images/fjord.jpg',
    line: 'Mirror water, sheer rock and small boats that go where the road stops.',
  },
];

const JOURNEYS: Journey[] = [
  {
    id: 'lake',
    name: 'The Lake Walk',
    meta: '4 days · 3 nights',
    price: '€1,480',
    image: '/images/lake.jpg',
    tag: 'Signature',
    note: 'The lantern path at dusk, a rowboat at dawn, and hearthside dinners.',
    includes: ['Private timber cabin', 'Local guide', 'All seasonal meals'],
    subtitle: 'A slow passage from the last light of day to the first lanterns.',
    bestSeason: 'September – November',
    groupSize: 'Max 8 guests',
    cabin: {
      name: 'Lillevann House',
      description: 'A cedar-clad lakeside house with a private jetty and a wood-fired sauna.',
    },
    highlights: [
      'A private row across still water at first light',
      'A lantern walk along the old flagstone shore',
      'A fireside supper prepared with seasonal produce',
    ],
    days: [
      {
        day: 'Day 01',
        title: 'The quiet shore',
        detail: 'Arrive at the lake, settle into the cabin, then follow the shoreline as the evening light softens.',
      },
      {
        day: 'Day 02',
        title: 'Water before breakfast',
        detail: 'Take a private rowboat onto the misty water before a long, unhurried breakfast.',
      },
      {
        day: 'Day 03',
        title: 'Pine paths & warm rooms',
        detail: 'Walk the forest paths with your guide and return for a sauna and dinner by the hearth.',
      },
      {
        day: 'Day 04',
        title: 'The lantern hour',
        detail: 'Enjoy a final slow morning before a golden-hour walk back to the jetty.',
      },
    ],
  },
  {
    id: 'aurora',
    name: 'Under the Aurora',
    meta: '5 days · 4 nights',
    price: '€2,250',
    image: '/images/aurora.jpg',
    tag: 'Winter',
    note: 'A glass-roofed cabin and four nights of sky far from city glow.',
    includes: ['Glass-roof lodge', 'Aurora weather scout', 'Private transfers'],
    subtitle: 'A winter stay shaped around clear skies, warm cabins, and patient watching.',
    bestSeason: 'November – March',
    groupSize: 'Max 8 guests',
    cabin: {
      name: 'Skylight Lodge',
      description: 'A tucked-away glass-roof cabin with a dark-sky outlook and a stove-lit sitting room.',
    },
    highlights: [
      'A dedicated aurora guide reading local weather',
      'Private transfers to sheltered dark-sky locations',
      'Late breakfasts and warm layers prepared each evening',
      'Unhurried nights beneath the northern sky',
    ],
    days: [
      {
        day: 'Day 01',
        title: 'Arrive under winter light',
        detail: 'Meet your guide, settle into the lodge, and learn how the local sky and forecast work together.',
      },
      {
        day: 'Day 02',
        title: 'Follow the clear horizon',
        detail: 'Explore the fjord-side villages by day, then travel to a quiet viewing place after dusk.',
      },
      {
        day: 'Day 03',
        title: 'A night set aside',
        detail: 'Keep the day gentle and flexible; your guide chooses the best sheltered lookout as conditions change.',
      },
      {
        day: 'Day 04',
        title: 'The long blue morning',
        detail: 'Take a slow snow walk and leave the evening open for one last look at the sky.',
      },
    ],
  },
  {
    id: 'forest',
    name: 'The Pine Trail',
    meta: '3 days · 2 nights',
    price: '€1,160',
    image: '/images/forest.jpg',
    tag: 'Forest Stay',
    note: 'Old-growth trails, cedar smoke, and a cabin morning with nowhere to hurry.',
    includes: ['Forest cabin', 'Local walking guide', 'Seasonal breakfasts'],
    subtitle: 'A restorative walk through old-growth taiga and quiet mornings.',
    bestSeason: 'May – October',
    groupSize: 'Max 8 guests',
    cabin: {
      name: 'Mosswood Cabin',
      description: 'A small timber cabin at the edge of the pines, with a stove and a covered porch.',
    },
    highlights: [
      'A guided walk beneath century-old pines',
      'Coffee and cedar smoke on the cabin porch',
      'A creek-side picnic with a local naturalist',
    ],
    days: [
      {
        day: 'Day 01',
        title: 'Into the green',
        detail: 'Walk the first forest paths at an easy pace, pausing to notice moss, birdsong, and the shifting light.',
      },
      {
        day: 'Day 02',
        title: 'The old-growth loop',
        detail: 'Spend the day on a guided trail with a long picnic beside the creek before returning to the stove.',
      },
      {
        day: 'Day 03',
        title: 'A cabin morning',
        detail: 'Wake without an alarm, have coffee on the porch, and take a final short walk among the pines.',
      },
    ],
  },
  {
    id: 'fjord',
    name: 'Fjord & Cabin',
    meta: '6 days · 5 nights',
    price: '€2,890',
    image: '/images/fjord.jpg',
    tag: 'Slow Boat',
    note: 'Slow days by wooden boat and on foot through silent western fjords.',
    includes: ['Private boat charter', 'Waterfront cabins', 'Chef-prepared dinners'],
    subtitle: 'A small-boat journey into the quiet arms of the western fjords.',
    bestSeason: 'June – September',
    groupSize: 'Max 8 guests',
    cabin: {
      name: 'Havgløtt Boathouse',
      description: 'A restored boathouse above the water, with a sheltered deck and a private landing.',
    },
    highlights: [
      'A private wooden boat with a local skipper',
      'Short shoreline walks to hidden viewpoints',
      'A waterfront cabin and chef-prepared dinners',
      'Time to pause in the fjord when the water turns still',
    ],
    days: [
      {
        day: 'Day 01',
        title: 'Where the road ends',
        detail: 'Meet your skipper at the harbour and follow the first fjord arm to your waterside cabin.',
      },
      {
        day: 'Day 02',
        title: 'A slower crossing',
        detail: 'Cruise between small coves, stepping ashore for a gentle walk and a long lunch.',
      },
      {
        day: 'Day 03',
        title: 'The sheltered inlet',
        detail: 'Explore a quieter stretch of water, with time for a swim, a book, or simply watching the tide.',
      },
      {
        day: 'Day 04',
        title: 'A village by the water',
        detail: 'Visit a small harbour settlement and return for a final dinner overlooking the fjord.',
      },
      {
        day: 'Day 05',
        title: 'The last morning afloat',
        detail: 'Take a short final crossing back to the harbour after breakfast at the boathouse.',
      },
    ],
  },
  {
    id: 'bespoke',
    name: 'A Journey of Your Own',
    meta: 'Tailored pace',
    price: 'On request',
    image: '/images/traveler.jpg',
    tag: 'Bespoke',
    note: 'Tell us the pace, the season, and the company — we draw the route.',
    includes: ['1-to-1 route curation', 'Private guiding', 'Flexible dates'],
    subtitle: 'A private route composed around your pace, season, and interests.',
    bestSeason: 'Your season, chosen together',
    groupSize: 'Private party · up to 8',
    cabin: {
      name: 'A stay chosen for you',
      description: 'A handpicked cabin or small lodge matched to your route and the time of year.',
    },
    highlights: [
      'A one-to-one conversation with a local planner',
      'A route adjusted to your preferred daily pace',
      'Private guiding and carefully chosen stays',
    ],
    days: [
      {
        day: 'Day 01',
        title: 'A considered arrival',
        detail: 'Arrive to a route and welcome shaped around your interests, with time to settle before the first walk.',
      },
      {
        day: 'Day 02',
        title: 'Your own northern rhythm',
        detail: 'Choose a longer trail, a boat, or a quiet day at the cabin with your private guide on hand.',
      },
      {
        day: 'Day 03',
        title: 'A final view',
        detail: 'End with a last local recommendation and a route home arranged at your preferred pace.',
      },
    ],
  },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SEASONALITY_TRACKS: SeasonalityTrack[] = [
  { journeyId: 'lake', name: 'The Lantern Lake', bestSeason: 'Sep – Nov', peakMonths: [8, 9, 10], tone: 'gold' },
  { journeyId: 'aurora', name: 'Aurora Nights', bestSeason: 'Nov – Mar', peakMonths: [10, 11, 0, 1, 2], tone: 'emerald' },
  { journeyId: 'forest', name: 'The Pine Trail', bestSeason: 'May – Oct', peakMonths: [4, 5, 6, 7, 8, 9], tone: 'gold' },
  { journeyId: 'fjord', name: 'Still Fjords', bestSeason: 'Jun – Sep', peakMonths: [5, 6, 7, 8], tone: 'emerald' },
];

const QUOTES = [
  {
    text: 'We have travelled a great deal, and nothing has ever felt so unhurried. Every evening ended exactly where we hoped it would.',
    who: 'Claire & Henri',
    where: 'Lyon · The Lake Walk',
    season: 'October',
  },
  {
    text: 'The guide knew where the sky would clear an hour before it did. We stood in silence for a very long time.',
    who: 'Marta R.',
    where: 'Lisbon · Under the Aurora',
    season: 'January',
  },
  {
    text: 'It is the rare trip that leaves you rested. We came home with nothing to recover from.',
    who: 'David & Anne',
    where: 'Edinburgh · Fjord & Cabin',
    season: 'July',
  },
];

/** A light fall of rain, drawn on a canvas above the scene. */
function Rain({ hidden }: { hidden: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let w = 0;
    let h = 0;
    const drops = Array.from({ length: 120 }, () => ({
      x: Math.random() * 1.1,
      y: Math.random(),
      len: 0.018 + Math.random() * 0.04,
      speed: 0.85 + Math.random() * 0.9,
      alpha: 0.1 + Math.random() * 0.2,
    }));
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      c.width = w * dpr;
      c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      ctx.lineWidth = 1;
      for (const d of drops) {
        d.y += d.speed * dt * 1.4;
        d.x -= d.speed * dt * 0.1;
        if (d.y > 1.05) {
          d.y = -0.05;
          d.x = Math.random() * 1.1;
        }
        const x = d.x * w;
        const y = d.y * h;
        ctx.strokeStyle = `rgba(214,226,236,${d.alpha})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3, y + d.len * h);
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return (
    <canvas
      ref={ref}
      className={`pointer-events-none fixed inset-0 z-[25] h-screen w-screen transition-opacity duration-700 ${
        hidden ? 'opacity-0' : 'opacity-100'
      }`}
      aria-hidden
    />
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const telemetryRef = useRef<HTMLSpanElement>(null);
  const compassNeedleRef = useRef<HTMLSpanElement>(null);
  const memoryRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const destinationImageRefs = useRef<(HTMLImageElement | null)[]>([]);
  const travelerImageRef = useRef<HTMLImageElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const progressRef = useRef(0);
  const playRaf = useRef(0);
  const ambienceRef = useRef<Ambience | null>(null);
  const strikingRef = useRef(false);
  const stormModeRef = useRef(true);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [stormMode, setStormMode] = useState(true);
  const [uiHidden, setUiHidden] = useState(false);
  const [idle, setIdle] = useState(false);
  const [past, setPast] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [journey, setJourney] = useState<JourneyId>('lake');
  const [sent, setSent] = useState(false);
  const [activeMemory, setActiveMemory] = useState<TripMemory | null>(null);
  const [activeDossier, setActiveDossier] = useState<Journey | null>(null);
  const [quoteIndex, setQuoteIndex] = useState(0);

  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.5,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (activeMemory || activeDossier) lenis.stop();
    else lenis.start();
  }, [activeMemory, activeDossier]);

  useEffect(() => {
    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      const viewportHeight = window.innerHeight;
      const images = [...destinationImageRefs.current, travelerImageRef.current];
      for (const image of images) {
        if (!image) continue;
        const rect = image.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > viewportHeight) continue;
        const center = rect.top + rect.height / 2;
        const offset = Math.max(-18, Math.min(18, ((center / viewportHeight) - 0.5) * 36));
        image.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      }
    };
    const scheduleParallax = () => {
      if (!rafId) rafId = requestAnimationFrame(updateParallax);
    };
    scheduleParallax();
    window.addEventListener('scroll', scheduleParallax, { passive: true });
    window.addEventListener('resize', scheduleParallax);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleParallax);
      window.removeEventListener('resize', scheduleParallax);
    };
  }, []);

  const scrollToProgress = useCallback((p: number) => {
    if (activeMemory || activeDossier) return;
    const max = window.innerHeight * 12;
    const targetY = Math.max(0, Math.min(1, p)) * max;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(targetY, { immediate: true });
    } else {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }, [activeMemory, activeDossier]);

  const toSection = useCallback((id: string) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (!el) return;
    if (activeMemory || activeDossier) lenisRef.current?.start();
    setActiveMemory(null);
    setActiveDossier(null);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { duration: 1.4 });
    } else {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeDossier, activeMemory]);

  const openDossier = useCallback((journeyId: JourneyId) => {
    const dossier = JOURNEYS.find((item) => item.id === journeyId);
    if (!dossier) {
      console.error(`Missing journey dossier for "${journeyId}".`);
      return;
    }
    setActiveDossier(dossier);
  }, []);

  // ambient audio
  useEffect(() => {
    const a = new Ambience();
    ambienceRef.current = a;
    a.setOn(false);
    return () => {
      a.dispose();
      ambienceRef.current = null;
    };
  }, []);

  const toggleSound = useCallback(() => {
    const next = !sound;
    if (next) ambienceRef.current?.unlock();
    setSound(next);
    ambienceRef.current?.setOn(next);
  }, [sound]);

  const toggleStorm = useCallback(() => {
    const enabled = !stormModeRef.current;
    stormModeRef.current = enabled;
    setStormMode(enabled);
    engineRef.current?.setStormEnabled(enabled);
  }, []);

  // 3D walk engine + scroll-driven memory cards
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let lastP = 0;
    let lastT = performance.now();

    const engine = new Engine(canvas, {
      onReady: () => setReady(true),
      onFlash: (flash, dark, x, y) => {
        if (darkRef.current) darkRef.current.style.opacity = dark.toFixed(3);
        if (flashRef.current) {
          flashRef.current.style.opacity = Math.min(1, flash * 0.95).toFixed(3);
          flashRef.current.style.background = `radial-gradient(ellipse 76% 54% at ${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%, rgba(194,216,252,0.22) 0%, rgba(166,193,239,0.10) 38%, rgba(139,168,218,0.025) 72%, transparent 100%), linear-gradient(180deg, rgba(176,201,240,0.055) 0%, transparent 58%)`;
        }
        if (flash > 0.75 && !strikingRef.current) {
          strikingRef.current = true;
          const a = ambienceRef.current;
          if (a) {
            window.setTimeout(() => {
              if (stormModeRef.current) a.thunder();
            }, 350 + Math.random() * 600);
          }
        } else if (flash < 0.05) {
          strikingRef.current = false;
        }
      },
      onTime: (_t, p, yaw) => {
        progressRef.current = p;
        if (fillRef.current) fillRef.current.style.transform = `scaleX(${p})`;
        if (barRef.current) barRef.current.setAttribute('aria-valuenow', String(Math.round(p * 100)));
        if (telemetryRef.current) {
          const latitudeMinutes = 50.12 + p * 0.38;
          const longitudeMinutes = 57.4 + p * 0.52;
          telemetryRef.current.textContent = `68° ${latitudeMinutes.toFixed(2)}' N · 18° ${longitudeMinutes.toFixed(2)}' E`;
        }
        if (compassNeedleRef.current) {
          const yawDeg = (yaw * 180) / Math.PI;
          compassNeedleRef.current.style.transform = `translateX(-50%) rotate(${yawDeg}deg)`;
        }

        // animate alternating left/right previous-trip cards smoothly at 60fps
        TRIP_MEMORIES.forEach((m, idx) => {
          const el = memoryRefs.current[idx];
          if (!el) return;
          const local = (p - m.start) / (m.end - m.start);
          if (local <= 0 || local >= 1) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            const offX = m.side === 'left' ? -96 : 96;
            el.style.transform = `translate3d(${offX}px, 28px, 0) scale(0.92)`;
            return;
          }
          const fadeIn = Math.min(1, local / 0.24);
          const fadeOut = Math.min(1, (1 - local) / 0.24);
          const easeIn = 1 - Math.pow(1 - fadeIn, 3);
          const easeOut = 1 - Math.pow(1 - fadeOut, 3);
          const opacity = Math.min(easeIn, easeOut);

          const dir = m.side === 'left' ? -1 : 1;
          const slideX = dir * (1 - easeIn) * 64 + dir * (1 - easeOut) * 32;
          const driftY = (0.5 - local) * 36;
          const scale = 0.94 + opacity * 0.06;
          const rot = dir * (1 - opacity) * 2.5;

          el.style.opacity = opacity.toFixed(3);
          el.style.pointerEvents = opacity > 0.35 ? 'auto' : 'none';
          el.style.transform = `translate3d(${slideX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
        });
      },
    });
    engineRef.current = engine;

    const onScroll = () => {
      const walkMax = window.innerHeight * 12;
      const p = walkMax > 0 ? Math.min(1, Math.max(0, window.scrollY / walkMax)) : 0;
      const now = performance.now();
      const dt = Math.max(1, now - lastT) / 1000;
      engine.setProgress(p);
      engine.setWindBoost(Math.abs(p - lastP) / dt);
      lastP = p;
      lastT = now;
      const beyond = window.scrollY > walkMax + window.innerHeight * 0.4;
      engine.setActive(!beyond);
      setPast(beyond);
      if (hintRef.current) hintRef.current.style.opacity = p < 0.012 && !beyond ? '1' : '0';
      if (heroRef.current) {
        heroRef.current.style.opacity = String(Math.max(0, 1 - p * 9));
        heroRef.current.style.transform = `translateY(${-p * 220}px)`;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const onMove = (e: PointerEvent) => {
      engine.setLook((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onMove);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // HUD rests when pointer is idle
  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), 2200);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2200);
    };
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  // sections fade up as they enter viewport
  useEffect(() => {
    const reveal = () => {
      const h = window.innerHeight;
      document.querySelectorAll('.reveal').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < h * 0.92 && r.bottom > 0) el.classList.add('in');
      });
    };
    reveal();
    window.addEventListener('scroll', reveal, { passive: true });
    window.addEventListener('resize', reveal);
    const t = window.setTimeout(reveal, 400);
    return () => {
      window.removeEventListener('scroll', reveal);
      window.removeEventListener('resize', reveal);
      window.clearTimeout(t);
    };
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(playRaf.current);
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    const currentP = progressRef.current;
    const startP = currentP >= 0.995 ? 0 : currentP;
    if (currentP >= 0.995) {
      scrollToProgress(0);
    }
    setPlaying(true);
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = startP + (now - t0) / 1000 / DURATION;
      if (p >= 1) {
        scrollToProgress(1);
        setPlaying(false);
        return;
      }
      scrollToProgress(p);
      playRaf.current = requestAnimationFrame(tick);
    };
    playRaf.current = requestAnimationFrame(tick);
  }, [scrollToProgress]);

  useEffect(() => {
    if (!playing) return;
    const cancel = () => stop();
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchstart', cancel, { passive: true });
    return () => {
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
    };
  }, [playing, stop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeDossier) {
        setActiveDossier(null);
        return;
      }
      if (e.key === 'Escape' && activeMemory) {
        setActiveMemory(null);
        return;
      }
      if (activeMemory || activeDossier) return;
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ') {
        e.preventDefault();
        if (playing) stop();
        else play();
      } else if (e.key === 'ArrowRight') {
        scrollToProgress(progressRef.current + 0.04);
      } else if (e.key === 'ArrowLeft') {
        scrollToProgress(progressRef.current - 0.04);
      } else if (e.key === 'h' || e.key === 'H') {
        setUiHidden((v) => !v);
      } else if (e.key === 'm' || e.key === 'M') {
        toggleSound();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing, play, stop, scrollToProgress, toggleSound, activeMemory, activeDossier]);

  const hudOff = uiHidden || idle;

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        className={`fixed inset-0 block h-screen w-screen transition-opacity duration-700 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div className={`film-grain ${past ? 'is-hidden' : ''}`} aria-hidden />
      <div className={`cinema-vignette ${past ? 'is-hidden' : ''}`} aria-hidden />
      <Rain hidden={!ready || past || uiHidden || !stormMode} />
      <div style={{ height: '1300vh' }} aria-hidden />

      {/* Alternating Left / Right Previous-Trip Memory Cards during the 3D Walk */}
      <div
        className={`pointer-events-none fixed inset-0 z-[26] overflow-hidden transition-opacity duration-500 ${
          past || uiHidden ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {TRIP_MEMORIES.map((m, idx) => (
          <button
            key={m.id}
            ref={(el) => {
              memoryRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => setActiveMemory(m)}
            style={{ opacity: 0, pointerEvents: 'none' }}
            className={`group fixed top-1/2 -translate-y-1/2 w-[285px] sm:w-[335px] rounded-[1.75rem] border border-[#fff6ea]/18 bg-gradient-to-b from-[#131a18]/80 to-[#0a0e0d]/92 p-3 text-left shadow-[0_30px_70px_-15px_rgba(0,0,0,0.75)] ring-1 ring-white/5 backdrop-blur-2xl transition-[border-color,box-shadow] duration-300 hover:border-[#e6c28b]/55 hover:shadow-[0_36px_80px_-12px_rgba(0,0,0,0.9)] will-change-transform ${
              m.side === 'left'
                ? 'left-6 sm:left-[7vw] lg:left-[10vw] xl:left-[13vw]'
                : 'right-6 sm:right-[7vw] lg:right-[10vw] xl:right-[13vw]'
            }`}
          >
            {/* Image frame */}
            <div className="relative overflow-hidden rounded-[1.15rem] ring-1 ring-white/10">
              <img
                src={m.image}
                alt={m.title}
                className="h-48 w-full object-cover transition duration-700 ease-out group-hover:scale-105 sm:h-56"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090d0c]/85 via-black/15 to-black/25" />

              {/* Top badges */}
              <div className="absolute inset-x-3 top-3 flex items-center justify-between">
                <span className="rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[10px] font-medium tracking-[0.22em] text-[#fff6ea]/95 uppercase backdrop-blur-md">
                  0{idx + 1} · {m.season}
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-[#fff6ea] backdrop-blur-md transition duration-300 group-hover:border-[#e6c28b] group-hover:bg-[#e6c28b] group-hover:text-[#090d0c]">
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>

              {/* Location pinned subtly at bottom of photo */}
              <div className="absolute inset-x-3 bottom-3 flex items-center gap-1.5 text-[10px] tracking-[0.22em] text-[#f3d5a5] uppercase">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{m.location}</span>
              </div>
            </div>

            {/* Editorial body */}
            <div className="px-2 pt-4 pb-1">
              <h3 className="font-serif text-[1.7rem] leading-[1.08] font-normal tracking-[-0.01em] text-[#fffaf2]">
                {m.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#ece6da]/75 line-clamp-2">{m.caption}</p>

              {/* Bottom luxury cue */}
              <div className="mt-4 flex items-center justify-between border-t border-[#fff6ea]/10 pt-3 text-[10px] tracking-[0.26em] text-[#c9a66b] uppercase">
                <span>Read memory</span>
                <span className="text-[#ece6da]/45">0{idx + 1} / 0{TRIP_MEMORIES.length}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Trip Memory Lightbox Modal */}
      {activeMemory && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md sm:p-8"
          onClick={() => setActiveMemory(null)}
        >
          <div
            className="glass-panel relative grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveMemory(null)}
              aria-label="Close memory"
              className="absolute top-4 right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-[#ece6da] backdrop-blur-md transition hover:bg-[#c9a66b] hover:text-[#090d0c]"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="relative md:col-span-7">
              <img
                src={activeMemory.image}
                alt={activeMemory.title}
                className="h-64 w-full object-cover md:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#090d0c]/60 via-transparent to-transparent md:hidden" />
            </div>
            <div className="flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
              <div>
                <p className="text-[11px] tracking-[0.26em] text-[#c9a66b] uppercase">
                  Previous Journey · {activeMemory.season}
                </p>
                <h3 className="mt-3 font-serif text-4xl leading-none text-[#fff6ea]">{activeMemory.title}</h3>
                <p className="mt-2 flex items-center gap-1.5 text-xs tracking-wide text-[#a9a498]">
                  <MapPin className="h-3.5 w-3.5 text-[#c9a66b]" />
                  {activeMemory.location}
                </p>
                <p className="mt-6 text-sm leading-relaxed text-[#ece6da]/85">{activeMemory.story}</p>
              </div>
              <div className="mt-8 border-t border-[#ece6da]/12 pt-6">
                <button
                  type="button"
                  onClick={() => {
                    setJourney(activeMemory.journeyId);
                    toSection('contact');
                  }}
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#ece6da] px-6 py-3.5 text-[11px] tracking-[0.24em] text-[#090d0c] uppercase transition hover:bg-[#c9a66b]"
                >
                  Plan a similar trip
                  <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeDossier && (
        <div className="fixed inset-0 z-[65] flex justify-end">
          <button
            type="button"
            aria-label="Close journey dossier"
            onClick={() => setActiveDossier(null)}
            className="journey-dossier-backdrop absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="journey-dossier-title"
            data-lenis-prevent=""
            className="journey-dossier-panel relative ml-auto flex h-full w-full max-w-2xl flex-col overflow-y-auto overscroll-contain border-l border-[#ece6da]/[0.12] bg-[#0b100e] text-[#ece6da] shadow-[-24px_0_80px_rgba(0,0,0,0.35)]"
          >
            <div className="relative h-[500px] shrink-0 sm:h-[min(68vh,620px)]">
              <img
                src={activeDossier.image}
                alt=""
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b100e] via-[#0b100e]/25 to-black/20" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5 sm:p-8">
                <span className="rounded-full border border-white/20 bg-black/40 px-4 py-2 text-[10px] tracking-[0.2em] text-[#fff6ea] uppercase backdrop-blur-md">
                  {activeDossier.tag} · {activeDossier.bestSeason}
                </span>
                <button
                  type="button"
                  aria-label="Close journey dossier"
                  onClick={() => setActiveDossier(null)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/40 text-[#fff6ea] backdrop-blur-md transition hover:border-[#c9a66b] hover:bg-[#c9a66b] hover:text-[#090d0c]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-5 px-6 pb-8 sm:px-10 sm:pb-10">
                <div className="max-w-xl">
                  <h2
                    id="journey-dossier-title"
                    className="font-serif text-[clamp(2.8rem,7vw,5.2rem)] leading-[0.94] text-[#fff6ea]"
                  >
                    {activeDossier.name}
                  </h2>
                  <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#ece6da]/80">
                    {activeDossier.subtitle}
                  </p>
                </div>
                <span className="font-serif text-3xl text-[#e2c18a]">{activeDossier.price}</span>
              </div>
            </div>

            <div className="px-6 py-8 sm:px-10 sm:py-10">
              <div className="grid grid-cols-2 gap-x-6 gap-y-6 border-b border-[#ece6da]/10 pb-8 sm:grid-cols-4">
                {[
                  ['Duration', activeDossier.meta],
                  ['Best season', activeDossier.bestSeason],
                  ['Group size', activeDossier.groupSize],
                  ['Cabin', activeDossier.cabin.name],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-[9px] tracking-[0.2em] text-[#8f8a7d] uppercase">{label}</p>
                    <p className="mt-2 text-xs leading-relaxed text-[#ece6da]">{value}</p>
                  </div>
                ))}
              </div>

              <section className="mt-9">
                <p className="text-[10px] tracking-[0.26em] text-[#c9a66b] uppercase">The days, unhurried</p>
                <h3 className="mt-2 font-serif text-3xl text-[#fff6ea]">Day-by-day itinerary</h3>
                <div className="relative mt-7">
                  <div className="absolute top-4 bottom-4 left-[17px] w-px bg-[#c9a66b]/25" />
                  <div className="space-y-7">
                    {activeDossier.days.map((day, index) => (
                      <article key={day.day} className="relative flex gap-5">
                        <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#c9a66b]/40 bg-[#0b100e] font-serif text-xs text-[#c9a66b]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="pt-0.5">
                          <p className="text-[9px] tracking-[0.2em] text-[#8f8a7d] uppercase">{day.day}</p>
                          <h4 className="mt-1 font-serif text-xl text-[#fff6ea]">{day.title}</h4>
                          <p className="mt-2 text-sm leading-relaxed text-[#a9a498]">{day.detail}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </section>

              <section className="mt-10 border-t border-[#ece6da]/10 pt-8">
                <p className="text-[10px] tracking-[0.26em] text-[#c9a66b] uppercase">The character of the journey</p>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {activeDossier.highlights.map((highlight) => (
                    <li key={highlight} className="flex gap-3 text-sm leading-relaxed text-[#c7c1b6]">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#c9a66b]" />
                      {highlight}
                    </li>
                  ))}
                </ul>
              </section>

              <section className="mt-10 rounded-2xl border border-[#ece6da]/10 bg-white/[0.025] p-5 sm:p-6">
                <p className="text-[10px] tracking-[0.24em] text-[#c9a66b] uppercase">Handpicked cabin</p>
                <h3 className="mt-2 font-serif text-2xl text-[#fff6ea]">{activeDossier.cabin.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#a9a498]">{activeDossier.cabin.description}</p>
                <div className="mt-5 border-t border-[#ece6da]/10 pt-4">
                  <p className="text-[9px] tracking-[0.2em] text-[#8f8a7d] uppercase">Included in your stay</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {activeDossier.includes.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-[#ece6da]/10 bg-[#090d0c]/40 px-3 py-1.5 text-[10px] text-[#d3cec3]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </section>
            </div>

            <div className="sticky bottom-0 mt-auto border-t border-[#ece6da]/10 bg-[#0b100e]/95 px-6 py-4 backdrop-blur-xl sm:px-10">
              <button
                type="button"
                onClick={() => {
                  setJourney(activeDossier.id);
                  setActiveDossier(null);
                  toSection('contact');
                }}
                className="group flex w-full items-center justify-between rounded-full bg-[#ece6da] px-6 py-4 text-[10px] font-medium tracking-[0.22em] text-[#090d0c] uppercase transition hover:bg-[#c9a66b]"
              >
                Request Private Dates
                <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN CONTENT (PREMIUM UPGRADE) */}
      <main className="relative z-10 bg-[#090d0c] text-[#ece6da]">
        {/* subtle top ambient glow */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60"
          style={{
            background:
              'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(201, 166, 107, 0.12), transparent 70%)',
          }}
          aria-hidden
        />

        {/* Editorial Statement */}
        <section id="statement" className="mx-auto max-w-[1400px] px-6 py-28 sm:px-10 md:py-40">
          <div className="reveal grid gap-12 lg:grid-cols-12">
            <p className="text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase lg:col-span-3">
              01 — THE HOUSE
            </p>
            <div className="lg:col-span-9">
              <h2 className="font-serif text-4xl leading-[1.04] font-normal text-[#fff6ea] md:text-6xl lg:text-7xl">
                <span className="mask-line">
                  <span className="mask-line-inner italic">We plan journeys for people</span>
                </span>
                <span className="mask-line">
                  <span className="mask-line-inner italic">who would rather arrive than rush.</span>
                </span>
              </h2>
              <div className="mt-12 h-px w-28 bg-[#c9a66b]/70" />
            </div>
          </div>
        </section>

        {/* Ticker */}
        <div className="overflow-hidden border-y border-[#ece6da]/10 bg-[#0d1210] py-6">
          <div className="marquee flex gap-12 text-[11px] tracking-[0.34em] text-[#9b9588] uppercase">
            {Array.from({ length: 2 }).map((_, k) => (
              <div key={k} className="flex items-center gap-12">
                <span>The Lantern Lake</span>
                <span className="text-[#c9a66b]">✦</span>
                <span>Aurora Nights</span>
                <span className="text-[#c9a66b]">✦</span>
                <span>The Pine Trail</span>
                <span className="text-[#c9a66b]">✦</span>
                <span>Still Fjords</span>
                <span className="text-[#c9a66b]">✦</span>
                <span>Slow travel, north</span>
                <span className="text-[#c9a66b]">✦</span>
              </div>
            ))}
          </div>
        </div>

        {/* Destinations */}
        <section id="destinations" className="mx-auto max-w-[1400px] px-6 py-28 sm:px-10 md:py-40">
          <div className="reveal mb-24 grid gap-8 lg:grid-cols-12">
            <p className="text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase lg:col-span-3">02 — DESTINATIONS</p>
            <h2 className="font-serif text-4xl leading-[1.04] font-normal text-[#fff6ea] md:text-6xl lg:col-span-9">
              <span className="mask-line"><span className="mask-line-inner">Four places we know by heart.</span></span>
            </h2>
          </div>
          <div className="space-y-32 md:space-y-40">
            {DESTINATIONS.map((d, idx) => (
              <article key={d.id} className="reveal grid items-center gap-10 lg:grid-cols-12 lg:gap-16">
                <div className={`overflow-hidden ${idx % 2 ? 'lg:col-span-7 lg:col-start-6' : 'lg:col-span-7'}`}>
                  <button
                    type="button"
                    data-cursor="EXPLORE"
                    onClick={() => openDossier(d.journeyId)}
                    className="block w-full text-left"
                  >
                    <img
                      ref={(el) => { destinationImageRefs.current[idx] = el; }}
                      src={d.image}
                      alt={d.name}
                      loading="lazy"
                      className={`parallax-image w-full scale-[1.08] object-cover transition duration-700 hover:scale-[1.03] ${
                        idx % 2 ? 'aspect-[3/4]' : 'aspect-[4/3]'
                      }`}
                    />
                  </button>
                </div>
                <div className={`lg:col-span-4 ${idx % 2 ? 'lg:col-start-1 lg:row-start-1' : ''}`}>
                  <p className="text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase">
                    {['I.', 'II.', 'III.', 'IV.'][idx]} · {d.place} · {d.season}
                  </p>
                  <h3 className="mt-5 font-serif text-4xl font-normal text-[#fff6ea] md:text-5xl">{d.name}</h3>
                  <p className="mt-6 text-sm leading-relaxed text-[#a9a498]">
                    {d.line} Each return reveals a different quality of light, a quieter route, and a cabin that feels
                    entirely your own.
                  </p>
                  <button
                    type="button"
                    onClick={() => openDossier(d.journeyId)}
                    className="mt-8 border-b border-[#c9a66b]/55 pb-2 text-[10px] tracking-[0.24em] text-[#ece6da] uppercase transition hover:border-[#ece6da]"
                  >
                    View Dossier →
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Northern Seasonality */}
        <section className="border-y border-[#ece6da]/10 bg-[#0b100e] px-6 py-24 sm:px-10 sm:py-28">
          <div className="mx-auto max-w-[1400px]">
            <div className="reveal">
              <p className="text-[11px] tracking-[0.3em] text-[#c9a66b] uppercase">WHEN TO GO · 68°N</p>
              <h2 className="mt-4 font-serif text-[clamp(2.4rem,5vw,4.6rem)] leading-[0.98] font-normal text-[#fff6ea]">
                Every season has its own light.
              </h2>
            </div>
            <div className="reveal mt-12 overflow-x-auto pb-2">
              <div className="min-w-[760px]">
                <div className="grid grid-cols-[190px_repeat(12,minmax(0,1fr))] items-end gap-1 border-b border-[#ece6da]/10 pb-3 text-center text-[10px] tracking-[0.12em] text-[#8f8a7d] uppercase">
                  <span className="text-left">Signature experience</span>
                  {MONTHS.map((month) => (
                    <span key={month}>{month}</span>
                  ))}
                </div>
                <div className="divide-y divide-[#ece6da]/[0.06]">
                  {SEASONALITY_TRACKS.map((track) => (
                    <button
                      key={track.journeyId}
                      type="button"
                      title={`${track.name} · ${track.bestSeason}`}
                      aria-label={`${track.name}, best season ${track.bestSeason}. Open journey dossier.`}
                      onClick={() => openDossier(track.journeyId)}
                      className="group grid w-full grid-cols-[190px_repeat(12,minmax(0,1fr))] items-center gap-1 py-4 text-left transition-colors hover:bg-[#c9a66b]/[0.04] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#c9a66b]/60"
                    >
                      <span className="pr-3">
                        <span className="block font-serif text-lg text-[#ece6da] transition-colors group-hover:text-[#fff6ea]">
                          {track.name}
                        </span>
                        <span className="mt-0.5 block text-[9px] tracking-[0.16em] text-[#8f8a7d] uppercase">
                          {track.bestSeason}
                        </span>
                      </span>
                      {MONTHS.map((month, monthIndex) => {
                        const inSeason = track.peakMonths.includes(monthIndex);
                        const barTone =
                          track.tone === 'gold'
                            ? 'bg-[#c9a66b]/65 group-hover:bg-[#e2c18a]'
                            : 'bg-[#729782]/70 group-hover:bg-[#91b49d]';
                        return (
                          <span key={month} className="px-px">
                            <span
                              className={`block h-[2px] rounded-none transition-colors duration-300 ${
                                inSeason ? barTone : 'bg-white/[0.07]'
                              }`}
                            />
                          </span>
                        );
                      })}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-4 text-[10px] tracking-[0.16em] text-[#8f8a7d] uppercase">
              Select an experience to explore its private itinerary
            </p>
          </div>
        </section>

        {/* Philosophy — Parchment Monograph */}
        <section id="philosophy" className="bg-[#f2ede4] text-[#121815]">
          <div className="mx-auto grid max-w-[1400px] gap-16 px-6 py-28 sm:px-10 md:py-40 lg:grid-cols-12 lg:gap-24">
            <div className="reveal lg:col-span-6">
              <img
                ref={travelerImageRef}
                src="/images/traveler.jpg"
                alt="A traveller above the lake"
                loading="lazy"
                className="parallax-image h-[560px] w-full scale-[1.08] object-cover md:h-[700px]"
              />
              <p className="mt-4 text-[9px] tracking-[0.24em] text-[#6f6252] uppercase">
                Above the western fjord · 68° 50' N
              </p>
            </div>
            <div className="reveal flex flex-col justify-center lg:col-span-6">
              <p className="text-[10px] tracking-[0.28em] text-[#8c6d3f] uppercase">III — THE PHILOSOPHY</p>
              <h2 className="mt-6 font-serif text-4xl leading-[1.04] font-normal md:text-6xl lg:text-7xl">
                We do not measure a journey in kilometres.
              </h2>
              <p className="mt-8 max-w-xl text-sm leading-relaxed text-[#4f554f]">
                We measure it in mornings you did not have to hurry through. The distances are short, the days are long,
                and every route leaves room for the light to change.
              </p>
              <div className="mt-12 border-t border-[#121815]/20">
                {[
                  ['I.', 'Small by design', 'Never more than eight guests, so the journey remains personal.'],
                  ['II.', 'Local by nature', 'Cabins, guides and tables chosen through years of quiet return.'],
                  ['III.', 'Slow by intention', 'Long lunches, early starts and no unnecessary distance.'],
                ].map(([roman, title, detail]) => (
                  <div key={title} className="grid grid-cols-[42px_1fr] gap-4 border-b border-[#121815]/20 py-6">
                    <span className="font-serif text-lg text-[#8c6d3f]">{roman}</span>
                    <div>
                      <h3 className="font-serif text-2xl">{title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#5f645f]">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Signature Journeys — Editorial Ledger */}
        <section id="journeys" className="bg-[#070c0a]">
          <div className="mx-auto max-w-[1400px] px-6 py-28 sm:px-10 md:py-40">
            <div className="reveal mb-20 grid gap-8 lg:grid-cols-12">
              <p className="text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase lg:col-span-3">IV — SIGNATURE JOURNEYS</p>
              <h2 className="font-serif text-4xl leading-[1.04] font-normal text-[#fff6ea] md:text-6xl lg:col-span-9">
                <span className="mask-line"><span className="mask-line-inner">A considered index of the north.</span></span>
              </h2>
            </div>
            <div className="border-t border-[#ece6da]/20">
              {JOURNEYS.map((j, idx) => (
                <button
                  key={j.id}
                  type="button"
                  data-cursor="VIEW"
                  onClick={() => openDossier(j.id)}
                  className="reveal group relative grid w-full items-center gap-6 border-b border-[#ece6da]/12 py-8 text-left transition hover:border-l-2 hover:border-l-[#c9a66b] sm:grid-cols-12 sm:py-10"
                >
                  <span className="font-serif text-lg text-[#c9a66b] sm:col-span-1">
                    {['I.', 'II.', 'III.', 'IV.', 'V.'][idx]}
                  </span>
                  <span className="font-serif text-3xl text-[#fff6ea] sm:col-span-4 md:text-4xl">{j.name}</span>
                  <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase sm:col-span-3">
                    {j.meta}
                  </span>
                  <span className="font-serif text-2xl text-[#c9a66b] sm:col-span-2">{j.price}</span>
                  <span className="border-b border-[#ece6da]/35 pb-1 text-[10px] tracking-[0.22em] text-[#ece6da] uppercase sm:col-span-2 sm:text-right">
                    View Itinerary →
                  </span>
                  <img
                    src={j.image}
                    alt=""
                    className="pointer-events-none absolute right-[15%] bottom-2 hidden h-44 w-72 object-cover opacity-0 transition duration-500 group-hover:opacity-100 lg:block"
                  />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Guest Journal — Curated Quote */}
        <section id="journal" className="border-y border-[#ece6da]/12 bg-[#0c110f]">
          <div className="mx-auto max-w-[1200px] px-6 py-28 text-center sm:px-10 md:py-40">
            <p className="reveal text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase">V — GUEST JOURNAL</p>
            <blockquote className="reveal mx-auto mt-12 max-w-5xl font-serif text-4xl leading-[1.12] font-normal text-[#fff6ea] italic md:text-6xl lg:text-7xl">
              “{QUOTES[quoteIndex].text}”
            </blockquote>
            <div className="reveal mt-12">
              <p className="text-xs tracking-[0.22em] text-[#ece6da] uppercase">{QUOTES[quoteIndex].who}</p>
              <p className="mt-2 text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">
                {QUOTES[quoteIndex].where} · {QUOTES[quoteIndex].season}
              </p>
            </div>
            <div className="mt-12 flex items-center justify-center gap-8">
              <button
                type="button"
                aria-label="Previous journal quote"
                onClick={() => setQuoteIndex((quoteIndex - 1 + QUOTES.length) % QUOTES.length)}
                className="border-b border-[#ece6da]/35 pb-2 text-[10px] tracking-[0.22em] text-[#ece6da] uppercase transition hover:border-[#c9a66b]"
              >
                ← Prev
              </button>
              <span className="text-[10px] tracking-[0.22em] text-[#c9a66b]">
                0{quoteIndex + 1} / 0{QUOTES.length}
              </span>
              <button
                type="button"
                aria-label="Next journal quote"
                onClick={() => setQuoteIndex((quoteIndex + 1) % QUOTES.length)}
                className="border-b border-[#ece6da]/35 pb-2 text-[10px] tracking-[0.22em] text-[#ece6da] uppercase transition hover:border-[#c9a66b]"
              >
                Next →
              </button>
            </div>
          </div>
        </section>

        {/* Private Concierge — Letterhead Form */}
        <section id="contact" className="border-t border-[#ece6da]/12">
          <div className="mx-auto grid max-w-[1400px] gap-16 px-6 py-28 sm:px-10 md:py-40 lg:grid-cols-12">
            <div className="reveal lg:col-span-5">
              <p className="text-[10px] tracking-[0.28em] text-[#c9a66b] uppercase">VI — PRIVATE CONCIERGE</p>
              <h2 className="mt-6 font-serif text-4xl leading-[1.04] font-normal text-[#fff6ea] md:text-6xl lg:text-7xl">
                A journey written for you.
              </h2>
              <div className="mt-10 flex items-center gap-3 text-[10px] tracking-[0.16em] text-[#ece6da]/75 uppercase">
                <span className="availability-dot h-1.5 w-1.5 rounded-full bg-[#c9a66b]" />
                Winter 2026 / Spring 2027 · 4 private departures remaining
              </div>
              <address className="mt-12 border-t border-[#ece6da]/12 pt-8 not-italic">
                <p className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">Tromsø Studio</p>
                <p className="mt-3 text-sm leading-relaxed text-[#ece6da]">Strandgata 14 · 9008 Tromsø · Norway</p>
                <a href="mailto:hello@arora-adventures.com" className="mt-8 block text-sm text-[#ece6da] underline decoration-[#c9a66b]/50 underline-offset-4">
                  hello@arora-adventures.com
                </a>
                <a href="tel:+4777600000" className="mt-3 block text-sm text-[#ece6da]">+47 77 60 00 00</a>
              </address>
            </div>
            <div className="reveal lg:col-span-7">
              {sent ? (
                <div className="border-t border-[#ece6da]/20 py-12">
                  <p className="font-serif text-5xl text-[#fff6ea]">Thank you.</p>
                  <p className="mt-5 max-w-md text-sm leading-relaxed text-[#a9a498]">
                    Your note is with our planners in Tromsø. We will reply within two days.
                  </p>
                  <button type="button" onClick={() => setSent(false)} className="mt-8 border-b border-[#c9a66b]/60 pb-2 text-[10px] tracking-[0.22em] uppercase">
                    Send another note
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => { e.preventDefault(); setSent(true); }}
                  className="grid gap-x-8 gap-y-10 sm:grid-cols-2"
                >
                  <label className="block sm:col-span-2">
                    <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">Selected journey</span>
                    <select
                      value={journey}
                      onChange={(e) => setJourney(e.target.value as JourneyId)}
                      className="mt-3 w-full rounded-none border-0 border-b border-[#ece6da]/25 bg-transparent py-3 text-sm text-[#fff6ea] outline-none focus:border-[#c9a66b]"
                    >
                      {JOURNEYS.map((j) => <option key={j.id} value={j.id} className="bg-[#090d0c]">{j.name}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">Your name</span>
                    <input required type="text" className="mt-3 w-full rounded-none border-0 border-b border-[#ece6da]/25 bg-transparent py-3 text-sm text-[#fff6ea] outline-none focus:border-[#c9a66b]" />
                  </label>
                  <label className="block">
                    <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">Email</span>
                    <input required type="email" className="mt-3 w-full rounded-none border-0 border-b border-[#ece6da]/25 bg-transparent py-3 text-sm text-[#fff6ea] outline-none focus:border-[#c9a66b]" />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">Preferred month</span>
                    <input type="month" className="mt-3 w-full rounded-none border-0 border-b border-[#ece6da]/25 bg-transparent py-3 text-sm text-[#fff6ea] outline-none focus:border-[#c9a66b]" />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase">The pace you imagine</span>
                    <textarea rows={3} className="mt-3 w-full resize-none rounded-none border-0 border-b border-[#ece6da]/25 bg-transparent py-3 text-sm text-[#fff6ea] outline-none focus:border-[#c9a66b]" />
                  </label>
                  <button type="submit" className="sm:col-span-2 mt-2 w-full border border-[#ece6da]/35 bg-transparent px-8 py-4 text-[10px] tracking-[0.24em] text-[#ece6da] uppercase transition hover:border-[#c9a66b] hover:bg-[#c9a66b] hover:text-[#090d0c]">
                    Request Private Consultation
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        <footer className="border-t border-[#ece6da]/12 bg-[#070c0a]">
          <div className="mx-auto max-w-[1400px] px-6 py-16 sm:px-10">
            <div className="grid gap-10 border-b border-[#ece6da]/12 pb-12 text-[10px] tracking-[0.22em] text-[#8f8a7d] uppercase md:grid-cols-3">
              <div>
                <p className="text-[#c9a66b]">Explore</p>
                <button type="button" onClick={() => toSection('destinations')} className="mt-4 block hover:text-[#ece6da]">Destinations</button>
                <button type="button" onClick={() => toSection('journeys')} className="mt-3 block hover:text-[#ece6da]">Journeys</button>
              </div>
              <div>
                <p className="text-[#c9a66b]">The House</p>
                <button type="button" onClick={() => toSection('philosophy')} className="mt-4 block hover:text-[#ece6da]">Philosophy</button>
                <button type="button" onClick={() => toSection('journal')} className="mt-3 block hover:text-[#ece6da]">Guest Journal</button>
              </div>
              <div>
                <p className="text-[#c9a66b]">Coordinates</p>
                <p className="mt-4 text-[#ece6da]">68° 50' N · 18° 57' E</p>
                <button type="button" onClick={() => toSection('contact')} className="mt-3 block hover:text-[#ece6da]">Private Concierge</button>
              </div>
            </div>
            <p className="mt-10 font-serif text-[clamp(4rem,13vw,12rem)] leading-[0.82] tracking-[-0.04em] text-[#ece6da]/10">
              Arora Adventures
            </p>
          </div>
        </footer>
      </main>

      {/* Navigation */}
      <header
        className={`fixed inset-x-0 top-0 z-30 transition-colors duration-500 ${
          past ? 'border-b border-[#ece6da]/10 bg-[#090d0c]/80 text-[#ece6da] backdrop-blur-md' : 'text-[#fff6ea]'
        }`}
      >
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-5 sm:px-10">
          <button
            type="button"
            onClick={() => {
              if (lenisRef.current) {
                lenisRef.current.scrollTo(0, { duration: 1.4 });
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className={`font-serif text-2xl tracking-tight ${
              !past ? 'invisible opacity-0 pointer-events-none' : ''
            }`}
          >
            Aurora
          </button>
          <nav
            className={`hidden items-center text-[11px] tracking-[0.26em] uppercase md:flex ${
              past ? 'gap-6' : 'glass-hud gap-1.5 rounded-full p-1.5'
            }`}
          >
            {past ? (
              <>
                <button type="button" onClick={() => toSection('destinations')} className="transition hover:opacity-60">
                  Destinations
                </button>
                <button type="button" onClick={() => toSection('journeys')} className="transition hover:opacity-60">
                  Journeys
                </button>
                <button type="button" onClick={() => toSection('journal')} className="transition hover:opacity-60">
                  Journal
                </button>
                <button
                  type="button"
                  onClick={() => toSection('contact')}
                  className={`rounded-full border px-5 py-2.5 transition ${
                    past
                      ? 'border-[#ece6da]/40 hover:bg-[#ece6da] hover:text-[#090d0c]'
                      : 'border-[#fff6ea]/60 hover:bg-[#fff6ea] hover:text-[#090d0c]'
                  }`}
                >
                  Plan a journey
                </button>
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={sound ? 'Pause sound' : 'Play sound'}
                  title={sound ? 'Sound off (M)' : 'Sound on (M)'}
                  className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-[#fff6ea]/35 bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
                >
                  {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
              </>
            ) : (
              <>
                {!uiHidden && (
                  <>
                    <button
                      type="button"
                      onClick={() => setMenuOpen((v) => !v)}
                      aria-label="Quick section jump"
                      aria-expanded={menuOpen}
                      title="Explore sections"
                      className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
                    >
                      <Compass className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-label={sound ? 'Pause sound' : 'Play sound'}
                      title={sound ? 'Sound off (M)' : 'Sound on (M)'}
                      className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
                    >
                      {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleStorm}
                      aria-pressed={stormMode}
                      aria-label={stormMode ? 'Switch to sunset' : 'Switch to storm'}
                      title={stormMode ? 'Switch to golden hour' : 'Enable passing storm'}
                      className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[10px] tracking-[0.12em] text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
                    >
                      {stormMode ? <CloudRain className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                      {stormMode ? 'Storm' : 'Sunset'}
                    </button>
                  </>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setUiHidden((v) => !v)}
              aria-label={uiHidden ? 'Show interface' : 'Hide interface'}
              title={uiHidden ? 'Show interface (H)' : 'Hide interface (H)'}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full border border-[#fff6ea]/35 bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
            >
              {uiHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </nav>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={menuOpen}
            className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur-md md:hidden ${
              uiHidden && !past ? 'invisible opacity-0' : ''
            }`}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
        {menuOpen && (!uiHidden || past) && (
          <div
            className={`glass-hud absolute top-[calc(100%-0.25rem)] right-6 z-40 w-56 rounded-2xl p-2 text-[#ece6da] ${
              past ? 'md:hidden' : ''
            }`}
          >
            <nav className="flex flex-col gap-1 text-[11px] tracking-[0.2em] uppercase">
              <button type="button" onClick={() => toSection('destinations')} className="rounded-xl px-3 py-3 text-left hover:bg-white/10">
                Destinations
              </button>
              <button type="button" onClick={() => toSection('journeys')} className="rounded-xl px-3 py-3 text-left hover:bg-white/10">
                Journeys
              </button>
              <button type="button" onClick={() => toSection('journal')} className="rounded-xl px-3 py-3 text-left hover:bg-white/10">
                Journal
              </button>
              <button type="button" onClick={() => toSection('contact')} className="rounded-xl px-3 py-3 text-left hover:bg-white/10">
                Plan a journey
              </button>
            </nav>
          </div>
        )}
      </header>

      {/* Hero Headline over the Walk */}
      <div
        ref={heroRef}
        className={`pointer-events-none fixed inset-x-0 top-[42%] z-20 -translate-y-1/2 px-6 text-center transition-[opacity,transform] duration-300 sm:top-1/2 sm:px-10 ${
          past || (uiHidden && !past) ? 'invisible opacity-0' : ''
        }`}
      >
        <div
          aria-hidden
          className="absolute top-1/2 left-1/2 -z-10 h-[min(74vh,720px)] w-[min(92vw,1120px)] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(24, 15, 25, 0.34) 0%, rgba(24, 15, 25, 0.18) 35%, rgba(24, 15, 25, 0.06) 62%, transparent 78%)',
          }}
        />
        <p className="mx-auto inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[9px] font-medium tracking-[0.18em] text-[#fff6ea]/95 uppercase shadow-[0_8px_30px_rgba(15,10,18,0.18)] ring-1 ring-white/5 backdrop-blur-xl sm:px-4 sm:py-2 sm:text-[11px] sm:tracking-[0.28em]">
          AURORA · NORTHERN EXPEDITIONS
        </p>
        <h1 className="mx-auto mt-4 max-w-[72rem] font-serif text-[clamp(1.35rem,6vw,6.8rem)] leading-[1.02] font-normal tracking-[-0.025em] text-[#fffaf2] drop-shadow-[0_4px_32px_rgba(35,12,28,0.65)] sm:mt-6 sm:text-[clamp(1.75rem,6.2vw,6.8rem)] sm:tracking-[-0.035em]">
          <span className="block whitespace-nowrap">
            Where the road
          </span>
          <span className="block whitespace-nowrap">
            <em className="font-normal">ends</em>
          </span>
          <span className="block whitespace-nowrap">
            the stillness <em className="font-normal">begins.</em>
          </span>
        </h1>
      </div>

      {/* The Walk's Interface */}
      <div
        className={`pointer-events-none fixed inset-0 z-20 transition-opacity duration-700 ${
          hudOff || past ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute top-5 right-20 flex items-center gap-3 sm:top-7 sm:right-20 md:hidden">
          <button
            type="button"
            onClick={toggleStorm}
            aria-pressed={stormMode}
            aria-label={stormMode ? 'Switch to sunset' : 'Switch to storm'}
            title={stormMode ? 'Switch to golden hour' : 'Enable passing storm'}
            className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[10px] tracking-[0.12em] text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
          >
            {stormMode ? <CloudRain className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {stormMode ? 'Storm' : 'Sunset'}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={sound ? 'Pause sound' : 'Play sound'}
            title={sound ? 'Sound off (M)' : 'Sound on (M)'}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
          >
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setUiHidden(true)}
            aria-label="Hide interface"
            title="Hide interface (H)"
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25"
          >
            <EyeOff className="h-4 w-4" />
          </button>
        </div>

        <div
          aria-label="Live position and compass heading"
          className="pointer-events-none absolute right-5 bottom-12 flex items-center gap-3 rounded-full border border-white/15 bg-[#101513]/45 px-3 py-2 text-[9px] tracking-[0.12em] text-[#fff6ea]/85 shadow-[0_8px_24px_rgba(0,0,0,0.22)] backdrop-blur-md sm:right-8 sm:bottom-14"
        >
          <span ref={telemetryRef}>68° 50.12' N · 18° 57.40' E</span>
          <span className="relative h-6 w-6 shrink-0 rounded-full border border-white/20 bg-white/5">
            <span
              ref={compassNeedleRef}
              className="compass-needle absolute top-[4px] left-1/2 h-[7px] w-[1.5px] rounded-full bg-[#d6b46f]"
              style={{ transform: 'translateX(-50%) rotate(0deg)' }}
            />
            <span className="absolute top-1/2 left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fff6ea]" />
          </span>
        </div>

        <div className="pointer-events-auto absolute right-5 bottom-5 left-5 flex items-center gap-3 sm:right-8 sm:bottom-7 sm:left-8">
          <div
            ref={barRef}
            role="progressbar"
            aria-label="Walk progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={0}
            className="relative h-6 flex-1"
          >
            <div className="absolute top-1/2 right-0 left-0 h-[2px] -translate-y-1/2 rounded-full bg-[#fff6ea]/30" />
            <div
              ref={fillRef}
              className="absolute top-1/2 right-0 left-0 h-[2px] origin-left -translate-y-1/2 rounded-full bg-[#fff6ea]"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </div>
      </div>

      <div
        ref={hintRef}
        className={`pointer-events-none fixed bottom-12 left-1/2 z-20 -translate-x-1/2 text-center transition-opacity duration-500 sm:bottom-24 ${
          past ? 'opacity-0' : ''
        }`}
      >
        <div className="text-[10px] tracking-[0.34em] text-[#fff6ea] uppercase drop-shadow-[0_1px_8px_rgba(50,15,35,0.8)]">
          Scroll to walk
        </div>
        <div className="mx-auto mt-2 h-6 w-[1px] animate-pulse bg-[#fff6ea]/80" />
      </div>

      {/* Lightning */}
      <div
        ref={darkRef}
        className={`pointer-events-none fixed inset-0 z-[16] bg-[#111924] ${uiHidden || past ? 'invisible' : ''}`}
        style={{ opacity: 0 }}
      />
      <div
        ref={flashRef}
        className={`pointer-events-none fixed inset-0 z-[17] ${uiHidden || past ? 'invisible' : ''}`}
        style={{ opacity: 0 }}
      />

      {uiHidden && !past && (
        <button
          type="button"
          onClick={() => setUiHidden(false)}
          aria-label="Show interface"
          title="Show interface (H)"
          className="fixed top-5 right-5 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#fff6ea] backdrop-blur-md transition hover:bg-white/25 sm:top-7 sm:right-8 md:hidden"
        >
          <Eye className="h-4 w-4" />
        </button>
      )}

    </div>
  );
}