// Renders the far view for each mountain: an eroded heightfield (or a city) seen from
// its middle, lit, shadowed and hazed, under its own sky.
//   gcc -O3 -march=native -fopenmp -o pano pano.c -lm && ./pano glacier out.ppm
// The picture is a full turn, 15 degrees below the horizon to 60 above. North (-z) is in the middle.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define W 8192
#define H 1708
#define N 2048
#define CELL 13.0f
#define LO (-15.0f)
#define HI 60.0f
typedef struct { float x, y, z; } v3;
static v3 V(float x, float y, float z) { v3 r = { x, y, z }; return r; }
static v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static v3 mul(v3 a, float k) { return V(a.x * k, a.y * k, a.z * k); }
static v3 tint(v3 a, v3 b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static v3 mix3(v3 a, v3 b, float k) { return add(mul(a, 1 - k), mul(b, k)); }
static float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static v3 norm(v3 a) { return mul(a, 1 / sqrtf(dot(a, a))); }
static float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static float smooth(float a, float b, float x) { x = clampf((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static unsigned hashi(int x, int y, int s) { unsigned h = x * 374761393u + y * 668265263u + s * 2246822519u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static float rnd(int x, int y, int s) { return (hashi(x, y, s) & 0xffffff) / 16777216.0f; }
static float gn(float x, float y, int s) { // gradient noise, about -1..1
  int ix = (int)floorf(x), iy = (int)floorf(y); float fx = x - ix, fy = y - iy, r[4];
  for (int k = 0; k < 4; k++) { int dx = k & 1, dy = k >> 1; float a = rnd(ix + dx, iy + dy, s) * 6.2831853f; r[k] = cosf(a) * (fx - dx) + sinf(a) * (fy - dy); }
  float u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return 1.5f * ((r[0] * (1 - u) + r[1] * u) * (1 - v) + (r[2] * (1 - u) + r[3] * u) * v);
}
static float fbm(float x, float y, int o, int s) { float a = .5f, r = 0; for (int i = 0; i < o; i++) { r += a * gn(x, y, s + i); a *= .5f; float t = x * 1.6f + y * 1.2f; y = -x * 1.2f + y * 1.6f; x = t; } return r; }
static float ridged(float x, float y, int o, int s) { float a = .5f, r = 0, w = 1; for (int i = 0; i < o; i++) { float n = 1 - fabsf(gn(x, y, s + i)); n *= n; r += a * n * w; w = clampf(n * 1.8f, 0, 1); a *= .5f; float t = x * 1.6f + y * 1.2f; y = -x * 1.2f + y * 1.6f; x = t; } return r; }

typedef struct {
  const char *id; int seed; float height, from, sharp, eye; // terrain
  v3 sun, sunCol, zenith, horizon, haze, ambient; float hazeKm; // light
  float cloud, cloudScale; v3 cloudLit, cloudDark; float stars, moon;
  float snowLow, treeline; v3 rock; int city, volcano;
} Look;
static Look LOOKS[] = {
  { "glacier", 11, 2900, 2300, 1.25f, 420, { .62f, .13f, -.72f }, { 1.5f, .74f, .62f }, { .018f, .045f, .15f }, { .36f, .27f, .42f }, { .17f, .22f, .42f }, { .12f, .19f, .42f }, 17,
    .34f, 1, { .62f, .33f, .38f }, { .07f, .09f, .20f }, .8f, 0, -900, -9999, { .10f, .105f, .13f }, 0, 0 },
  { "forest", 5, 1500, 1500, .95f, 260, { -.44f, .40f, -.80f }, { .62f, .78f, 1.0f }, { .014f, .035f, .075f }, { .12f, .19f, .25f }, { .13f, .20f, .255f }, { .075f, .125f, .18f }, 6.5f,
    .52f, 1.3f, { .25f, .33f, .42f }, { .035f, .055f, .085f }, .5f, 1, 300, 520, { .07f, .08f, .09f }, 0, 0 },
  { "inferno", 23, 1500, 2300, 1.1f, 330, { -.70f, .10f, -.70f }, { 1.5f, .52f, .2f }, { .045f, .022f, .045f }, { .62f, .20f, .075f }, { .30f, .115f, .075f }, { .12f, .07f, .085f }, 11,
    .62f, 1.1f, { .62f, .22f, .10f }, { .055f, .032f, .042f }, 0, 0, 2600, -9999, { .055f, .045f, .045f }, 0, 1 },
  { "city", 7, 2300, 6200, 1.1f, 60, { .5f, .25f, -.83f }, { .16f, .20f, .34f }, { .012f, .014f, .045f }, { .15f, .085f, .19f }, { .11f, .075f, .16f }, { .05f, .055f, .11f }, 9,
    .5f, 1.2f, { .20f, .12f, .24f }, { .022f, .022f, .055f }, .15f, 0, -900, -9999, { .06f, .065f, .09f }, 1, 0 },
  { "apocalypse", 34, 2700, 2000, .95f, 900, { .55f, .42f, -.72f }, { 2.1f, 1.9f, 1.65f }, { .10f, .19f, .38f }, { .55f, .66f, .80f }, { .46f, .57f, .72f }, { .24f, .33f, .50f }, 19,
    .56f, .9f, { 1.05f, 1.03f, 1.0f }, { .22f, .28f, .38f }, 0, 0, -900, -9999, { .13f, .125f, .13f }, 0, 0 },
};
static Look L; static float *hm, *soft;
static float hat(const float *m, float x, float y) { // x,y in metres from the middle
  float u = clampf(x / CELL + N / 2, 1, N - 3), v = clampf(y / CELL + N / 2, 1, N - 3); int i = (int)u, j = (int)v; u -= i; v -= j;
  const float *p = m + j * N + i; return (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[N] * (1 - u) + p[N + 1] * u) * v;
}
static void erode(long drops) {
  static float bw[49]; float sum = 0; for (int k = 0; k < 49; k++) { float a = k % 7 - 3, b = k / 7 - 3; bw[k] = fmaxf(0, 3.2f - sqrtf(a * a + b * b)); sum += bw[k]; } for (int k = 0; k < 49; k++) bw[k] /= sum;
#pragma omp parallel for schedule(dynamic, 4096)
  for (long d = 0; d < drops; d++) {
    float x = 4 + rnd(d, 1, 3) * (N - 9), y = 4 + rnd(d, 2, 3) * (N - 9), dx = 0, dy = 0, sp = 1, wa = 1, sed = 0;
    for (int t = 0; t < 56; t++) {
      int i = (int)x, j = (int)y; float u = x - i, v = y - j, *p = hm + j * N + i;
      float gx = (p[1] - p[0]) * (1 - v) + (p[N + 1] - p[N]) * v, gy = (p[N] - p[0]) * (1 - u) + (p[N + 1] - p[1]) * u, h0 = (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[N] * (1 - u) + p[N + 1] * u) * v;
      dx = dx * .12f - gx * .88f; dy = dy * .12f - gy * .88f; float l = sqrtf(dx * dx + dy * dy); if (l < 1e-5f) break; dx /= l; dy /= l;
      x += dx; y += dy; if (x < 5 || y < 5 || x > N - 6 || y > N - 6) break;
      int a = (int)x, b = (int)y; float uu = x - a, vv = y - b, *q = hm + b * N + a, dh = (q[0] * (1 - uu) + q[1] * uu) * (1 - vv) + (q[N] * (1 - uu) + q[N + 1] * uu) * vv - h0;
      float cap = fmaxf(-dh, .25f) * sp * wa * .55f;
      if (sed > cap || dh > 0) { float s = dh > 0 ? fminf(dh, sed) : (sed - cap) * .25f; sed -= s; p[0] += s * (1 - u) * (1 - v); p[1] += s * u * (1 - v); p[N] += s * (1 - u) * v; p[N + 1] += s * u * v; }
      else { float s = fminf((cap - sed) * .28f, -dh); sed += s; for (int k = 0; k < 49; k++) hm[(j + k / 7 - 3) * N + i + k % 7 - 3] -= s * bw[k]; }
      sp = sqrtf(fmaxf(.05f, sp * sp * .96f - dh * .05f)); wa *= .975f;
    }
  }
}
static void land(void) {
  hm = malloc(sizeof(float) * N * N); soft = malloc(sizeof(float) * N * N);
#pragma omp parallel for
  for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) {
    float x = (i - N / 2) * CELL, y = (j - N / 2) * CELL, r = sqrtf(x * x + y * y), k = 1 / 5200.0f;
    float wx = x + 900 * fbm(x * k * 1.3f, y * k * 1.3f, 4, L.seed + 50), wy = y + 900 * fbm(x * k * 1.3f + 9, y * k * 1.3f, 4, L.seed + 60);
    float m = powf(ridged(wx * k, wy * k, 8, L.seed) * 1.05f, L.sharp * 1.5f), rise = smooth(L.from * .55f, L.from * 2.1f, r + 500 * fbm(x / 1500, y / 1500, 3, 77));
    float h = L.height * m * rise * (.75f + .5f * fbm(x / 9000, y / 9000, 2, L.seed + 9)) + 60 * fbm(x / 700, y / 700, 5, 90) * (.3f + rise);
    if (L.volcano) { // straight ahead and a little to the right
      float cx = x - 900, cy = y + 6200, q = sqrtf(cx * cx + cy * cy) * (1 + .07f * fbm(atan2f(cy, cx) * 3, 2, 4, 40)), cone = 2700 * expf(-q / 2100) * 1.35f;
      float rim = 2700 * expf(-430 / 2100.f) * 1.35f; if (q < 430) cone = rim - (430 - q) * .75f; h = h * smooth(900, 4200, q) + cone + 55 * ridged(x / 500, y / 500, 5, 8) * smooth(300, 1500, q);
    }
    hm[j * N + i] = h;
  }
  erode(2200000);
  float *t = malloc(sizeof(float) * N * N); memcpy(soft, hm, sizeof(float) * N * N); // a blurred copy: hollows are darker
  for (int pass = 0; pass < 3; pass++) for (int ax = 0; ax < 2; ax++) { int st = ax ? N : 1;
#pragma omp parallel for
    for (int j = 9; j < N - 9; j++) for (int i = 9; i < N - 9; i++) { float s = 0; for (int k = -8; k <= 8; k++) s += soft[j * N + i + k * st]; t[j * N + i] = s / 17; }
    for (int j = 9; j < N - 9; j++) memcpy(soft + j * N + 9, t + j * N + 9, sizeof(float) * (N - 18)); }
}
static v3 sky(v3 d) {
  float up = fmaxf(d.y, 0); v3 c = mix3(L.horizon, L.zenith, 1 - expf(-up * 4.2f));
  float sd = clampf(dot(d, L.sun), 0, 1), flat = clampf((d.x * L.sun.x + d.z * L.sun.z) / sqrtf((d.x * d.x + d.z * d.z + 1e-6f) * (L.sun.x * L.sun.x + L.sun.z * L.sun.z)), 0, 1);
  c = add(c, mul(L.sunCol, .30f * powf(flat, 5) * expf(-up * 6) + .22f * powf(sd, 24) + (L.moon > 0 ? 0 : .5f * powf(sd, 400))));
  if (L.stars > 0) { float az = atan2f(d.x, -d.z) * 420, el = asinf(d.y) * 420; int ix = (int)floorf(az), iy = (int)floorf(el); float s = rnd(ix, iy, 900);
    if (s > .9965f) { float a = az - ix - .5f, b = el - iy - .5f; c = add(c, mul(V(.9f, .95f, 1.1f), L.stars * expf(-(a * a + b * b) * 16) * powf(rnd(ix, iy, 901), 3) * 1.6f * smooth(.03f, .35f, up))); } }
  if (L.moon > 0) { v3 m = L.sun, r = norm(V(-m.z, 0, m.x)), u = V(m.y * r.z, m.z * r.x - m.x * r.z, -m.y * r.x); float a = dot(d, r) / .034f, b = dot(d, u) / .034f, q = a * a + b * b;
    if (q < 1.1f && dot(d, m) > 0) { float seas = smooth(-.1f, .25f, fbm(a * 1.3f + 4, b * 1.3f, 5, 33)); c = mix3(c, mul(V(1.25f, 1.3f, 1.3f), .62f + .38f * seas), smooth(1.05f, .93f, q)); }
    c = add(c, mul(V(.30f, .40f, .50f), .5f * expf(-sqrtf(fmaxf(0, q)) * .32f) * (dot(d, m) > 0))); }
  if (d.y > .004f && L.cloud > 0) { // a layer overhead, lit towards the sun
    float k = L.cloudScale / (d.y + .11f), x = d.x * k, z = d.z * k; float q = .34f * fbm(x * 1.4f + 7, z * 1.4f, 4, 21);
    float n = fbm(x * .9f + q, z * 1.5f - q, 7, 14) + (L.cloud - .5f) * 1.5f, a = smooth(-.10f, .36f, n);
    float e = .16f, n2 = fbm((x + L.sun.x * e) * .9f + q, (z + L.sun.z * e) * 1.5f - q, 7, 14) + (L.cloud - .5f) * 1.5f, lit = clampf(.42f + (n - n2) * 2.4f - n * .35f, 0, 1);
    v3 cc = mix3(L.cloudDark, L.cloudLit, lit * (.45f + .55f * flat)); cc = add(cc, mul(L.sunCol, .5f * powf(sd, 12) * (1 - a) * a * 3));
    cc = mix3(L.horizon, cc, smooth(0, .22f, d.y)); c = mix3(c, cc, a * smooth(.004f, .09f, d.y) * .96f);
  }
  if (L.volcano) { // the plume, leaning with the wind and lit from the crater below
    float az = atan2f(d.x, -d.z), el = d.y / sqrtf(1 - d.y * d.y), y = (el - .28f), lean = .145f + y * y * .9f + y * .25f, w = .05f + fmaxf(0, y) * .52f;
    float n = fbm(az * 4.6f, el * 4.2f - 3, 7, 61), n2 = fbm(az * 4.6f - .10f, el * 4.2f - 3 - .10f, 7, 61), q = (az - lean) / w + n * 1.1f, a = smooth(1.15f, .35f, fabsf(q)) * smooth(-.03f, .05f, y + n * .03f);
    float glow = expf(-fmaxf(0, y) * 9); v3 cc = add(mul(V(.075f, .05f, .055f), 1 + (n - n2) * 5), mul(V(1.5f, .36f, .05f), glow * (.35f + clampf(.5f + (n2 - n) * 4, 0, 1)))); cc = add(cc, mul(V(.45f, .15f, .06f), clampf((n - n2) * 3 - q * .22f, 0, 1) * .6f)); c = mix3(c, V(fmaxf(cc.x, .02f), fmaxf(cc.y, .012f), fmaxf(cc.z, .015f)), a * .97f);
  }
  return c;
}
static v3 hazeAt(v3 d, v3 c, float dist) {
  float sd = clampf((d.x * L.sun.x + d.z * L.sun.z), 0, 1); v3 hz = add(L.haze, mul(L.sunCol, .20f * powf(sd, 5)));
  return mix3(c, hz, 1 - expf(-dist / (L.hazeKm * 1000)));
}
static v3 ground(float x, float y, float dist, v3 dir) {
  float e = fmaxf(CELL * .8f, dist * .0009f), h = hat(hm, x, y); float gx = (hat(hm, x + e, y) - hat(hm, x - e, y)) / (2 * e), gy = (hat(hm, x, y + e) - hat(hm, x, y - e)) / (2 * e);
  float f1 = fbm(x / 34, y / 34, 5, 70), steep = sqrtf(gx * gx + gy * gy), k = .5f + .9f * smooth(.4f, 1.2f, steep);
  gx += k * (fbm((x + 5) / 34, y / 34, 5, 70) - f1) * 3.0f; gy += k * (fbm(x / 34, (y + 5) / 34, 5, 70) - f1) * 3.0f;
  v3 n = norm(V(-gx, 1, -gy)); float strata = .5f + .5f * gn(h / 38 + f1 * 1.4f, x / 900, 71);
  v3 rock = mul(L.rock, .55f + .9f * strata * (.7f + f1));
  float snow = smooth(.50f, .72f, n.y + .20f * f1 + .10f * fbm(x / 260, y / 260, 3, 72)) * smooth(L.snowLow - 250, L.snowLow + 250, h + 260 * f1);
  v3 alb = mix3(rock, V(.80f, .84f, .90f), snow);
  if (h < L.treeline) { float t = smooth(L.treeline, L.treeline - 220, h + 200 * f1) * smooth(-.25f, .1f, fbm(x / 170, y / 170, 5, 73)) * smooth(1.35f, .9f, steep); alb = mix3(alb, mul(V(.012f, .024f, .022f), .7f + rnd((int)(x / 8), (int)(y / 8), 5)), t * .93f); }
  float ndl = clampf(dot(n, L.sun), 0, 1), sh = 1;
  float sx = L.sun.x, sz = L.sun.z, sy = L.sun.y; for (float t = 40, st = 26; t < 9000 && sh > .01f; t += st, st *= 1.045f) { float c = h + 6 + sy * t - hat(hm, x + sx * t, y + sz * t); if (c < 0) { sh = 0; break; } sh = fminf(sh, .15f + c / (t * .035f)); }
  float ao = clampf(.82f + (h - hat(soft, x, y)) / 260, .28f, 1.15f);
  v3 amb = mul(add(mul(L.ambient, .55f + .45f * n.y), mul(L.horizon, .16f * (1 - n.y) + .05f)), ao);
  v3 c = tint(alb, add(mul(L.sunCol, ndl * clampf(sh, 0, 1) * 1.05f), amb));
  if (L.volcano) { // rivers of lava down the cone
    float cx = x - 900, cy = y + 6200, q = sqrtf(cx * cx + cy * cy), a = atan2f(cx, cy) + .10f * fbm(q / 420, 1, 4, 80) + q / 24000, s = a * 7.0f, id = floorf(s), f = fabsf(s - id - .5f + .22f * gn(q / 300, id, 81));
    float reach = 1100 + 3200 * rnd((int)id, 3, 82), hot = (rnd((int)id, 5, 82) > .30f) * smooth(.085f, .012f, f * q / 1500) * smooth(reach, reach * .6f, q) * (.55f + .8f * fbm(x / 60, y / 60, 4, 83) + .4f);
    c = add(c, mul(V(2.4f, .52f, .05f), clampf(hot, 0, 1.3f))); c = add(c, mul(V(.5f, .10f, .015f), expf(-q / 900)));
  }
  return hazeAt(dir, c, dist);
}
// the city: blocks of buildings on a grid, in front of the mountains
static int tower(float ox, float oz, v3 d, float el, float *best, v3 *col) {
  float G = 74; int hit = 0; float t = 1; float px = ox + d.x * t, pz = oz + d.z * t; int ix = (int)floorf(px / G), iz = (int)floorf(pz / G);
  int sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1; float ix1 = fabsf(1 / (fabsf(d.x) < 1e-6f ? 1e-6f : d.x)), iz1 = fabsf(1 / (fabsf(d.z) < 1e-6f ? 1e-6f : d.z));
  float tx = t + ((sx > 0 ? ix + 1 : ix) * G - px) / d.x, tz = t + ((sz > 0 ? iz + 1 : iz) * G - pz) / d.z;
  for (int k = 0; k < 110 && !hit; k++) {
    float cx = (ix + .5f) * G, cz = (iz + .5f) * G, R = sqrtf(cx * cx + cz * cz), w = 15 + rnd(ix, iz, 1) * 15, w2 = 15 + rnd(ix, iz, 2) * 15, core = expf(-powf((R - 900) / 900, 2)), h = 24 + 60 * rnd(ix, iz, 3) + 260 * powf(rnd(ix, iz, 4), 3.2f) * (.35f + core);
    for (int tier = 0; tier < 2 && !hit; tier++) { float a = w * (tier ? .62f : 1), b = w2 * (tier ? .62f : 1), hh = tier ? h * 1.28f : h;
      float x0 = (cx - a - ox) / d.x, x1 = (cx + a - ox) / d.x, z0 = (cz - b - oz) / d.z, z1 = (cz + b - oz) / d.z, nx = fminf(x0, x1), nz = fminf(z0, z1), tn = fmaxf(nx, nz), tf = fminf(fmaxf(x0, x1), fmaxf(z0, z1));
      if (tn > tf || tn < 0 || R < 290) continue; float y = tn * el + L.eye; if (y > hh) { if (tf * el + L.eye < hh) { *col = V(.20f, .21f, .33f); *best = tn; hit = 1; } continue; }
      float u = nx > nz ? oz + d.z * tn : ox + d.x * tn; int style = hashi(ix, iz, 6) % 4; float fw = 3.4f + style * .5f, fh = 3.6f; int wu = (int)floorf(u / fw), wv = (int)floorf(y / fh); float fu = u / fw - wu, fv = y / fh - wv;
      v3 base = mul(mix3(V(.030f, .034f, .060f), V(.055f, .045f, .070f), rnd(ix, iz, 7)), nx > nz ? .8f : 1.2f), c = base; int in = fu > .16f && fu < .84f && fv > .25f && fv < .85f;
      float on = rnd(wu + ix * 97, wv + iz * 131, 8), floorOn = rnd(ix * 3, wv * 7 + iz, 9); v3 warm = rnd(wu + ix, wv, 10) > .28f ? V(1.0f, .66f, .34f) : V(.55f, .78f, 1.0f);
      if (in) c = on > .74f || (floorOn > .88f && style == 2) ? mul(warm, .25f + .7f * rnd(wu, wv + ix, 11)) : mul(base, .55f);
      if (hh - y < 2.2f) c = rnd(ix, iz, 12) > .55f ? (rnd(ix, iz, 13) > .5f ? V(.10f, .95f, 1.25f) : V(1.25f, .16f, .85f)) : V(.30f, .32f, .45f); // roof edge: neon or snow
      c = add(c, mul(V(.40f, .20f, .26f), expf(-fmaxf(0, y) / 16) * .6f)); // streets glow from below
      *col = c; *best = tn; hit = 1; }
    if (tx < tz) { ix += sx; t = tx; tx += G * ix1; } else { iz += sz; t = tz; tz += G * iz1; }
  }
  return hit;
}
int main(int argc, char **argv) {
  for (unsigned i = 0; i < sizeof LOOKS / sizeof *LOOKS; i++) if (!strcmp(LOOKS[i].id, argv[1])) L = LOOKS[i];
  L.sun = norm(L.sun); land(); int ow = W / 2, oh = H / 2; float *img = calloc((size_t)W * H * 3, sizeof(float));
  float base = hat(soft, 0, 0) + L.eye;
#pragma omp parallel for schedule(dynamic, 32)
  for (int i = 0; i < W; i++) {
    float az = ((i + .5f) / W - .5f) * 6.2831853f, dx = sinf(az), dz = -cosf(az); int j = H - 1; // from the bottom row up
    float hits[H]; for (int k = 0; k < H; k++) hits[k] = -1;
    float pr = 60, pe = -9; for (float r = 60, st = 7; r < N / 2 * CELL * .985f && j >= 0; r += st, st = fmaxf(7, r * .0028f)) {
      float e = (hat(hm, dx * r, dz * r) - base) / r; while (j >= 0) { float el = tanf((LO + (HI - LO) * (H - 1 - j + .5f) / H) * .0174533f); if (el > e) break; float k = e > pe ? clampf((el - pe) / (e - pe), 0, 1) : 1; hits[j--] = pr + (r - pr) * k; } pr = r; pe = e; }
    for (j = 0; j < H; j++) {
      float ea = (LO + (HI - LO) * (H - 1 - j + .5f) / H) * .0174533f; v3 d = V(dx * cosf(ea), sinf(ea), dz * cosf(ea)), c; float t; v3 tc;
      if (L.city && tower(0, 0, V(dx, 0, dz), tanf(ea), &t, &tc)) c = hazeAt(d, tc, t * 3.2f);
      else c = hits[j] > 0 ? (L.city && hits[j] < 4000 ? hazeAt(d, V(.03f, .03f, .06f), 9000) : ground(dx * hits[j], dz * hits[j], hits[j], d)) : sky(d);
      // the lowest rows melt into the haze that fog uses
      float low = smooth(1.5f, -7, ea * 57.29578f); c = mix3(c, L.haze, low); float *p = img + ((size_t)j * W + i) * 3; p[0] = c.x; p[1] = c.y; p[2] = c.z;
    }
  }
  FILE *f = fopen(argv[2], "wb"); fprintf(f, "P6\n%d %d\n255\n", ow, oh); // stored at half brightness, so lava and sun keep some headroom
  for (int j = 0; j < oh; j++) for (int i = 0; i < ow; i++) for (int k = 0; k < 3; k++) { float s = 0; for (int q = 0; q < 4; q++) s += img[((size_t)(j * 2 + (q >> 1)) * W + i * 2 + (q & 1)) * 3 + k]; s = clampf(s / 8, 0, 1); s = s < .0031308f ? s * 12.92f : 1.055f * powf(s, 1 / 2.4f) - .055f; fputc((int)(s * 255 + rnd(i, j, k)), f); }
  fclose(f); return 0;
}
