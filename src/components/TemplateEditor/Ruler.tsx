import React from 'react';
import { PhysicalUnit } from '../../types';
import { mmToScreenPx, fromMm, roundTo } from '../../utils/units';

interface RulerProps {
  orientation: 'horizontal' | 'vertical';
  lengthMm: number;
  zoom: number;
  unit: PhysicalUnit;
  cursorPosMm?: number;
  dpi?: number;
}

export const Ruler: React.FC<RulerProps> = ({
  orientation,
  lengthMm,
  zoom,
  unit,
  cursorPosMm,
  dpi = 96
}) => {
  const isHorizontal = orientation === 'horizontal';
  const totalPx = mmToScreenPx(lengthMm, zoom, dpi);

  // Generate tick marks every 1mm, 5mm, 10mm
  const ticks: React.ReactNode[] = [];
  const stepMm = 1;

  for (let mm = 0; mm <= lengthMm; mm += stepMm) {
    const px = mmToScreenPx(mm, zoom, dpi);
    const isMajor = mm % 10 === 0;
    const isMid = mm % 5 === 0 && !isMajor;

    let tickHeight = 4;
    if (isMajor) tickHeight = 14;
    else if (isMid) tickHeight = 8;

    const convertedVal = fromMm(mm, unit, dpi);
    const displayNum = isMajor ? roundTo(convertedVal, 1) : null;

    if (isHorizontal) {
      ticks.push(
        <div
          key={`tick-${mm}`}
          className="absolute top-0 flex flex-col items-center pointer-events-none"
          style={{ left: `${px}px` }}
        >
          <div
            className={`w-[1px] ${
              isMajor ? 'bg-slate-400 dark:bg-slate-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            style={{ height: `${tickHeight}px` }}
          />
          {isMajor && (
            <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 absolute top-3.5 -translate-x-1/2 select-none">
              {displayNum}
            </span>
          )}
        </div>
      );
    } else {
      ticks.push(
        <div
          key={`tick-${mm}`}
          className="absolute left-0 flex items-center pointer-events-none"
          style={{ top: `${px}px` }}
        >
          <div
            className={`h-[1px] ${
              isMajor ? 'bg-slate-400 dark:bg-slate-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
            style={{ width: `${tickHeight}px` }}
          />
          {isMajor && (
            <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 absolute left-3.5 -translate-y-1/2 select-none">
              {displayNum}
            </span>
          )}
        </div>
      );
    }
  }

  const cursorPx = cursorPosMm !== undefined ? mmToScreenPx(cursorPosMm, zoom, dpi) : undefined;

  return (
    <div
      className={`relative select-none bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-800 ${
        isHorizontal
          ? 'h-6 border-b overflow-hidden'
          : 'w-6 border-r overflow-hidden'
      }`}
      style={isHorizontal ? { width: `${totalPx}px` } : { height: `${totalPx}px` }}
    >
      {ticks}

      {/* Dynamic cursor position indicator */}
      {cursorPx !== undefined && (
        <div
          className={`absolute bg-blue-500 z-10 pointer-events-none ${
            isHorizontal ? 'top-0 w-[1px] h-full' : 'left-0 h-[1px] w-full'
          }`}
          style={isHorizontal ? { left: `${cursorPx}px` } : { top: `${cursorPx}px` }}
        />
      )}
    </div>
  );
};
