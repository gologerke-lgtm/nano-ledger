const test = require('node:test');
const assert = require('node:assert/strict');
const { NanoLedger } = require('./ledger');

test('NanoLedger enforces strict double-entry balance and overdraft protection', () => {
  const l = new NanoLedger();
  l.createAccount('cash', 'ASSET', 500);
  l.createAccount('user', 'ASSET', 0);

  // Unbalanced debits != credits throws
  assert.throws(() => {
    l.postTransaction('bad-1', [
      { accountId: 'user', side: 'DEBIT', amount: 100 },
      { accountId: 'cash', side: 'CREDIT', amount: 90 },
    ]);
  }, /Unbalanced transaction/);

  // Overdraft beyond 500 ASSET balance throws
  assert.throws(() => {
    l.postTransaction('bad-2', [
      { accountId: 'user', side: 'DEBIT', amount: 600 },
      { accountId: 'cash', side: 'CREDIT', amount: 600 },
    ]);
  }, /Insufficient funds/);
});

test('NanoLedger generates verifiable SHA-256 Merkle inclusion proofs', () => {
  const l = new NanoLedger();
  l.createAccount('bank', 'ASSET', 10000);
  l.createAccount('alice', 'ASSET', 0);

  for (let i = 1; i <= 5; i++) {
    l.postTransaction(`TX-${i}`, [
      { accountId: 'alice', side: 'DEBIT', amount: 100 },
      { accountId: 'bank', side: 'CREDIT', amount: 100 },
    ]);
  }

  const root = l.merkleRoot();
  const proof = l.getMerkleProof(2);
  assert.equal(NanoLedger.verifyMerkleProof(l.transactions[2].hash, proof, root), true);
  assert.equal(NanoLedger.verifyMerkleProof('tampered_hash', proof, root), false);
});
