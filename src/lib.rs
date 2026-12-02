mod attractor;
mod gray_scott;
mod particles;
mod rng;

use attractor::ParadoxState;
use gray_scott::{GrayScott, GS_H, GS_W};
use particles::{ParticleField, PT_COUNT, PT_STRIDE, TARGET_STRIDE};
use rng::Rng;
use std::cell::UnsafeCell;

struct Engine {
    rng: Rng,
    gs: GrayScott,
    particles: ParticleField,
    paradox: ParadoxState,
}

struct EngineCell(UnsafeCell<Option<Engine>>);

// WebAssembly on wasm32-unknown-unknown is single-threaded.
unsafe impl Sync for EngineCell {}

static ENGINE: EngineCell = EngineCell(UnsafeCell::new(None));

#[inline]
fn with_engine<R>(f: impl FnOnce(&mut Engine) -> R) -> R {
    unsafe {
        let slot = &mut *ENGINE.0.get();
        if slot.is_none() {
            let mut rng = Rng::new(23_2026_01);
            let gs = GrayScott::new(&mut rng);
            let particles = ParticleField::new(&mut rng);
            let paradox = ParadoxState::new();
            *slot = Some(Engine {
                rng,
                gs,
                particles,
                paradox,
            });
        }
        f(slot.as_mut().unwrap())
    }
}

#[no_mangle]
pub extern "C" fn init_engine(seed: u32) {
    unsafe {
        let slot = &mut *ENGINE.0.get();
        let mut rng = Rng::new(seed);
        let gs = GrayScott::new(&mut rng);
        let particles = ParticleField::new(&mut rng);
        let paradox = ParadoxState::new();
        *slot = Some(Engine {
            rng,
            gs,
            particles,
            paradox,
        });
    }
}

/* ---------------- Gray-Scott Reaction-Diffusion ---------------- */

#[no_mangle]
pub extern "C" fn gs_width() -> usize {
    GS_W
}

#[no_mangle]
pub extern "C" fn gs_height() -> usize {
    GS_H
}

#[no_mangle]
pub extern "C" fn gs_output_ptr() -> *const u8 {
    with_engine(|e| e.gs.output_rgba.as_ptr())
}

#[no_mangle]
pub extern "C" fn gs_photo_ptr() -> *mut u8 {
    with_engine(|e| e.gs.photo_luma.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn gs_set_params(feed: f32, kill: f32) {
    with_engine(|e| e.gs.set_params(feed, kill));
}

#[no_mangle]
pub extern "C" fn gs_set_photo_influence(amount: f32) {
    with_engine(|e| e.gs.set_photo_influence(amount));
}

#[no_mangle]
pub extern "C" fn gs_seed_brush(nx: f32, ny: f32, radius: f32) {
    with_engine(|e| e.gs.seed_brush(nx, ny, radius));
}

#[no_mangle]
pub extern "C" fn gs_reset(mode: u32) {
    with_engine(|e| e.gs.reset(mode, &mut e.rng));
}

#[no_mangle]
pub extern "C" fn gs_step(iterations: u32) {
    with_engine(|e| e.gs.step(iterations));
}

/* ---------------- 18,400-Particle Memory Field ---------------- */

#[no_mangle]
pub extern "C" fn pt_count() -> usize {
    PT_COUNT
}

#[no_mangle]
pub extern "C" fn pt_stride() -> usize {
    PT_STRIDE
}

#[no_mangle]
pub extern "C" fn pt_target_stride() -> usize {
    TARGET_STRIDE
}

#[no_mangle]
pub extern "C" fn pt_buffer_ptr() -> *const f32 {
    with_engine(|e| e.particles.gpu_buffer.as_ptr())
}

#[no_mangle]
pub extern "C" fn pt_target_ptr() -> *mut f32 {
    with_engine(|e| e.particles.target_staging.as_mut_ptr())
}

#[no_mangle]
pub extern "C" fn pt_commit_targets() {
    with_engine(|e| e.particles.commit_targets());
}

#[no_mangle]
pub extern "C" fn pt_pulse(nx: f32, ny: f32, strength: f32) {
    with_engine(|e| e.particles.pulse(nx, ny, strength));
}

#[no_mangle]
pub extern "C" fn pt_step(
    dt: f32,
    time: f32,
    coherence: f32,
    ptr_x: f32,
    ptr_y: f32,
    ptr_active: f32,
    ptr_mode: u32,
) {
    with_engine(|e| {
        e.particles
            .step(dt, time, coherence, ptr_x, ptr_y, ptr_active, ptr_mode)
    });
}

/* ---------------- 4D Paradox & Ganzfeld State ---------------- */

#[no_mangle]
pub extern "C" fn paradox_impulse(dx: f32, dy: f32) {
    with_engine(|e| e.paradox.impulse(dx, dy));
}

#[no_mangle]
pub extern "C" fn paradox_step(dt: f32, holding: f32) {
    with_engine(|e| e.paradox.step(dt, holding));
}

#[no_mangle]
pub extern "C" fn paradox_state_ptr() -> *const f32 {
    with_engine(|e| e.paradox.uniform_buf.as_ptr())
}
