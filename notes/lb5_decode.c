#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <ctype.h>
#include <sys/stat.h>

static void decode_block(int w, int h, int mode, const uint8_t *src, const uint8_t base[3], uint8_t *dst) {
    uint8_t b0 = base[0], b1 = base[1], b2 = base[2];
    int n = w * h;
    switch (mode) {
    case 0:
        for (int i = 0; i < n; i++) {
            dst[0] = b0; dst[1] = b1; dst[2] = b2;
            dst += 3;
        }
        break;
    case 1:
        for (int i = 0; i < n; i++) {
            uint8_t v = *src++;
            dst[0] = (uint8_t)((v & 7) + b0);
            dst[1] = (uint8_t)(((v >> 3) & 7) + b1);
            dst[2] = (uint8_t)((v >> 6) + b2);
            dst += 3;
        }
        break;
    case 2:
        for (int i = 0; i < n; i++) {
            uint8_t v = *src++;
            dst[0] = (uint8_t)((v & 3) + b0);
            dst[1] = (uint8_t)(((v >> 2) & 7) + b1);
            dst[2] = (uint8_t)((v >> 5) + b2);
            dst += 3;
        }
        break;
    case 3:
        for (int i = 0; i < n; i++) {
            uint8_t v = *src++;
            dst[0] = (uint8_t)((v & 7) + b0);
            dst[1] = (uint8_t)(((v >> 3) & 3) + b1);
            dst[2] = (uint8_t)((v >> 5) + b2);
            dst += 3;
        }
        break;
    case 4: {
        int hi = 0;
        for (int i = 0; i < n; i++) {
            uint8_t nibble;
            if (hi) {
                nibble = (*src++) >> 4;
            } else {
                nibble = (*src) & 0xf;
            }
            hi = !hi;
            uint8_t g = (uint8_t)(nibble + b0);
            dst[0] = g; dst[1] = g; dst[2] = g;
            dst += 3;
        }
        break;
    }
    case 5:
        for (int i = 0; i < n; i++) {
            uint8_t g = *src++;
            dst[0] = g; dst[1] = g; dst[2] = g;
            dst += 3;
        }
        break;
    case 6:
        for (int i = 0; i < n; i++) {
            uint16_t v = (uint16_t)(src[0] | (src[1] << 8));
            src += 2;
            dst[0] = (uint8_t)((v & 0x1f) + b0);
            dst[1] = (uint8_t)(((v >> 5) & 0x1f) + b1);
            dst[2] = (uint8_t)(((v >> 10) & 0x1f) + b2);
            dst += 3;
        }
        break;
    case 7:
        for (int i = 0; i < n; i++) {
            dst[0] = src[0]; dst[1] = src[1]; dst[2] = src[2];
            src += 3; dst += 3;
        }
        break;
    }
}

static int decode_entry(const uint8_t *in, size_t in_sz, const char *out_path) {
    if (in_sz < 0x46) return -1;
    uint32_t magic, w, h, p3;
    memcpy(&magic, in + 0, 4);
    memcpy(&w, in + 4, 4);
    memcpy(&h, in + 8, 4);
    memcpy(&p3, in + 12, 4);
    if (magic != 0x88888888U) return -2;

    uint32_t bx = (w + 7) / 8;
    uint32_t by = (h + 7) / 8;
    uint32_t blocks = bx * by;

    const uint8_t *modes = in + 0x46;
    const uint8_t *bases = in + 0x46 + blocks;
    const uint8_t *pix = in + 0x46 + blocks * 4;

    uint32_t stride = (w * 3 + 3) & ~3U;
    size_t out_sz = 0x36 + (size_t)stride * h;
    uint8_t *out = (uint8_t *)calloc(1, out_sz);
    if (!out) return -3;
    memcpy(out, in + 0x10, 0x36);
    // Ensure BMP file size / data size fields are clean
    uint32_t bfSize = (uint32_t)out_sz;
    uint32_t biSizeImage = stride * h;
    memcpy(out + 2, &bfSize, 4);
    memcpy(out + 34, &biSizeImage, 4);

    uint8_t *dst_base = out + 0x36;
    uint8_t tile[8 * 8 * 3];

    for (uint32_t y = 0; y < h; y += 8) {
        uint32_t th = (y + 8 <= h) ? 8 : (h - y);
        for (uint32_t x = 0; x < w; x += 8) {
            uint32_t tw = (x + 8 <= w) ? 8 : (w - x);
            uint8_t mode = *modes++;
            const uint8_t *base = bases;
            bases += 3;
            decode_block((int)tw, (int)th, (int)mode, pix, base, tile);
            size_t adv = 0;
            switch (mode) {
            case 0: adv = 0; break;
            case 1: case 2: case 3: case 5: adv = tw * th; break;
            case 4: adv = (tw * th + 1) / 2; break;
            case 6: adv = tw * th * 2; break;
            case 7: adv = tw * th * 3; break;
            }
            pix += adv;
            for (uint32_t ty = 0; ty < th; ty++) {
                memcpy(dst_base + (size_t)(y + ty) * stride + x * 3, tile + ty * tw * 3, tw * 3);
            }
        }
    }

    int32_t bh = 0;
    memcpy(&bh, in + 0x10 + 22, 4);

    FILE *f = fopen(out_path, "wb");
    if (!f) { free(out); return -4; }
    fprintf(f, "P6\n%u %u\n255\n", w, h);
    uint8_t *row = (uint8_t *)malloc(w * 3);
    for (uint32_t ry = 0; ry < h; ry++) {
        uint32_t sy = (bh > 0) ? (h - 1 - ry) : ry;
        const uint8_t *s = dst_base + (size_t)sy * stride;
        for (uint32_t x = 0; x < w; x++) {
            row[x * 3 + 0] = s[x * 3 + 2];
            row[x * 3 + 1] = s[x * 3 + 1];
            row[x * 3 + 2] = s[x * 3 + 0];
        }
        fwrite(row, 1, w * 3, f);
    }
    free(row);
    fclose(f);
    free(out);
    return 0;
}

int main(int argc, char **argv) {
    if (argc < 4) {
        fprintf(stderr, "Usage: %s <idx> <lb5> <outdir>\n", argv[0]);
        return 1;
    }
    FILE *fi = fopen(argv[1], "rb");
    FILE *fl = fopen(argv[2], "rb");
    if (!fi || !fl) { perror("open"); return 1; }
    mkdir(argv[3], 0755);

    uint32_t count = 0;
    fread(&count, 4, 1, fi);
    int ok = 0, fail = 0;
    for (uint32_t i = 0; i < count; i++) {
        uint32_t off = 0, sz = 0;
        uint8_t flag = 0;
        char fname[16] = {0};
        fread(&off, 4, 1, fi);
        fread(&sz, 4, 1, fi);
        fread(&flag, 1, 1, fi);
        fread(fname, 1, 15, fi);

        // lowercase stem
        char stem[32] = {0};
        for (int j = 0; fname[j] && fname[j] != '.' && j < 30; j++) {
            stem[j] = (char)tolower((unsigned char)fname[j]);
        }
        char out_path[512];
        snprintf(out_path, sizeof(out_path), "%s/%s.ppm", argv[3], stem);

        uint8_t *buf = (uint8_t *)malloc(sz);
        fseek(fl, (long)off, SEEK_SET);
        fread(buf, 1, sz, fl);
        int rc = decode_entry(buf, sz, out_path);
        free(buf);
        if (rc == 0) ok++; else { fail++; fprintf(stderr, "FAIL %s rc=%d\n", fname, rc); }
    }
    fclose(fi);
    fclose(fl);
    printf("Decoded %d ok, %d fail\n", ok, fail);
    return fail ? 1 : 0;
}
