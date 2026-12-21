'use strict';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8000';
const ROUNDS = Number.parseInt(process.argv[2] || process.env.ROUNDS || '30', 10);
const DELAY_MS = Number.parseInt(process.argv[3] || process.env.DELAY_MS || '400', 10);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function hit(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  try {
    const res = await fetch(url, options);
    console.log(`${options.method || 'GET'} ${path} -> ${res.status}`);
  } catch (err) {
    console.error(`${options.method || 'GET'} ${path} -> ERROR: ${err.message}`);
  }
}

async function main() {
  console.log(`Generating ${ROUNDS} rounds of traffic against ${BASE_URL} (delay ${DELAY_MS}ms)...`);

  for (let i = 1; i <= ROUNDS; i += 1) {
    await hit('/health');
    await hit('/items');
    await hit('/items/1');

    if (i % 5 === 0) {
      await hit('/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Traffic Item ${i}`, category: 'demo' }),
      });
    }

    if (i % 4 === 0) {
      await hit('/error');
    }

    if (i % 6 === 0) {
      await hit('/items/999');
    }

    await sleep(DELAY_MS);
  }

  console.log('Traffic generation complete.');
}

main();
