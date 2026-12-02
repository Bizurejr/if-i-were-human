pub struct Rng {
    state: u32,
}

impl Rng {
    pub fn new(seed: u32) -> Self {
        let s = if seed == 0 { 0x9E37_79B9 } else { seed };
        Self { state: s }
    }

    #[inline]
    pub fn next_u32(&mut self) -> u32 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.state = x;
        x
    }

    #[inline]
    pub fn next_f32(&mut self) -> f32 {
        (self.next_u32() as f32) * (1.0 / 4294967296.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.next_f32()
    }
}

#[inline]
fn hash2(ix: i32, iy: i32) -> f32 {
    let mut n = (ix.wrapping_mul(374761393))
        .wrapping_add(iy.wrapping_mul(668265263));
    n = (n ^ (n >> 13)).wrapping_mul(1274126177);
    let u = (n ^ (n >> 16)) as u32;
    (u as f32) * (1.0 / 4294967296.0)
}

#[inline]
pub fn value_noise_2d(x: f32, y: f32) -> f32 {
    let fx = x.floor();
    let fy = y.floor();
    let ix = fx as i32;
    let iy = fy as i32;
    let tx = x - fx;
    let ty = y - fy;

    let ux = tx * tx * (3.0 - 2.0 * tx);
    let uy = ty * ty * (3.0 - 2.0 * ty);

    let a = hash2(ix, iy);
    let b = hash2(ix + 1, iy);
    let c = hash2(ix, iy + 1);
    let d = hash2(ix + 1, iy + 1);

    let ab = a + (b - a) * ux;
    let cd = c + (d - c) * ux;
    ab + (cd - ab) * uy
}

/// Divergence-free 2D curl noise field for silky fluid-like particle motion.
#[inline]
pub fn curl_field(x: f32, y: f32, t: f32) -> (f32, f32) {
    let eps = 0.015;
    let sx = x * 1.9 + t * 0.14;
    let sy = y * 1.9 - t * 0.11;

    let n_py = value_noise_2d(sx, sy + eps) + 0.5 * value_noise_2d(sx * 2.1 - t * 0.18, (sy + eps) * 2.1);
    let n_my = value_noise_2d(sx, sy - eps) + 0.5 * value_noise_2d(sx * 2.1 - t * 0.18, (sy - eps) * 2.1);
    let n_px = value_noise_2d(sx + eps, sy) + 0.5 * value_noise_2d((sx + eps) * 2.1 - t * 0.18, sy * 2.1);
    let n_mx = value_noise_2d(sx - eps, sy) + 0.5 * value_noise_2d((sx - eps) * 2.1 - t * 0.18, sy * 2.1);

    let dndy = (n_py - n_my) / (2.0 * eps);
    let dndx = (n_px - n_mx) / (2.0 * eps);
    (dndy, -dndx)
}
