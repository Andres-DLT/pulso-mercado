# Pulso Mercado

[Open the live site](https://pulso-mercado.vercel.app) · [Documentación en español](README.md) · [Portfolio](https://andres-dlt.github.io/?lang=en)

Compare a market price series with indicators computed over a moving window.

## Try it

Switch from AAPL to MSFT, check the name and timestamp, and change the chart interval. Compare the turning points of the price and the moving average.

## How it works

A moving average smooths short-term changes at the expense of lag. A short series may lack enough observations for the first window. Checking the input range and the provider timestamp helps distinguish missing history from delayed data.

## Verify locally

Use Node 22, run `npm ci` and `npm test`. Compare the first complete window in a fixture with a manual average. The calculation tests can run without enabling push notifications.

## Read the source

- [`lib/market.js`](lib/market.js)
- [`lib/indicators.js`](lib/indicators.js)
- [`tests/`](tests/)
