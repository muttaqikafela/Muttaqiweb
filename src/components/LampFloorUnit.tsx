import React, { useRef, useState, useCallback, useEffect } from 'react';

export interface LampThemePreset {
  id: 'gold' | 'amber' | 'rose' | 'emerald';
  label: string;
  hex: string;
  rgb: string;
  shadeTop: string;
  shadeMid: string;
  shadeBot: string;
  bulbCore: string;
  beamRgb: string;
}

export const LAMP_THEMES: LampThemePreset[] = [
  {
    id: 'gold',
    label: 'গোল্ড',
    hex: '#EAC471',
    rgb: '234, 196, 113',
    shadeTop: '#D9AE62',
    shadeMid: '#F5DBA1',
    shadeBot: '#FFF3D1',
    bulbCore: '#FFFBEB',
    beamRgb: '234, 190, 108'
  },
  {
    id: 'amber',
    label: 'অ্যাম্বার',
    hex: '#E59A54',
    rgb: '229, 154, 84',
    shadeTop: '#C97B3A',
    shadeMid: '#F0B67D',
    shadeBot: '#FFE4C2',
    bulbCore: '#FFF5E6',
    beamRgb: '226, 145, 76'
  },
  {
    id: 'rose',
    label: 'রোজ',
    hex: '#E48D8D',
    rgb: '228, 141, 141',
    shadeTop: '#C56D72',
    shadeMid: '#F0A8A8',
    shadeBot: '#FFE0E0',
    bulbCore: '#FFF2F2',
    beamRgb: '224, 128, 128'
  },
  {
    id: 'emerald',
    label: 'এমেরাল্ড',
    hex: '#5CC9A0',
    rgb: '92, 201, 160',
    shadeTop: '#2E8B6E',
    shadeMid: '#8CE0C1',
    shadeBot: '#D6FAEC',
    bulbCore: '#F0FFF9',
    beamRgb: '78, 192, 150'
  }
];

function playPullSwitchClick(turningOn: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 1150 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 420 : 280, now + 0.032);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 120);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

interface LampFloorUnitProps {
  isOn: boolean;
  onToggle: () => void;
  theme: LampThemePreset;
  onSelectTheme: (id: LampThemePreset['id']) => void;
  compact?: boolean;
}

const PLEAT_COUNT = 13;

export const LampFloorUnit: React.FC<LampFloorUnitProps> = ({
  isOn,
  onToggle,
  theme,
  onSelectTheme,
  compact = false
}) => {
  const [pullOffset, setPullOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isBouncing, setIsBouncing] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; triggered: boolean } | null>(null);
  const bounceTimerRef = useRef<number | null>(null);
  const isOnRef = useRef(isOn);
  const onToggleRef = useRef(onToggle);

  useEffect(() => {
    isOnRef.current = isOn;
  }, [isOn]);

  useEffect(() => {
    onToggleRef.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    };
  }, []);

  const triggerWithTug = useCallback(() => {
    setIsBouncing(true);
    setPullOffset({ x: 0, y: 28 });
    playPullSwitchClick(!isOnRef.current);
    onToggleRef.current();
    if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
    bounceTimerRef.current = window.setTimeout(() => {
      setPullOffset({ x: 0, y: 0 });
      bounceTimerRef.current = window.setTimeout(() => {
        setIsBouncing(false);
      }, 360);
    }, 115);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const onWindowMove = (e: PointerEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const rawDy = e.clientY - start.y;
      const rawDx = e.clientX - start.x;

      // Gentle elastic resistance downward and slight horizontal sway
      const clampedY = Math.max(-6, Math.min(58, rawDy * 0.78));
      const clampedX = Math.max(-24, Math.min(24, rawDx * 0.38));
      setPullOffset({ x: clampedX, y: clampedY });

      if (rawDy >= 14 && !start.triggered) {
        start.triggered = true;
        playPullSwitchClick(!isOnRef.current);
        onToggleRef.current();
      }
    };

    const onWindowUp = (e: PointerEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const rawDy = e.clientY - start.y;
      const absDx = Math.abs(e.clientX - start.x);
      const wasTriggered = start.triggered;
      dragStartRef.current = null;
      setIsDragging(false);

      // Zero dead-zone: any tap or slight downward tug toggles the lamp
      if (!wasTriggered && ((absDx < 16 && Math.abs(rawDy) < 16) || rawDy >= 6)) {
        triggerWithTug();
        return;
      }

      setPullOffset({ x: 0, y: 0 });
    };

    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  }, [isDragging, triggerWithTug]);

  const handlePointerDown = (e: React.PointerEvent<SVGGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setIsBouncing(false);
    dragStartRef.current = { x: e.clientX, y: e.clientY, triggered: false };
  };

  // Base pull-cord anchor under right side of pleated shade
  const cordAnchorX = 148;
  const cordAnchorY = 128;
  const cordRestLen = 78;
  const knobX = cordAnchorX + pullOffset.x;
  const knobY = cordAnchorY + cordRestLen + pullOffset.y;
  const ctrlX = cordAnchorX + pullOffset.x * 0.32;
  const ctrlY = cordAnchorY + (cordRestLen + pullOffset.y) * 0.55;

  // Compute pleated shade vertical ribs (trapezoid top: x 76..164 @ y=44, bottom: x 46..194 @ y=128)
  const pleats = Array.from({ length: PLEAT_COUNT }, (_, i) => {
    const t0 = i / PLEAT_COUNT;
    const t1 = (i + 1) / PLEAT_COUNT;
    const tx0 = 76 + (164 - 76) * t0;
    const tx1 = 76 + (164 - 76) * t1;
    const bx0 = 46 + (194 - 46) * t0;
    const bx1 = 46 + (194 - 46) * t1;
    const isLightRib = i % 2 === 0;
    // Slight cylindrical depth shading (center ribs brightest)
    const centerDist = Math.abs((t0 + t1) / 2 - 0.5) * 2;
    return { tx0, tx1, bx0, bx1, isLightRib, centerDist, key: i };
  });

  const hintText = isOn ? 'বন্ধ করতে টানুন' : 'টানুন বা ক্লিক করুন';

  return (
    <div
      className={`lamp-unit-root relative flex flex-col items-center select-none ${
        compact ? 'w-[175px] sm:w-[205px]' : 'w-[225px] sm:w-[250px] xl:w-[280px]'
      }`}
    >
      {/* Ambient soft radial aura directly behind shade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-700 ease-out"
        style={{
          width: isOn ? (compact ? '250px' : '400px') : '120px',
          height: isOn ? (compact ? '250px' : '400px') : '120px',
          opacity: isOn ? 0.92 : 0,
          background: `radial-gradient(circle, rgba(${theme.beamRgb}, 0.52) 0%, rgba(${theme.beamRgb}, 0.16) 42%, transparent 72%)`,
          filter: 'blur(18px)'
        }}
      />

      {/* Downward diagonal volumetric light cone projected onto floor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[30%] -translate-x-1/2 transition-opacity duration-700 ease-out"
        style={{
          width: compact ? '260px' : '380px',
          height: compact ? '200px' : '320px',
          opacity: isOn ? 0.65 : 0,
          clipPath: 'polygon(31% 0%, 69% 0%, 100% 100%, 0% 100%)',
          background: `linear-gradient(180deg, rgba(${theme.beamRgb}, 0.36) 0%, rgba(${theme.beamRgb}, 0.14) 55%, transparent 100%)`,
          filter: 'blur(10px)'
        }}
      />

      {/* Crisp SVG Tripod Floor Lamp */}
      <svg
        viewBox="0 0 240 410"
        className="relative z-10 w-full h-auto overflow-visible drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)]"
        role="img"
        aria-label={isOn ? 'ল্যাম্প চালু আছে — বন্ধ করতে সুইচ টানুন' : 'ল্যাম্প বন্ধ আছে — চালু করতে সুইচ টানুন'}
      >
        <defs>
          {/* Active Shade Lit Gradient */}
          <linearGradient id="lampShadeLit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.shadeTop} />
            <stop offset="48%" stopColor={theme.shadeMid} />
            <stop offset="100%" stopColor={theme.shadeBot} />
          </linearGradient>

          {/* Off Shade Dark Charcoal Gradient */}
          <linearGradient id="lampShadeOff" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1b2029" />
            <stop offset="50%" stopColor="#141820" />
            <stop offset="100%" stopColor="#0d1016" />
          </linearGradient>

          {/* Under-shade warm aperture glow */}
          <radialGradient id="lampUnderGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={theme.bulbCore} stopOpacity="1" />
            <stop offset="55%" stopColor={theme.shadeBot} stopOpacity="0.92" />
            <stop offset="100%" stopColor={theme.hex} stopOpacity="0.4" />
          </radialGradient>

          {/* Brass gradient for finial, collar, knob */}
          <linearGradient id="lampBrass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isOn ? '#FFF1C7' : '#8b7752'} />
            <stop offset="50%" stopColor={isOn ? '#DCB473' : '#574a34'} />
            <stop offset="100%" stopColor={isOn ? '#966F33' : '#2d261c'} />
          </linearGradient>

          {/* Leg metallic/wood dark gradient */}
          <linearGradient id="lampLeg" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={isOn ? '#4a3d2f' : '#181a1f'} />
            <stop offset="45%" stopColor={isOn ? '#7a6347' : '#272a32'} />
            <stop offset="100%" stopColor={isOn ? '#26201a' : '#0f1014'} />
          </linearGradient>

          {/* Floor pool light gradient */}
          <radialGradient id="lampFloorPool" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={theme.hex} stopOpacity={isOn ? '0.45' : '0.0'} />
            <stop offset="55%" stopColor={theme.hex} stopOpacity={isOn ? '0.14' : '0.0'} />
            <stop offset="100%" stopColor={theme.hex} stopOpacity="0" />
          </radialGradient>

          {/* Soft glow filter for knob pulse */}
          <filter id="lampKnobGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Floor shadow & warm light pool */}
        <ellipse cx="120" cy="390" rx="88" ry="14" fill="rgba(0,0,0,0.68)" />
        <ellipse
          cx="120"
          cy="388"
          rx="105"
          ry="19"
          fill="url(#lampFloorPool)"
          style={{ transition: 'opacity 600ms ease' }}
        />

        {/* Upper stem & socket under shade */}
        <rect x="115.5" y="124" width="9" height="44" rx="2" fill="url(#lampBrass)" />
        {/* Tripod central brass hub */}
        <ellipse cx="120" cy="171" rx="11" ry="5.5" fill="url(#lampBrass)" />
        <rect x="112" y="167" width="16" height="8" rx="3" fill="url(#lampBrass)" />

        {/* Back-center tripod leg */}
        <line
          x1="120"
          y1="173"
          x2="120"
          y2="379"
          stroke={isOn ? '#2f271f' : '#12141a'}
          strokeWidth="5.2"
          strokeLinecap="round"
        />
        <line
          x1="120"
          y1="173"
          x2="120"
          y2="379"
          stroke={theme.hex}
          strokeOpacity={isOn ? 0.25 : 0.04}
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Cross-brace subtle tripod ring */}
        <ellipse
          cx="120"
          cy="275"
          rx="27"
          ry="4.2"
          fill="none"
          stroke="url(#lampBrass)"
          strokeWidth="2.2"
          opacity={isOn ? 0.85 : 0.4}
        />

        {/* Left tripod leg */}
        <line
          x1="115"
          y1="173"
          x2="64"
          y2="389"
          stroke="url(#lampLeg)"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <line
          x1="116.5"
          y1="174"
          x2="66"
          y2="387"
          stroke={theme.hex}
          strokeOpacity={isOn ? 0.45 : 0.07}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        {/* Left brass foot cap */}
        <line
          x1="67"
          y1="376"
          x2="64"
          y2="389"
          stroke="url(#lampBrass)"
          strokeWidth="6.6"
          strokeLinecap="round"
        />

        {/* Right tripod leg */}
        <line
          x1="125"
          y1="173"
          x2="176"
          y2="389"
          stroke="url(#lampLeg)"
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        <line
          x1="123.5"
          y1="174"
          x2="174"
          y2="387"
          stroke={theme.hex}
          strokeOpacity={isOn ? 0.45 : 0.07}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        {/* Right brass foot cap */}
        <line
          x1="173"
          y1="376"
          x2="176"
          y2="389"
          stroke="url(#lampBrass)"
          strokeWidth="6.6"
          strokeLinecap="round"
        />

        {/* Under-shade inner ellipse (bright warm bulb opening when ON) */}
        <ellipse
          cx="120"
          cy="128"
          rx="74"
          ry="10.5"
          fill={isOn ? 'url(#lampUnderGlow)' : '#090b10'}
          stroke={isOn ? theme.shadeBot : '#232833'}
          strokeWidth="1.2"
          style={{ transition: 'fill 450ms ease' }}
        />

        {/* Bulb subtle filament silhouette when ON */}
        <ellipse
          cx="120"
          cy="127"
          rx="13"
          ry="6"
          fill={theme.bulbCore}
          opacity={isOn ? 0.95 : 0}
          style={{ transition: 'opacity 320ms ease' }}
        />

        {/* Interactive Pull-Chain / Cord */}
        <g
          onPointerDown={handlePointerDown}
          className="cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerWithTug();
            }
          }}
          aria-label={isOn ? 'ল্যাম্প বন্ধ করতে টানুন' : 'ল্যাম্প চালু করতে টানুন'}
        >
          {/* Generous invisible hit area covering cord, knob, and hint label */}
          <rect
            x={Math.min(cordAnchorX, knobX) - 34}
            y={cordAnchorY - 6}
            width={Math.abs(knobX - cordAnchorX) + 150}
            height={cordRestLen + Math.max(0, pullOffset.y) + 52}
            fill="transparent"
            pointerEvents="all"
          />

          {/* Cord curve */}
          <path
            d={`M ${cordAnchorX} ${cordAnchorY} Q ${ctrlX} ${ctrlY} ${knobX} ${knobY}`}
            fill="none"
            stroke={isOn ? '#f5dba1' : '#8e8a80'}
            strokeWidth="1.8"
            strokeDasharray="2.6 1.8"
            strokeLinecap="round"
            style={{
              transition: isDragging ? 'none' : 'all 420ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          />

          {/* Inviting pulsing halo around bead when OFF */}
          {!isOn && !isDragging && (
            <circle
              cx={knobX}
              cy={knobY + 4}
              r="11"
              fill={theme.hex}
              className="lamp-knob-pulse pointer-events-none"
            />
          )}

          {/* Pull-cord brass bead / acorn knob */}
          <ellipse
            cx={knobX}
            cy={knobY + 4}
            rx="4.6"
            ry="6.6"
            fill="url(#lampBrass)"
            stroke={isOn ? '#FFF8E1' : '#EAC471'}
            strokeWidth={isOn ? '0.9' : '1.1'}
            filter={!isOn || isBouncing ? 'url(#lampKnobGlow)' : undefined}
            style={{
              transition: isDragging ? 'none' : 'all 420ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          />

          {/* Subtle horizontal pull-hint text next to cord knob (matches video) */}
          <text
            x={knobX + 14}
            y={knobY + 7}
            fill={isOn ? 'rgba(255,244,218,0.68)' : 'rgba(234,196,113,0.92)'}
            fontSize="10.2"
            fontWeight="600"
            letterSpacing="0.02em"
            className="pointer-events-none select-none"
            style={{
              transition: isDragging ? 'none' : 'all 420ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          >
            {hintText}
          </text>
        </g>

        {/* Pleated Lampshade (also clickable for quick toggle!) */}
        <g
          onClick={triggerWithTug}
          className="cursor-pointer group"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerWithTug();
            }
          }}
          aria-label={isOn ? 'ল্যাম্প বন্ধ করুন' : 'ল্যাম্প চালু করুন'}
        >
          {/* Brass finial cap on top */}
          <rect x="116" y="34" width="8" height="10" rx="2" fill="url(#lampBrass)" />
          <circle cx="120" cy="31" r="4.5" fill="url(#lampBrass)" />

          {/* Base trapezoid shade */}
          <polygon
            points="76,44 164,44 194,128 46,128"
            fill={isOn ? 'url(#lampShadeLit)' : 'url(#lampShadeOff)'}
            style={{ transition: 'fill 480ms ease' }}
          />

          {/* Pleat ribs for authentic woven fabric texture */}
          {pleats.map((p) => {
            const shadowOpacity = isOn
              ? (p.isLightRib ? 0.04 : 0.16) + p.centerDist * 0.14
              : (p.isLightRib ? 0.06 : 0.24) + p.centerDist * 0.22;
            const highlightOpacity = isOn
              ? p.isLightRib
                ? Math.max(0.05, 0.28 - p.centerDist * 0.22)
                : 0.03
              : p.isLightRib
              ? 0.06
              : 0;
            return (
              <g key={p.key}>
                <polygon
                  points={`${p.tx0},44 ${p.tx1},44 ${p.bx1},128 ${p.bx0},128`}
                  fill={`rgba(0,0,0,${shadowOpacity.toFixed(3)})`}
                />
                {highlightOpacity > 0 && (
                  <polygon
                    points={`${p.tx0},44 ${(p.tx0 + p.tx1) / 2},44 ${(p.bx0 + p.bx1) / 2},128 ${p.bx0},128`}
                    fill={`rgba(255,255,255,${highlightOpacity.toFixed(3)})`}
                  />
                )}
                <line
                  x1={p.tx0}
                  y1={44}
                  x2={p.bx0}
                  y2={128}
                  stroke={isOn ? 'rgba(90,56,18,0.22)' : 'rgba(255,255,255,0.06)'}
                  strokeWidth="0.7"
                />
              </g>
            );
          })}

          {/* Inner incandescent core glow overlay through center of shade when ON */}
          <polygon
            points="76,44 164,44 194,128 46,128"
            fill="url(#lampUnderGlow)"
            opacity={isOn ? 0.34 : 0}
            style={{ transition: 'opacity 500ms ease', mixBlendMode: 'screen' }}
          />

          {/* Top & bottom subtle brass trim rings */}
          <ellipse
            cx="120"
            cy="44"
            rx="44"
            ry="4.2"
            fill={isOn ? theme.shadeTop : '#10131a'}
            stroke="url(#lampBrass)"
            strokeWidth="1.8"
          />
          <path
            d="M 46 128 Q 120 137 194 128"
            fill="none"
            stroke={isOn ? '#FFF2C8' : '#2a303c'}
            strokeWidth="2.1"
            opacity={isOn ? 0.9 : 0.75}
          />
        </g>
      </svg>

      {/* Ambient Color Mood Dots (visible when ON — mirrors warm gold/amber/rose transition in video) */}
      <div
        className={`relative z-20 flex items-center gap-2 mt-1 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md transition-all duration-500 ${
          isOn
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
        aria-label="ল্যাম্পের আলোর রঙ"
      >
        {LAMP_THEMES.map((preset) => {
          const active = preset.id === theme.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectTheme(preset.id)}
              title={preset.label}
              aria-label={preset.label}
              className={`w-3.5 h-3.5 rounded-full transition-all duration-200 cursor-pointer ${
                active ? 'scale-125 ring-2 ring-white/85 ring-offset-2 ring-offset-[#121215]' : 'opacity-65 hover:opacity-100 hover:scale-110'
              }`}
              style={{
                backgroundColor: preset.hex,
                boxShadow: active ? `0 0 10px ${preset.hex}` : 'none'
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
