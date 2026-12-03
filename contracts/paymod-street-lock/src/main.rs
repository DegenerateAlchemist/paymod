//! paymod-street-lock: CKB Lock Script for PayMod: Street Tax.
//!
//! Temporarily guards a Native Spore DOB cell during a street run without
//! touching its official Spore Type Script.
//!
//! Args (88 bytes):
//!   [0..32]  owner_lock_hash    (32B): player's JoyID / CCC wallet lock hash
//!   [32..64] mod_lock_hash      (32B): Street Mod Treasury lock hash
//!   [64..72] tax_shannons       (u64 LE): street tax required to pass checkpoint
//!   [72..80] min_floor_shannons (u64 LE): base Spore floor preserved on robbery
//!   [80..88] timeout_since      (u64 LE): absolute block height for permissionless rescue
//!
//! Unlock paths:
//! 1. TIMEOUT_RESCUE: owner input present + input.since >= timeout_since (absolute block)
//! 2. CLEAN_ESCAPE: owner input + mod input both present (Safe House extraction)
//! 3. PAY_MOD: owner input present + outputs to mod_lock_hash >= tax_shannons
//!    (supports atomic Spore Melt-to-Pay in the same transaction)
//! 4. POCKET_SHAVE: owner or mod input present + guarded Spore returned to owner_lock_hash
//!    with identical type_hash & data and capacity >= min_floor_shannons,
//!    while surplus capacity (in_cap - min_floor_shannons) goes to mod_lock_hash.

#![no_std]
#![no_main]

use ckb_std::{
    ckb_constants::Source,
    ckb_types::{bytes::Bytes, prelude::*},
    error::SysError,
    high_level::{
        load_cell_capacity, load_cell_data, load_cell_lock, load_cell_lock_hash,
        load_cell_type_hash, load_input_since, load_script, load_script_hash, QueryIter,
    },
};

ckb_std::entry!(program_entry);
ckb_std::default_alloc!();

const ARGS_LEN: usize = 88;
const SINCE_FLAG_MASK: u64 = 0xE000_0000_0000_0000;

#[repr(i8)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Error {
    IndexOutOfBound = 1,
    ItemMissing,
    LengthNotEnough,
    Encoding,
    InvalidArgs = 10,
    InvalidGroupShape,
    NotAuthorized,
    InvalidSettlement,
}

impl From<SysError> for Error {
    fn from(err: SysError) -> Self {
        match err {
            SysError::IndexOutOfBound => Self::IndexOutOfBound,
            SysError::ItemMissing => Self::ItemMissing,
            SysError::LengthNotEnough(_) => Self::LengthNotEnough,
            SysError::Encoding => Self::Encoding,
            _ => Self::Encoding,
        }
    }
}

fn has_input_lock(target: &[u8; 32]) -> bool {
    QueryIter::new(load_cell_lock_hash, Source::Input).any(|h| h == *target)
}

fn sum_output_capacity_for_lock(target: &[u8; 32]) -> u64 {
    let mut total = 0u64;
    for (idx, lock_hash) in QueryIter::new(load_cell_lock_hash, Source::Output).enumerate() {
        if lock_hash == *target {
            if let Ok(cap) = load_cell_capacity(idx, Source::Output) {
                total = total.saturating_add(cap);
            }
        }
    }
    total
}

fn verify_pocket_shave(
    owner_lock_hash: &[u8; 32],
    mod_lock_hash: &[u8; 32],
    min_floor: u64,
) -> Result<bool, Error> {
    let in_cap = load_cell_capacity(0, Source::GroupInput)?;
    if in_cap <= min_floor {
        return Ok(false);
    }
    let in_type = load_cell_type_hash(0, Source::GroupInput)?;
    let in_data = load_cell_data(0, Source::GroupInput)?;

    let mut returned_preserved = false;
    for (idx, lock_hash) in QueryIter::new(load_cell_lock_hash, Source::Output).enumerate() {
        if lock_hash != *owner_lock_hash {
            continue;
        }
        let out_cap = load_cell_capacity(idx, Source::Output)?;
        let out_type = load_cell_type_hash(idx, Source::Output)?;
        let out_data = load_cell_data(idx, Source::Output)?;
        if out_cap >= min_floor && out_type == in_type && out_data == in_data {
            returned_preserved = true;
            break;
        }
    }

    if !returned_preserved {
        return Ok(false);
    }

    let surplus = in_cap - min_floor;
    let mod_received = sum_output_capacity_for_lock(mod_lock_hash);
    Ok(mod_received >= surplus)
}

pub fn program_entry() -> i8 {
    match run() {
        Ok(()) => 0,
        Err(e) => e as i8,
    }
}

fn run() -> Result<(), Error> {
    let script = load_script()?;
    let args: Bytes = script.args().unpack();
    if args.len() != ARGS_LEN {
        return Err(Error::InvalidArgs);
    }

    let mut owner_lock_hash = [0u8; 32];
    owner_lock_hash.copy_from_slice(&args[0..32]);

    let mut mod_lock_hash = [0u8; 32];
    mod_lock_hash.copy_from_slice(&args[32..64]);

    let tax_shannons = u64::from_le_bytes(args[64..72].try_into().unwrap());
    let min_floor_shannons = u64::from_le_bytes(args[72..80].try_into().unwrap());
    let timeout_since = u64::from_le_bytes(args[80..88].try_into().unwrap());

    // Guard exactly 1 Spore cell per tx for this lock script so one Mod tax output
    // cannot unlock multiple guarded cells with different args in the same transaction.
    let group_count = QueryIter::new(load_cell_capacity, Source::GroupInput).count();
    if group_count != 1 {
        return Err(Error::InvalidGroupShape);
    }
    let my_code_hash = script.code_hash();
    let my_script_hash = load_script_hash()?;
    for (idx, lock) in QueryIter::new(load_cell_lock, Source::Input).enumerate() {
        if lock.code_hash() == my_code_hash && load_cell_lock_hash(idx, Source::Input)? != my_script_hash {
            return Err(Error::InvalidGroupShape);
        }
    }

    let has_owner = has_input_lock(&owner_lock_hash);
    let has_mod = has_input_lock(&mod_lock_hash);

    if !has_owner && !has_mod {
        return Err(Error::NotAuthorized);
    }

    // Path 1: Permissionless Timeout Rescue (absolute block height)
    if has_owner {
        let since = load_input_since(0, Source::GroupInput)?;
        if (since & SINCE_FLAG_MASK) == 0 && since >= timeout_since {
            return Ok(());
        }
    }

    // Path 2: Clean Safe House Escape (both owner and Mod referee authorize)
    if has_owner && has_mod {
        return Ok(());
    }

    // Path 3: Pay Mod (or Atomic Melt-to-Pay in same tx)
    if has_owner && sum_output_capacity_for_lock(&mod_lock_hash) >= tax_shannons {
        return Ok(());
    }

    // Path 4: Pocket-Shave Robbery (Spore preserved at min_floor, surplus -> Mod)
    if verify_pocket_shave(&owner_lock_hash, &mod_lock_hash, min_floor_shannons)? {
        return Ok(());
    }

    Err(Error::InvalidSettlement)
}
