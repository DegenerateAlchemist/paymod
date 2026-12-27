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

const INVALID_ARGS: i8 = 10;
const INVALID_GROUP_SHAPE: i8 = 11;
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

    let cycles = env
        .verify(tx)
        .expect("atomic melt-to-pay should rescue flagship Spore");
    println!("[cycles] PAY_MOD (atomic melt-to-pay): {cycles}");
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

    let cycles = env
        .verify(tx)
        .expect("pocket shave should transfer surplus to Mod while preserving base Spore");
    println!("[cycles] POCKET_SHAVE: {cycles}");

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
    let cycles = env
        .verify(rescue_tx)
        .expect("timeout rescue should return Spore with 0 tax");
    println!("[cycles] TIMEOUT_RESCUE: {cycles}");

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

#[test]
fn test_clean_escape_co_signed() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:GOLD_CHAIN");
    let flagship = env.add_cell(
        400 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());
    let mod_auth = env.add_cell(100 * CKB, env.mod_lock.clone(), None, Bytes::new());

    let out_spore = CellOutput::new_builder()
        .capacity(400 * CKB)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();
    let out_mod = CellOutput::new_builder()
        .capacity(100 * CKB)
        .lock(env.mod_lock.clone())
        .build();
    let out_change = CellOutput::new_builder()
        .capacity(100 * CKB)
        .lock(env.owner_lock.clone())
        .build();

    let tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship).build())
        .input(CellInput::new_builder().previous_output(owner_auth).build())
        .input(CellInput::new_builder().previous_output(mod_auth).build())
        .output(out_spore)
        .output(out_mod)
        .output(out_change)
        .output_data(spore_data.pack())
        .output_data(Bytes::new().pack())
        .output_data(Bytes::new().pack())
        .build();

    let cycles = env
        .verify(tx)
        .expect("co-signed CLEAN_ESCAPE should unlock with 0 tax");
    println!("[cycles] CLEAN_ESCAPE: {cycles}");
}

#[test]
fn test_invalid_args_length_rejected() {
    let mut env = setup();
    let short_lock = env
        .street_lock
        .clone()
        .as_builder()
        .args(Bytes::from(vec![0u8; 87]).pack())
        .build();
    let long_lock = env
        .street_lock
        .clone()
        .as_builder()
        .args(Bytes::from(vec![0u8; 89]).pack())
        .build();
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());

    for bad_lock in [short_lock, long_lock] {
        let cell = env.add_cell(200 * CKB, bad_lock, None, Bytes::new());
        let out = CellOutput::new_builder()
            .capacity(300 * CKB)
            .lock(env.owner_lock.clone())
            .build();
        let tx = TransactionBuilder::default()
            .input(CellInput::new_builder().previous_output(cell).build())
            .input(CellInput::new_builder().previous_output(owner_auth.clone()).build())
            .output(out)
            .output_data(Bytes::new().pack())
            .build();
        assert_err(env.verify(tx), INVALID_ARGS);
    }
}

#[test]
fn test_cross_group_replay_and_duplicate_group_rejected() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:BURNER_PHONE");
    let first = env.add_cell(
        200 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let second_same = env.add_cell(
        200 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );

    // Different args (higher tax) sharing the exact same code_hash
    let mut other_args = Vec::with_capacity(88);
    other_args.extend_from_slice(env.owner_lock.calc_script_hash().as_slice());
    other_args.extend_from_slice(env.mod_lock.calc_script_hash().as_slice());
    other_args.extend_from_slice(&(TAX + 20 * CKB).to_le_bytes());
    other_args.extend_from_slice(&FLOOR.to_le_bytes());
    other_args.extend_from_slice(&TIMEOUT_BLOCK.to_le_bytes());
    let other_lock = env
        .street_lock
        .clone()
        .as_builder()
        .args(Bytes::from(other_args).pack())
        .build();
    let second_diff = env.add_cell(
        200 * CKB,
        other_lock,
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());

    let mod_tax_out = CellOutput::new_builder()
        .capacity(TAX)
        .lock(env.mod_lock.clone())
        .build();
    let return_out = CellOutput::new_builder()
        .capacity(500 * CKB - TAX)
        .lock(env.owner_lock.clone())
        .build();

    // Two guarded cells with identical args (group_count == 2)
    let dup_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(first.clone()).build())
        .input(CellInput::new_builder().previous_output(second_same).build())
        .input(CellInput::new_builder().previous_output(owner_auth.clone()).build())
        .output(mod_tax_out.clone())
        .output(return_out.clone())
        .output_data(Bytes::new().pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(dup_tx), INVALID_GROUP_SHAPE);

    // Two guarded cells with different args trying to share one Mod tax output
    let replay_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(first).build())
        .input(CellInput::new_builder().previous_output(second_diff).build())
        .input(CellInput::new_builder().previous_output(owner_auth).build())
        .output(mod_tax_out)
        .output(return_out)
        .output_data(Bytes::new().pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(replay_tx), INVALID_GROUP_SHAPE);
}

#[test]
fn test_short_tax_payment_rejected() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:GOLD_CHAIN");
    let flagship = env.add_cell(
        400 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());

    let short_tax = TAX - 1;
    let out_mod = CellOutput::new_builder()
        .capacity(short_tax)
        .lock(env.mod_lock.clone())
        .build();
    let out_owner = CellOutput::new_builder()
        .capacity(500 * CKB - short_tax)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();

    let tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship).build())
        .input(CellInput::new_builder().previous_output(owner_auth).build())
        .output(out_mod)
        .output(out_owner)
        .output_data(Bytes::new().pack())
        .output_data(spore_data.pack())
        .build();
    assert_err(env.verify(tx), INVALID_SETTLEMENT);
}

#[test]
fn test_pocket_shave_adversarial_cases_rejected() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:LOADED_CASE");
    let flagship = env.add_cell(
        650 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let mod_auth = env.add_cell(100 * CKB, env.mod_lock.clone(), None, Bytes::new());
    let surplus = 650 * CKB - FLOOR;

    // 1. Under-floor returned Spore (FLOOR - 1)
    let under_floor_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship.clone()).build())
        .input(CellInput::new_builder().previous_output(mod_auth.clone()).build())
        .output(
            CellOutput::new_builder()
                .capacity(FLOOR - 1)
                .lock(env.owner_lock.clone())
                .type_(Some(env.mock_spore_type.clone()).pack())
                .build(),
        )
        .output(
            CellOutput::new_builder()
                .capacity(100 * CKB + surplus + 1)
                .lock(env.mod_lock.clone())
                .build(),
        )
        .output_data(spore_data.clone().pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(under_floor_tx), INVALID_SETTLEMENT);

    // 2. Tampered Spore data on returned output
    let bad_data_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship.clone()).build())
        .input(CellInput::new_builder().previous_output(mod_auth.clone()).build())
        .output(
            CellOutput::new_builder()
                .capacity(FLOOR)
                .lock(env.owner_lock.clone())
                .type_(Some(env.mock_spore_type.clone()).pack())
                .build(),
        )
        .output(
            CellOutput::new_builder()
                .capacity(100 * CKB + surplus)
                .lock(env.mod_lock.clone())
                .build(),
        )
        .output_data(Bytes::from_static(b"DOB0:TAMPERED").pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(bad_data_tx), INVALID_SETTLEMENT);

    // 3. Tampered type script (missing type) on returned output
    let bad_type_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship.clone()).build())
        .input(CellInput::new_builder().previous_output(mod_auth.clone()).build())
        .output(
            CellOutput::new_builder()
                .capacity(FLOOR)
                .lock(env.owner_lock.clone())
                .build(),
        )
        .output(
            CellOutput::new_builder()
                .capacity(100 * CKB + surplus)
                .lock(env.mod_lock.clone())
                .build(),
        )
        .output_data(spore_data.clone().pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(bad_type_tx), INVALID_SETTLEMENT);

    // 4. Short Mod surplus (surplus - 1)
    let short_surplus_tx = TransactionBuilder::default()
        .input(CellInput::new_builder().previous_output(flagship).build())
        .input(CellInput::new_builder().previous_output(mod_auth).build())
        .output(
            CellOutput::new_builder()
                .capacity(FLOOR)
                .lock(env.owner_lock.clone())
                .type_(Some(env.mock_spore_type.clone()).pack())
                .build(),
        )
        .output(
            CellOutput::new_builder()
                .capacity(surplus - 1)
                .lock(env.mod_lock.clone())
                .build(),
        )
        .output_data(spore_data.pack())
        .output_data(Bytes::new().pack())
        .build();
    assert_err(env.verify(short_surplus_tx), INVALID_SETTLEMENT);
}

#[test]
fn test_malformed_since_flags_rejected() {
    let mut env = setup();
    let spore_data = Bytes::from_static(b"DOB0:KEVLAR_VEST");
    let flagship = env.add_cell(
        200 * CKB,
        env.street_lock.clone(),
        Some(env.mock_spore_type.clone()),
        spore_data.clone(),
    );
    let owner_auth = env.add_cell(100 * CKB, env.owner_lock.clone(), None, Bytes::new());
    let rescued_out = CellOutput::new_builder()
        .capacity(300 * CKB)
        .lock(env.owner_lock.clone())
        .type_(Some(env.mock_spore_type.clone()).pack())
        .build();

    // Non-zero high flag bits (relative block, epoch, timestamp) must not satisfy TIMEOUT_RESCUE
    let bad_since_values = [
        0x8000_0000_0000_0000u64 | TIMEOUT_BLOCK, // relative flag
        0x2000_0000_0000_0000u64 | TIMEOUT_BLOCK, // absolute epoch flag
        0x4000_0000_0000_0000u64 | TIMEOUT_BLOCK, // absolute timestamp flag
    ];

    for since in bad_since_values {
        let tx = TransactionBuilder::default()
            .input(
                CellInput::new_builder()
                    .previous_output(flagship.clone())
                    .since(since)
                    .build(),
            )
            .input(CellInput::new_builder().previous_output(owner_auth.clone()).build())
            .output(rescued_out.clone())
            .output_data(spore_data.clone().pack())
            .build();
        assert_err(env.verify(tx), INVALID_SETTLEMENT);
    }
}
