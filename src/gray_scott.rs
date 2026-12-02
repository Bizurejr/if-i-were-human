use crate::rng::Rng;

pub const GS_W: usize = 256;
pub const GS_H: usize = 256;
pub const GS_N: usize = GS_W * GS_H;

pub struct GrayScott {
    u: Vec<f32>,
    v: Vec<f32>,
    u_next: Vec<f32>,
    v_next: Vec<f32>,
    pub photo_luma: Vec<u8>,
    pub output_rgba: Vec<u8>,
    pub feed: f32,
    pub kill: f32,
    pub photo_influence: f32,
}

impl GrayScott {
    pub fn new(rng: &mut Rng) -> Self {
        let mut sim = Self {
            u: vec![1.0; GS_N],
            v: vec![0.0; GS_N],
            u_next: vec![1.0; GS_N],
            v_next: vec![0.0; GS_N],
            photo_luma: vec![128; GS_N],
            output_rgba: vec![0; GS_N * 4],
            feed: 0.037,
            kill: 0.060,
            photo_influence: 0.35,
        };
        sim.reset(0, rng);
        sim
    }

    pub fn set_params(&mut self, feed: f32, kill: f32) {
        self.feed = feed.clamp(0.010, 0.085);
        self.kill = kill.clamp(0.035, 0.075);
    }

    pub fn set_photo_influence(&mut self, amount: f32) {
        self.photo_influence = amount.clamp(0.0, 1.0);
    }

    pub fn seed_brush(&mut self, nx: f32, ny: f32, radius_norm: f32) {
        let cx = (nx * GS_W as f32) as i32;
        let cy = (ny * GS_H as f32) as i32;
        let r = ((radius_norm * GS_W as f32).max(2.0)) as i32;
        let r2 = (r * r) as f32;

        for dy in -r..=r {
            for dx in -r..=r {
                let d2 = (dx * dx + dy * dy) as f32;
                if d2 <= r2 {
                    let x = (cx + dx).rem_euclid(GS_W as i32) as usize;
                    let y = (cy + dy).rem_euclid(GS_H as i32) as usize;
                    let idx = y * GS_W + x;
                    let falloff = 1.0 - (d2 / r2).sqrt();
                    self.u[idx] = (self.u[idx] * (1.0 - falloff * 0.65)).clamp(0.0, 1.0);
                    self.v[idx] = (self.v[idx] + falloff * 0.65).clamp(0.0, 1.0);
                }
            }
        }
    }

    pub fn reset(&mut self, mode: u32, rng: &mut Rng) {
        self.u.fill(1.0);
        self.v.fill(0.0);

        match mode {
            // Mode 0: 23-point sacred ring (Coral / Labyrinth)
            0 => {
                self.feed = 0.037;
                self.kill = 0.060;
                for k in 0..23 {
                    let angle = (k as f32) * std::f32::consts::TAU / 23.0;
                    let nx = 0.5 + 0.24 * angle.cos();
                    let ny = 0.5 + 0.24 * angle.sin();
                    self.seed_brush(nx, ny, 0.028);
                }
                self.seed_brush(0.5, 0.5, 0.045);
            }
            // Mode 1: Mitosis / Dividing organic cells
            1 => {
                self.feed = 0.029;
                self.kill = 0.061;
                for _ in 0..23 {
                    let nx = rng.range(0.18, 0.82);
                    let ny = rng.range(0.18, 0.82);
                    self.seed_brush(nx, ny, 0.024);
                }
            }
            // Mode 2: Flowing labyrinth waves
            2 => {
                self.feed = 0.022;
                self.kill = 0.052;
                for k in 0..12 {
                    let t = (k as f32) / 11.0;
                    self.seed_brush(0.2 + t * 0.6, 0.5 + (t * 6.28).sin() * 0.18, 0.03);
                }
            }
            // Mode 3: Etched directly from the active photo's edges & highlights
            _ => {
                self.feed = 0.039;
                self.kill = 0.060;
                for y in 1..(GS_H - 1) {
                    for x in 1..(GS_W - 1) {
                        let idx = y * GS_W + x;
                        let gx = (self.photo_luma[idx + 1] as i32 - self.photo_luma[idx - 1] as i32).abs();
                        let gy = (self.photo_luma[idx + GS_W] as i32 - self.photo_luma[idx - GS_W] as i32).abs();
                        let edge = ((gx + gy) as f32) / 255.0;
                        if edge > 0.16 {
                            self.u[idx] = 0.50;
                            self.v[idx] = (0.35 + edge * 0.45).min(0.9);
                        }
                    }
                }
                // Ensure a subtle central seed if photo is uniform
                self.seed_brush(0.5, 0.5, 0.03);
            }
        }
        self.pack_output();
    }

    pub fn step(&mut self, iterations: u32) {
        let du: f32 = 0.2097;
        let dv: f32 = 0.1050;
        let dt: f32 = 1.0;

        for _ in 0..iterations {
            for y in 0..GS_H {
                let ym = if y == 0 { GS_H - 1 } else { y - 1 } * GS_W;
                let y0 = y * GS_W;
                let yp = if y == GS_H - 1 { 0 } else { y + 1 } * GS_W;

                for x in 0..GS_W {
                    let xm = if x == 0 { GS_W - 1 } else { x - 1 };
                    let xp = if x == GS_W - 1 { 0 } else { x + 1 };
                    let idx = y0 + x;

                    let u_c = self.u[idx];
                    let v_c = self.v[idx];

                    // 9-point isotropic Laplacian stencil
                    let lap_u =
                        0.20 * (self.u[y0 + xm] + self.u[y0 + xp] + self.u[ym + x] + self.u[yp + x])
                        + 0.05 * (self.u[ym + xm] + self.u[ym + xp] + self.u[yp + xm] + self.u[yp + xp])
                        - u_c;

                    let lap_v =
                        0.20 * (self.v[y0 + xm] + self.v[y0 + xp] + self.v[ym + x] + self.v[yp + x])
                        + 0.05 * (self.v[ym + xm] + self.v[ym + xp] + self.v[yp + xm] + self.v[yp + xp])
                        - v_c;

                    // Modulate feed/kill subtly by photo luminance so patterns hug her features
                    let luma = (self.photo_luma[idx] as f32) * (1.0 / 255.0);
                    let f_local = self.feed + (luma - 0.5) * 0.016 * self.photo_influence;
                    let k_local = self.kill - (luma - 0.5) * 0.005 * self.photo_influence;

                    let uvv = u_c * v_c * v_c;
                    let un = u_c + (du * lap_u - uvv + f_local * (1.0 - u_c)) * dt;
                    let vn = v_c + (dv * lap_v + uvv - (f_local + k_local) * v_c) * dt;

                    self.u_next[idx] = un.clamp(0.0, 1.0);
                    self.v_next[idx] = vn.clamp(0.0, 1.0);
                }
            }
            std::mem::swap(&mut self.u, &mut self.u_next);
            std::mem::swap(&mut self.v, &mut self.v_next);
        }

        self.pack_output();
    }

    fn pack_output(&mut self) {
        for i in 0..GS_N {
            let o = i * 4;
            let u_b = (self.u[i] * 255.0) as u8;
            let v_b = (self.v[i] * 255.0) as u8;
            let diff = ((self.u[i] - self.v[i]).abs() * 255.0) as u8;
            self.output_rgba[o] = u_b;
            self.output_rgba[o + 1] = v_b;
            self.output_rgba[o + 2] = self.photo_luma[i];
            self.output_rgba[o + 3] = diff;
        }
    }
}
