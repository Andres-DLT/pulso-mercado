// Resumen en lenguaje claro del análisis, con reglas fijas (sin IA externa): a favor, en contra y avisos.
import { fmtPrice, fmtPct, fmtNum } from './format.js';

const pct = (v, d = 1) => fmtPct(v, d, { ratio: true, sign: false });

// Frase corta para cada señal según su dirección.
function phrase(s, a) {
  const ind = a.indicators;
  const up = s.score > 0;
  switch (s.key) {
    case 'trendLong': return up ? `cotiza por encima de su media de largo plazo (${s.label.replace('Precio vs ', '')})` : `cotiza por debajo de su media de largo plazo (${s.label.replace('Precio vs ', '')})`;
    case 'cross': return up ? 'mantiene el cruce dorado (media de 50 días sobre la de 200)' : 'sigue en cruce de la muerte (media de 50 días bajo la de 200)';
    case 'trendShort': return up ? 'su media de 20 días va al alza' : 'su media de 20 días va a la baja';
    case 'rsi': return ind.rsi < 30 ? `el RSI marca sobreventa (${fmtNum(ind.rsi, 0)}): puede rebotar`
      : ind.rsi > 70 ? `el RSI marca sobrecompra (${fmtNum(ind.rsi, 0)}): riesgo de corrección`
      : up ? `el impulso es positivo (RSI ${fmtNum(ind.rsi, 0)})` : `el impulso es débil (RSI ${fmtNum(ind.rsi, 0)})`;
    case 'macd': return up ? 'el MACD está por encima de su línea de señal' : 'el MACD está por debajo de su línea de señal';
    case 'bb': return up ? 'el precio está bajo la banda inferior de Bollinger (barato a corto plazo)' : 'el precio está sobre la banda superior de Bollinger (estirado)';
    case 'mom': return up ? `sube ${pct(a.returns['3M'])} en 3 meses` : `cae ${pct(Math.abs(a.returns['3M']))} en 3 meses`;
    case 'vol': return up ? 'hubo volumen alto en un día de subida' : 'hubo volumen alto en un día de caída';
    case 'stoch': return ind.stochK > 80 ? 'el estocástico está en sobrecompra' : ind.stochK < 20 ? 'el estocástico está en sobreventa' : up ? 'el estocástico gira al alza' : 'el estocástico gira a la baja';
    case 'adx': return up ? `tiene una tendencia alcista definida (ADX ${fmtNum(ind.adx, 0)})` : `tiene una tendencia bajista definida (ADX ${fmtNum(ind.adx, 0)})`;
    case 'obv': return up ? 'entra dinero según el volumen' : 'sale dinero según el volumen';
    case 'rs': return up ? `lleva 3 meses un ${pct(a.relative?.['3M'])} por encima del S&P 500` : `lleva 3 meses un ${pct(Math.abs(a.relative?.['3M'] ?? 0))} por debajo del S&P 500`;
    case 'news': return up ? 'las noticias recientes tienen tono positivo' : 'las noticias recientes tienen tono negativo';
    default: return s.label;
  }
}

const strength = (score) =>
  score >= 50 ? 'alcista fuerte' : score >= 15 ? 'alcista moderada' : score > -15 ? 'neutral' : score > -50 ? 'bajista moderada' : 'bajista fuerte';

export function buildSummary(a) {
  const symbol = a.meta?.symbol ?? '';
  const cur = a.meta?.currency;
  const ranked = a.signals.map((s) => ({ ...s, w: s.score * s.weight }));
  const pros = ranked.filter((s) => s.score >= 0.2).sort((x, y) => y.w - x.w).slice(0, 3).map((s) => phrase(s, a));
  const cons = ranked.filter((s) => s.score <= -0.2).sort((x, y) => x.w - y.w).slice(0, 3).map((s) => phrase(s, a));
  const notes = [];

  const adx = a.indicators.adx;
  if (adx != null && adx < 20) cons.push(`no hay una tendencia clara (ADX ${fmtNum(adx, 0)}): el precio va de lado`);

  const st = a.backtest?.strategy;
  if (st) {
    const months = Math.round(st.days / 21);
    const sig = fmtPct(st.signalReturn, 0, { ratio: true }), hold = fmtPct(st.buyHoldReturn, 0, { ratio: true });
    const better = st.signalReturn >= st.buyHoldReturn;
    const verb = Math.max(st.signalReturn, st.buyHoldReturn) < 0 ? 'perdido menos' : 'ganado más';
    notes.push(better
      ? `en los últimos ~${months} meses, seguir esta señal habría ${verb} (${sig}) que mantener siempre (${hold}).`
      : `en los últimos ~${months} meses habría ${verb} manteniéndola siempre (${hold}) que siguiendo la señal (${sig}).`);
  }
  const bt = a.backtest;
  if (bt?.accuracy != null && bt.accuracy <= Math.max(bt.baselineUpRate, 1 - bt.baselineUpRate) + 0.02) {
    notes.push(`en este activo la señal no ha acertado la dirección a 20 días mejor que el azar (${pct(bt.accuracy, 0)}).`);
  }

  const f20 = a.forecast?.horizons?.find((h) => h.days === 20);
  if (f20) {
    const p = f20.probUp;
    notes.push(Math.abs(p - 0.5) < 0.06
      ? `la probabilidad estimada de subir en 20 sesiones es ${pct(p, 0)}: prácticamente una moneda al aire.`
      : `la probabilidad estimada de ${p > 0.5 ? 'subir' : 'bajar'} en 20 sesiones es ${pct(p > 0.5 ? p : 1 - p, 0)}, con un rango probable de ${fmtPrice(f20.low, cur)} a ${fmtPrice(f20.high, cur)}.`);
  }
  if (a.forecast?.annualVol > 0.5) notes.push(`es muy volátil (${pct(a.forecast.annualVol, 0)} al año): los movimientos grandes son normales.`);

  const { support20, resistance20 } = a.levels;
  if (a.price >= resistance20 * 0.98) notes.push(`está cerca de su máximo de 20 días (${fmtPrice(resistance20, cur)}): si lo supera, confirmaría fuerza.`);
  else if (a.price <= support20 * 1.02) notes.push(`está cerca de su mínimo de 20 días (${fmtPrice(support20, cur)}): si lo pierde, podría seguir cayendo.`);

  return {
    headline: `${symbol} tiene una señal ${strength(a.score)} (${a.score > 0 ? '+' : ''}${fmtNum(a.score, 0)} de 100).`,
    pros,
    cons,
    notes,
    levels: { support: support20, resistance: resistance20, currency: cur },
  };
}
