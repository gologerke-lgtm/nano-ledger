# NanoLedger — Zero-Dependency Node.js Double-Entry Accounting & Merkle Proof Engine

A lightweight immutable double-entry ledger with strict debit/credit balance invariants, overdraft prevention, and cryptographic SHA-256 Merkle inclusion proofs in pure Node.js.

## Architecture & Modules
- **Double-Entry & Merkle Engine (`ledger.js`)**: Enforces `sum(debits) === sum(credits)`, asset overdraft checks, SHA-256 transaction chaining, and binary Merkle tree inclusion proofs.
- **Automated Regression Suite (`ledger.test.js`)**: `node:test` verification covering accounting invariants, overdraft rejection, and Merkle proof verification.
