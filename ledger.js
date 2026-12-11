const crypto = require('crypto');

function sha256(data) {
  return crypto.createHash('sha256').update(String(data)).digest('hex');
}

class NanoLedger {
  constructor() {
    this.accounts = new Map(); // accountId -> { id, type, balance }
    this.transactions = [];
  }

  createAccount(id, type = 'ASSET', initialBalance = 0) {
    if (this.accounts.has(id)) throw new Error(`Account already exists: ${id}`);
    this.accounts.set(id, { id, type, balance: initialBalance });
  }

  postTransaction(txId, entries, memo = '') {
    if (!Array.isArray(entries) || entries.length < 2) {
      throw new Error('Double-entry transaction requires at least 2 entries');
    }

    let totalDebits = 0;
    let totalCredits = 0;

    for (const e of entries) {
      if (!this.accounts.has(e.accountId)) {
        throw new Error(`Unknown account: ${e.accountId}`);
      }
      if (e.amount <= 0) throw new Error('Entry amount must be positive');
      if (e.side === 'DEBIT') totalDebits += e.amount;
      else if (e.side === 'CREDIT') totalCredits += e.amount;
      else throw new Error(`Invalid entry side: ${e.side}`);
    }

    if (totalDebits !== totalCredits) {
      throw new Error(`Unbalanced transaction (${txId}): debits=${totalDebits} != credits=${totalCredits}`);
    }

    // Check sufficient funds on ASSET accounts before mutating balances
    for (const e of entries) {
      const acct = this.accounts.get(e.accountId);
      if (acct.type === 'ASSET' && e.side === 'CREDIT' && acct.balance < e.amount) {
        throw new Error(`Insufficient funds in ${acct.id} (balance=${acct.balance}, required=${e.amount})`);
      }
    }

    // Apply balanced postings atomically
    for (const e of entries) {
      const acct = this.accounts.get(e.accountId);
      if (acct.type === 'ASSET') {
        acct.balance += e.side === 'DEBIT' ? e.amount : -e.amount;
      } else {
        acct.balance += e.side === 'CREDIT' ? e.amount : -e.amount;
      }
    }

    const txRecord = {
      index: this.transactions.length,
      txId,
      memo,
      entries,
      timestamp: new Date().toISOString(),
    };
    txRecord.hash = sha256(JSON.stringify(txRecord));
    this.transactions.push(txRecord);
    return txRecord;
  }

  merkleRoot() {
    if (this.transactions.length === 0) return sha256('EMPTY_LEDGER');
    let level = this.transactions.map((t) => t.hash);

    while (level.length > 1) {
      const nextLevel = [];
      for (let i = 0; i < level.length; i += 2) {
        const left = level[i];
        const right = i + 1 < level.length ? level[i + 1] : left;
        nextLevel.push(sha256(left + right));
      }
      level = nextLevel;
    }
    return level[0];
  }

  getMerkleProof(txIndex) {
    if (txIndex < 0 || txIndex >= this.transactions.length) return null;
    let level = this.transactions.map((t) => t.hash);
    let idx = txIndex;
    const proof = [];

    while (level.length > 1) {
      const isRightNode = idx % 2 === 1;
      const siblingIdx = isRightNode ? idx - 1 : idx + 1;
      const siblingHash = siblingIdx < level.length ? level[siblingIdx] : level[idx];
      proof.push({ position: isRightNode ? 'LEFT' : 'RIGHT', hash: siblingHash });

      const nextLevel = [];
      for (let i = 0; i < level.length; i += 2) {
        const left = level[i];
        const right = i + 1 < level.length ? level[i + 1] : left;
        nextLevel.push(sha256(left + right));
      }
      level = nextLevel;
      idx = Math.floor(idx / 2);
    }
    return proof;
  }

  static verifyMerkleProof(leafHash, proof, expectedRoot) {
    let computed = leafHash;
    for (const step of proof) {
      computed = step.position === 'LEFT' ? sha256(step.hash + computed) : sha256(computed + step.hash);
    }
    return computed === expectedRoot;
  }
}

if (require.main === module) {
  const ledger = new NanoLedger();
  ledger.createAccount('vault:treasury', 'ASSET', 10000);
  ledger.createAccount('wallet:alice', 'ASSET', 500);
  ledger.createAccount('wallet:bob', 'ASSET', 250);
  ledger.createAccount('revenue:fees', 'REVENUE', 0);

  ledger.postTransaction('TX-001', [
    { accountId: 'wallet:alice', side: 'DEBIT', amount: 1200 },
    { accountId: 'vault:treasury', side: "CREDIT", amount: 1200 },
  ], 'Treasury payout to Alice');

  ledger.postTransaction('TX-002', [
    { accountId: 'wallet:bob', side: 'DEBIT', amount: 315 },
    { accountId: 'revenue:fees', side: "CREDIT", amount: 15 },
    { accountId: 'wallet:alice', side: 'CREDIT', amount: 300 },
  ], 'Peer transfer Alice -> Bob + fee');

  const root = ledger.merkleRoot();
  const proof = ledger.getMerkleProof(1);
  const verified = NanoLedger.verifyMerkleProof(ledger.transactions[1].hash, proof, root);

  console.log('Account Balances:');
  console.table(Array.from(ledger.accounts.values()));
  console.log('Merkle Root Hash:', root);
  console.log('TX-002 Merkle Proof Verified:', verified);
}

module.exports = { NanoLedger, sha256 };
