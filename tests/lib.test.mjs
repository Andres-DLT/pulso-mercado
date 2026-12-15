import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyze, scoreLabel } from '../lib/analysis.js';
import { fmtPct, tone } from '../lib/format.js';
import { bollinger, ema, macd, rsi, sma } from '../lib/indicators.js';
import { cashOf, positions, qtyHeld } from '../lib/portfolio.js';
import { headlineScore, newsSentiment } from '../lib/sentiment.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

// Serie sintética determinista: tendencia + oscilación, con velas OHLCV.
function candles(n = 300, drift = 0.001) {
  const out = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    price *= 1 + drift + 0.01 * Math.sin(i / 5);
    out.push({ time: 1_700_000_000 + i * 86_400, open: price * 0.995, high: price * 1.01, low: price * 0.99, close: price, volume: 1_000_000 + (i % 7) * 10_000 });
  }
  return out;
}

describe('indicadores', () => {
  it('SMA promedia la ventana y deja null antes de completarla', () => {
    assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  });

  it('EMA arranca en la SMA inicial', () => {
    const out = ema([2, 4, 6, 8], 2);
    assert.equal(out[0], null);
    close(out[1], 3);
    close(out[2], 6 * (2 / 3) + 3 * (1 / 3));
  });

  it('RSI vale 100 en una serie que solo sube y está entre 0 y 100 en general', () => {
    const up = Array.from({ length: 30 }, (_, i) => i + 1);
    assert.equal(rsi(up, 14).at(-1), 100);
    const mixed = candles(100).map((c) => c.close);
    for (const v of rsi(mixed, 14).filter((x) => x != null)) assert.ok(v >= 0 && v <= 100);
  });

  it('son causales: añadir datos futuros no cambia valores pasados', () => {
    const v = candles(120).map((c) => c.close);
    const head = v.slice(0, 80);
    for (const f of [(x) => sma(x, 20), (x) => rsi(x, 14), (x) => macd(x).line]) {
      assert.deepEqual(f(v).slice(0, 80), f(head));
    }
  });

  it('las bandas de Bollinger envuelven la media', () => {
    const bb = bollinger(candles(60).map((c) => c.close), 20, 2);
    const i = 59;
    assert.ok(bb.lower[i] < bb.upper[i]);
  });
});

describe('análisis', () => {
  it('exige al menos 60 sesiones', () => {
    assert.throws(() => analyze(candles(59)), /mínimo 60/);
  });

  it('devuelve una puntuación acotada con su etiqueta', () => {
    const a = analyze(candles(300), { withBacktest: false });
    assert.ok(a.score >= -100 && a.score <= 100);
    assert.equal(a.label, scoreLabel(a.score));
    assert.ok(Array.isArray(a.signals) && a.signals.length > 0);
    close(a.price, candles(300).at(-1).close);
  });

  it('una tendencia alcista puntúa más que una bajista', () => {
    const up = analyze(candles(300, 0.004), { withBacktest: false }).score;
    const down = analyze(candles(300, -0.004), { withBacktest: false }).score;
    assert.ok(up > down, `${up} <= ${down}`);
  });
});

describe('cartera (coste medio)', () => {
  const txs = [
    { id: 1, symbol: 'AAPL', side: 'buy', qty: 10, price: 100, time: 1 },
    { id: 2, symbol: 'AAPL', side: 'buy', qty: 10, price: 200, time: 2 },
    { id: 3, symbol: 'AAPL', side: 'sell', qty: 5, price: 300, time: 3 },
  ];

  it('calcula cantidad, coste medio y ganancia realizada', () => {
    const [p] = positions(txs);
    assert.equal(p.qty, 15);
    close(p.avgCost, 150);
    close(p.realized, 5 * (300 - 150));
  });

  it('no vende más de lo que tiene', () => {
    const [p] = positions([...txs, { id: 4, symbol: 'AAPL', side: 'sell', qty: 99, price: 100, time: 4 }]);
    assert.equal(p.qty, 0);
    assert.equal(qtyHeld(txs, 'MSFT'), 0);
  });

  it('el efectivo descuenta compras y suma ventas', () => {
    close(cashOf(txs, 10_000), 10_000 - 1000 - 2000 + 1500);
  });
});

describe('sentimiento y formato', () => {
  it('distingue titulares positivos, negativos y negados', () => {
    assert.ok(headlineScore('Apple beats estimates and shares soar') > 0);
    assert.ok(headlineScore('Shares plunge after company misses') < 0);
    assert.ok(headlineScore('Company did not miss expectations') > 0);
    assert.equal(headlineScore('Quarterly report published'), 0);
  });

  it('los titulares recientes pesan más', () => {
    const now = 1_000_000;
    const s = newsSentiment(
      [
        { title: 'Stock soars', time: now },
        { title: 'Stock plunges', time: now - 30 * 86_400 },
      ],
      now,
    );
    assert.ok(s.score > 0);
  });

  it('formatea porcentajes con signo y elige el tono', () => {
    assert.equal(fmtPct(1.5), '+1,50%');
    assert.equal(fmtPct(null), '—');
    assert.equal(tone(-2), 'down');
  });
});
