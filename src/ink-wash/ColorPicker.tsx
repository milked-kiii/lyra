 import { useState } from 'react';
 import { PALETTE_GROUPS } from './palettes';
 
 type Props = {
   activeColor: string;
   onColorChange: (hex: string) => void;
   activeGroup: string;
   onGroupChange: (id: string) => void;
 };
 
 export function ColorPicker({ activeColor, onColorChange, activeGroup, onGroupChange }: Props) {
   const [collapsed, setCollapsed] = useState(false);
   const [hoveredColor, setHoveredColor] = useState<string | null>(null);
 
   return (
     <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 100, fontFamily: 'system-ui, sans-serif' }}>
       {/* Toggle */}
       <button
         onClick={() => setCollapsed(!collapsed)}
         style={{
           display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px',
           background: 'rgba(20,20,20,0.7)', backdropFilter: 'blur(12px)',
           border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10,
           color: '#ddd', fontSize: 13, cursor: 'pointer', marginBottom: 8,
         }}
       >
         <span style={{ width: 14, height: 14, borderRadius: '50%', background: activeColor, border: '1px solid rgba(255,255,255,0.2)' }} />
         调色板
         <span style={{ fontSize: 10, opacity: 0.5 }}>{collapsed ? '▼' : '▲'}</span>
       </button>
 
       {/* Panel */}
       <div style={{
         overflow: 'hidden', maxHeight: collapsed ? 0 : 500, opacity: collapsed ? 0 : 1,
         transition: 'max-height 0.35s cubic-bezier(0.4,0,0.2,1), opacity 0.25s',
       }}>
         <div style={{
           background: 'rgba(20,20,20,0.85)', backdropFilter: 'blur(16px)',
           border: '1px solid rgba(255,255,255,0.06)', borderRadius: 12, padding: 16,
           width: 220,
         }}>
           {PALETTE_GROUPS.map((group) => (
             <div
               key={group.id}
               style={{
                 marginBottom: 12, padding: '10px 12px', borderRadius: 8,
                 background: activeGroup === group.id ? 'rgba(255,255,255,0.08)' : 'transparent',
                 border: activeGroup === group.id ? '1px solid rgba(255,255,255,0.12)' : '1px solid transparent',
                 cursor: 'pointer',
                 transition: 'background 0.2s, border 0.2s',
               }}
               onClick={() => onGroupChange(group.id)}
               onMouseEnter={(e) => {
                 if (activeGroup !== group.id) e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
               }}
               onMouseLeave={(e) => {
                 if (activeGroup !== group.id) e.currentTarget.style.background = 'transparent';
               }}
             >
               {/* Group name */}
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                 <span style={{ color: '#aaa', fontSize: 12 }}>{group.name}</span>
                 <span style={{ color: '#555', fontSize: 10 }}>{group.nameEn}</span>
               </div>
 
               {/* Color swatches */}
               <div style={{ display: 'flex', gap: 6 }}>
                 {group.colors.map((hex) => (
                   <div
                     key={hex}
                     style={{ position: 'relative' }}
                     onMouseEnter={() => setHoveredColor(hex)}
                     onMouseLeave={() => setHoveredColor(null)}
                   >
                     <div
                       onClick={(e) => { e.stopPropagation(); onColorChange(hex); onGroupChange(group.id); }}
                       style={{
                         width: 30, height: 30, borderRadius: 6,
                         background: hex, cursor: 'pointer',
                         border: activeColor === hex ? '2px solid #fff' : '1px solid rgba(255,255,255,0.1)',
                         transform: activeColor === hex ? 'scale(1.1)' : 'scale(1)',
                         transition: 'transform 0.15s, border 0.2s',
                         boxShadow: activeColor === hex ? '0 0 8px rgba(255,255,255,0.2)' : 'none',
                       }}
                     />
                     {/* Tooltip */}
                     {hoveredColor === hex && (
                       <div style={{
                         position: 'absolute', bottom: -22, left: '50%', transform: 'translateX(-50%)',
                         padding: '2px 6px', background: 'rgba(0,0,0,0.85)', color: '#ccc',
                         fontSize: 10, borderRadius: 3, whiteSpace: 'nowrap', pointerEvents: 'none',
                       }}>
                         {hex}
                       </div>
                     )}
                   </div>
                 ))}
               </div>
             </div>
           ))}
         </div>
       </div>
     </div>
   );
 }
