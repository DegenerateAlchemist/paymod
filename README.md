# PayMod

Top-down street extraction game on Nervos CKB where player gear lives as native Spore DOBs backed by real CKB capacity.

## How it works

1. Mint or equip Spore gear (`Burner Phone 200 CKB`, `Gold Chain 400 CKB` or `Loaded Case 650 CKB`).
2. Run the streets across three maps (`Summer Turf`, `Crystal Plains` and `Poison Swamp`), loot gold chests for REP and reach `SAFE EXIT`.
3. Stay out of sight cones from the Men of Darkness (MOD). If caught, choose to pay the street tax (`65 / 85 / 120 CKB`), sell a Spore item to cover the tax or risk a timed escape.
4. Failing an escape shaves surplus CKB above the item's `200 CKB` floor, while leaving the base Spore NFT intact.

## Repository layout

- `contracts/paymod-street-lock`: Rust CKB Lock Script enforcing `TIMEOUT_RESCUE`, `CLEAN_ESCAPE`, `PAY_MOD` and `POCKET_SHAVE`.
- `tests`: 9 CKB-VM integration and adversarial tests via `ckb-testtool`.
- `CONTRACT_NOTES.md`: Measured CKB-VM cycle counts, occupied capacity math and error codes.
- `web`: React + TypeScript + Canvas frontend integrated with `@ckb-ccc/connector-react` and `@ckb-ccc/spore`.
- `scripts`: Pudge Testnet deployment script.

## Build and test

### CKB contract

```bash
make test
make lint
```

### Web app

```bash
cd web
npm install
npm run build
npm run dev
```
