 import { useState, useCallback } from 'react';
 import { InkWashCanvas } from './ink-wash/InkWashCanvas';
 import { ColorPicker } from './ink-wash/ColorPicker';
 import { getAnalogous, PALETTE_GROUPS } from './ink-wash/palettes';
 
 function InkWashDemo() {
   const [activeGroup, setActiveGroup] = useState('aurora');
   const [colorA, setColorA] = useState(PALETTE_GROUPS[0].colors[1]);
 
   const colorB = getAnalogous(colorA, 25);
   const handleColor = useCallback((hex: string) => setColorA(hex), []);
   const handleGroup = useCallback((id: string) => setActiveGroup(id), []);
 
   return (
     <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#000' }}>
       <InkWashCanvas colorA={colorA} colorB={colorB} />
       <ColorPicker
         activeColor={colorA}
         onColorChange={handleColor}
         activeGroup={activeGroup}
         onGroupChange={handleGroup}
       />
 
       {/* Title */}
       <div style={{
         position: 'fixed', bottom: 24, left: 28, zIndex: 50,
         color: 'rgba(255,255,255,0.12)', fontSize: 13,
         fontFamily: '"SF Mono", "Fira Code", monospace', letterSpacing: 2, userSelect: 'none',
       }}>
         SIMPLEX INK WASH
       </div>
     </div>
   );
 }
 
 export { InkWashDemo };
