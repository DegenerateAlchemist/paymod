#![allow(clippy::useless_vec)]

use ckb_testtool::{
    builtin::ALWAYS_SUCCESS,
    ckb_error::Error as CkbError,
    ckb_types::{
        bytes::Bytes,
        core::{Cycle, TransactionBuilder, TransactionView},
        packed::{CellInput, CellOutput, OutPoint, Script},
        prelude::*,
    },
    context::Context,
};

const MAX_CYCLES: u64 = 70_000_000;
const CKB: u64 = 100_000_000;
const TAX: u64 = 65 * CKB;
const FLOOR: u64 = 200 * CKB;
const TIMEOUT_BLOCK: u64 = 10_000;

const NOT_AUTHORIZED: i8 = 12;
const INVALID_SETTLEMENT: i8 = 13;

struct Env {
    context: Context,
    owner_lock: Script,
    mod_lock: Script,
    attacker_lock: Script,
    mock_spore_type: Script,
    street_lock: Script,
}

fn setup() -> Env {
    let mut context = Context::default();
    let bin = std::fs::read("../target/riscv64imac-unknown-none-elf/release/paymod-street-lock")
        .expect("build paymod-street-lock first");
    let street_out_point = context.deploy_cell(Bytes::from(bin));
    let always_out_point = context.deploy_cell(ALWAYS_SUCCESS.clone());

    let owner_lock = context
        .build_script(&always_out_point, Bytes::from(vec![0x11]))
        .unwrap();
    let mod_lock = context
        .build_script(&always_out_point, Bytes::from(vec![0x22]))
        .unwrap();
    let attacker_lock = context
        .build_script(&always_out_point, Bytes::from(vec![0x99]))
        .unwrap();
    let mock_spore_type = context
        .build_script(&always_out_point, Bytes::from(vec![0x55]))
        .unwrap();

    let mut args = Vec::with_capacity(88);
    args.extend_from_slice(owner_lock.calc_script_hash().as_slice());
    args.extend_from_slice(mod_lock.calc_script_hash().as_slice());
    args.extend_from_slice(&TAX.to_le_bytes());
    args.extend_from_slice(&FLOOR.to_le_bytes());
    args.extend_from_slice(&TIMEOUT_BLOCK.to_le_bytes());

    let street_lock = context
        .build_script(&street_out_point, Bytes::from(args))
        .unwrap();

    Env {
        context,
        owner_lock,
        mod_lock,
        attacker_lock,
        mock_spore_type,
        street_lock,
    }
}

impl Env {
    fn add_cell(&mut self, cap: u64, lock: Script, type_: Option<Script>, data: Bytes) -> OutPoint {
        let mut b = CellOutput::new_builder().capacity(cap).lock(lock);
        if let Some(t) = type_ {
            b = b.type_(Some(t).pack());
        }
        self.context.create_cell(b.build(), data)
    }

    fn verify(&mut self, tx: TransactionView) -> Result<Cycle, CkbError> {
        let tx = self.context.complete_tx(tx);
        self.context.verify_tx(&tx, MAX_CYCLES)
    }
}

fn assert_err(res: Result<Cycle, CkbError>, expected: i8) {
    let err = res.expect_err("expected script failure");
    let msg = format!("{err:?}");
    assert!(
        msg.contains(&format!("error code {expected}")),
        "expected error code {expected}, got: {msg}"
    );
}

#[test]
fn test_pay_mod_and_atomic_melt_to_pay() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:GOLD_CHAIN");
    let flagship = env.add_cell(
        500 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    // Secondary Spore in owner's wallet that will be atomically melted to pay the 65 CKB Mod tax
    let sacrifice_spore = env.add_cell(
        200 * CKB,
        env.owner_lock.clone(),
        Some(env.mock_spore_type.clone()),
        Bytes::from_static(b"DOB0:BURNER_PHONE"),
    );

    let flagship_out = CellOutput::new_builder()
        .capacity(500 * CKB)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();
    let mod_tax_out = CellOutput::new_builder()
        .capacity(TAX)
        .lock(env.mod_lock.clone())
        .build();
    let melt_change_out = CellOutput::new_builder()
        .capacity(200 * CKB - TAX)
        .lock(env.owner_lock.clone())
        .build();

    let tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship).build())
        .input(CellInput::new_builder().previous_output(sacrifice_spore).build())
        .output(flagship_out)
        .output(mod_tax_out)
        .output(melt_change_out)
        .output_data(spore_data.pack())
        .output_data(Bytes::new().pack())
        .output_data(Bytes::new().pack())
        .build();

    env.verify(tx)
        .expect("atomic melt-to-pay should rescue flagship Spore");
}

#[test]
fn test_pocket_shave_robbery_preserves_base_spore() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:BRIEFCASE");
    let flagship = env.add_cell(
        600 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let mod_auth = env.add_cell(100 * CKB, env.mod_lock.clone(), None, Bytes::new());

    // Mod shaves 400 CKB surplus, leaving owner's Spore intact at 200 CKB floor
    let shaved_spore = CellOutput::new_builder()
        .capacity(FLOOR)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();
    let mod_loot = CellOutput::new_builder()
        .capacity(500 * CKB)
        .lock(env.mod_lock.clone())
        .build();

    let tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship.clone()).build())
        .input(CellInput::new_builder().previous_output(mod_auth.clone()).build())
        .output(shaved_spore)
        .output(mod_loot)
        .output_data(spore_data.pack())
        .output_data(Bytes::new().pack())
        .build();

    env.verify(tx)
        .expect("pocket shave should transfer surplus to Mod while preserving base Spore");

    // Mod trying to steal the entire Spore (not returning it to owner) must fail
    let stolen_out = CellOutput::new_builder()
        .capacity(700 * CKB)
        .lock(env.mod_lock.clone())
        .build();
    let theft_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship).build())
        .input(CellInput::new_builder().previous_output(mod_auth).build())
        .output(stolen_out)
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(theft_tx), INVALID_SETTLEMENT);
}

#[test]
fn test_timeout_rescue_and_unauthorized_rejection() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:KEVLAR_VEST");
    let flagship = env.add_cell(
        500 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());
    let attacker_auth = env.add_cell(100 * CKB, env.attacker_lock.clone(), None, Bytes::new());

    let rescued_out = CellOutput::new_builder()
        .capacity(600 * CKB)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();

    // Owner rescue before timeout without paying tax fails
    let early_tx = TransactionBuilder::default()
        .input(
            CellInput::new_builder()
                .previous_output(flagship.clone())
                .since(TIMEOUT_BLOCK - 1)
                .build(),
        )
        .input(CellInput::new_builder().previous_output(owner_auth.clone()).build())
        .output(rescued_out.clone())
        .output_data(spore_data.clone().pack())
        .build();
    assert_err(env.verify(early_tx), INVALID_SETTLEMENT);

    // Owner rescue at/after timeout succeeds with 0 tax
    let rescue_tx = TransactionBuilder::default()
        .input(
            CellInput::new_builder()
                .previous_output(flagship.clone())
                .since(TIMEOUT_BLOCK)
                .build(),
        )
        .input(CellInput::new_builder().previous_output(owner_auth).build())
        .output(rescued_out.clone())
        .output_data(spore_data.clone().pack())
        .build();
    env.verify(rescue_tx)
        .expect("timeout rescue should return Spore with 0 tax");

    // Random attacker cannot unlock
    let attack_tx = TransactionBuilder::default()
        .input(
            CellInput::new_builder()
                .previous_output(flagship)
                .since(TIMEOUT_BLOCK)
                .build(),
        )
        .input(CellInput::new_builder().previous_output(attacker_auth).build())
        .output(rescued_out)
        .output_data(spore_data.pack())
        .build();
    assert_err(env.verify(attack_tx), NOT_AUTHORIZED);
}
