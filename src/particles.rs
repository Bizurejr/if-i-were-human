use crate::rng::{curl_field, Rng};

/// 23 × 800 = 18,400 luminous particles (one harmonic cluster per year).
pub const PT_COUNT: usize = 18_400;
/// Interleaved GPU buffer layout: [x, y, r, g, b, size, energy]
pub const PT_STRIDE: usize = 7;
/// Host target upload layout: [tx, ty, tr, tg, tb]
pub const TARGET_STRIDE: usize = 5;

pub struct ParticleField {
    x: Vec<f32>,
    y: Vec<f32>,
    vx: Vec<f32>,
    vy: Vec<f32>,
    tx: Vec<f32>,
    ty: Vec<f32>,
    tr: Vec<f32>,
    tg: Vec<f32>,
    tb: Vec<f32>,
    cr: Vec<f32>,
    cg: Vec<f32>,
    cb: Vec<f32>,
    phase: Vec<f32>,
    pub target_staging: Vec<f32>,
    pub gpu_buffer: Vec<f32>,
}

impl ParticleField {
    pub fn new(rng: &mut Rng) -> Self {
        let mut pf = Self {
            x: vec![0.0; PT_COUNT],
            y: vec![0.0; PT_COUNT],
            vx: vec![0.0; PT_COUNT],
            vy: vec![0.0; PT_COUNT],
            tx: vec![0.0; PT_COUNT],
            ty: vec![0.0; PT_COUNT],
            tr: vec![0.9; PT_COUNT],
            tg: vec![0.8; PT_COUNT],
            tb: vec![0.7; PT_COUNT],
            cr: vec![0.9; PT_COUNT],
            cg: vec![0.8; PT_COUNT],
            cb: vec![0.7; PT_COUNT],
            phase: vec![0.0; PT_COUNT],
            target_staging: vec![0.0; PT_COUNT * TARGET_STRIDE],
            gpu_buffer: vec![0.0; PT_COUNT * PT_STRIDE],
        };

        for i in 0..PT_COUNT {
            let angle = rng.range(0.0, std::f32::consts::TAU);
            let rad = rng.next_f32().sqrt() * 0.92;
            pf.x[i] = angle.cos() * rad;
            pf.y[i] = angle.sin() * rad;
            pf.tx[i] = pf.x[i];
            pf.ty[i] = pf.y[i];
            pf.phase[i] = rng.range(0.0, std::f32::consts::TAU);
        }
        pf.pack_gpu(0.0);
        pf
    }

    pub fn commit_targets(&mut self) {
        for i in 0..PT_COUNT {
            let o = i * TARGET_STRIDE;
            self.tx[i] = self.target_staging[o];
            self.ty[i] = self.target_staging[o + 1];
            self.tr[i] = self.target_staging[o + 2];
            self.tg[i] = self.target_staging[o + 3];
            self.tb[i] = self.target_staging[o + 4];
        }
    }

    pub fn pulse(&mut self, nx: f32, ny: f32, strength: f32) {
        for i in 0..PT_COUNT {
            let dx = self.x[i] - nx;
            let dy = self.y[i] - ny;
            let d2 = dx * dx + dy * dy + 0.008;
            if d2 < 0.65 {
                let d = d2.sqrt();
                let f = strength * (1.0 - d / 0.81).max(0.0) / (d + 0.08);
                // Combine radial burst + subtle tangential swirl
                self.vx[i] += (dx / d) * f * 0.85 - (dy / d) * f * 0.45;
                self.vy[i] += (dy / d) * f * 0.85 + (dx / d) * f * 0.45;
            }
        }
    }

    pub fn step(
        &mut self,
        dt_in: f32,
        time: f32,
        coherence_in: f32,
        ptr_x: f32,
        ptr_y: f32,
        ptr_active: f32,
        ptr_mode: u32,
    ) {
        let dt = dt_in.clamp(0.001, 0.045);
        let coh = coherence_in.clamp(0.0, 1.0);
        let spring_k = 0.25 + coh * coh * 11.5;
        let curl_k = (1.0 - coh * 0.92) * 0.48;
        let damp = (1.0 - (2.6 + coh * 3.8) * dt).clamp(0.70, 0.985);
        let color_lerp = (dt * (2.5 + coh * 4.0)).min(1.0);

        for i in 0..PT_COUNT {
            let mut x = self.x[i];
            let mut y = self.y[i];
            let mut vx = self.vx[i];
            let mut vy = self.vy[i];
            let ph = self.phase[i];

            // Spring attraction toward photographic memory coordinate
            let dx_t = self.tx[i] - x;
            let dy_t = self.ty[i] - y;
            let local_coh = (coh * (0.86 + 0.14 * (ph + time * 0.4).sin())).clamp(0.0, 1.0);
            let k = spring_k * local_coh;

            let mut ax = dx_t * k;
            let mut ay = dy_t * k;

            // Divergence-free curl turbulence (dominates when coherence is low -> blank mind)
            if curl_k > 0.015 {
                let (cx, cy) = curl_field(x, y, time);
                ax += cx * curl_k;
                ay += cy * curl_k;

                // Soft harmonic boundary pull so blank-mind drift never escapes viewport
                let r2 = x * x + y * y;
                if r2 > 0.85 {
                    let pull = (r2 - 0.85) * 1.4;
                    ax -= x * pull;
                    ay -= y * pull;
                }
            }

            // Interactive cursor field (ripple or gentle attract)
            if ptr_active > 0.01 {
                let pdx = x - ptr_x;
                let pdy = y - ptr_y;
                let pd2 = pdx * pdx + pdy * pdy;
                if pd2 < 0.16 && pd2 > 0.00005 {
                    let pd = pd2.sqrt();
                    let fall = (1.0 - pd / 0.40) * ptr_active;
                    if ptr_mode == 1 {
                        // Vortex attract on hold
                        ax += (-pdx / pd * 1.4 - pdy / pd * 2.1) * fall;
                        ay += (-pdy / pd * 1.4 + pdx / pd * 2.1) * fall;
                    } else {
                        // Gentle silky parting of light on hover
                        ax += (pdx / pd * 1.35 - pdy / pd * 0.65) * fall;
                        ay += (pdy / pd * 1.35 + pdx / pd * 0.65) * fall;
                    }
                }
            }

            vx = (vx + ax * dt) * damp;
            vy = (vy + ay * dt) * damp;
            x += vx * dt;
            y += vy * dt;

            self.x[i] = x;
            self.y[i] = y;
            self.vx[i] = vx;
            self.vy[i] = vy;

            // Blend between ethereal gallery gold/indigo (low coherence) and true photo color (high coherence)
            let ethereal_mix = (1.0 - coh) * 0.72;
            let hue_wave = 0.5 + 0.5 * (ph + time * 0.35 + x * 1.4).sin();
            let eth_r = 0.58 + 0.36 * hue_wave;
            let eth_g = 0.52 + 0.28 * (1.0 - hue_wave * 0.4);
            let eth_b = 0.72 - 0.18 * hue_wave;

            let goal_r = self.tr[i] * (1.0 - ethereal_mix) + eth_r * ethereal_mix;
            let goal_g = self.tg[i] * (1.0 - ethereal_mix) + eth_g * ethereal_mix;
            let goal_b = self.tb[i] * (1.0 - ethereal_mix) + eth_b * ethereal_mix;

            self.cr[i] += (goal_r - self.cr[i]) * color_lerp;
            self.cg[i] += (goal_g - self.cg[i]) * color_lerp;
            self.cb[i] += (goal_b - self.cb[i]) * color_lerp;
        }

        self.pack_gpu(coh);
    }

    fn pack_gpu(&mut self, coh: f32) {
        for i in 0..PT_COUNT {
            let o = i * PT_STRIDE;
            let speed = (self.vx[i] * self.vx[i] + self.vy[i] * self.vy[i]).sqrt();
            let energy = (speed * 2.4).min(1.0);
            let base_size = 1.65 + (1.0 - coh) * 1.55 + (self.phase[i] * 0.31).sin().abs() * 0.9;

            self.gpu_buffer[o] = self.x[i];
            self.gpu_buffer[o + 1] = self.y[i];
            self.gpu_buffer[o + 2] = self.cr[i];
            self.gpu_buffer[o + 3] = self.cg[i];
            self.gpu_buffer[o + 4] = self.cb[i];
            self.gpu_buffer[o + 5] = base_size + energy * 1.8;
            self.gpu_buffer[o + 6] = energy;
        }
    }
}
