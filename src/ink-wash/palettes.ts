 export interface PaletteGroup {
   id: string;
   name: string;
   nameEn: string;
   colors: string[];
 }
 
 export const PALETTE_GROUPS: PaletteGroup[] = [
   {
     id: 'aurora',
     name: '极光深空',
     nameEn: 'Aurora',
     colors: ['#1a1a4e', '#00d4aa', '#7b2fbe', '#ff6b9d', '#4a90d9'],
   },
   {
     id: 'lava',
     name: '暖调熔岩',
     nameEn: 'Lava',
     colors: ['#8b1a1a', '#ff6600', '#ffd700', '#ff4500', '#cc5500'],
   },
   {
     id: 'ocean',
     name: '冷调深海',
     nameEn: 'Ocean',
     colors: ['#0a2342', '#006994', '#00ced1', '#20b2aa', '#48d1cc'],
   },
   {
     id: 'cyber',
     name: '霓虹赛博',
     nameEn: 'Cyber',
     colors: ['#0d0d0d', '#ff006e', '#3a86ff', '#8338ec', '#00f5d4'],
   },
 ];
 
 // Derive analogous pair from a color (hue shift +-25)
 export function getAnalogous(hex: string, shift: number): string {
   const r = parseInt(hex.slice(1, 3), 16) / 255;
   const g = parseInt(hex.slice(3, 5), 16) / 255;
   const b = parseInt(hex.slice(5, 7), 16) / 255;
   const max = Math.max(r, g, b), min = Math.min(r, g, b);
   const d = max - min;
   const s = max === 0 ? 0 : d / max;
   const v = max;
   let h = 0;
   if (d !== 0) {
     if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
     else if (max === g) h = ((b - r) / d + 2) / 6;
     else h = ((r - g) / d + 4) / 6;
   }
   const nh = ((h + shift / 360) % 1 + 1) % 1;
   return hsvToHex(nh, s, v);
 }
 
 function hsvToHex(h: number, s: number, v: number): string {
   let r = 0, g = 0, b = 0;
   const i = Math.floor(h * 6);
   const f = h * 6 - i;
   const p = v * (1 - s);
   const q = v * (1 - f * s);
   const t = v * (1 - (1 - f) * s);
   switch (i % 6) {
     case 0: r = v; g = t; b = p; break;
     case 1: r = q; g = v; b = p; break;
     case 2: r = p; g = v; b = t; break;
     case 3: r = p; g = q; b = v; break;
     case 4: r = t; g = p; b = v; break;
     case 5: r = v; g = p; b = q; break;
   }
   const toHex = (c: number) => Math.round(c * 255).toString(16).padStart(2, '0');
   return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
 }
