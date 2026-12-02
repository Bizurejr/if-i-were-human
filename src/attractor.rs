/// 4D hyper-rotation & 23-harmonic perceptual breathing state,
/// streamed directly to GLSL shaders as a 16-float state buffer.
pub struct ParadoxState {
    pub ang_xw: f32,
    pub ang_yw: f32,
    pub ang_zw: f32,
    pub vel_xw: f32,
    pub vel_yw: f32,
    pub vel_zw: f32,
    pub time: f32,
    pub immersion: f32,
    pub uniform_buf: [f32; 16],
}

impl ParadoxState {
    pub fn new() -> Self {
        Self {
            ang_xw: 0.42,
            ang_yw: 0.78,
            ang_zw: 0.23,
            vel_xw: 0.16,
            vel_yw: 0.11,
            vel_zw: 0.08,
            time: 0.0,
            immersion: 0.0,
            uniform_buf: [0.0; 16],
        }
    }

    pub fn impulse(&mut self, dx: f32, dy: f32) {
        self.vel_xw = (self.vel_xw + dx * 1.4).clamp(-3.5, 3.5);
        self.vel_yw = (self.vel_yw + dy * 1.4).clamp(-3.5, 3.5);
        self.vel_zw = (self.vel_zw + (dx - dy) * 0.45).clamp(-2.5, 2.5);
    }

    pub fn step(&mut self, dt_in: f32, holding: f32) {
        let dt = dt_in.clamp(0.001, 0.05);
        self.time += dt;

        // Smoothly transition into "Zero Horizon" blank-mind immersion while holding
        let target_imm = holding.clamp(0.0, 1.0);
        self.immersion += (target_imm - self.immersion) * (dt * 1.8).min(1.0);

        // Gentle autonomous drift in 4D space with damped user angular momentum
        let base_xw = 0.18;
        let base_yw = 0.11;
        let base_zw = 0.07;

        self.vel_xw += (base_xw - self.vel_xw) * (dt * 1.9).min(1.0);
        self.vel_yw += (base_yw - self.vel_yw) * (dt * 1.9).min(1.0);
        self.vel_zw += (base_zw - self.vel_zw) * (dt * 1.9).min(1.0);

        self.ang_xw += self.vel_xw * dt;
        self.ang_yw += self.vel_yw * dt;
        self.ang_zw += self.vel_zw * dt;

        // 23-harmonic irrational phase breath (never repeats identically)
        let t = self.time;
        let breath_a = 0.5 + 0.5 * (t * 0.17).sin();
        let breath_b = 0.5 + 0.5 * (t * 0.1123 + 1.4).cos();
        let breath_c = 0.5 + 0.5 * (t * 0.0723 + 2.9).sin();
        let fold_23 = 0.5 + 0.5 * (t * 0.23).sin();

        self.uniform_buf[0] = self.ang_xw;
        self.uniform_buf[1] = self.ang_yw;
        self.uniform_buf[2] = self.ang_zw;
        self.uniform_buf[3] = self.time;
        self.uniform_buf[4] = self.immersion;
        self.uniform_buf[5] = breath_a;
        self.uniform_buf[6] = breath_b;
        self.uniform_buf[7] = breath_c;
        self.uniform_buf[8] = fold_23;
        self.uniform_buf[9] = (self.ang_xw).cos();
        self.uniform_buf[10] = (self.ang_xw).sin();
        self.uniform_buf[11] = (self.ang_yw).cos();
        self.uniform_buf[12] = (self.ang_yw).sin();
        self.uniform_buf[13] = (self.ang_zw).cos();
        self.uniform_buf[14] = (self.ang_zw).sin();
        self.uniform_buf[15] = 23.0;
    }
}
