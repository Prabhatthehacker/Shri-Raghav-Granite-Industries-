import React from 'react';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { C } from '../ui';

export function BarChart({ data }: { data: { label: string; a: number; b: number }[] }) {
  const W = 320, H = 150, pad = 18;
  const max = Math.max(1, ...data.flatMap(d => [d.a, d.b]));
  const bw = (W - pad * 2) / Math.max(1, data.length) / 2.6;
  return (
    <Svg width="100%" height={H + 20} viewBox={`0 0 ${W} ${H + 20}`}>
      {data.map((d, i) => {
        const x = pad + i * ((W - pad * 2) / data.length);
        const ha = (d.a / max) * H, hb = (d.b / max) * H;
        return (
          <React.Fragment key={d.label}>
            <Rect x={x} y={H - ha} width={bw} height={ha} fill={C.good} rx={2} />
            <Rect x={x + bw + 2} y={H - hb} width={bw} height={hb} fill={C.bad} rx={2} />
            <SvgText x={x} y={H + 14} fill={C.dim} fontSize="9">{d.label.slice(2)}</SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
