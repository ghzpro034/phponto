import { useState } from 'react';
import { diffDays, fmtData, fmtDataCurta, fmtDur } from '../lib/time.js';

const W = 640;
const H = 190;
const P = { l: 52, r: 16, t: 14, b: 26 };

export default function GraficoSaldo({ serie, inicio, fim }) {
  const [foco, setFoco] = useState(null);
  if (!serie || serie.length < 2) {
    return <p className="muted pequeno">O gráfico de evolução aparece depois de alguns dias lançados.</p>;
  }
  const total = Math.max(1, diffDays(inicio, fim));
  const vals = serie.map((s) => s.saldo);
  let max = Math.max(0, ...vals);
  let min = Math.min(0, ...vals);
  if (max - min < 60) {
    max += 30;
    min -= 30;
  }
  const folga = (max - min) * 0.1;
  max += folga;
  min -= folga;

  const x = (k) => P.l + (diffDays(inicio, k) / total) * (W - P.l - P.r);
  const y = (v) => P.t + ((max - v) / (max - min)) * (H - P.t - P.b);
  const pontos = serie.map((s) => [x(s.key), y(s.saldo)]);
  const linha = pontos.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const y0 = y(0);
  const area = `${linha} L${pontos[pontos.length - 1][0].toFixed(1)},${y0} L${pontos[0][0].toFixed(1)},${y0} Z`;
  const ultimo = serie[serie.length - 1];
  const ativo = foco != null ? serie[foco] : ultimo;

  const aoMover = (e) => {
    const svg = e.currentTarget;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let melhor = 0;
    let dist = Infinity;
    pontos.forEach(([qx], i) => {
      const d = Math.abs(qx - px);
      if (d < dist) {
        dist = d;
        melhor = i;
      }
    });
    setFoco(melhor);
  };

  return (
    <figure className="grafico">
      <figcaption className="grafico-legenda">
        <span>{fmtData(ativo.key)}</span>
        <strong className={ativo.saldo > 0 ? 'pos' : ativo.saldo < 0 ? 'neg' : ''}>{fmtDur(ativo.saldo, { sinal: true })}</strong>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Evolução do saldo do banco de horas"
        onMouseMove={aoMover}
        onMouseLeave={() => setFoco(null)}
      >
        <defs>
          <clipPath id="clip-pos">
            <rect x="0" y="0" width={W} height={y0} />
          </clipPath>
          <clipPath id="clip-neg">
            <rect x="0" y={y0} width={W} height={H - y0} />
          </clipPath>
        </defs>
        {[max - folga, 0, min + folga].map((v, i) => (
          <g key={i}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className={v === 0 ? 'eixo-zero' : 'eixo-grade'} />
            <text x={P.l - 8} y={y(v) + 4} textAnchor="end" className="eixo-texto">
              {fmtDur(Math.round(v), { sinal: true })}
            </text>
          </g>
        ))}
        <path d={area} className="area-pos" clipPath="url(#clip-pos)" />
        <path d={area} className="area-neg" clipPath="url(#clip-neg)" />
        <path d={linha} className="linha-saldo" />
        <line x1={W - P.r} x2={W - P.r} y1={P.t} y2={H - P.b} className="linha-prazo" />
        <text x={W - P.r} y={H - 8} textAnchor="end" className="eixo-texto">
          prazo {fmtDataCurta(fim)}
        </text>
        <text x={P.l} y={H - 8} className="eixo-texto">
          {fmtDataCurta(inicio)}
        </text>
        {(() => {
          const i = foco != null ? foco : serie.length - 1;
          const [px, py] = pontos[i];
          return (
            <>
              <line x1={px} x2={px} y1={P.t} y2={H - P.b} className="eixo-grade" />
              <circle cx={px} cy={py} r="4.5" className="ponto-saldo" />
            </>
          );
        })()}
      </svg>
    </figure>
  );
}
