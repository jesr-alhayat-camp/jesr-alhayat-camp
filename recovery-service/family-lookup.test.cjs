const test = require('node:test');
const assert = require('node:assert/strict');
const { digits } = require('./recovery.cjs');
const { createFamilyLookup } = require('./family-lookup.cjs');

test('coalesces concurrent reads, indexes by id, skips duplicates, and refreshes after TTL', async () => {
  let reads = 0;
  let now = 1000;
  let shouldFail = false;
  let rows = [
    { 2: '401111111', 5: '0591111111' },
    { 2: '402222222', 5: '0592222222' },
    { 2: '402222222', 5: '0592222223' }
  ];

  const db = {
    ref(path) {
      assert.equal(path, 'db_families');
      return {
        async get() {
          reads++;
          await new Promise(resolve => setTimeout(resolve, 15));
          if (shouldFail) throw new Error('transient rtdb error');
          return { val: () => rows };
        }
      };
    }
  };

  const lookup = createFamilyLookup(db, digits, 30_000, () => now);

  shouldFail = true;
  await assert.rejects(() => lookup('401111111'), /transient rtdb error/);
  assert.equal(reads, 1);

  shouldFail = false;
  const batch = await Promise.all(
    Array.from({ length: 50 }, (_, i) => lookup(i % 2 === 0 ? '401111111' : '402222222'))
  );
  assert.equal(reads, 2);
  assert.equal(batch[0]?.[5], '0591111111');
  assert.equal(batch[1], null);

  now += 10_000;
  assert.equal((await lookup('401111111'))?.[5], '0591111111');
  assert.equal(reads, 2);

  rows = [{ 2: '403333333', 5: '0593333333' }];
  now += 25_000;
  assert.equal((await lookup('403333333'))?.[5], '0593333333');
  assert.equal(reads, 3);
  assert.equal(await lookup('401111111'), null);
});
