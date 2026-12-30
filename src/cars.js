// Player car data. Torque curves are [rpm, Nm]; awd = share of torque sent to the front axle.
import { GARAGE, FEEL, TRIM } from './garage.js';
import { BMW } from './bmw.js';
import { TURKIYE } from './turkiye.js';
import { BIKES } from './bikes.js';
import META from './meta.json';
export const CARS = [
  {
    id: 'm4', brand: 'BMW', name: 'M4 Competition', code: 'G82', year: 2021, hp: 510, nm: 650, drive: 'Arkadan itiş', top: 290, cap: 290, z100: 3.9,
    m: 1800, awd: 0, L: 2.857, wf: 0.52, h: 0.5, mu: 1.12, cd: 0.41, final: 3.15, gears: [5.0, 3.2, 2.14, 1.72, 1.31, 1.0, 0.82, 0.64], idle: 850, red: 7200, turbo: 0.28,
    tq: [[800, 260], [2000, 560], [2750, 650], [5500, 650], [6250, 590], [7200, 500], [7600, 380]],
    pipes: [[-0.17, 0.33, 2.36], [0.17, 0.33, 2.36]],
    snd: { cyl: 6, banks: 1, red: 7200, order: [0, 0, 0, 0, 0, 0], len: 2.7, uneq: 0.55, low: 0.3, tone: 1.0, bite: 1.05, rasp: 0.55, turbo: 0.6, pops: 1.0, intake: 0.10, ires: 210, mech: 0.05, gain: 1.05, modes: [[96, 1.0, 0.045], [188, 1.1, 0.032], [342, 0.9, 0.022], [610, 0.7, 0.014], [1080, 0.5, 0.008]] },
    paints: [['São Paulo Sarısı', '#d9a400'], ['Isle of Man Yeşili', '#07382a'], ['Alpin Beyazı', '#e9eaea'], ['Safir Siyahı', '#07080b'], ['Portimao Mavisi', '#0e3a86'], ['Toronto Kırmızısı', '#7a0912'], ['Brooklyn Grisi', '#6d7376']], eye: [-0.36, 1.08, 0.12],
  },
  {
    id: 'm5', brand: 'BMW', name: 'M5 Competition', code: 'F90', year: 2020, hp: 625, nm: 750, drive: 'M xDrive', top: 305, cap: 305, z100: 3.3,
    m: 1970, awd: 0.18, L: 2.982, wf: 0.54, h: 0.53, mu: 1.12, cd: 0.42, final: 3.15, gears: [5.0, 3.2, 2.14, 1.72, 1.31, 1.0, 0.82, 0.64], idle: 750, red: 7200, turbo: 0.3,
    tq: [[800, 320], [1800, 750], [5800, 750], [6200, 700], [7200, 590], [7500, 400]],
    pipes: [[-0.6, 0.33, 2.45], [0.6, 0.33, 2.45]],
    snd: { cyl: 8, banks: 2, red: 7000, order: [0, 1, 0, 1, 1, 0, 1, 0], len: 3.0, uneq: 0.35, low: 0.42, tone: 0.88, bite: 0.9, rasp: 0.45, turbo: 0.5, pops: 1.0, intake: 0.08, ires: 170, mech: 0.04, gain: 0.95, modes: [[82, 1.3, 0.05], [151, 1.1, 0.036], [290, 0.8, 0.022], [540, 0.55, 0.013], [980, 0.35, 0.008]] },
    paints: [['Donington Grisi', '#ffffff'], ['Marina Bay Mavisi', '#5f8dff'], ['Motegi Kırmızısı', '#ff6a60'], ['Karbon Siyahı', '#4a4d55']], eye: [-0.38, 1.15, 0.05],
  },
  {
    id: 'amggt63', brand: 'Mercedes-AMG', name: 'GT 63 S', code: 'X290', year: 2020, hp: 639, nm: 900, drive: '4MATIC+', top: 315, cap: 315, z100: 3.2,
    m: 2100, awd: 0.25, L: 2.951, wf: 0.53, h: 0.52, mu: 1.12, cd: 0.41, final: 2.85, gears: [5.35, 3.24, 2.25, 1.64, 1.21, 1.0, 0.86, 0.72, 0.6], idle: 700, red: 7000, turbo: 0.32,
    tq: [[800, 380], [2500, 900], [4500, 900], [5600, 800], [6500, 690], [7000, 610], [7300, 400]],
    pipes: [[-0.61, 0.36, 2.5], [0.61, 0.36, 2.5]],
    snd: { cyl: 8, banks: 2, red: 7000, order: [0, 1, 0, 0, 1, 0, 1, 1], len: 3.3, uneq: 0.8, low: 0.6, tone: 0.8, bite: 1.05, rasp: 0.7, turbo: 0.35, pops: 1.25, intake: 0.07, ires: 150, mech: 0.04, gain: 1.05, modes: [[68, 1.6, 0.06], [124, 1.4, 0.042], [236, 1.0, 0.026], [455, 0.7, 0.015], [860, 0.4, 0.009]] },
    paints: [['Selenit Grisi', '#3a3f43'], ['Obsidyen Siyahı', '#060608'], ['Jüpiter Kırmızısı', '#8e0a10'], ['Elmas Beyazı', '#e4e5e4'], ['Brilliant Mavi', '#0b2d66'], ['Güneş Sarısı', '#d8a800']], eye: [-0.38, 1.1, 0.05],
  },
  {
    id: 'w190', brand: 'Mercedes-Benz', name: '190 E 2.5-16 Evo II', code: 'W201', year: 1990, hp: 235, nm: 245, drive: 'Arkadan itiş', top: 250, z100: 7.1,
    m: 1340, awd: 0, L: 2.665, wf: 0.52, h: 0.5, mu: 1.0, cd: 0.33, final: 3.07, gears: [4.08, 2.52, 1.77, 1.26, 1.0], idle: 900, red: 7700, turbo: 0,
    tq: [[900, 140], [3000, 205], [5000, 245], [6500, 240], [7200, 229], [7700, 200], [8000, 120]],
    pipes: [[-0.4, 0.31, 2.25]],
    snd: { cyl: 4, banks: 1, red: 7700, order: [0, 0, 0, 0], len: 2.4, uneq: 0.3, low: 0.26, tone: 1.05, bite: 0.95, rasp: 0.6, turbo: 0, pops: 0.45, intake: 0.34, ires: 260, mech: 0.10, gain: 1.0, modes: [[118, 1.0, 0.035], [226, 1.0, 0.026], [418, 0.8, 0.017], [760, 0.6, 0.010], [1350, 0.35, 0.006]] },
    paints: [['Mavi Siyah', '#0a0d14'], ['Signal Kırmızı', '#96090c'], ['Astral Gümüş', '#8f9396'], ['Arktik Beyaz', '#e8e6df']], eye: [-0.36, 1.12, 0.1],
  },
  {
    id: 'rs6', brand: 'Audi', name: 'RS 6 Avant', code: 'C8', year: 2020, hp: 600, nm: 800, drive: 'quattro', top: 305, cap: 305, z100: 3.6,
    m: 2075, awd: 0.4, L: 2.93, wf: 0.55, h: 0.54, mu: 1.12, cd: 0.45, final: 3.2, gears: [5.0, 3.2, 2.14, 1.72, 1.31, 1.0, 0.82, 0.64], idle: 700, red: 6800, turbo: 0.3,
    tq: [[800, 340], [2100, 800], [4500, 800], [6000, 700], [6800, 590], [7100, 380]],
    pipes: [[-0.62, 0.32, 2.45], [0.62, 0.32, 2.45]],
    snd: { cyl: 8, banks: 2, red: 6800, order: [0, 1, 0, 1, 1, 0, 1, 0], len: 3.4, uneq: 0.6, low: 0.5, tone: 0.82, bite: 0.95, rasp: 0.55, turbo: 0.45, pops: 1.1, intake: 0.07, ires: 160, mech: 0.04, gain: 1.0, modes: [[74, 1.5, 0.055], [138, 1.2, 0.038], [262, 0.9, 0.024], [500, 0.6, 0.014], [920, 0.4, 0.008]] },
    paints: [['Nardo Grisi', '#6b7074'], ['Mythos Siyahı', '#07080a'], ['Tango Kırmızısı', '#8d0b12'], ['Sebring Siyahı', '#15181c'], ['Buzul Beyazı', '#e6e8e8'], ['Navarra Mavisi', '#0a2350'], ['Python Sarısı', '#b9b500']], eye: [-0.38, 1.14, 0.1],
  },
  {
    id: 'r8', brand: 'Audi', name: 'R8 V10 Widebody', code: '4S', year: 2017, hp: 610, nm: 560, drive: 'quattro', top: 330, z100: 3.2,
    m: 1595, awd: 0.22, L: 2.65, wf: 0.43, h: 0.43, mu: 1.18, cd: 0.39, final: 4.05, gears: [3.13, 2.59, 1.96, 1.24, 0.98, 0.84, 0.63], idle: 950, red: 8700, turbo: 0,
    tq: [[900, 300], [3000, 430], [5000, 520], [6500, 560], [7800, 535], [8700, 485], [9000, 300]],
    pipes: [[-0.63, 0.37, 2.2], [0.63, 0.37, 2.2]],
    snd: { cyl: 10, banks: 2, red: 8700, order: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], len: 1.9, uneq: 0.18, low: 0.18, tone: 1.5, bite: 1.35, rasp: 0.5, turbo: 0, pops: 0.8, intake: 0.26, ires: 300, mech: 0.07, gain: 1.0, modes: [[132, 0.9, 0.035], [262, 1.0, 0.026], [495, 0.9, 0.017], [905, 0.75, 0.011], [1620, 0.5, 0.007]] },
    paints: [['Samoa Turuncusu', '#a84204'], ['Vegas Sarısı', '#d3a900'], ['Daytona Grisi', '#33373b'], ['Tango Kırmızısı', '#8d0b12'], ['Ibis Beyazı', '#eceeee'], ['Kyalami Yeşili', '#2f7a1f']], eye: [-0.36, 0.95, 0.05],
  },
  {
    id: 'm3e30', brand: 'BMW', name: 'M3 Sport Evolution', code: 'E30', year: 1990, hp: 238, nm: 240, drive: 'Arkadan itiş', top: 248, z100: 6.5,
    m: 1200, awd: 0, L: 2.562, wf: 0.52, h: 0.48, mu: 1.0, cd: 0.33, final: 3.15, gears: [3.72, 2.4, 1.77, 1.26, 1.0], idle: 900, red: 7300, turbo: 0,
    tq: [[900, 140], [3000, 205], [4750, 240], [6000, 236], [7000, 238], [7300, 215], [7700, 120]],
    pipes: [[-0.44, 0.25, 2.15]],
    snd: { cyl: 4, banks: 1, red: 7300, order: [0, 0, 0, 0], len: 2.2, uneq: 0.4, low: 0.22, tone: 1.15, bite: 1.15, rasp: 0.75, turbo: 0, pops: 0.6, intake: 0.42, ires: 285, mech: 0.11, gain: 1.05, modes: [[128, 1.0, 0.034], [244, 1.1, 0.026], [452, 0.95, 0.017], [830, 0.7, 0.010], [1480, 0.45, 0.006]] },
    paints: [['Parlak Kırmızı', '#8d0a0d'], ['Elmas Siyahı', '#08090b'], ['Alpin Beyazı', '#ecebe5'], ['Macao Mavisi', '#132246'], ['Somon Gümüşü', '#9b8d85']], eye: [-0.34, 1.05, 0.15],
  },
  ...GARAGE, ...BMW, ...TURKIYE, ...BIKES.filter((b) => META.hero[b.id]),
];
// the sound engine turns exactly as far as the real one; big turbos cut slowly, high-revving engines cut fast
for (const c of CARS) { c.snd.red = c.red; c.snd.lh ??= c.snd.pops === 0 ? 12 : c.turbo ? 17 : c.red > 8400 ? 26 : 20; c.feel ??= FEEL[c.id]; c.trim ??= TRIM[c.id] ?? {}; }
// the showroom goes brand by brand, old cars first
export const MAKER = (c) => (c.brand.startsWith('Mercedes') ? 'Mercedes' : c.brand);
export const BRANDS = ['Tofaş', 'Renault', 'BMW', 'Mercedes', 'Audi', 'Volkswagen', 'Porsche', 'Ferrari', 'Lamborghini', 'McLaren', 'Nissan', 'Mazda', 'Lexus', 'Chevrolet', 'Rolls-Royce', 'Honda', 'Yamaha', 'Kawasaki', 'Suzuki', 'Ducati'];
CARS.sort((a, b) => BRANDS.indexOf(MAKER(a)) - BRANDS.indexOf(MAKER(b)) || a.year - b.year);
export const carById = (id) => CARS.find((c) => c.id === id) ?? CARS[0];
